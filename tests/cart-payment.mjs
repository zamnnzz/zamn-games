import fs from 'node:fs';
import assert from 'node:assert/strict';
import cart from '../api/_lib/cart.js';
import catalog from '../api/_lib/zamn-stream-catalog.json' with {type:'json'};
import {checkoutProduct} from '../api/_lib/zamn-checkout.mjs';
import {uuid,priceInHalalas} from '../api/_lib/zamn-stream-client.mjs';
const read=file=>fs.readFileSync('api/'+file,'utf8');
function section(src,a,b){
  const i=src.indexOf(a),j=src.indexOf(b,i);
  assert(i>=0&&j>i);
  return src.slice(i,j);
}
const scope=(params,src)=>Function(...Object.keys(params),src)(...Object.values(params));
const tabby=read('zamn-tabby.mjs'),tamara=read('_lib/zamn-tamara.mjs');
const origin='https://example.org',id=crypto.randomUUID(),customer={buyer:{name:'Test User'},buyer_history:{}};
const makeTabby=scope({},tabby.match(/const amount = .*/)[0]+section(tabby,'function checkoutBody','function testCustomer')+'return checkoutBody');
const makeTamara=scope({coupon:null,origin,id,customer,body:{},riskAssessment:async()=>({}),request:new Request(origin),api:async(path,payload)=>payload,db:{},session:{},phone:''},
  tamara.match(/const money = .*/)[0]+'return async item=>{'+section(tamara,'const back = origin','const target = new URL')+'return result}');
const bank=scope({checkoutProduct,liveCustomer:async()=>customer,details:()=>({iban:'demo'}),sign:()=>''},
  'return async function(db,uid,body,respond){'+section(read('_lib/bank-transfer.js'),'  const item = checkoutProduct(body.product);','  if (token !==')+'}');
const generated=new Map();
const makeLink=scope({cart,catalog,uuid,priceInHalalas,checkoutCustomer:async()=>id,allowed:async()=>true,checkoutUrl:()=>true,reply:(body,status=200)=>({body,status}),
  stream:async(config,path,body)=>{
    if(path==='/products'){const id=crypto.randomUUID();generated.set(id,priceInHalalas(body.prices[0].amount));return {id}}
    assert.equal(path,'/payment_links');
    const amount=body.items.reduce((n,i)=>n+generated.get(i.product_id)*i.quantity,0);
    return {id,status:'ACTIVE',currency:'SAR',organization_consumer_id:id,amount:(amount/100).toFixed(2)};
  }},section(read('zamn-stream.mjs'),'const pendingProducts = new Map()','function verifiedInvoiceAmount')+'return createLink');
const all=Object.keys(catalog).slice(0,12);
let scenarios=0;
const amounts=new Set();
for(const eligible of [true,false])for(let mask=1;mask<(1<<all.length);mask++){
  const selection=all.filter((_,i)=>mask&(1<<i)),n=selection.length;
  const expected=selection.reduce((acc,g)=>acc+catalog[g].halalas,0)-
    (eligible&&n>=3?Math.min(...selection.slice(0,3).map(g=>catalog[g].halalas)):0);
  const item=checkoutProduct(cart.cartQuote(selection,eligible).slug);
  assert.equal(item.halalas,expected);
  scenarios++;amounts.add(expected);
  if(n===1)continue;
  const payment=makeTabby(origin,id,'test',customer,item).payment;
  assert.equal(priceInHalalas(payment.amount),expected);
  assert.equal(priceInHalalas(payment.order.items[0].unit_price),expected);
  const tm=await makeTamara(item);
  assert.equal(priceInHalalas(tm.total_amount.amount),expected);
  assert.equal(priceInHalalas(tm.items[0].total_amount.amount),expected);
  const info=await bank({},id,{action:'bank-info',product:item.slug,halalas:1},(_,x)=>x);
  assert.equal(info.bank.halalas,expected);
  const order={};
  const ref={get:async()=>({val:()=>null}),child:()=>ref,transaction:async fn=>({committed:true,snapshot:{val:()=>fn(null)}}),update:async patch=>Object.assign(order,patch)};
  assert.equal((await makeLink({ref:()=>ref},{origin},id,item.slug,id)).status,200);
  assert.equal(order.state,'ready');
  assert.equal(order.productId.length,n-Number(eligible && n>=3));
}
console.log(scenarios,'cart prices checked;',amounts.size,'distinct amounts');

// No legacy link, product mapping or store URL is needed to sell a catalog entry.
const bare=Object.fromEntries(Object.entries(catalog).map(([slug,{name,halalas}])=>[slug,{name,halalas}]));
const storage=new Map(),prices=new Map();
function ref(key){
  const snapshot=()=>({val:()=>storage.get(key)??null});
  return {get:async()=>snapshot(),child:k=>ref(key+'/'+k),
    transaction:async fn=>{
      const next=fn(snapshot().val());
      if(next!==undefined)storage.set(key,next);
      return {committed:next!==undefined,snapshot:snapshot()};
    },
    update:async patch=>Object.assign(storage.get(key),patch)};
}
let links=0;
const create=scope({cart,catalog:bare,uuid,priceInHalalas,checkoutCustomer:async()=>id,allowed:async()=>true,
  checkoutUrl:()=>true,reply:(body,status=200)=>({body,status}),
  stream:async(_,path,body)=>{
    const key=crypto.randomUUID();
    if(path==='/products'){
      assert.equal(body.type,'ONE_OFF');
      assert.equal(body.prices[0].currency,'SAR');
      prices.set(key,body.prices[0].amount);
      return {id:key};
    }
    assert.equal(path,'/payment_links');
    assert.equal(body.max_number_of_payments,1);
    links++;
    return {id:key,url:'https://streampay.sa/s/'+key,status:'ACTIVE',currency:'SAR',
      organization_consumer_id:id,amount:prices.get(body.items[0].product_id)};
  }},section(read('zamn-stream.mjs'),'const pendingProducts = new Map()','function verifiedInvoiceAmount')+'return createLink');
const buy=(slug,attempt=crypto.randomUUID())=>create({ref},{origin},id,slug,attempt);
for(const [slug,item] of Object.entries(bare)){
  const attempt=crypto.randomUUID();
  const [a,b]=await Promise.all([buy(slug,attempt),buy(slug)]);
  assert.equal(a.status,200);
  assert.equal(b.status,200);
  assert.notEqual(a.body.url,b.body.url);
  assert.equal((await buy(slug,attempt)).body.url,a.body.url);
  item.halalas+=100;
  assert.equal((await buy(slug,attempt)).body.error,'new_attempt_required');
  assert.equal((await buy(slug)).status,200);
}
assert.equal(prices.size,2*Object.keys(bare).length);
assert.equal(links,3*Object.keys(bare).length);
console.log(Object.keys(bare).length,'catalog products passed without legacy IDs');

// Two taps with one order ID should create a single payment link.
const repeated=crypto.randomUUID(),first=Object.keys(bare)[0],before=links;
const responses=await Promise.all(Array.from({length:10},()=>buy(first,repeated)));
assert.equal(links,before+1);
assert.equal(responses.filter(r=>r.status===200).length,1);
assert.equal(responses.filter(r=>r.body.error==='checkout_pending').length,9);
assert.equal((await buy(first,repeated)).body.url,responses.find(r=>r.status===200).body.url);
assert.equal(links,before+1);
console.log('Concurrent link creation passed');
