'use strict';
const {createHash}=require('node:crypto');
const {CODES}=require('./activation-catalog');
const {ADMIN_GAMES}=require('./game-metrics-catalog');
const {generateCode}=require('./gifts');
const games=ADMIN_GAMES.filter(g=>Object.hasOwn(CODES,g.slug)).map(({slug,name})=>({slug,name}));
const root='zamnAdminGameCodesV1';
const page=15;

async function status(db,row){
  const hash=createHash('sha256').update(row.code).digest('hex');
  const uid=(await db.ref('zamnGiftClaimsV1/'+hash).get()).val();
  if(!uid)return row;
  const player='baynanaEmailPlayers/'+uid+'/';
  const usedAt=(await db.ref(player+'zamnGiftRedemptions/'+hash).get()).val();
  if(!usedAt)return {...row,pending:true};
  const email=(await db.ref('baynanaEmailAuth/'+uid+'/email').get()).val()
    || (await db.ref(player+'email').get()).val();
  return {...row,usedAt,email:email||null};
}

async function manage(db,{operation,game,before,length},reply){
  const ref=db.ref(root);
  if(operation==='create'){
    if(!games.some(g=>g.slug===game))return reply(422,{error:'invalid_game'});
    if(!Number.isInteger(length)||length<8||length>28)return reply(422,{error:'invalid_length'});
    const id=ref.push().key;
    let code, hash;
    for(let attempt=0;attempt<5;attempt++){
      code=generateCode(length);
      hash=createHash('sha256').update(code).digest('hex');
      const reserved=await db.ref('zamnAdminCodeLocksV1/'+hash).transaction(old=>old==null?id:undefined);
      if(reserved.committed && !(await db.ref('zamnGiftIssuesV1/'+hash).get()).exists())break;
      code=null;
    }
    if(!code)return reply(503,{error:'retry'});
    const row={code,game,createdAt:Date.now()};
    await db.ref().update({[root+'/'+id]:row,['zamnGiftIssuesV1/'+hash]:{games:[game]}});
    return reply(200,{row});
  }
  if(operation!=='list'||(before!=null&&!/^[\w-]{20}$/.test(String(before))))return reply(422,{error:'invalid_request'});
  let query=ref.orderByKey();
  if(before)query=query.endBefore(before);
  const snapshot=await query.limitToLast(page+1).get();
  const entries=[];
  snapshot.forEach(child=>{entries.unshift([child.key,child.val()]);});
  const next=entries.length>page?entries[page-1][0]:null;
  const rows=await Promise.all(entries.slice(0,page).map(([,row])=>status(db,row)));
  return reply(200,{games,rows,next});
}
module.exports={manage};
