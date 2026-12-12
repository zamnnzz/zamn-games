// Shared by every production payment method. The two indexes and counter
// commit together, including when Firebase retries a conflicting transaction.
const root='zamnOrderNumbersV1';
async function numberFor(db,type,id,uid){
  if(!['B','T','M','S'].includes(type)||!uid||!id)throw Error('Invalid order identity');
  const key=type+'_'+id;
  const existing=(await db.ref(root+'/byId/'+key).get()).val();
  if(Number.isSafeInteger(existing)&&existing>0)return String(existing);
  const result=await db.ref(root).transaction(current=>{
    const ledger=current??{last:0,byId:{},byNumber:{}};
    if(ledger.byId[key])return;
    const next=ledger.last+1;
    if(!Number.isSafeInteger(next)||next<1||ledger.byNumber['n'+next])throw Error('Invalid order counter');
    ledger.last=next;
    ledger.byId[key]=next;
    ledger.byNumber['n'+next]={type,id,uid};
    return ledger;
  },undefined,false);
  const n=result.snapshot.val()?.byId?.[key];
  if(!Number.isSafeInteger(n)||n<1)throw Error('Order number unavailable');
  return String(n);
}
async function resolveNumber(db,n){
  return (await db.ref(root+'/byNumber/n'+n).get()).val();
}
// A numbering outage must not undo a successful payment. History retries on read.
async function afterPayment(db,type,id,uid){
  try{await numberFor(db,type,id,uid);}
  catch{console.error('Order numbering deferred',type);}
}
module.exports={numberFor,resolveNumber,afterPayment};
