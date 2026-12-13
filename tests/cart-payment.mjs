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
const makeLink=scope({cart,catalog,uuid,priceInHalalas,checkoutCustomer:async()=>id,allowed:async()=>true,checkoutUrl:()=>true,reply:(body,status=200)=>({body,status}),
  stream:async(config,path,body)=>{
    assert.equal(path,'/payment_links');
    const amount=body.items.reduce((n,i)=>n+Object.values(catalog).find(g=>g.streamProductId===i.product_id).halalas*i.quantity,0);
    return {id,status:'ACTIVE',currency:'SAR',organization_consumer_id:id,amount:(amount/100).toFixed(2)};
  }},section(read('zamn-stream.mjs'),'async function checkoutProduct','function verifiedInvoiceAmount')+'return createLink');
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
  const ref={child:()=>ref,transaction:async fn=>({committed:true,snapshot:{val:()=>fn(null)}}),update:async patch=>Object.assign(order,patch)};
  assert.equal((await makeLink({ref:()=>ref},{origin},id,item.slug,id)).status,200);
  assert.equal(order.state,'ready');
  assert.equal(order.productId.length,n-Number(eligible && n>=3));
}
console.log(scenarios,'cart prices checked;',amounts.size,'distinct amounts');
