const assert=require('node:assert/strict');
const cart=require('../api/_lib/cart');
const {refresh,ended}=require('../api/_lib/offer-retry');
(async()=>{
 const slug='new-games-offer',id=crypto.randomUUID(),remote=crypto.randomUUID();
 const base={slug,attempt:'tabby:'+id,until:Date.now()+120000};
 let active=base,order={account:'me',product:slug,state:'ready',halalas:2598,paymentId:remote};
 const db={ref:path=>({get:async()=>({val:()=>order}),transaction:async fn=>{
   assert.equal(path,'zamnFirstCheckoutV1/me');
   const next=fn(active);
   if(next!==undefined)active=next;
   return {committed:next!==undefined,snapshot:{val:()=>active}};
 }})};
 const env={VERCEL_ENV:'production',TABBY_SECRET_KEY:'mock',TAMARA_API_TOKEN:'mock'};
 let payment={id:remote,order:{reference_id:id},amount:'25.98',currency:'SAR',is_test:false};
 const check=(db,uid,h)=>ended(db,uid,h,env,async(url,options)=>{
   assert.equal(options.method,'GET');
   return {ok:true,json:async()=>payment};
 });
 for(const status of ['AUTHORIZED','CLOSED','CREATED','unknown']){
   payment.status=status;assert.equal(await refresh(db,'me',slug,base,check),false);
 }
 payment.status='REJECTED';
 assert(!await refresh(db,'other',slug,base,check));
 assert(!await refresh(db,'me','other',base,check));
 assert(!await refresh(db,'me',slug,base,()=>Promise.reject(Error())));
 payment.amount='1';assert(!await check(db,'me',base));payment.amount='25.98';
 active={...base,usedAt:Date.now()};assert(!await refresh(db,'me',slug,base,check));
 active=base;
 assert(await refresh(db,'me',slug,base,check));
 active={...base,attempt:'tamara:'+id};order.remote=remote;
 payment={order_id:remote,order_reference_id:id,total_amount:{currency:'SAR',amount:25.98},status:'approved'};
 assert(!await check(db,'me',active));payment.status='cancelled';
 assert(await refresh(db,'me',slug,active,check));
 active={...base,attempt:'stream:'+id};order={account:'me',slug,state:'ready',linkId:remote};
 const info={};assert(!await cart.reserveOffer(db,'me',slug,'tamara:'+id,info));
 assert.equal(info.method,'stream');assert(!('minutes' in info));
 order={account:'me',slug,state:'failed'};
 const results=await Promise.all(['tabby:2','tamara:3'].map(a=>cart.reserveOffer(db,'me',slug,a)));
 assert.equal(results.filter(Boolean).length,1);
 const {beginCapture}=require('../api/_lib/offer-retry');
 active=base;
 assert(!await beginCapture(db,'me',slug,'tamara:'+id));
 const concurrent=await Promise.all(Array.from({length:20},()=>beginCapture(db,'me',slug,base.attempt)));
 assert.equal(concurrent.filter(Boolean).length,1);
 assert(!await refresh(db,'me',slug,base,async()=>true,'tamara:'+id));
 assert(!active.usedAt);
 await cart.redeemOffer(db,'me',slug,base.attempt);
 assert(active.usedAt);
 assert(!await beginCapture(db,'me',slug,base.attempt));
 assert(!await cart.reserveOffer(db,'me',slug,'stream:'+id));
 active=base;
 const switches=await Promise.all(['stream','tamara'].map(m=>refresh(db,'me',slug,base,async()=>true,m+':'+id)));
 assert.equal(switches.filter(Boolean).length,1);
 assert(!active.usedAt);
 assert(!await beginCapture(db,'me',slug,base.attempt));
 assert(await cart.reserveOffer(db,'me',slug,active.attempt));
 console.log('offer retry tests passed');
})().catch(e=>{console.error(e);process.exitCode=1});
