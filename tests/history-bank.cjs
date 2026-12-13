const assert=require('node:assert/strict'),fs=require('fs');
const src=fs.readFileSync('tests/gifts.cjs','utf8');
const mock=Function(src.slice(src.indexOf('function mockDb'),src.indexOf('// Exercise'))+'return mockDb')();
function database(){
 const db=mock(),ref=db.ref;
 db.ref=(path='')=>{
   const r=ref(path);
   r.orderByChild=()=>({equalTo:()=>r});
   return r;
 };
 return db;
}
const {numberFor,resolveNumber}=require('../api/_lib/order-numbers');
const {lookup}=require('../api/_lib/order-lookup');
const {customerOrders}=require('../api/_lib/customer-orders');
const {redeem}=require('../api/_lib/gifts');
const {cartQuote}=require('../api/_lib/cart');
process.env.BAYNANA_EMAIL_SECRET=crypto.randomUUID();
const {sign,credentialProof}=require('../api/_lib/baynana-email-session');
const email='test@example.org',uid=sign('email:'+email),credential={salt:'demo',hash:'demo'};
credential.proof=credentialProof(uid,credential);
process.env.ZAMN_BANK_DETAILS='اختبار|'+'0'.repeat(21)+'|SA'+'0'.repeat(22);
require.cache[require.resolve('../api/_lib/baynana-email-database')]={exports:{purchaseDatabase:()=>null,emailDatabase:()=>{throw Error('no production')}}};
const bank=require('../api/_lib/bank-transfer');
process.env.RESEND_API_KEY='mock';process.env.SUPPORT_EMAIL_FROM='test@example.org';
let sent=0;
global.fetch=async(url,opts)=>{
 assert.equal(url,'https://api.resend.com/emails');
 assert.match(JSON.parse(opts.body).text,/مرجع الطلب: 1/);
 sent++;return Response.json({id:'mock'});
};
const respond=(code,data)=>({code,...data});
(async()=>{
 const ledger=database(),types=['B','T','M','S'];
 const ids=await Promise.all(Array.from({length:400},(_,i)=>numberFor(ledger,types[i%4],String(i%200),'test')));
 assert.equal(new Set(ids).size,200);
 for(let i=0;i<200;i++){
  assert.equal(ids[i],String(i+1));assert.equal(ids[i+200],ids[i]);
  assert.equal((await resolveNumber(ledger,ids[i])).id,String(i));
 }
 console.log('200 unique + 200 duplicate order references passed');
 const q=cartQuote(['horof-bell','photos-1','fawazeer']);
 const products=[...Object.keys(require('../api/_lib/zamn-stream-catalog.json')),q.slug];
 for(const discounted of [false,true])for(const product of products)for(const gift of [false,true])for(const decision of ['approved','rejected']){
  const db=database();
  db.ref('baynanaEmailAuth/'+uid).set({name:'Test User',email,credential,verifiedAt:1});
  const req={product,gift,action:'bank-info'};
  if(discounted){
    const coupons=require('../api/_lib/coupons');
    const item=(await import('../api/_lib/zamn-checkout.mjs')).checkoutProduct(product);
    await coupons.manage(db,{operation:'create',code:'SAVE',days:5,type:'fixed',value:100,globalLimit:1},()=>{});
    req.coupon={code:'SAVE',net:item.halalas-100};
    if(require('../api/_lib/cart').isOffer(product)){
      assert.equal((await bank.customer(db,uid,req,respond)).code,409);continue;
    }
    assert.equal((await bank.customer(db,uid,{...req,coupon:{code:'SAVE',net:101}},respond)).code,409);
  }
  const info=await bank.customer(db,uid,req,respond);
  assert.equal(info.code,200);
  if(discounted)assert.equal(info.bank.halalas,req.coupon.net);
  const body={...req,hold:info.bank.hold,action:'bank-submit',sender:'عميل تجريبي',token:info.bank.token,data:Buffer.from('%PDF-1.4 local test only').toString('base64')};
  const submit=patch=>bank.customer(db,uid,{...body,...patch},respond);
  assert.equal((await submit({token:'invalid'})).code,409);
  assert.equal((await submit({data:'invalid'})).code,422);
  assert.equal((await submit({sender:''})).code,422);
  const result=await submit({});
  assert.equal(result.code,201);assert.equal(result.ref,'1');
  assert.equal((await submit({})).ref,'1');
  const {id}=await resolveNumber(db,result.ref);
  const review=patch=>bank.review(db,{id,...patch},respond);
  assert.equal((await review({action:'bank-receipt'})).data,body.data);
  const history=async()=>(await customerOrders(db,uid))[0];
  assert.equal((await history()).status,'pending');
  if(require('../api/_lib/cart').isOffer(product)){
    assert.equal(await require('../api/_lib/cart').firstPurchase(db,uid),false);
  }
  assert.deepEqual(await customerOrders(db,'other'),[]);
  assert.equal((await lookup(db,'#١')).orders[0].ref,'1');
  assert.equal((await lookup(db,'#۱')).orders[0].halalas,info.bank.halalas);
  assert.deepEqual(await lookup(db,'9999'),{orders:[]});
  if(discounted)assert.equal(db.data.zamnCouponsV1.SAVE.used,0);
  assert.equal((await review({decision,reason:'اختبار'})).code,200);
  assert.equal((await review({decision})).code,409);
  if(discounted)assert.equal(db.data.zamnCouponsV1.SAVE.used,Number(decision==='approved'));
  const cart=require('../api/_lib/cart');
  assert.equal(await cart.firstPurchase(db,uid),!(decision==='approved'&&cart.isOffer(product)));
  const row=await history();
  assert.equal(row.ref,result.ref);
  assert.equal(db.data.zamnBankV1.files[id],null);
  const buyer=db.data.baynanaEmailPlayers?.[uid];
  if(decision==='rejected'){
   assert.equal(row.reason,'اختبار');assert(!row.giftCode&&!buyer?.games);
  }else if(gift){
   assert(!buyer.games);assert(row.giftCode);
   assert.equal(await redeem(db,'other',row.giftCode),'ok');
   assert.equal(await redeem(db,'third',row.giftCode),'gift_used');
   assert((await history()).giftUsed);assert(!(await history()).giftCode);
  }else assert.equal(Object.keys(buyer.games).length,row.games.length);
 }
 assert.equal(sent,(products.length*2-products.filter(require('../api/_lib/cart').isOffer).length)*4);
 console.log(sent,'bank submissions, receipt checks, mocked notifications, history, review and lookup passed');
})();
