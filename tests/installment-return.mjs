import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { uuid, priceInHalalas } from '../api/_lib/zamn-stream-client.mjs';

function load(file,start,end,context) {
  const src=readFileSync(file,'utf8');
  const code=src.slice(src.indexOf(start),src.indexOf(end,src.indexOf(start)));
  return Function(...Object.keys(context),code+'\nreturn settle;')(...Object.values(context));
}
const id=crypto.randomUUID(), remote=crypto.randomUUID();
const order={state:'ready',paymentId:remote,remote,halalas:1499};
let current={...order,account:'buyer'};
order.account='buyer';
const snapshot=()=>({val:()=>current});
const db={ref:()=>({get:async()=>snapshot(), transaction:async fn=>{
  const next=fn(current);
  if(next)current=next;
  return {committed:!!next,snapshot:snapshot()};
}})};
const payment={id:remote,order:{reference_id:id},currency:'SAR',amount:'14.99',is_test:true,status:'CREATED'};
const tabby=load('api/zamn-tabby.mjs','function verified(','async function webhook(',{
  uuid,priceInHalalas,orderProduct:()=>order,tabby:async()=>payment
});
const checkTabby=cancel=>tabby(db, {test:true},id,order,cancel);
assert.equal(await checkTabby(true),'unpaid');
assert.equal(await checkTabby(false),'pending');
payment.captures=[{amount:'14.99'}];
assert.equal(await checkTabby(true),'pending');
payment.captures=[];
payment.amount='14.98';
await assert.rejects(checkTabby(true),/mismatch/);
const data={order_id:remote,order_reference_id:id,total_amount:{currency:'SAR',amount:'14.99'},status:'new'};
const tamara=load('api/_lib/zamn-tamara.mjs','async function settle(','return async request =>',{
  uuid,priceInHalalas,orders:'orders',live:false,api:async()=>data
});
const checkTamara=cancel=>tamara(db,id,order,cancel);
assert.equal((await checkTamara(true)).state,'unpaid');
assert.equal((await checkTamara(false)).state,'pending');
data.status='canceled';
assert.equal((await checkTamara(true)).state,'failed');
data.status='new';
data.order_reference_id=crypto.randomUUID();
await assert.rejects(checkTamara(true),/mismatch/);

// Integration of settlement with an isolated entitlement store.
const writes=[];
const store={ref:path=>path?db.ref(path):{update:async updates=>{
  writes.push(updates);
  assert.equal(updates['orders/'+id+'/state'],'paid');
  current={...current,state:'paid'};
}}};
const item={slug:'game',games:['game'],halalas:1499};
Object.assign(order,{product:item.slug,games:item.games,createdAt:Date.now()});
const deps={uuid,priceInHalalas,CODES:{game:'G'},require:()=>({
  isOffer:()=>false,redeemOffer:async()=>{},afterPayment:async()=>{},beginCapture:async()=>true
})};
const t=load('api/zamn-tabby.mjs','function verified(','async function webhook(',{
  ...deps,amount:()=>"14.99",orderProduct:()=>item,tabby:async()=>payment
});
const m=load('api/_lib/zamn-tamara.mjs','async function settle(','return async request =>',{
  ...deps,orders:'orders',live:true,api:async()=>data,money:()=>({})
});
payment.is_test=false;
payment.amount='14.99';
data.order_reference_id=id;
for(const tabbyProvider of [true,false]){
 const run=async (status,saved=order)=>{
  if(tabbyProvider){
   payment.status=status;
   return t(store,{test:false,orders:'orders'},id,saved,true);
  }
  data.status=status;
  return (await m(store,id,saved,true)).state;
 };
 current={...order};
 writes.length=0;
 for (const status of tabbyProvider?['CLOSED','AUTHORIZED','IN_REVIEW','UNKNOWN']:['approved','authorised','partially_captured','under_review','unknown']){
  assert.equal(await run(status),'pending');
  assert.equal(writes.length,0);
 }
 if(tabbyProvider){
  payment.captures=[{amount:'10.00'}];
  assert.equal(await run('CLOSED'),'pending');
  payment.captures=[];
 }else{
  data.total_amount.amount='10.00';
  await assert.rejects(run('fully_captured'),/mismatch/);
  data.total_amount.amount='14.99';
 }
 assert.equal(writes.length,0);
 const failed=tabbyProvider?'EXPIRED':'canceled';
 const paid=tabbyProvider?'CLOSED':'fully_captured';
 const open=tabbyProvider?'CREATED':'new';
 assert.equal(await run(failed),'failed');
 assert.equal(writes.length,0);
 payment.captures=[{amount:'14.99'}];
 assert.equal(await run(paid,current),'paid');
 assert.equal(writes[0]['baynanaEmailPlayers/buyer/games/G'],true);
 payment.captures=[];
 assert.equal(await run(failed),'paid');
 assert.equal(await run(open),'paid');
 assert.equal(await run(paid,current),'paid');
 assert.equal(current.state,'paid');
 assert.equal(writes.length,1);
 console.log(tabbyProvider?'Tabby passed':'Tamara passed');
}
