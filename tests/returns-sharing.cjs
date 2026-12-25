const fs=require('fs'),assert=require('node:assert/strict');
const src=fs.readFileSync('tests/gifts.cjs','utf8');
const mock=Function(src.slice(src.indexOf('function mockDb'),src.indexOf('// Exercise'))+'return mockDb')();
const {CODES}=require('../api/_lib/activation-catalog');
const cart=require('../api/_lib/cart');
const read=f=>fs.readFileSync(f,'utf8');
(async()=>{
 const {uuid,priceInHalalas}=await import('../api/_lib/zamn-stream-client.mjs');
 const item=cart.cartQuote(['horof-bell','photos-1','fawazeer']);
 const common={CODES,uuid,priceInHalalas,require:name=>require('../api/_lib/'+name.split('/').pop())};
 let count=0;
 for(const provider of ['tabby','tamara'])for(const gift of [false,true])for(const test of ['wrong','currency','ref','expired','cancel','pending','capture','retry']){
  const id=crypto.randomUUID(),remote=crypto.randomUUID(),db=mock();
  const order={...item,account:'buyer',product:item.slug,state:'ready',createdAt:1,remote,paymentId:remote,gift};
  db.data[provider]={[id]:{...order}};
  // Real create endpoints reserve the offer before redirecting to the provider.
  assert(await cart.reserveOffer(db,'buyer',item.slug,provider+':'+id));
  const tamara=provider==='tamara';
  const file=read(tamara?'api/_lib/zamn-tamara.mjs':'api/zamn-tabby.mjs');
  const ref=test==='ref'?'other':id,amount=test==='wrong'?'0.01':'27.98',currency=test==='currency'?'USD':'SAR';
  let status=test==='expired'?'expired':test==='cancel'?(tamara?'declined':'REJECTED'):test==='pending'?'pending':tamara?'approved':'AUTHORIZED';
  const vars={...common,live:true,orders:'tamara',orderProduct:()=>item,amount:i=>(i.halalas/100).toFixed(2),money:n=>({amount:n/100,currency:'SAR'}),
    api:async(path,body)=>{
      if(path.endsWith('/authorise'))status='authorised';
      if(path==='/payments/capture'){assert.equal(body.total_amount.amount,27.98);status='fully_captured';if(test==='retry')throw {status:409}}
      return {order_id:remote,order_reference_id:ref,total_amount:{currency,amount},status};
    },
    tabby:async(_,path,body)=>{
      if(path.endsWith('/captures')){assert.equal(body.amount,'27.98');status='CLOSED';if(test==='retry')throw {status:409}}
      return {id:remote,order:{reference_id:ref},is_test:false,currency,amount,status,captures:status==='CLOSED'?[{amount}]:[]};
    }};
  const settle=Function(...Object.keys(vars),file.slice(file.indexOf(tamara?'async function settle(':'function verified('),file.indexOf(tamara?'  return async request =>':'async function webhook'))+'return settle')(...Object.values(vars));
  const run=()=>tamara?settle(db,id,order):settle(db,{test:false,orders:'tabby'},id,order);
  if(['wrong','currency','ref'].includes(test))await assert.rejects(run,/mismatch/);
  else{
    const result=await run(),state=tamara?result.state:result;
    assert.equal(state,test==='pending'?'pending':['capture','retry'].includes(test)?'paid':'failed');
  }
  if(['capture','retry'].includes(test)){
   const buyer=db.data.baynanaEmailPlayers.buyer;
   if(gift){assert(!buyer.games);assert(db.data.zamnGiftIssuesV1)}
   else assert.equal(Object.keys(buyer.games).length,3);
  }else assert(!db.data.baynanaEmailPlayers&&!db.data.zamnGiftIssuesV1);
  count++;
 }
 console.log(count,'gateway return scenarios passed');
 const source=read('orders/orders.js');
 for(const mobile of [false,true]){
   const nodes=[];
   const make=tag=>{const n={tag,append(){},replaceChildren(){},setAttribute(){}};nodes.push(n);return n};
   let copied;
   const navigator={clipboard:{writeText:t=>copied=t},userAgent:mobile?'iPhone':'desktop'};
   const render=Function('document','navigator','location','window','list','message',source.slice(source.indexOf('  const games ='),source.indexOf('  async function load()'))+'return data=>{orders=data;render()}')({createElement:make},navigator,{origin:'https://example.org'},{},make('div'),{});
   render([{gift:true,giftCode:'TEST-ONLY',title:'حروف',games:['horof-bell'],status:'completed',ref:'125',method:'stream'}]);
   await nodes.find(n=>n.tag==='button').onclick();
   const [share,support]=nodes.filter(n=>n.tag==='a').map(n=>new URL(n.href));
   assert.equal(share.hostname,mobile?'api.whatsapp.com':'web.whatsapp.com');
   assert.equal(share.searchParams.get('text'),copied);assert(copied.includes('🎁')&&copied.includes('#games')&&copied.includes('TEST-ONLY'));
   assert.equal(support.searchParams.get('text'),'أحتاج مساعدة بخصوص الطلب رقم 125');
 }
 console.log('mobile and desktop gift messages and support passed');
})();
