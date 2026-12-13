// Only explicit switches may retire a link. Passive checks are read-only.
async function ended(db,uid,hold,env=process.env,send=fetch,switching=false){
  const [provider,id]=hold.attempt.split(':');
  const {uuid,priceInHalalas}=await import('./zamn-stream-client.mjs');
  const root={tabby:'zamnTabbyOrdersV1',tamara:'zamnTamaraOrders',stream:'zamnStreamOrdersV1'}[provider];
  if(!root||!uuid(id))return false;
  const order=(await db.ref(root+'/'+id).get()).val();
  if(order?.account!==uid||(order.product??order.slug)!==hold.slug||order.invoiceId)return false;
  if(provider==='stream'&&order.state==='inactive')return true;
  if(order.state==='failed'&&!order.linkId&&!order.remote&&!order.paymentId)return true;
  if(order.state!=='ready'||!(order.halalas>0))return false;
  if(provider==='stream'&&switching&&uuid(order.linkId)&&env.ZAMN_STREAM_API_KEY){
    // Retire the previous single-use link before issuing a different checkout.
    const url='https://stream-app-service.streampay.sa/api/v2/payment_links/'+order.linkId;
    const headers={'x-api-key':env.ZAMN_STREAM_API_KEY,'Content-Type':'application/json'};
    // linkId and account come from the server-side order verified on creation.
    // Optional fields can be omitted from status responses.
    const verified=link=>link?.id===order.linkId&&
      (!link.custom_metadata?.zamn_order_id||link.custom_metadata.zamn_order_id===id)&&
      (!link.organization_consumer_id||link.organization_consumer_id===order.consumerId)&&
      (!link.currency||link.currency==='SAR')&&
      (link.amount==null||priceInHalalas(link.amount)===order.halalas);
    const read=async()=>{
      const response=await send(url,{method:'GET',headers,redirect:'error',signal:AbortSignal.timeout(4500)});
      const link=response.ok?await response.json():null;
      return verified(link)?link.status:null;
    };
    let status=await read();
    if(status==='ACTIVE'){
      const res=await send(url+'/status',{method:'PATCH',headers,redirect:'error',
        body:JSON.stringify({status:'INACTIVE'}),signal:AbortSignal.timeout(4500)});
      if(!res.ok)return false;
      const updated=typeof res.json==='function'?await res.json().catch(()=>null):null;
      status=verified(updated)&&updated.status==='INACTIVE'?'INACTIVE':await read();
    }
    if(status!=='INACTIVE')return false;
    const ref=db.ref(root+'/'+id);
    await ref.get();
    const saved=await ref.transaction(o=>o===null?null:o?.state==='ready'&&o.linkId===order.linkId&&!o.invoiceId?
      {...o,state:'inactive'}:undefined);
    return saved.committed&&(!saved.snapshot||saved.snapshot.val()?.state==='inactive');
  }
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
      (['EXPIRED','REJECTED'].includes(p.status)||(switching&&p.status==='CREATED'));
  }
  if(provider==='tamara'&&uuid(order.remote)&&env.TAMARA_API_TOKEN&&
      (env.TAMARA_MODE==='live'||(!env.TAMARA_MODE&&env.VERCEL_ENV==='production'))){
    const p=await get('https://api.tamara.co/orders/'+order.remote,env.TAMARA_API_TOKEN);
    return p?.order_id===order.remote&&p.order_reference_id===id&&p.total_amount?.currency==='SAR'&&
      priceInHalalas(p.total_amount.amount)===order.halalas&&(['canceled','cancelled','declined','expired'].includes(p.status)||(switching&&p.status==='new'));
  }
  return false;
}
async function refresh(db,uid,slug,hold,check=ended,nextAttempt=null,switching=!!nextAttempt){
  if(!hold||hold.usedAt||hold.slug!==slug||!(hold.until>Date.now()))return false;
  try{
    if(hold.captureUntil>Date.now()||!await check(db,uid,hold,process.env,fetch,switching))return false;
    const replacement=nextAttempt?{attempt:nextAttempt,slug,until:Date.now()+1800000}:null;
    const owner=db.ref('zamnFirstCheckoutV1/'+uid);
    await owner.get();
    const result=await owner.transaction(now=>
      now===null?null:!now.usedAt&&now.slug===slug&&now.attempt===hold.attempt&&now.until===hold.until&&!(now.captureUntil>Date.now())?replacement:undefined);
    return result.committed&&(!result.snapshot||!nextAttempt||result.snapshot.val()?.attempt===nextAttempt);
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
    if(old===null)return null;
    if(!old||old.usedAt||old.attempt!==attempt||old.slug!==slug||old.captureUntil>now)return;
    return {...old,captureUntil:now+60000,until:Math.max(old.until,now+60000)};
  });
  return result.committed&&(!result.snapshot||result.snapshot.val()?.attempt===attempt);
}
module.exports={ended,refresh,pending,beginCapture};
