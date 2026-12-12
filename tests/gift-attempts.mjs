import fs from 'node:fs';
import assert from 'node:assert/strict';
const src=fs.readFileSync('checkout/payment-start.js','utf8').replace(/^import .*$/m,'const rememberPurchase=()=>false;');
const api=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
const storage=new Map(),calls=[];
globalThis.sessionStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
globalThis.window={ZAMN_GAMES:[]};
globalThis.fetch=async(url,opts)=>{
 const data=JSON.parse(opts.body);calls.push(data);
 return Response.json({url:url.includes('tamara')?'https://checkout.tamara.co/':url.includes('tabby')?'https://checkout.tabby.ai/':'https://streampay.sa/s/demo'});
};
for(const fn of [api.startPayment,api.startTabbyPayment,(s,g)=>api.startTamara(s,'',g)]){
 for(const g of [false,true,false,true]) await fn('new-games-offer',g);
 const [a,b,c,d]=calls.splice(0);
 assert(!a.gift&&b.gift);assert.notEqual(a.orderId,b.orderId);assert.equal(a.orderId,c.orderId);assert.equal(b.orderId,d.orderId);
}
assert.equal(storage.size,6);
assert(api.purchaseSuccessDestination({gift:true}).endsWith('#orders'));
console.log('separate attempts passed');
