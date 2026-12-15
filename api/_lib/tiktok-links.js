const crypto=require('crypto');
const events=['visit','games',...require('./bio-games').ids,'offer','whatsapp','packages','contact','home'];
const platforms=['tiktok','twitter','instagram'];
const path=source=>'analytics/zamnLinks/'+source;
function today(){return new Date(Date.now()+10800000).toISOString().slice(0,10)}
async function track(db,key,req,event,increment,source='tiktok'){
  if(!platforms.includes(source))return 400;
  const root=path(source);
  if(!events.includes(event))return 400;
  const ip=String(req.headers['x-real-ip']||req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim();
  const slot=crypto.createHmac('sha256',key).update('bio:'+ip).digest('hex').slice(0,4);
  const bucket=Math.floor(Date.now()/60000);
  const check=await db.ref('analytics/zamnLinksLimits/'+slot).transaction(old=>{
    const count=old?.bucket===bucket?old.count:0;
    if(count>=90)return;
    return {bucket,count:count+1};
  });
  if(!check.committed)return 429;
  await db.ref(root).update({['total/'+event]:increment(1),['days/'+today()+'/'+event]:increment(1)});
  return 200;
}
async function stats(db,source='tiktok',day=today()){
  const root=path(source);
  const read=async path=>(await db.ref(root+'/'+path).get()).val()||{};
  const [total,daily]=await Promise.all([read('total'),read('days/'+day)]);
  const {resetAt,...counts}=total;
  return {ok:true,total:counts,daily,day,resetAt:resetAt||null};
}
async function resetVisits(db,source='tiktok'){
  if(!platforms.includes(source))return {ok:false};
  const root=path(source);
  const at=Date.now();
  await db.ref(root).update({'total/visit':0,['days/'+today()+'/visit']:0,'total/resetAt':at});
  return {ok:true,resetAt:at};
}
async function overview(db){
  const day=today();
  const results=await Promise.all(platforms.map(async source=>[source,await stats(db,source,day)]));
  return {ok:true,platforms:Object.fromEntries(results)};
}
module.exports={track,stats,resetVisits,overview};
