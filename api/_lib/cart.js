const catalog = require('./zamn-stream-catalog.json');
// Permanent identifiers for saved orders. Append only, never reassign an index.
const games = ['horof-bell','photos-1','fawazeer','guess-link','family-feud','alatrash',
  'top-ten','mn-ana','aljawab-almajhool','guess-person','million','zoom'];

function cartQuote(selection,firstPurchase=true) {
  if (!Array.isArray(selection) || !selection.length || selection.length > games.length ||
      new Set(selection).size !== selection.length || selection.some(s => !games.includes(s))) return null;
  const ids = selection.map(s=>games.indexOf(s));
  const selected = ids.map(i=>games[i]);
  const price = slug=>catalog[slug].halalas;
  if(selected.some(s=>!Number.isSafeInteger(price(s)) || price(s)<=0)) return null;
  // Order matters: adding a fourth, cheaper game must not change the first three.
  const free = firstPurchase && selected.length>=3
    ? selected.slice(0,3).sort((a,b)=>price(a)-price(b)).slice(0,1) : [];
  const paid = selected.filter(s=>!free.includes(s));
  const sum = list=>list.reduce((n,s)=>n+price(s),0);
  const halalas = sum(paid);
  const slug = selected.length===1 ? selected[0] : 'cart1-'+ids.map(i=>i.toString(36)).join('')+'-'+halalas;
  return {slug, games:selected, paid, free, halalas, originalHalalas:sum(selected),
    name:selected.map(s=>catalog[s].name).join('، ')};
}
function cartProduct(slug, historical=false) {
  if(typeof slug!=='string') return null;
  const match=/^cart1-([0-9a-z]{2,12})-([1-9]\d{0,7})$/.exec(slug);
  if(!match) return null;
  const item=cartQuote([...match[1]].map(c=>games[parseInt(c,36)]));
  if(!item)return null;
  if(item.slug===slug)return item;
  const full=cartQuote(item.games,false);
  if(full.slug===slug)return full;
  // Already-issued orders keep their recorded price, never quote it for a new checkout.
  return historical ? {...item,slug,halalas:Number(match[2])} : null;
}
function summary(item) {
  return {slug:item.slug, name:'سلة الألعاب', games:item.games.length, selection:item.games,
    prices:item.games.map(slug=>catalog[slug].halalas),
    free:item.free, halalas:item.halalas, provider:'stream',
    discount:item.free.length ? {originalHalalas:item.originalHalalas,label:'عرض ٣ بسعر لعبتين'} : null};
}

// Use the same effective entitlements (including manual removals) as the library.
async function library(db,uid) {
  const {purchaseDatabase}=require('./baynana-email-database');
  const {readLibrary}=require('./zamn-library');
  return readLibrary(db,purchaseDatabase(),uid);
}
function conflicts(slug,selection,owned){
  const hits=selection.filter(game=>owned.includes(game));
  // A fixed bundle can still unlock new games. A custom cart can be edited.
  return slug.startsWith('cart1-') || hits.length===selection.length ? hits : [];
}
async function alreadyOwned(db,uid,slug,selection,gift){
  if(gift===true)return false;
  return conflicts(slug,selection,(await library(db,uid)).games).length>0;
}
// Keep the firstPurchase response field for cached clients. Only a verified
// redemption recorded by this release counts, never historical purchases.
async function firstPurchase(db,uid){
  return !(await db.ref('zamnFirstCheckoutV1/'+uid+'/usedAt').get()).exists();
}
async function redeemOffer(db,uid,slug,attempt){
  if(!isOffer(slug))return;
  const ref=db.ref('zamnFirstCheckoutV1/'+uid);
  await ref.get();
  const result=await ref.transaction(old=>{
    if(old?.usedAt)return old.attempt===attempt&&old.slug===slug?{...old,receiptPending:false}:undefined;
    return {slug,attempt,usedAt:Date.now(),until:Number.MAX_SAFE_INTEGER};
  });
  if(!result.committed)throw Error('Offer already redeemed by another order');
}
function isOffer(slug){
  return slug==='new-games-offer' || !!cartProduct(slug)?.free.length;
}
async function priceChanged(db,uid,slug){
  const item=cartProduct(slug);
  if(slug!=='new-games-offer' && (!item || item.games.length<3))return false;
  return isOffer(slug)!==(await firstPurchase(db,uid));
}
async function cartStatus(db,uid,{storefront=false}={}){
  // The catalog needs entitlement and offer state only. The cart and checkout
  // always request pending transfers as well.
  const [profile,eligible,records]=await Promise.all([
    library(db,uid),
    firstPurchase(db,uid),
    storefront ? null : require('./customer-bank-orders').customerBankOrders(db,uid)
  ]);
  if(storefront)return {owned:profile.games,firstPurchase:eligible,...(profile.storeAvailable===false?{storeAvailable:false}:{})};
  const pending=new Set(),pendingGifts=new Set();
  for(const order of Object.values(records)){
    if(order?.uid!==uid || order.status!=='pending' || !Array.isArray(order.games))continue;
    for(const game of order.games)(order.gift?pendingGifts:pending).add(game);
  }
  return {owned:profile.games,firstPurchase:eligible,pending:[...pending],pendingGifts:[...pendingGifts]};
}

// Serialize discounted attempts across payment methods. Retries of the same order
// reuse its reservation. A completed redemption is permanent.
async function reserveOffer(db,uid,slug,attempt,conflict={}){
  if(!isOffer(slug))return true;
  const ref=db.ref('zamnFirstCheckoutV1/'+uid);
  const now=Date.now();
  const result=await ref.transaction(old=>{
    if(old?.usedAt)return;
    if(old && old.until>now)return old.attempt===attempt && old.slug===slug ? old : undefined;
    return {attempt,slug,until:now+30*60*1000};
  });
  if(result.committed)return true;
  const hold=result.snapshot?.val();
  const retry=require('./offer-retry');
  // Replace only the exact terminal attempt checked above, without a gap
  // during which a concurrent tab could claim the offer.
  if(hold && await retry.refresh(db,uid,slug,hold,undefined,attempt))return true;
  Object.assign(conflict,retry.pending(hold));
  return false;
}
async function releaseOffer(db,uid,attempt){
  await db.ref('zamnFirstCheckoutV1/'+uid).transaction(old=>!old?.usedAt&&old?.attempt===attempt?null:undefined);
}
module.exports={cartQuote,cartProduct,summary,alreadyOwned,cartStatus,conflicts,firstPurchase,redeemOffer,isOffer,priceChanged,reserveOffer,releaseOffer};
