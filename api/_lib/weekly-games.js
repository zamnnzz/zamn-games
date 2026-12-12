const {normalizePurchasePhone}=require('./zamn-library');
const DAY=86400000, WEEK=7*DAY, HALF_HOUR=1800000;
// Wednesday, 00:00 in Riyadh, immediately before the Unix epoch.
const anchor=Date.UTC(1969,11,30,21);
function period(now){
  const end=anchor+Math.floor((now-anchor)/WEEK)*WEEK;
  return {start:end-WEEK,end,next:end+WEEK};
}
function rank(entries,week,games,admin,ownerPhone){
  const valid=new Map(games.map(g=>[String(g.id),g.slug]));
  const counts=new Map(),last=new Map();
  for(const row of Object.values(entries||{}).filter(e=>e?.entryType==='owned'&&
      e.enteredAt>=week.start&&e.enteredAt<week.end).sort((a,b)=>a.enteredAt-b.enteredAt)){
    const slug=valid.get(String(row.gameId));
    const phone=normalizePurchasePhone(row.phone);
    const who=row.analyticsId||phone;
    if(!slug||!who||row.analyticsId===admin||(phone&&phone===ownerPhone))continue;
    const key=slug+':'+who;
    if(row.enteredAt-last.get(key)<HALF_HOUR)continue;
    last.set(key,Number(row.enteredAt));
    const score=counts.get(slug)||{slug,plays:0,players:new Set()};
    score.plays++;score.players.add(who);counts.set(slug,score);
  }
  return [...counts.values()].sort((a,b)=>b.plays-a.plays||b.players.size-a.players.size||
    a.slug.localeCompare(b.slug)).slice(0,3).map(g=>g.slug);
}
// Firebase push IDs encode the client timestamp in their first eight characters.
// Allow for clock skew, then filter strictly by the server's enteredAt timestamp.
function prefix(ms){
  let key='';
  for(let i=0;i<8;i++){
    key='-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz'[ms%64]+key;
    ms=Math.floor(ms/64);
  }
  return key;
}
let cached;
async function weekly(db,now=Date.now()){
  const week=period(now);
  if(cached?.end!==week.end){
    const {ADMIN_GAMES,ownerPhone}=require('./game-metrics-catalog');
    const {analyticsAccountId,sign}=require('./baynana-email-session');
    const {ownerEmail}=require('./zamn-admin-session');
    const owner=analyticsAccountId(sign('email:'+ownerEmail));
    const query=db.ref('analytics/gameEntryLogs').orderByKey()
      .startAt(prefix(week.start-DAY)).endAt(prefix(week.end+DAY));
    const task=query.get().then(s=>rank(s.val(),week,ADMIN_GAMES,owner,ownerPhone));
    cached={end:week.end,task};
    task.catch(()=>{if(cached?.task===task)cached=null});
  }
  const slugs=await cached.task;
  return {slugs:slugs.length===3?slugs:[],next:week.next,now};
}
module.exports={weekly,rank,period,prefix};
