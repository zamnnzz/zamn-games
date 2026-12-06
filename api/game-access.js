const crypto = require('crypto');
const {emailDatabase,purchaseDatabase}=require('./_lib/baynana-email-database');
const {readSession,isCurrentSession}=require('./_lib/baynana-email-session');
const {CODES,BUNDLES}=require("./_lib/activation-catalog");
const {trackingUpdates}=require("./_lib/activation-tracking");
const {normalizePurchasePhone,requestPhoneRecovery,recoveryRequestRef,readLibrary}=require("./_lib/zamn-library");
const {sendRecoveryNotification}=require("./_lib/zamn-notifications");
function digits(v){return String(v||'').replace(/[٠-٩]/g,d=>'0123456789'['٠١٢٣٤٥٦٧٨٩'.indexOf(d)]).replace(/[۰-۹]/g,d=>'0123456789'['۰۱۲۳۴۵۶۷۸۹'.indexOf(d)]).replace(/\D/g,'');}
function reply(res,status,data){res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json; charset=utf-8');res.status(status).end(JSON.stringify(data));}
module.exports=async function(req,res){
 if(req.method!=='POST')return reply(res,405,{ok:false,error:'method_not_allowed'});
 try{
  const origin=req.headers.origin;
  if(origin){let host;try{host=new URL(origin).host;}catch{return reply(res,403,{ok:false,error:'forbidden'});}if(host!==req.headers.host)return reply(res,403,{ok:false,error:'forbidden'});}
  const body=typeof req.body==='string'?JSON.parse(req.body):req.body||{};
  const {action}=body;
  if(!['library','activate','recover-purchases','skip-recovery','baynana-progress','baynana-rounds','family-feud-progress','photos-progress','million-progress','guess-person-progress','zoom-progress','mn-ana-progress'].includes(action)){
   return reply(res,422,{ok:false,error:'invalid_action'});
  }
  const session=readSession(req);
  if(!session || (body.emailAccount && body.emailAccount!=='email:'+session.id)){
   return reply(res,401,{ok:false,error:'login_required'});
  }
  const db=emailDatabase();
  if(!await isCurrentSession(db,session))return reply(res,401,{ok:false,error:'login_required'});
  const emailId=session.id;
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
  if(action==='skip-recovery')return reply(res,200,{ok:true});
  if(action==='recover-purchases'){
   const phone=normalizePurchasePhone(body.phone);
   if(!phone)return reply(res,422,{ok:false,error:'invalid_phone'});
   const {error,status,request,created}=await requestPhoneRecovery(db,emailId,phone);
   if(error)return reply(res,error==='login_required'?401:429,{ok:false,error});
   if(created){
    await sendRecoveryNotification(recoveryRequestRef(db,emailId),request.requestId)
     .catch(()=>console.error('purchase recovery notification: dispatch_failed'));
   }
   return reply(res,created?201:200,{ok:true,recoveryStatus:status});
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
