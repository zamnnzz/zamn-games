const crypto = require('crypto');
const {emailDatabase,purchaseDatabase}=require('./_lib/baynana-email-database');
const {readSession,isCurrentSession}=require('./_lib/baynana-email-session');
const {CODES,BUNDLES}=require("./_lib/activation-catalog");
const {trackingUpdates}=require("./_lib/activation-tracking");
const {readLibrary}=require("./_lib/zamn-library");

function digits(v){return String(v||'').replace(/[٠-٩]/g,d=>'0123456789'['٠١٢٣٤٥٦٧٨٩'.indexOf(d)]).replace(/[۰-۹]/g,d=>'0123456789'['۰۱۲۳۴۵۶۷۸۹'.indexOf(d)]).replace(/\D/g,'');}
function reply(res,status,data){res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json; charset=utf-8');res.status(status).end(JSON.stringify(data));}
module.exports=async function(req,res){
 if(req.method==='GET'&&req.query?.weekly==='1'){
  try{
   const data=await require('./_lib/weekly-games').weekly(purchaseDatabase());
   const ttl=Math.max(0,Math.min(3600,Math.floor((data.next-Date.now())/1000)));
   res.setHeader('Cache-Control','public, max-age=0, s-maxage='+ttl);
   return res.status(200).json(data);
  }catch{return reply(res,503,{ok:false,error:'weekly_unavailable'})}
 }
 if(req.method!=='POST')return reply(res,405,{ok:false,error:'method_not_allowed'});
 try{
  const origin=req.headers.origin;
  if(origin){let host;try{host=new URL(origin).host;}catch{return reply(res,403,{ok:false,error:'forbidden'});}if(host!==req.headers.host)return reply(res,403,{ok:false,error:'forbidden'});}
  const body=typeof req.body==='string'?JSON.parse(req.body):req.body||{};
  const {action}=body;
  if(action==='store-coupons'){
   if(process.env.ZAMN_COUPON_STORE!=='disabled')return reply(res,200,await require('./_lib/coupons').list(emailDatabase(),true));
   return reply(res,200,{rows:[],now:Date.now()});
  }
  if(action==='admin-coupons'||action==='admin-game-codes'){
   let adminDb;
   try{adminDb=await require('./_lib/zamn-admin-session').requireAdmin(req)}
   catch(error){if(error.message==='unauthorized')return reply(res,403,{error:'forbidden'});throw error}
   if(action==='admin-game-codes')return await require('./_lib/admin-game-codes').manage(adminDb,body,(status,data)=>reply(res,status,data));
   return await require('./_lib/coupons').manage(adminDb,body,(status,data)=>reply(res,status,data));
  }
  if(!['offer-status','coupon-preview','cart-status','orders','library','activate','bank-info','bank-submit','baynana-progress','baynana-rounds','family-feud-progress','photos-progress','million-progress','guess-person-progress','zoom-progress','mn-ana-progress'].includes(action)){
   return reply(res,422,{ok:false,error:'invalid_action'});
  }
  const session=readSession(req);
  if(!session || (body.emailAccount && body.emailAccount!=='email:'+session.id)){
   return reply(res,401,{ok:false,error:'login_required'});
  }
  const db=emailDatabase();
  if(!await isCurrentSession(db,session))return reply(res,401,{ok:false,error:'login_required'});
  const emailId=session.id;
  if(action==='coupon-preview'){
   const {checkoutProduct}=await import('./_lib/zamn-checkout.mjs');
   const item=checkoutProduct(body.product);
   if(!item||await require('./_lib/cart').priceChanged(db,emailId,item.slug))return reply(res,409,{error:'price_changed'});
   const result=await require('./_lib/coupons').preview(db,emailId,item,body.code);
   return reply(res,result.net?200:422,result);
  }
  if(action==='cart-status'){
   const cart=require('./_lib/cart');
   const data=await cart.cartStatus(db,emailId,{storefront:body.scope==='storefront'&&!body.product});
   if(body.product){
    const {checkoutProduct}=await import('./_lib/zamn-checkout.mjs');
    const item=checkoutProduct(body.product);
    if(!item)return reply(res,422,{error:'invalid_product'});
    data.owned=cart.conflicts(item.slug,item.games,data.owned);
    for(const key of ['pending','pendingGifts'])data[key]=data[key].filter(id=>item.games.includes(id));
   }
   return reply(res,200,{ok:true,...data});
  }
  if(action==='orders'){
   const orders=await require('./_lib/customer-orders').customerOrders(db,emailId);
   return reply(res,200,{ok:true,orders});
  }
  if(action==='mn-ana-progress'){
   const {games,storeAvailable}=await readLibrary(db,purchaseDatabase(),emailId);
   if(!games.includes('mn-ana')){
    return storeAvailable
     ? reply(res,403,{ok:false,error:'purchase_required'})
     : reply(res,503,{ok:false,error:'activation_unavailable'});
   }
  }
  if(action==='family-feud-progress'||action==='photos-progress'||action==='million-progress'||action==='guess-person-progress'||action==='zoom-progress'||action==='mn-ana-progress'){
   const {questionProgress}=require('./_lib/zamn-question-progress');
   const result=await questionProgress(db,emailId,action,body.owner,body.questions,{reset:body.reset,revision:body.revision});
   return reply(res,result.status,result.body);
  }
  if(action==='offer-status'){
   const cart=require('./_lib/cart');
   if(typeof body.product!=='string'||!cart.isOffer(body.product))return reply(res,422,{error:'invalid_product'});
   const ref=db.ref('zamnFirstCheckoutV1/'+emailId);
   const old=(await ref.get()).val();
   const retry=require('./_lib/offer-retry');
   if(old?.until>Date.now()&&!old.usedAt)await retry.refresh(db,emailId,body.product,old);
   const current=(await ref.get()).val();
   return reply(res,200,{state:current?.usedAt?'paid':current?.until>Date.now()?'pending':'available'});
  }
  if(action==='bank-info'||action==='bank-submit'){
   if(action==='bank-info' && await require('./_lib/cart').priceChanged(db,emailId,body.product))
    return reply(res,409,{error:'price_changed'});
   if(action==='bank-info' && require('./_lib/cart').isOffer(body.product)){
    const active=(await db.ref('zamnFirstCheckoutV1/'+emailId).get()).val();
    if(active?.until>Date.now()&&body.selectBank===true){
      const retry=require('./_lib/offer-retry');
      if(!await retry.refresh(db,emailId,body.product,active,undefined,null,true))return reply(res,409,retry.pending(active));
    }
   }
   if(action==='bank-info' && body.gift!==true){
    const {checkoutProduct}=await import('./_lib/zamn-checkout.mjs');
    const item=checkoutProduct(body.product);
    if(item && await require('./_lib/cart').alreadyOwned(db,emailId,item.slug,item.games,false))
     return reply(res,409,{error:'already_owned'});
   }
   return await require('./_lib/bank-transfer').customer(db,emailId,body,(code,data)=>reply(res,code,data));
  }
  if(body.action==='baynana-rounds'){
   const {batchLimit,saveRounds,listRounds}=require('./_lib/baynana-rounds');
   const ref=db.ref('baynanaEmailPlayers/'+emailId+'/rounds');
   if(body.rounds===undefined)return reply(res,200,{ok:true,rounds:await listRounds(ref)});
   if(!Array.isArray(body.rounds)||body.rounds.length>batchLimit)return reply(res,422,{ok:false,error:'invalid_rounds'});
   return reply(res,200,{ok:true,saved:await saveRounds(ref,body.rounds)});
  }
  if(body.action==='baynana-progress'){
   const {byId,readProgress,recordQuestion}=require('./_lib/baynana-progress');
   const customer=db.ref('baynanaEmailPlayers/'+emailId);
   const ref=customer.child('baynana');
   let snapshot;
   if(body.questionId!==undefined){
    const {questionId,roundId,slot}=body;
    if(!byId.has(questionId)||typeof roundId!=='string'||!/^[a-f0-9-]{36}$/i.test(roundId)||typeof slot!=='string'||!/^[0-5]-[0-5]$/.test(slot)){
     return reply(res,422,{ok:false,error:'invalid_question'});
    }
    const receipt=roundId+'_'+slot;
    snapshot=(await ref.transaction(data=>recordQuestion(data||{},questionId,receipt))).snapshot;
   }else snapshot=await ref.get();
   return reply(res,200,{ok:true,...readProgress(snapshot.val()||{})});
  }
  const store=purchaseDatabase();
  let activation=null;
  if(body.action==='activate'){
   const ip=String(req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim();
   const bucket=Math.floor(Date.now()/900000),id=crypto.createHash('sha256').update(ip).digest('hex');
   const limit=await db.ref('activationRateV1/'+id).transaction(v=>{if(v?.bucket===bucket&&v.count>=15)return;return {bucket,count:v?.bucket===bucket?v.count+1:1};});
   if(!limit.committed)return reply(res,429,{ok:false,error:'too_many_attempts'});
   if(typeof body.code==='string' && /^ZAMN/i.test(body.code.trim())){
    const result=await require('./_lib/gifts').redeem(db,emailId,body.code);
    if(result!=='ok')return reply(res,result==='gift_used'?409:422,{ok:false,error:result});
    return reply(res,200,{ok:true,...await readLibrary(db,store,emailId)});
   }
   const entered=digits(body.code),bundle=BUNDLES[entered];
   const gamePath='baynanaEmailPlayers/'+emailId+'/games/';
   let grants;
   if(bundle){
    if(body.slug&&!bundle.games.includes(body.slug))return reply(res,422,{ok:false,error:'invalid_code'});
    grants=bundle.games;
    activation={type:'bundle',id:bundle.id,name:bundle.name,count:bundle.games.length};
   }else{
    const slug=Object.keys(CODES).find(s=>CODES[s]===entered&&(!body.slug||body.slug===s));
    if(!slug)return reply(res,422,{ok:false,error:'invalid_code'});
    grants=[slug];
    activation={type:'game',id:slug};
   }
   const updates=Object.fromEntries(grants.map(slug=>[gamePath+CODES[slug],true]));
   const tracking=await trackingUpdates(db,'email:'+emailId,[activation],'code').catch(()=>{
    console.error('activation tracking: account receipt unavailable');
    return {};
   });
   await db.ref().update({...updates,...tracking});
  }
  return reply(res,200,{ok:true,...await readLibrary(db,store,emailId),...(activation?{activation}:{})});
 }catch{return reply(res,503,{ok:false,error:'activation_unavailable'});}
};
