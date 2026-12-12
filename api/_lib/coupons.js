'use strict';
const root='zamnCouponsV1';
const valid=(v,max)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
function normalize(value){
  const code=typeof value==='string'?value.trim().normalize('NFC')
    // Ignore Arabic vowel marks and elongation, but preserve hamza and alif variants.
    .replace(/[\u0640\u064B-\u0652\u0670]/g,'')
    .replace(/ی/g,'ي').replace(/ک/g,'ك')
    .replace(/[٠-٩۰-۹]/g,d=>String(d.charCodeAt(0)&15))
    .toUpperCase():'';
  return /^[A-Z0-9ء-غف-ي][A-Z0-9ء-غف-ي_-]{2,23}$/.test(code)?code:null;
}
function available(c,now){
  return c?.active && (!c.expiresAt||c.expiresAt>now) && (!c.globalLimit||(c.used||0)<c.globalLimit);
}
function quote(c,total,now=Date.now(),uid){
  if(!available(c,now)||!Number.isSafeInteger(total)||total<(c.minimum||0))return null;
  if(c.perUser && (c.users?.[uid]||0)>=c.perUser)return null;
  const amount=c.type==='percent'?Math.round(total*c.value/100):c.value;
  const discount=Math.min(amount,c.cap||Infinity);
  return discount>0&&discount<total?total-discount:null;
}
async function use(db,input,total,uid,order){
  const code=normalize(input);
  if(!code||!uid||!order||![uid,order].every(x=>/^[A-Za-z0-9_-]+$/.test(x)))return null;
  const ref=db.ref(root+'/'+code);
  await ref.get();
  const key='o_'+order;
  const result=await ref.transaction(c=>{
    if(!c||c.orders?.[key])return;
    const net=quote(c,total,Date.now(),uid);
    if(net===null)return;
    c.used=(c.used||0)+1;
    c.users??={};c.users[uid]=(c.users[uid]||0)+1;
    c.orders??={};c.orders[key]={uid,total,net};
    return c;
  });
  const saved=result.snapshot.val()?.orders?.[key];
  return saved?.uid===uid&&saved.total===total?saved.net:null;
}
async function list(db,store=false){
  const now=Date.now();
  const rows=Object.values((await db.ref(root).get()).val()||{})
    .filter(c=>!store||(c.visible&&available(c,now)))
    .map(({users,orders,holds,...row})=>row).sort((a,b)=>b.createdAt-a.createdAt);
  return {rows,now};
}
async function manage(db,body,respond){
  const {operation,type,value,days,minimum=0,cap=0,perUser=0,globalLimit=0,visible=false}=body;
  const code=normalize(body.code),now=Date.now();
  if(operation==='list')return respond(200,await list(db));
  if(!code)return respond(422,{error:'code'});
  const ref=db.ref(root+'/'+code);
  if(operation==='create'){
    if(!['percent','fixed'].includes(type)||!value||!valid(value,type==='percent'?99:100000)||
      !valid(minimum,10000000)||!valid(cap,100000)||typeof visible!=='boolean')return respond(422,{error:'amount'});
    if(!days||!valid(days,3650))return respond(422,{error:'date'});
    if(!valid(perUser,1000000)||!valid(globalLimit,1000000)||(globalLimit&&perUser>globalLimit))return respond(422,{error:'limits'});
    const row={code,type,value,minimum,cap,perUser,globalLimit,visible,used:0,expiresAt:now+days*86400000,active:true,createdAt:now};
    const result=await ref.transaction(old=>old==null?row:undefined);
    return result.committed?respond(201,{ok:true}):respond(409,{error:'duplicate'});
  }
  const key=operation==='toggle'?'active':operation==='visibility'?'visible':null;
  if(key&&typeof body[key]==='boolean'){
    if(!(await ref.get()).val())return respond(404,{error:'missing'});
    const result=await ref.transaction(old=>{
      // Let Firebase retry against the server when the local cache is empty.
      if(old==null)return null;
      if(body[key]&&!available({...old,active:true},Date.now()))return;
      return {...old,[key]:body[key]};
    });
    const saved=result.snapshot.val();
    if(!saved)return respond(404,{error:'missing'});
    if(!result.committed||saved[key]!==body[key]){
      const error=saved.expiresAt&&saved.expiresAt<=Date.now()?'expired':
        saved.globalLimit&&saved.used>=saved.globalLimit?'full':'conflict';
      return respond(409,{error});
    }
    return respond(200,{ok:true,active:saved.active,visible:saved.visible});
  }
  return respond(422,{error:'operation'});
}
module.exports={manage,quote,normalize,list,use};

