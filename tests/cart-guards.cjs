const assert=require('node:assert/strict');
const fs=require('node:fs');
const {CODES}=require('../api/_lib/activation-catalog');
const cart=require('../api/_lib/cart');
const dbPath=require.resolve('../api/_lib/baynana-email-database');
require.cache[dbPath]={exports:{purchaseDatabase:()=>null}};
const direct={[CODES['photos-1']]:true};
const orders={
 a:{status:'pending',uid:'me',games:['zoom']},
 b:{status:'approved',uid:'me',games:['million']},
 c:{status:'pending',uid:'other',games:['top-ten']},
 d:{status:'pending',uid:'me',gift:true,games:['guess-link']}
};
let prior;
const db={ref(path){
 const val=path==='zamnBankV1/orders'?orders:path==='baynanaEmailPlayers/me/games'?direct:null;
 return {limitToFirst(){return this},orderByChild(){return this},equalTo(){return this},async get(){return {val:()=>val,exists:()=>Boolean(prior && path.endsWith('zamn'+prior+'Purchases'))}}};
}};
(async()=>{
 const q=cart.cartQuote(['photos-1','zoom','million']);
 assert.equal(await cart.alreadyOwned(db,'me',q.slug,q.games,false),true);
 assert.equal(await cart.alreadyOwned(db,'me',q.slug,q.games,true),false);
 assert.equal(await cart.alreadyOwned(db,'me','photos-1',['photos-1'],false),true);
 assert.equal(await cart.alreadyOwned(db,'me','zoom',['zoom'],false),false);
 assert.deepEqual(await cart.cartStatus(db,'me'),{firstPurchase:true,owned:['photos-1'],pending:['zoom'],pendingGifts:['guess-link']});
 const reads=[];
 const storefrontDb={ref(path){reads.push(path);return db.ref(path)}};
 assert.deepEqual(await cart.cartStatus(storefrontDb,'me',{storefront:true}),{firstPurchase:true,storeAvailable:false,owned:['photos-1']});
 assert(!reads.includes('zamnBankV1/orders'));
 assert(reads.includes('zamnFirstCheckoutV1/me/usedAt'));
 direct[CODES['photos-1']]={revoked:true,orders:[]};
 assert.equal(await cart.alreadyOwned(db,'me',q.slug,q.games,false),false);
 for(prior of ['Tabby','Stream','Tamara','Bank']){
   assert.equal(await cart.firstPurchase(db,'me'),true);
   assert.equal(await cart.priceChanged(db,'me',q.slug),false);
   assert.equal(await cart.priceChanged(db,'me',cart.cartQuote(q.games,false).slug),true);
   assert.equal(await cart.priceChanged(db,'me','new-games-offer'),false);
 }
 prior=null;
 assert.equal(await cart.firstPurchase(db,'me',{hasStoreOrders:true}),true);
 assert.equal(await cart.priceChanged(db,'me',q.slug),false);
 let reservation=null;
 const lockDB={ref:()=>({get:async()=>({exists:()=>!!reservation?.usedAt}),transaction:async fn=>{
   const next=fn(reservation);
   if(next!==undefined)reservation=next;
   return {committed:next!==undefined};
 }})};
 const reserve=id=>cart.reserveOffer(lockDB,'me',q.slug,id);
 assert.deepEqual(await Promise.all([reserve('tabby:1'),reserve('tamara:2'),reserve('bank:3')]),[true,false,false]);
 assert(await reserve('tabby:1'));
 await cart.releaseOffer(lockDB,'me','bank:3');
 assert(!await reserve('stream:4'));
 await cart.releaseOffer(lockDB,'me','tabby:1');
 assert(await reserve('stream:4'));
 assert(await cart.firstPurchase(lockDB,'me'));
 await cart.redeemOffer(lockDB,'me',q.slug,'stream:4');
 await cart.redeemOffer(lockDB,'me',q.slug,'stream:4');
 await cart.releaseOffer(lockDB,'me','stream:4');
 assert(!await cart.firstPurchase(lockDB,'me'));
 assert(!await reserve('tabby:5'));
 assert(await cart.priceChanged(lockDB,'me',q.slug));
 assert(!await cart.priceChanged(lockDB,'me',cart.cartQuote(q.games,false).slug));
 const src=fs.readFileSync('checkout/order-review.js','utf8');
 const gift={checked:false};
 const note={setAttribute(){},replaceChildren(){this.parts=[]},append(...args){this.parts.push(...args)},scrollIntoView(){}};
 const choices={querySelector:()=>gift,parentElement:{querySelector:()=>null},after(){}};
 const data={firstPurchase:true,owned:['photos-1'],pending:['zoom'],pendingGifts:['guess-link']};
 const check=Function('window','document','fetch',src.slice(src.indexOf('const namesFor='),src.indexOf('export function configurePaymentChoices')).replace('export function','function')+'return checkPurchases')(
   {},{createElement:tag=>tag==='div'?note:{}},async()=>Response.json(data));
 const allowed=check(choices,q.slug);
 assert.equal(await allowed(),false);
 assert.match(note.parts.join(''),/zoom/);
 gift.checked=true;
 assert.equal(await allowed(),true);
 assert.match(note.parts.join(''),/guess-link/);
 assert.doesNotMatch(note.parts.join(''),/photos-1/);
 const payment=fs.readFileSync('checkout/payment-start.js','utf8');
 let saved=JSON.stringify({slug:q.slug});
 const storage={getItem:()=>saved,removeItem:()=>saved=null};
 const finish=Function('window','rememberPurchase',payment.slice(payment.indexOf('export function purchaseDestination'),payment.indexOf('export function openStreamCheckout')).replaceAll('export function','function')+'return purchaseSuccessDestination')({localStorage:storage},()=>false);
 finish({state:'pending',product:q.slug});assert(saved);
 finish({state:'paid',product:'other'});assert(saved);
 finish({state:'paid',product:q.slug});assert.equal(saved,null);
 console.log('Cart ownership, removal, pending transfers, gifts and storage checks passed');
})()

// Repeated clicks on a confirmed cart must never queue a second navigation.
{
 const source=fs.readFileSync('checkout/cart.js','utf8');
 const start=source.indexOf('  pay.onclick=()=>{');
 const end=source.indexOf("  el('.cart-top button').onclick",start);
 assert(start>0 && end>start);
 for(const state of ['ready','guest','waiting','closed','empty']){
   const routes=[];
   const pay={disabled:false,classList:{add(){}},querySelector:()=>({})};
   const setup=Function('pay','dialog','selected','quote','save','location','cartAccount',
     'let queuedPayment=false;'+source.slice(start,end)+'return ()=>queuedPayment');
   const queued=setup(pay,{open:state!=='closed'},new Set(state==='empty'?[]:['zoom']),
     state==='waiting'?null:{slug:'zoom'},()=>{},{assign:url=>routes.push(url)},state!=='guest');
   for(let i=0;i<12;i++)pay.onclick();
   assert.equal(queued(),state==='waiting');
   assert.equal(routes.length,['ready','guest'].includes(state)?1:0);
   if(state==='ready')assert.equal(routes[0],'/checkout/?product=zoom&cart=1');
   if(state==='guest')assert.match(routes[0],/^\/baynana\/account\//);
 }
}
