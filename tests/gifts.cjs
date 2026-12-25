const fs=require('node:fs'),assert=require('node:assert/strict');
const {redeem,used}=require('../api/_lib/gifts');
const {CODES}=require('../api/_lib/activation-catalog');
const catalog=require('../api/_lib/zamn-stream-catalog.json');
const coupons=require('../api/_lib/coupons');
const fakeRequire=name=>name.endsWith('/cart')?require('../api/_lib/cart'):name.endsWith('/coupons')?coupons:name.endsWith('/gifts')?require('../api/_lib/gifts'):{afterPayment:async()=>{}};
function mockDb(){
  const data={};
  function ref(path=''){
    const parts=path.split('/').filter(Boolean);
    function get(){const v=structuredClone(parts.reduce((a,k)=>a?.[k],data)??null);return {val:()=>v,exists:()=>v!=null}}
    function set(v){const obj=parts.slice(0,-1).reduce((a,k)=>a[k]??={},data);obj[parts.at(-1)]=structuredClone(v)}
    return {get:async()=>get(),set,limitToFirst:()=>({get}),child:k=>ref(path+"/"+k),async transaction(fn){const next=fn(get().val());if(next!==undefined)set(next);return {committed:next!==undefined,snapshot:get()}},
      async update(patch){for(const [k,v] of Object.entries(patch))ref(path+"/"+k).set(v)}};
  }
  return {data,ref};
}
// Exercise the actual settlement functions without contacting gateways or Firebase.
function extract(file,start,end,vars,fn='settle'){
 const src=fs.readFileSync(file,'utf8'),i=src.indexOf(start),j=end?src.indexOf(end,i):src.length;
 assert(i>=0&&j>i);
 return Function(...Object.keys(vars),src.slice(i,j)+'\nreturn '+fn)(...Object.values(vars));
}
(async()=>{
 const {checkoutProduct}=await import('../api/_lib/zamn-checkout.mjs');
 const {uuid,priceInHalalas}=await import('../api/_lib/zamn-stream-client.mjs');
 const common={require:fakeRequire,uuid,priceInHalalas,CODES};
 const stream=extract('api/zamn-stream.mjs','function verifiedInvoiceAmount','async function settleShared',{...common,productGames:s=>checkoutProduct(s).games});
 const bank=extract('api/_lib/bank-transfer.js','async function review','module.exports=',{...common,validId:()=>true,base:'zamnBankV1/'},'review');
 let count=0;
 const {cartQuote,cartProduct}=require('../api/_lib/cart');
 const all=Object.keys(CODES);
 for(const bad of [[],['zoom','zoom'],['bundle-new'],['new-games-offer'],['unknown']])assert.equal(cartQuote(bad),null);
 for(let mask=1;mask<2**all.length;mask++){
   const selection=all.filter((s,i)=>mask & (1<<i));
   const quote=cartQuote(selection);
   for(const list of [selection,[...selection].reverse()]){
     const first=cartQuote(list);
     const full=cartQuote(list,false);
     const total=list.reduce((sum,g)=>sum+catalog[g].halalas,0);
     const discount=list.length>=3?Math.min(...list.slice(0,3).map(g=>catalog[g].halalas)):0;
     assert.equal(first.halalas,total-discount);
     assert.equal(first.free.length,discount?1:0);
     assert(first.free.every(id=>list.slice(0,3).includes(id)));
     assert.equal(full.halalas,total);
     assert.deepEqual(full.free,[]);
     for(const q of [first,full]){
       const decoded=checkoutProduct(q.slug);
       assert.equal(decoded.halalas,q.halalas);
       assert.deepEqual(decoded.games,list);
     }
   }
   assert.deepEqual(checkoutProduct(quote.slug).games,selection);
   if(selection.length>1)assert.equal(cartProduct(quote.slug.replace(/-\d+$/,'-1')),null);
 }
 console.log('4095 selections passed');
 require.cache[require.resolve("../api/_lib/baynana-email-database")]={exports:{purchaseDatabase:()=>null}};
 const cart=require('../api/_lib/cart');
 const {checkoutUrl}=await import('../api/_lib/zamn-stream-client.mjs');
 const client=fs.readFileSync('checkout/payment-start.js','utf8').replace(/^import .*$/m,'const rememberPurchase=()=>false;');
 const {startPayment}=await import('data:text/javascript;base64,'+Buffer.from(client).toString('base64'));
 const origin='https://example.org',file='api/zamn-stream.mjs';
 const oldFetch=global.fetch;
 for(const size of [1,3,4,6,12,-6])for(const gift of [false,true]){
   const n=Math.abs(size),db=mockDb(),q=cartQuote(all.slice(0,n),size>0),consumer=crypto.randomUUID();
   if(size<0) await cart.redeemOffer(db,"buyer","new-games-offer","tabby:prior");
   let invoice, target, calls=0;
   const generated=new Map();
   const deps={cart,catalog,uuid,checkoutUrl,priceInHalalas,allowed:async()=>true,
     checkoutCustomer:async()=>consumer,reply:(body,status=200)=>Response.json(body,{status}),
     stream:async(_,path,body)=>{
       if(path==='/products'){const id=crypto.randomUUID();generated.set(id,priceInHalalas(body.prices[0].amount));return {id}}
       calls++;
       assert.equal(path,'/payment_links');
       assert.equal(body.max_number_of_payments,1);
       const cents=body.items.reduce((sum,i)=>sum+generated.get(i.product_id)*i.quantity,0);
       assert.equal(cents,q.halalas);
       const amount=(cents/100).toFixed(2),id=crypto.randomUUID();
       target='https://streampay.sa/s/'+id;
       invoice={id:crypto.randomUUID(),payment_link_id:id,organization_consumer_id:consumer,currency:'SAR',total_amount:amount,paid_amount:amount,items:body.items,status:'COMPLETED'};
       return {id,url:target,amount,currency:'SAR',status:'ACTIVE',organization_consumer_id:consumer};
     }};
   const create=extract(file,'const pendingProducts = new Map()','function verifiedInvoiceAmount',deps,'createLink');
   const open=extract(file,'async function openCheckout','async function allowed',{...deps,process:{env:{}},require:()=>({emailDatabase:()=>db}),readSession:()=>({id:'buyer'}),isCurrentSession:async()=>true,checkoutRedirect:x=>x},'openCheckout');
   const storage=new Map();
   global.sessionStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)};
   global.fetch=async(_,opts)=>{
     const b=JSON.parse(opts.body);
     return create(db,{origin},'buyer',b.product,b.orderId,b.gift);
   };
   const url=new URL(await startPayment(q.slug,gift),origin);
   assert.equal(await startPayment(q.slug,gift),url.pathname+url.search);
   assert.equal(calls,1);
   assert.equal(await open(new Request(url),url,{origin}),target);
   const id=url.searchParams.get('open'),order=db.data.zamnStreamOrdersV1[id];
   assert.equal(await stream(db,id,order,{...invoice,paid_amount:'0.01'}),false);
   assert(!db.data.baynanaEmailPlayers?.buyer?.games && !db.data.zamnGiftIssuesV1);
   assert(await stream(db,id,order,invoice));
   assert(await stream(db,id,order,invoice));
   const users=db.data.baynanaEmailPlayers;
   if(gift){
     assert(!users.buyer.games);
     const code=users.buyer.zamnStreamPurchases[invoice.id].giftCode;
     assert.equal(await redeem(db,'recipient',code),'ok');
     assert.equal(await redeem(db,'other',code),'gift_used');
   }
   assert.deepEqual(users[gift?'recipient':'buyer'].games,Object.fromEntries(q.games.map(g=>[CODES[g],true])));
   console.log(size,gift?'gift':'personal',q.originalHalalas,invoice.paid_amount,'passed');
 }
 global.fetch=oldFetch;
 delete global.sessionStorage;
 const carts=all.slice(1).map((s,i)=>cartQuote(all.slice(0,i+2)).slug);
 for(const discounted of [false,true])for(const slug of [...Object.keys(catalog),...carts])for(const source of ['Stream','Tabby','Tamara','Bank'])for(const gift of [true,false]){
  const db=mockDb(),item=checkoutProduct(slug),id=crypto.randomUUID(),remote=crypto.randomUUID();
  let coupon=null;
  if(discounted){
    await coupons.manage(db,{operation:'create',code:'SAVE',days:2,type:'fixed',value:100,perUser:1},()=>{});
    coupon=coupons.request({gift,coupon:{code:'SAVE',net:item.halalas-100}},item);
    if(cart.isOffer(slug)){assert.equal(coupon,false);continue}
    const key=({Stream:'S_',Tamara:'M_',Tabby:'T_',Bank:'B_'})[source]+id;
    assert(await coupons.change(db,'buyer',coupon,key,'hold'));
    if(source==='Bank')assert(await coupons.change(db,'buyer',coupon,key,'receipt',id));
    item.halalas=coupon.net;
  }
  const amount=(item.halalas/100).toFixed(2);
  const order={...item,firstOffer:source==="Bank"&&cart.isOffer(slug),coupon,hold:'B_'+id,product:slug,state:'ready',gift,account:'buyer',uid:'buyer',remote,paymentId:remote,linkId:id,createdAt:1};
  if(source==='Stream'){
    const invoice={id,payment_link_id:id,currency:'SAR',total_amount:amount,paid_amount:amount,items:[{quantity:1}],status:'COMPLETED'};
    if(item.paid){
      order.productId=item.paid.map(s=>catalog[s].streamProductId);
      invoice.items=order.productId.map(product_id=>({quantity:1,product_id})).reverse();
      assert.equal(await stream(db,id,order,{...invoice,items:[]}),false);
      assert.equal(await stream(db,id,order,{...invoice,items:[{quantity:1,product_id:'wrong'},...invoice.items.slice(1)]}),false);
      assert.equal(await stream(db,id,order,{...invoice,total_amount:'0.01',paid_amount:'0.01'}),false);
    }
    assert.equal(await stream(db,id,order,{...invoice,status:'PENDING'}),false);
    if(discounted)assert.equal(db.data.zamnCouponsV1.SAVE.used,0);else assert.deepEqual(db.data,{});
    await Promise.all([stream(db,id,order,invoice),stream(db,id,order,invoice)]);
  }else if(source==='Tabby'){
    const settle=extract('api/zamn-tabby.mjs','function verified(', 'async function webhook',{...common,orderProduct:()=>item,tabby:async()=>({id:remote,order:{reference_id:id},amount,currency:'SAR',is_test:false,status:'CLOSED',captures:[{amount}]})});
    await settle(db,{test:false,orders:'tabby'},id,order);
  }else if(source==='Tamara'){
    const settle=extract('api/_lib/zamn-tamara.mjs','async function settle(', '  return async request =>',{...common,live:true,orders:'tamara',api:async()=>({order_id:remote,order_reference_id:id,total_amount:{currency:'SAR',amount},status:'fully_captured'})});
    await settle(db,id,order);
  }else{
    db.ref('zamnBankV1/orders/'+id).set({...order,status:'pending'});
    await bank(db,{id,decision:'approved'},s=>assert.equal(s,200));
  }
  if(discounted)assert.equal(db.data.zamnCouponsV1.SAVE.used,1);
  assert.equal(await cart.firstPurchase(db,'buyer'),!cart.isOffer(slug));
  const buyer=db.data.baynanaEmailPlayers.buyer;
  const code=(source==='Bank'?db.data.zamnBankV1.orders:buyer['zamn'+source+'Purchases'])[id].giftCode;
  const expected=Object.fromEntries(item.games.map(g=>[CODES[g],true]));
  if(gift){
    assert(!buyer.games);assert.equal(Object.keys(db.data.zamnGiftIssuesV1).length,1);
    assert.equal(await used(db,code),false);
    const r=await Promise.all(['a','b','a'].map(uid=>redeem(db,uid,code.toLowerCase())));
    assert.deepEqual(r.sort(),['gift_used','gift_used','ok']);
    assert.equal(await used(db,code),true);
    assert.deepEqual(db.data.baynanaEmailPlayers.a.games,expected);
    assert(!db.data.baynanaEmailPlayers.b);
    delete db.data.baynanaEmailPlayers.a.games;
    assert.equal(await redeem(db,'a',code),'gift_used');
    assert(!db.data.baynanaEmailPlayers.a.games);
  }else{assert(!code);assert(!db.data.zamnGiftIssuesV1);assert.deepEqual(buyer.games,expected)}
  count++;
 }
 console.log(count,'product/payment/mode cases passed');
})().catch(e=>{console.error(e);process.exitCode=1});
