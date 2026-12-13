const {createHash,randomBytes,createCipheriv,createDecipheriv} = require('node:crypto');
const {CODES} = require('./activation-catalog');
const {sign} = require('./baynana-email-session');
const {dispatchNotification} = require('./zamn-notifications');
const {numberFor}=require('./order-numbers');
const base = 'zamnBankV1/';
const validId = id => typeof id === 'string' && /^[a-f0-9]{64}$/.test(id);
function details() {
  const [name,account,iban] = (process.env.ZAMN_BANK_DETAILS || '').trim().split('|');
  if (/^[ء-ي ]{2,80}$/.test(name) && /^\d{21}$/.test(account) && /^SA\d{22}$/.test(iban))
    return {name,account,iban};
}
function protect(id,data) {
  const iv=randomBytes(12);
  const cipher=createCipheriv('aes-256-gcm',Buffer.from(sign('receipt:'+id),'hex'),iv);
  const bytes=Buffer.concat([cipher.update(Buffer.from(data,'base64')),cipher.final()]);
  return Buffer.concat([iv,cipher.getAuthTag(),bytes]).toString('base64');
}
function openReceipt(id,data) {
  const bytes=Buffer.from(data,'base64');
  const cipher=createDecipheriv('aes-256-gcm',Buffer.from(sign('receipt:'+id),'hex'),bytes.subarray(0,12));
  cipher.setAuthTag(bytes.subarray(12,28));
  return Buffer.concat([cipher.update(bytes.subarray(28)),cipher.final()]).toString('base64');
}
function receipt(data) {
  if (typeof data !== 'string' || data.length > 4194304 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return;
  const bytes = Buffer.from(data,'base64');
  if (bytes.length < 16 || bytes.toString('base64') !== data) return;
  const header = bytes.subarray(0,12).toString('hex');
  const ext = header.startsWith('255044462d') ? 'pdf' : header.startsWith('ffd8ff') ? 'jpg' :
    header.startsWith('89504e470d0a1a0a') ? 'png' : /^52494646.{8}57454250/.test(header) ? 'webp' : null;
  if (ext) return {ext,id:createHash('sha256').update(bytes).digest('hex')};
}
async function notify(db,id,order) {
  const notification = await dispatchNotification('zamn-bank/' + id, {
    subject:'طلب تحويل بنكي | ألعاب زامن',
    text:['طلب تحويل بنكي بانتظار التحقق', order.title, (order.halalas/100).toFixed(2)+' ريال',
      order.gift?'هدية · إصدار كود بعد الاعتماد':'شراء شخصي','حساب العميل: '+order.email,'اسم المحوّل: '+order.sender,'مرجع الطلب: '+await numberFor(db,'B',id,order.uid),
      'راجع الإيصال وتأكد من وصول المبلغ قبل التفعيل.',
      'https://zamn.games/admin/#recoveryRequests'].join('\n')
  });
  await db.ref(base+'orders/'+id+'/notification').set(notification);
  return notification;
}
async function customer(db,uid,body,respond) {
  const {checkoutProduct,liveCustomer} = await import('./zamn-checkout.mjs');
  const item = checkoutProduct(body.product);
  const bank = details();
  if (!bank || !item) return respond(422,{error:'unavailable'});
  const customer = await liveCustomer(db,uid);
  if (!customer) return respond(403,{error:'account_required'});
  let coupon=null,hold=null;
  if(Object.hasOwn(body,'coupon')||Object.hasOwn(body,'coupons')){
    const coupons=require('./coupons');
    coupon=coupons.request(body,item);
    if(!coupon)return respond(409,{error:'coupon_unavailable'});
    hold=body.hold;
    if(body.action==='bank-info'){
      const pending=(await db.ref('zamnCouponsV1/'+coupon.code+'/holds').get()).val()||{};
      hold=Object.keys(pending).find(k=>k.startsWith('B_')&&pending[k].uid===uid&&!pending[k].receipt&&
        pending[k].until>Date.now()&&coupons.same(pending[k],coupon))||'B_'+randomBytes(16).toString('hex');
    }
    if(typeof hold!=='string'||!/^B_[a-f0-9]{32}$/.test(hold))return respond(409,{error:'refresh'});
    if(body.action==='bank-info'){
      if(!await coupons.change(db,uid,coupon,hold,'hold'))return respond(409,{error:'coupon_unavailable'});
      bank.holdUntil=(await db.ref('zamnCouponsV1/'+coupon.code+'/holds/'+hold+'/until').get()).val();
      if(!bank.holdUntil)return respond(409,{error:'coupon_unavailable'});
    }
    item.halalas=coupon.net;
  }
  const scope=uid+':'+item.slug+':'+item.halalas+':'+bank.iban+(coupon?':'+coupon.code+':'+hold+':'+coupon.gift:'');
  const token = sign('bank:'+scope);
  const giftToken = body.gift===true ? sign('bank-gift:'+scope) : null;
  if (body.action==='bank-info') return respond(200,{bank:{...bank,...(hold?{hold}:{}),token:giftToken||token,product:item.slug,halalas:item.halalas}});
  if (token !== body.token && !(giftToken && giftToken===body.token)) return respond(409,{error:'refresh'});
  const sender = typeof body.sender==='string' ? body.sender.trim() : '';
  const file = receipt(body.data);
  if (!file || !/^[\p{L}\p{M} .'-]{2,90}$/u.test(sender)) return respond(422,{error:'invalid_receipt'});
  const {id,ext} = file;
  const ref = db.ref(base+'orders/'+id);
  const existing = (await ref.get()).val();
  if (existing?.status==='pending' && existing.uid===uid && existing.product===item.slug && !!existing.gift===(body.gift===true)) {
    await db.ref(base+'queue/'+id).set(true);
  }
  if (existing) return existing.uid===uid && existing.product===item.slug && !!existing.gift===(body.gift===true) && existing.status!=='rejected'
    ? respond(200,{ok:true,ref:await numberFor(db,'B',id,uid),status:existing.status}) : respond(409,{error:'duplicate'});
  const now = Date.now();
  const rate = await db.ref(base+'limits/'+uid).transaction(last => last && now-last<60000 ? undefined : now);
  if (!rate.committed) return respond(429,{error:'slow_down'});
  const cart=require('./cart');
  const discounted=cart.isOffer(item.slug);
  // The customer may already have transferred money before another attempt completed.
  // Keep the receipt for review, but never auto-grant a second introductory price.
  const conflict=discounted && (await cart.priceChanged(db,uid,item.slug) ||
    !await cart.reserveOffer(db,uid,item.slug,'bank:'+id));
  if(coupon&&!await require('./coupons').change(db,uid,coupon,hold,'receipt',id))
    return respond(409,{error:'coupon_unavailable'});
  const order = {uid,...(coupon?{coupon,hold}:{}),...(discounted?{firstOffer:true}:{}),gift:body.gift===true,product:item.slug,title:(conflict?"مراجعة عرض ٣ بسعر لعبتين · ":"")+item.name,games:item.games,halalas:item.halalas,
    sender,email:customer.buyer.email,createdAt:now,ext,status:'pending',notification:{status:'pending'}};
  // Identical hashes identify identical bytes. Only the first owner can claim a receipt.
  await db.ref(base+'files/'+id).set(protect(id,body.data));
  const created = await ref.transaction(old=>old ? undefined : order);
  if (!created.committed){
    if(coupon&&created.snapshot.val()?.hold!==hold)await require('./coupons').change(db,uid,coupon,hold,'release',id);
    return respond(409,{error:'duplicate'});
  }
  if(discounted && !conflict)await db.ref('zamnFirstCheckoutV1/'+uid).transaction(old=>
    old?.attempt==='bank:'+id&&!old.usedAt?{...old,receiptPending:true,usedAt:Date.now(),until:Number.MAX_SAFE_INTEGER}:undefined);
  await db.ref(base+'queue/'+id).set(true);
  const number=await numberFor(db,'B',id,uid);
  await notify(db,id,order).catch(()=>{});
  return respond(201,{ok:true,ref:number,status:'pending'});
}
async function list(db,after) {
  let query = db.ref(base+'queue').orderByKey();
  if (after && validId(after)) query=query.startAfter(after);
  const ids = Object.keys((await query.limitToFirst(21).get()).val() || {}).sort();
  const requests = await Promise.all(ids.slice(0,20).map(async id=>({id,...(await db.ref(base+'orders/'+id).get()).val()})));
  for(const request of requests){
    if(request.uid)request.ref=await numberFor(db,'B',request.id,request.uid);
  }
  return {requests:requests.filter(r=>r.status==='pending'||r.status?.startsWith('processing-')),nextCursor:ids.length>20?ids[19]:null};
}
async function review(db,{id,action,decision,reason},respond) {
  if (!validId(id)) return respond(422,{error:'invalid_request'});
  const ref=db.ref(base+'orders/'+id);
  const order=(await ref.get()).val();
  if (!order) return respond(404,{error:'request_not_found'});
  if (!['pending','processing-approved','processing-rejected'].includes(order.status)) return respond(409,{error:'request_closed'});
  if (action==='bank-receipt') return respond(200,{data:openReceipt(id,(await db.ref(base+'files/'+id).get()).val())});
  if (action==='retry-bank') return respond(200,{notification:await notify(db,id,order)});
  if (!['approved','rejected'].includes(decision)) return respond(422,{error:'invalid_decision'});
  if(order.firstOffer && decision==='approved' && order.status==='pending'){
    const cart=require('./cart');
    const held=(await db.ref('zamnFirstCheckoutV1/'+order.uid).get()).val();
    const sameReceipt=held?.attempt==='bank:'+id&&held.slug===order.product&&held.receiptPending;
    if(!sameReceipt && (await cart.priceChanged(db,order.uid,order.product) ||
       !await cart.reserveOffer(db,order.uid,order.product,'bank:'+id)))
      return respond(409,{error:'offer_pending'});
  }
  const lock=await ref.transaction(current=>{
    if (!current) return null;
    if (current.status!=='pending' && current.status!=='processing-'+decision) return;
    return {...current,status:'processing-'+decision};
  });
  if (!lock.committed || !lock.snapshot.val()) return respond(409,{error:'request_closed'});
  if(order.coupon){
    const coupons=require('./coupons');
    if(decision==='approved')await coupons.settle(db,order,order.hold,id);
    else await coupons.change(db,order.uid,order.coupon,order.hold,'release',id);
  }
  const changes = {[base+'files/'+id]:null,[base+'queue/'+id]:null,[base+'orders/'+id+'/status']:decision,[base+'orders/'+id+'/reviewedAt']:Date.now()};
  if (decision==='rejected' && typeof reason==='string' && reason.trim()) {
    changes[base+'orders/'+id+'/reason']=reason.trim().slice(0,240);
  }
  if (decision==='approved') {
    if(order.firstOffer)await require('./cart').redeemOffer(db,order.uid,order.product,'bank:'+id);
    const path='baynanaEmailPlayers/'+order.uid;
    if(order.gift) changes[base+'orders/'+id+'/giftCode']=await require('./gifts').issue(db,changes,'B',id,order.uid,order.games);
    else for (const game of order.games) changes[path+'/games/'+CODES[game]]=true;
    changes[path+'/zamnBankPurchases/'+id]={product:order.product,halalas:order.halalas,at:Date.now()};
  }
  await db.ref().update(changes);
  if(order.firstOffer && decision==='rejected'){
    const ref=db.ref('zamnFirstCheckoutV1/'+order.uid);
    await ref.get();
    await ref.transaction(old=>old?.attempt==='bank:'+id&&(old.receiptPending||!old.usedAt)?null:undefined);
  }
  return respond(200,{ok:true,status:decision});
}
module.exports={customer,list,review};