// A pending checkout holds capacity without recording a redemption.
function capacity(c,uid,now,except){
  let count=0,mine=0;
  for(const [key,h] of Object.entries(c.holds||{})){
    if(key===except||h.until<=now)continue;
    count++;if(h.uid===uid)mine++;
  }
  return (!c.globalLimit||(c.used||0)+count<c.globalLimit)&&
    (!c.perUser||(c.users?.[uid]||0)+mine<c.perUser);
}
async function preview(db,uid,item,input){
  const code=normalize(input);
  if(!item||!code)return {};
  if(require('./cart').isOffer(item.slug))return {error:'coupon_conflict'};
  const c=(await db.ref(root+'/'+code).get()).val(),now=Date.now();
  const net=quote(c,item.halalas,now,uid);
  if(net>0&&capacity(c,uid,now))return {code,net};
  return {minimum:c?.active&&item.halalas<c.minimum?c.minimum:0};
}
function request(body,item){
  if(Object.hasOwn(body,'coupons'))return false;
  if(!Object.hasOwn(body,'coupon'))return null;
  const v=body.coupon,code=normalize(v?.code);
  if(!code||Object.keys(v).some(k=>!['code','net','product'].includes(k))||
    (v.product!==undefined&&v.product!==item.slug)||!Number.isSafeInteger(v.net)||
    v.net<1||v.net>=item.halalas||require('./cart').isOffer(item.slug))return false;
  return {code,net:v.net,total:item.halalas,slug:item.slug,gift:body.gift===true};
}
function same(a,b){
  return !a&&!b||!!a&&!!b&&['code','net','total','slug','gift'].every(k=>a[k]===b[k]);
}
async function change(db,uid,p,key,mode,receipt){
  if(!p)return true;
  const ref=db.ref(root+'/'+p.code);
  if(!(await ref.get()).val())return false;
  const result=await ref.transaction(c=>{
    // An uncached transaction may start at null. Compare against the server
    // before rejecting it. A genuinely absent record never counts as success.
    if(c==null)return null;
    const now=Date.now(),paid=c.orders?.[key],h=c.holds?.[key];
    if(paid)return mode==='paid'&&paid.uid===uid&&same(paid,p)?c:undefined;
    if(h&&(h.uid!==uid||!same(h,p)||(h.receipt&&h.receipt!==receipt)))return;
    if(mode==='release'){
      if(!h)return;
      delete c.holds[key];return c;
    }
    if(mode==='hold'){
      if(h&&h.until>now)return available(c,now)?c:undefined;
      if(quote(c,p.total,now,uid)!==p.net||!capacity(c,uid,now,key))return;
      c.holds??={};
      for(const [k,v] of Object.entries(c.holds))if(v.until<=now)delete c.holds[k];
      c.holds[key]={...p,uid,until:now+1800000};
      return c;
    }
    // A verified provider callback can arrive after the checkout window.
    if(!h&&mode!=='paid')return;
    if((!h||h.until<=now)&&!capacity(c,uid,now,key))return;
    if(mode==='receipt'){
      h.receipt=receipt;h.until=Number.MAX_SAFE_INTEGER;return c;
    }
    if(mode!=='paid')return;
    if(h)delete c.holds[key];
    c.orders??={};c.orders[key]={...p,uid,at:now};
    c.used=(c.used||0)+1;c.users??={};c.users[uid]=(c.users[uid]||0)+1;
    return c;
  });
  return result.committed && !!result.snapshot.val();
}
async function settle(db,order,key,receipt){
  if(!order.coupon)return;
  const uid=order.account||order.uid;
  const review=db.ref('zamnCouponReviewsV1/'+key);
  if(order.halalas!==order.coupon.net||!await change(db,uid,order.coupon,key,'paid',receipt)){
    await review.set({uid,code:order.coupon.code,halalas:order.halalas,at:Date.now()});
    throw new Error('Coupon settlement requires review');
  }
  await review.set(null);
}
Object.assign(module.exports,{preview,request,same,change,settle});
