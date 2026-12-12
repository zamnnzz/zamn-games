const catalog=require('./zamn-stream-catalog.json');
const sources={
  B:['zamnBankV1/orders','تحويل بنكي'],
  T:['zamnTabbyOrdersV1','تابي','Tabby'],
  M:['zamnTamaraOrders','تمارا','Tamara'],
  S:['zamnStreamSharedInvoicesV1','بطاقة أو محفظة','Stream']
};
const {numberFor,resolveNumber}=require('./order-numbers');
async function summarize(db,type,id,uid,data,ref){
  const bank=type==='B';
  const email=(bank && data.email) || (await db.ref('baynanaEmailAuth/'+uid+'/email').get()).val();
  const status=!bank||data.status==='approved'?'مكتمل':data.status==='rejected'?'مرفوض':'قيد المراجعة';
  return {ref,email:email||'—',method:sources[type][1],status,
    title:(data.gift||data.giftCode?'هدية · ':'')+(data.title||catalog[data.product]?.name||require('./cart').cartProduct(data.product,true)?.name||'طلب زامن'),halalas:data.halalas,
    date:data.activatedAt||data.createdAt||null,reason:data.reason||''};
}
async function lookup(db,input){
  const ref=String(input||'').trim().replace(/^#/,'').replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)&15)).toUpperCase();
  if(/^[1-9][0-9]{0,15}$/.test(ref)&&Number.isSafeInteger(Number(ref))){
    const pointer=await resolveNumber(db,ref);
    if(!pointer)return {orders:[]};
    const {type,id,uid}=pointer;
    const path=type==='B'?'zamnBankV1/orders/'+id:'baynanaEmailPlayers/'+uid+'/zamn'+sources[type][2]+'Purchases/'+id;
    const data=(await db.ref(path).get()).val();
    if(!data||(type==='B'&&data.uid!==uid))return {orders:[]};
    return {orders:[await summarize(db,type,id,uid,data,ref)]};
  }
  const match=/^([BTMS])-([0-9A-F-]{18})$/.exec(ref);
  const legacy=/^(?:[A-F0-9]{12}|[A-F0-9]{8}-[A-F0-9]{3})$/.test(ref);
  if(!match && !legacy) return {invalid:true};
  const prefix=(match?match[2]:ref).toLowerCase();
  const rows=new Map();
  async function read(type,path,invoice=false){
    const root=db.ref(path);
    const query=invoice?root.orderByChild('invoiceId'):root.orderByKey();
    const snapshot=await query.startAt(prefix).endAt(prefix+'\uf8ff').limitToFirst(10).get();
    await Promise.all(Object.entries(snapshot.val()||{}).map(async ([key,order])=>{
      const id=invoice?order.invoiceId:key;
      if(!id?.startsWith(prefix))return;
      const bank=type==='B';
      const uid=bank?order.uid:order.account;
      if(!uid)return;
      const [,method,folder]=sources[type];
      const data=bank?order:(await db.ref('baynanaEmailPlayers/'+uid+'/zamn'+folder+'Purchases/'+id).get()).val();
      if(!data)return;
      const number=await numberFor(db,type,id,uid);
      rows.set(type+id,await summarize(db,type,id,uid,data,number));
    }));
  }
  const types=match?[match[1]]:ref.includes('-')?['T','M','S']:['B'];
  await Promise.all(types.flatMap(type=>{
    const jobs=[read(type,sources[type][0])];
    if(type==='S')jobs.push(read(type,'zamnStreamOrdersV1',true));
    return jobs;
  }));
  return {orders:[...rows.values()]};
}
module.exports={lookup};
