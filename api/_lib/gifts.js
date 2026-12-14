const {randomBytes,createHash}=require('node:crypto');
const {CODES}=require('./activation-catalog');
const digest=code=>createHash('sha256').update(code).digest('hex');
const claimPath=hash=>'zamnGiftClaimsV1/'+hash;

function generateCode(length){
  const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const chars=Array.from(randomBytes(length),n=>alphabet[n%32]).join('');
  return 'ZAMN-'+chars.match(/.{1,4}/g).join('-');
}

// Reserve once per verified purchase. Only the atomic payment update publishes the gift.
async function issue(db,updates,source,id,buyer,games){
  if(!games.length || games.some(game=>!Object.hasOwn(CODES,game))) throw Error('Invalid gift');
  const proposal=generateCode(20);
  const reservation=db.ref('zamnGiftReservationsV1/'+source+'_'+id);
  const {snapshot}=await reservation.transaction(old=>old??{code:proposal,buyer,games});
  const saved=snapshot.val();
  if(saved.buyer!==buyer) throw Error('Gift owner mismatch');
  updates['zamnGiftIssuesV1/'+digest(saved.code)]={games:saved.games};
  return saved.code;
}
async function used(db,code){
  const hash=digest(code);
  const uid=(await db.ref(claimPath(hash)).get()).val();
  return !!uid && !!(await db.ref('baynanaEmailPlayers/'+uid+'/zamnGiftRedemptions/'+hash).get()).val();
}
async function redeem(db,uid,input){
  const flat=input.toUpperCase().replace(/[\s-]/g,'');
  if(!/^ZAMN[A-Z2-9]{8,28}$/.test(flat)) return 'invalid_code';
  const hash=digest(flat.match(/.{1,4}/g).join('-'));
  const gift=(await db.ref('zamnGiftIssuesV1/'+hash).get()).val();
  if(!gift?.games?.length || gift.games.some(g=>!Object.hasOwn(CODES,g))) return 'invalid_code';
  // Only the winning account can retry an interrupted grant.
  const claim=await db.ref(claimPath(hash)).transaction(old=>old??uid);
  if(claim.snapshot.val()!==uid) return 'gift_used';
  const result=await db.ref('baynanaEmailPlayers/'+uid).transaction(player=>{
    player??={};
    if(player.zamnGiftRedemptions?.[hash]) return;
    player.games??={};
    for(const game of gift.games) player.games[CODES[game]]=true;
    player.zamnGiftRedemptions??={};
    player.zamnGiftRedemptions[hash]=Date.now();
    return player;
  });
  return result.committed?'ok':'gift_used';
}
module.exports={issue,redeem,used,generateCode};
