const fs=require('node:fs'),assert=require('node:assert/strict');
const coupons=require('../api/_lib/coupons'),cart=require('../api/_lib/cart'),catalog=require('../api/_lib/zamn-stream-catalog.json');
const read=f=>fs.readFileSync(f,'utf8');
const src=read('tests/gifts.cjs');
const mockDb=Function(src.slice(src.indexOf('function mockDb'),src.indexOf('// Exercise'))+'return mockDb')();
function extract(file,a,b,deps,fn){
  const text=read(file),i=text.indexOf(a),j=text.indexOf(b,i);
  assert(i>=0&&j>i);
  return Function(...Object.keys(deps),text.slice(i,j)+';return '+fn)(...Object.values(deps));
}
async function setup(code='SAVE'){
  const db=mockDb();
  await coupons.manage(db,{operation:'create',code,days:3,type:'percent',value:50,cap:100,minimum:1100,globalLimit:1,perUser:1},()=>{});
  return db;
}
(async()=>{
  const {checkoutProduct}=await import('../api/_lib/zamn-checkout.mjs');
  const {uuid,priceInHalalas}=await import('../api/_lib/zamn-stream-client.mjs');
  const item=checkoutProduct('horof-bell'),db=await setup(),uid='buyer';
  {
    const cold=await setup();
    const testItem=checkoutProduct('aljawab-almajhool');
    await coupons.manage(cold,{operation:'create',code:'ZAMN',days:3,type:'fixed',value:1199,minimum:0,globalLimit:1,perUser:1},()=>{});
    const preview=await coupons.preview(cold,uid,testItem,'ZAMN');
    assert.equal(preview.net,100);
    const payload=coupons.request({coupon:{...preview,product:testItem.slug}},testItem);
    const uncached={ref(path){
      const ref=cold.ref(path);
      return {...ref,transaction(fn){
        if(fn(null)===undefined)return {committed:false};
        return ref.transaction(fn);
      }};
    }};
    assert.equal(await coupons.change(uncached,uid,payload,'S_first','hold'),true);
    assert.equal(await coupons.change(uncached,uid,payload,'S_second','hold'),false);
    assert.equal(await coupons.change(uncached,uid,{...payload,code:'GONE'},'S_missing','hold'),false);
  }
  const value=await coupons.preview(db,uid,item,'save');
  assert.deepEqual(value,{code:'SAVE',net:1399});
  const p=coupons.request({coupon:value},item);
  for(const bad of [{coupon:[value,value]},{coupons:[value]},{coupon:value,coupons:[value]},{coupon:{...value,code:'SAVE,SAVE'}},{coupon:{...value,extra:value}}])
    assert.strictEqual(coupons.request(bad,item),false);
  for(const slug of ['new-games-offer',cart.cartQuote(['horof-bell','photos-1','zoom']).slug]){
    const offer=checkoutProduct(slug);
    assert.equal(coupons.request({coupon:value},offer),false);
    assert.equal((await coupons.preview(db,uid,offer,'save')).error,'coupon_conflict');
  }
  assert(!await coupons.change(db,uid,{...p,net:101},'S_x','hold'));
  const results=await Promise.all(['S','M','T','B'].map(k=>coupons.change(db,uid,p,k,'hold')));
  assert.equal(results.filter(Boolean).length,1);
  assert(!await coupons.change(db,'other',p,'X','hold'));
  assert.equal(db.data.zamnCouponsV1.SAVE.used,0);
  assert(!JSON.stringify(await coupons.list(db)).includes(uid));
  await coupons.change(db,uid,p,'S','release');
  assert(await coupons.change(db,uid,p,'T','hold'));
  await coupons.manage(db,{code:'SAVE',operation:'toggle',active:false},()=>{});
  assert(!await coupons.change(db,uid,p,'M','hold'));
  await Promise.all([1,2].map(()=>coupons.settle(db,{account:uid,halalas:p.net,coupon:p},'T')));
  assert.equal(db.data.zamnCouponsV1.SAVE.used,1);
  const origin='https://zamn.games',customer={buyer:{name:'Test User'},buyer_history:{}};
  const deps={cart,catalog,uuid,priceInHalalas,checkoutProduct,require:k=>k.endsWith('/coupons')?coupons:{...cart,alreadyOwned:async()=>false},
    reply:(data,status=200)=>({data,status}),allowed:async()=>true,checkoutUrl:()=>true,checkoutCustomer:async()=>remote};
  const remote=crypto.randomUUID();
  for(const [stored,entered] of [['SAVE','save'],['زامن20','زَامِـن٢٠']])
  for(const slug of ['horof-bell','bundle-complete',cart.cartQuote(['horof-bell','photos-1']).slug])for(const gift of [false,true]){
    const item=checkoutProduct(slug),quote=await coupons.preview(await setup(stored),uid,item,entered);
    const c=coupons.request({gift,coupon:quote},item);
    const expected=((item.halalas-100)/100).toFixed(2);
    let price;
    const stream=extract('api/zamn-stream.mjs','const pendingProducts = new Map()','function verifiedInvoiceAmount',{...deps,stream:async(_,path,body)=>{
      if(path==='/products'){price=body.prices[0].amount;return {id:remote}}
      assert.equal(path,'/payment_links');assert.equal(body.items[0].product_id,remote);
      return {id:remote,status:'ACTIVE',currency:'SAR',organization_consumer_id:remote,amount:price,url:'mock'};
    }},'createLink');
    const id=crypto.randomUUID(),database=await setup(stored);
    assert.equal((await stream(database,{origin},uid,slug,id,gift,c)).status,200);
    assert.equal(price,expected);
    assert.equal((await stream(database,{origin},uid,slug,id,gift,null)).status,409);
    const tabby=extract('api/zamn-tabby.mjs','function orderProduct','function verified(',{require:deps.require,uuid,checkoutProduct,fetch:async(_,options)=>{
      price=JSON.parse(options.body).payment.amount;
      return Response.json({status:'created',payment:{id:remote,is_test:false},configuration:{available_products:{installments:[{web_url:'https://checkout.tabby.ai/demo'}]}}});
    }},'createCheckout');
    price=null;
    assert.equal((await tabby(await setup(stored),{orders:'orders',limits:'limits',test:false},uid,id,origin,customer,{...item,halalas:c.net},gift,c)).status,200);
    assert.equal(price,expected);
    const tamara=extract('api/_lib/zamn-tamara.mjs','export function makeHandler'.slice(7),'export default',{...deps,
      liveCustomer:async()=>customer,readSession:()=>({id:uid}),isCurrentSession:async()=>true,riskAssessment:async()=>({}),money:h=>({amount:h/100,currency:'SAR'})},'makeHandler');
    price=null;
    const tdb=await setup(stored);
    const handler=tamara({env:{TAMARA_MODE:'live',TAMARA_API_TOKEN:'mock',TAMARA_NOTIFICATION_TOKEN:'mock'},getDb:()=>tdb,send:async(_,options)=>{
      price=JSON.parse(options.body).total_amount.amount;
      return Response.json({checkout_url:'https://checkout.tamara.co/demo',order_id:remote,checkout_id:id});
    }});
    const res=await handler(new Request(origin+'/api/zamn-tabby',{method:'POST',headers:{origin},body:JSON.stringify({action:'create',product:slug,gift,orderId:id,coupon:quote})}));
    assert.equal(res.status,200);assert.equal(price,Number(expected));
  }
  console.log('Coupon conflicts, concurrency, retries and 36 mocked online checkouts passed');
})();
