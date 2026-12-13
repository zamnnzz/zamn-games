const assert=require('node:assert/strict');
const {ended,refresh}=require('../api/_lib/offer-retry');
(async()=>{
 const id=crypto.randomUUID(),linkId=crypto.randomUUID(),slug='new-games-offer';
 let active={slug,attempt:'stream:'+id,until:Date.now()+1800000};
 let order={account:'me',slug,state:'ready',linkId,consumerId:'test',halalas:2598};
 const db={ref:path=>({get:async()=>({val:()=>order}),transaction:async fn=>{
  const first=path.startsWith('zamnFirstCheckoutV1/');
  const next=fn(first?active:order);
  if(next!==undefined){if(first)active=next;else order=next}
  return {committed:next!==undefined};
 }})};
 let status='ACTIVE',calls=0;
 const send=async(url,options)=>{
   if(options.method==='PATCH'){
     assert.equal(JSON.parse(options.body).status,'INACTIVE');calls++;
     status='INACTIVE';return {ok:true};
   }
   assert.equal(options.method,'GET');
   return {ok:true,json:async()=>({id:linkId,custom_metadata:{zamn_order_id:id},organization_consumer_id:'test',amount:25.98,currency:'SAR',status})};
 };
 const check=(db,uid,h,env,fetch,switching)=>ended(db,uid,h,{ZAMN_STREAM_API_KEY:'mock'},send,switching);
 assert(!await refresh(db,'me',slug,active,check));
 assert.equal(calls,0);
 status='COMPLETED';
 assert(!await refresh(db,'me',slug,active,check,'tabby:'+id));
 assert.equal(calls,0);
 status='ACTIVE';
 assert(await refresh(db,'me',slug,active,check,'tabby:'+id));
 assert.equal(calls,1);assert.equal(order.state,'inactive');
 assert.equal(active.attempt,'tabby:'+id);assert(!active.usedAt);
 order.paymentId=linkId;order.state='ready';
 const tabby=async()=>({ok:true,json:async()=>({id:linkId,order:{reference_id:id},currency:'SAR',is_test:false,amount:25.98,status})});
 for(const s of ['AUTHORIZED','CLOSED','CREATED']){
   status=s;
   assert.equal(await ended(db,'me',active,{VERCEL_ENV:'production',TABBY_SECRET_KEY:'mock'},tabby,true),s==='CREATED');
 }
 console.log('switch and paid guards passed');
})().catch(e=>{console.error(e);process.exitCode=1});
