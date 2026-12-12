const assert=require('node:assert/strict');
const {customerBankOrders}=require('../api/_lib/customer-bank-orders');
const rows=Array.from({length:412},(_,i)=>['k'+String(i).padStart(4,'0'),{uid:i%100?'other':'buyer'}]);
const root={
 orderByChild(){return {equalTo(){return {get:async()=>{throw Error('Index not defined')}}}}},
 orderByKey(){let offset=0;return {startAfter(k){offset=rows.findIndex(([id])=>id===k)+1;return this},
 limitToFirst(n){const data=rows.slice(offset,offset+n);return {get:async()=>({val:()=>Object.fromEntries(data),forEach:fn=>data.forEach(([key])=>fn({key}))})}}}}
};
(async()=>{
 const result=await customerBankOrders({ref:()=>root},'buyer');
 assert.deepEqual(Object.keys(result),['k0000','k0100','k0200','k0300','k0400']);
 console.log('Missing uid index: pagination and customer isolation passed');
})();
