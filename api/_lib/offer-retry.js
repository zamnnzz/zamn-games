// Read-only reconciliation. Browser navigation is never evidence of cancellation.
async function ended(db,uid,hold,env=process.env,send=fetch){
  const [provider,id]=hold.attempt.split(':');
  const {uuid,priceInHalalas}=await import('./zamn-stream-client.mjs');
  const root={tabby:'zamnTabbyOrdersV1',tamara:'zamnTamaraOrders',stream:'zamnStreamOrdersV1'}[provider];
  if(!root||!uuid(id))return false;
  const order=(await db.ref(root+'/'+id).get()).val();
  if(order?.account!==uid||(order.product??order.slug)!==hold.slug||order.invoiceId)return false;
  if(order.state==='failed'&&!order.linkId&&!order.remote&&!order.paymentId)return true;
  if(order.state!=='ready'||!(order.halalas>0))return false;
  const get=async(url,key,headers={})=>{
    const r=await send(url,{method:'GET',redirect:'error',signal:AbortSignal.timeout(3200),
      headers:{Authorization:'Bearer '+key,...headers}});
    return r.ok?r.json():null;
  };
  if(provider==='tabby'&&uuid(order.paymentId)&&env.VERCEL_ENV==='production'&&env.TABBY_SECRET_KEY){
    const p=await get('https://api.tabby.sa/api/v2/payments/'+order.paymentId,env.TABBY_SECRET_KEY,
      {'X-Merchant-Code':env.TABBY_MERCHANT_CODE||'ZACGL'});
    return p?.id===order.paymentId&&p.order?.reference_id===id&&p.is_test===false&&
      p.currency==='SAR'&&priceInHalalas(p.amount)===order.halalas&&!p.captures?.length&&
      ['EXPIRED','REJECTED'].includes(p.status);
  }
  if(provider==='tamara'&&uuid(order.remote)&&env.TAMARA_API_TOKEN&&
      (env.TAMARA_MODE==='live'||(!env.TAMARA_MODE&&env.VERCEL_ENV==='production'))){
    const p=await get('https://api.tamara.co/orders/'+order.remote,env.TAMARA_API_TOKEN);
    return p?.order_id===order.remote&&p.order_reference_id===id&&p.total_amount?.currency==='SAR'&&
      priceInHalalas(p.total_amount.amount)===order.halalas&&['canceled','cancelled','declined','expired'].includes(p.status);
  }
  return false;
}
async function refresh(db,uid,slug,hold,check=ended,nextAttempt=null){
  if(!hold||hold.usedAt||hold.slug!==slug||!(hold.until>Date.now()))return false;
  try{
    if(!await check(db,uid,hold))return false;
    const replacement=nextAttempt?{attempt:nextAttempt,slug,until:Date.now()+1800000}:null;
    const result=await db.ref('zamnFirstCheckoutV1/'+uid).transaction(now=>
      now&&!now.usedAt&&now.slug===slug&&now.attempt===hold.attempt&&now.until===hold.until&&!(now.captureUntil>Date.now())?replacement:undefined);
    return result.committed;
  }catch{return false}
}
function pending(hold){
  const method=hold?.attempt?.split(':')[0];
  return {error:'offer_pending',method:['stream','tamara','tabby','bank'].includes(method)?method:null};
}
// Acquire a short exclusive capture lease before talking to a deferred-capture
// provider. Duplicate webhook/return requests re-read the gateway on retry.
async function beginCapture(db,uid,slug,attempt){
  if(!require('./cart').isOffer(slug))return true;
  const ref=db.ref('zamnFirstCheckoutV1/'+uid);
  await ref.get();
  const result=await ref.transaction(old=>{
    const now=Date.now();
    if(!old||old.usedAt||old.attempt!==attempt||old.slug!==slug||old.captureUntil>now)return;
    return {...old,captureUntil:now+60000,until:Math.max(old.until,now+60000)};
  });
  return result.committed;
}
module.exports={ended,refresh,pending,beginCapture};
