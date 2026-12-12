const { buildActivationStats } = require('./activation-stats');
const { analyticsAccountId, hasVerifiedCredential, sign } = require('./baynana-email-session');
const { isAdminAccount, ownerEmail } = require('./zamn-admin-session');
const { applyRemovals, collectOrders, emailPurchaseKey, normalizePurchasePhone } = require('./zamn-library');

const ownerPhone = '966591216299';
const ADMIN_GAMES = [{"id":1,"slug":"horof-bell","name":"لعبة حروف","path":"/hrof","code":"1950"},{"id":3,"slug":"photos-1","name":"تحدي الصور","path":"/thdi","code":"116677"},{"id":7,"slug":"fawazeer","name":"فوازير","path":"/fwzr","code":"20026"},{"id":8,"slug":"guess-link","name":"خمن الرابط","path":"/link","code":"20066"},{"id":6,"slug":"family-feud","name":"فاميلي فيود","path":"/family","code":"19009"},{"id":9,"slug":"alatrash","name":"مين الأطرش في الزفة","path":"/atrsh","code":"140004"},{"id":10,"slug":"top-ten","name":"لعبة توب تن","path":"/top10","code":"119900"},{"id":11,"slug":"mn-ana","name":"لعبة من أنا؟","path":"/mnana","code":"191909"},{"id":12,"slug":"aljawab-almajhool","name":"لعبة الجواب المجهول","path":"/aljawab","code":"109010"},{"id":13,"slug":"guess-person","name":"خمن الشخصية","path":"/guess-person","code":"203040"},{"id":14,"slug":"million","name":"من سيربح المليون","path":"/million","code":"506070"},{"id":15,"slug":"zoom","name":"لعبة زوم","path":"/zoom","code":"224433"}];

const timeZone = 'Asia/Riyadh';
const dayFormatter = new Intl.DateTimeFormat('en-CA', {timeZone, year:'numeric', month:'2-digit', day:'2-digit'});
const dayKey = at => dayFormatter.format(new Date(at));
const startOfDay = at => Date.parse(dayKey(at)+'T00:00:00+03:00');
const metric = () => ({total:0,today:0,week:0,month:0,lastAt:null});

function verifiedAccounts(entries) {
  return Object.entries(entries || {}).filter(([id, account]) =>
    /^[a-f0-9]{64}$/.test(id) && hasVerifiedCredential(id, account?.credential));
}

function storeSessions(store) {
  return store.ref('analytics/sessionEvents').orderByKey().limitToLast(5000);
}

function buildCustomerSuggestions(entries, sessions, now = Date.now()) {
  const today = startOfDay(now);
  const isToday = at => Number(at) >= today && Number(at) <= now;
  const visited = new Map();
  for (const session of Object.values(sessions || {})) {
    for (const event of Object.values(session || {})) {
      if (!event?.analyticsId || !['pageview', 'navigation'].includes(event.type) || !isToday(event.at)) continue;
      visited.set(event.analyticsId, Math.max(visited.get(event.analyticsId) || 0, Number(event.at)));
    }
  }

  const suggestions = [];
  for (const [id, account] of verifiedAccounts(entries)) {
    const email = typeof account.email === 'string' ? account.email.trim().toLowerCase() : '';
    if (!emailPurchaseKey(email) || sign('email:'+email) !== id || isAdminAccount(id)) continue;
    const registeredToday = isToday(account.verifiedAt);
    const lastVisit = Math.max(
      isToday(account.lastLogin) ? Number(account.lastLogin) : 0,
      visited.get(analyticsAccountId(id)) || 0
    );
    if (!registeredToday && !lastVisit) continue;
    suggestions.push({email, name:String(account.name || 'لاعب').slice(0,100), registeredToday,
      at:Math.max(registeredToday ? Number(account.verifiedAt) : 0, lastVisit)});
  }
  return suggestions.sort((a,b)=>b.at-a.at).map(({at,...customer})=>customer);
}

async function customerSuggestions(store, accounts) {
  const [entries,sessions] = await Promise.all([accounts.ref('baynanaEmailAuth').get(),storeSessions(store).get()]);
  return buildCustomerSuggestions(entries.val(),sessions.val());
}

const onlineGames = new Map(ADMIN_GAMES.map(game => [String(game.id),game.name]));

function groupOnline(entries, now) {
  const ownerId = analyticsAccountId(sign('email:'+ownerEmail));
  const active = Object.entries(entries || {}).filter(([,entry])=>{
    const at = Number(entry?.lastActivity);
    return entry && at >= now-80000 && at <= now;
  }).sort(([,a],[,b])=>Number(a.lastActivity)-Number(b.lastActivity));
  const accountByVisitor = new Map(active.filter(([,entry])=>entry.analyticsId && entry.visitorId)
    .map(([,entry])=>[entry.visitorId,entry.analyticsId]));
  const people = new Map();
  for (const [key,entry] of active) {
    const account = entry.analyticsId || accountByVisitor.get(entry.visitorId);
    if (account === ownerId || normalizePurchasePhone(entry.phone) === ownerPhone) continue;
    const id = account ? 'account:'+account : 'visitor:'+(entry.visitorId || key);
    const visitor = people.get(id) || {account,game:null,trial:false};
    const game = onlineGames.get(String(entry.currentGameId));
    // Keep the latest open game even if another active tab is browsing.
    if (game) {
      visitor.game = game;
      visitor.trial = entry.entryType === 'trial';
    }
    visitor.lastActivity = Number(entry.lastActivity);
    people.set(id,visitor);
  }
  return [...people.values()];
}

function countOnline(entries, now = Date.now()) {
  return groupOnline(entries,now).length;
}

async function onlinePresence(store, accounts) {
  const entries = (await store.ref('analytics/online').get()).val();
  const visitors = groupOnline(entries,Date.now());
  if (!accounts) return {online:visitors.length};

  const signedIn = new Set(visitors.map(visitor => visitor.account).filter(Boolean));
  const profiles = new Map();
  if (signedIn.size) {
    const entries = (await accounts.ref('baynanaEmailAuth').get()).val();
    for (const [id, profile] of verifiedAccounts(entries)) {
      const analyticsId = analyticsAccountId(id);
      if (!signedIn.has(analyticsId)) continue;
      const email = typeof profile.email === 'string' ? profile.email.trim().toLowerCase() : '';
      profiles.set(analyticsId,{
        name:String(profile.name || 'حساب زامن').slice(0,100),
        email:emailPurchaseKey(email) && sign('email:'+email) === id ? email : ''
      });
    }
  }

  const sessions = visitors.sort((a,b)=>Number(Boolean(b.game))-Number(Boolean(a.game)) || b.lastActivity-a.lastActivity)
    .map(({account,game,trial})=>({profile:profiles.get(account) || null,game,trial}));
  return {online:sessions.length,sessions};
}

function activeCodes(games, orders) {
  const granted = Object.keys(games || {}).filter(code=>games[code] === true);
  const purchased = Object.values(orders || {}).flatMap(order=>Array.isArray(order?.gameCodes) ? order.gameCodes : []);
  return [...granted,...purchased];
}

function customerRegistry(data, emailAccounts) {
  const customers = new Map();
  const linkedPhones = new Map();
  const phoneOrders = new Map();
  const analytics = new Map();
  function make(id, name, phone, email = '') {
    return {id, name:String(name || 'لاعب').slice(0,100), phone, email, isAdmin:phone === ownerPhone,
      codes:new Set(), views:metric(), plays:metric(), lastVisit:null, gameActivity:{}};
  }
  for (const [storedNumber, value] of Object.entries(data.customers || {})) {
    const phone = normalizePurchasePhone(storedNumber);
    if (!phone || !value || typeof value !== 'object') continue;
    const customer = customers.get(phone) || make(phone,value.name,phone);
    customer.lastVisit = Math.max(customer.lastVisit || 0, Number(value.lastLogin) || 0) || null;
    for (const code of activeCodes(value.games,value.purchases)) customer.codes.add(code);
    if (!phoneOrders.has(phone)) phoneOrders.set(phone, []);
    phoneOrders.get(phone).push(value.purchases);
    customers.set(phone, customer);
  }
  const checkoutOrders = [];
  for (const [id, account] of emailAccounts) {
    const owner = 'email:'+id;
    const phone = normalizePurchasePhone(data.links?.[id]);
    const email = emailPurchaseKey(account.email) ? account.email : '';
    const customer = make(owner,account.name,phone,email);
    customer.isAdmin ||= isAdminAccount(id);
    const player = data.players?.[id] || {};
    const lookup = account.purchaseKey || emailPurchaseKey(email);
    customer.lastVisit = Number(account.lastLogin) || Number(account.verifiedAt) || null;
    if (phone) {
      const old = customers.get(phone);
      if (old) {
        customer.codes = old.codes;
        customer.lastVisit = Math.max(customer.lastVisit || 0,old.lastVisit || 0) || null;
        customers.delete(phone);
      }
      linkedPhones.set(phone,owner);
    }
    for (const code of activeCodes(player.games,data.emailOrders?.[lookup])) customer.codes.add(code);
    applyRemovals(customer.codes,player.games,collectOrders(...(phoneOrders.get(phone)||[]),data.emailOrders?.[lookup]));
    for (const purchases of [player.streamPurchases, player.tabbyPurchases]) {
      for (const purchase of Object.values(purchases || {})) checkoutOrders.push({accountId:id,purchase});
    }
    customers.set(owner,customer);
    analytics.set(analyticsAccountId(id),customer);
  }

  function resolve(identity, analyticsId) {
    if (analyticsId && analytics.has(analyticsId)) return analytics.get(analyticsId);
    if (typeof identity === 'string' && identity.startsWith('email:')) return customers.get(identity);
    const phone = normalizePurchasePhone(identity);
    if (!phone) return;
    return customers.get(linkedPhones.get(phone) || phone) || make(phone,'لاعب',phone);
  }

  return {customers,resolve,checkoutOrders};
}

function buildAdminStats(data, now = Date.now()) {
  const todayKey = dayKey(now);
  const today = startOfDay(now);
  const week = today-6*86400000;
  const month = Date.parse(todayKey.slice(0,7)+'-01T00:00:00+03:00');
  const periods = {now,today,week,month};
  const timestamp = value => Number.isFinite(value) && value > 0 && value <= now+300000;
  function increment(metrics, at) {
    if (!timestamp(at)) return;
    metrics.total++;
    if(at>=today)metrics.today++;
    if(at>=week)metrics.week++;
    if(at>=month)metrics.month++;
    metrics.lastAt=Math.max(metrics.lastAt || 0,at);
  }
  const views = metric(), plays = metric(), registrations = metric();
  const visitors = {today:new Set(),week:new Set(),month:new Set()};
  const games = ADMIN_GAMES.map(game=>({...game, views:metric(), plays:metric(), owners:0}));
  const byId = new Map(games.map(game=>[String(game.id),game]));
  const paths = new Map(games.flatMap(game=>[[game.path,game],['/game/'+game.slug,game]]));
  const days = Array.from({length:14},(_,i)=>({day:dayKey(today-(13-i)*86400000),views:0,plays:0}));
  const dayMap = new Map(days.map(day=>[day.day,day]));
  const emailAccounts = verifiedAccounts(data.emailAccounts);
  const {customers,resolve,checkoutOrders} = customerRegistry(data,emailAccounts);
  for (const [id, account] of emailAccounts) {
    if (!customers.get('email:'+id)?.isAdmin) increment(registrations, Number(account.verifiedAt));
  }

  for (const session of Object.values(data.sessions || {})) {
    for (const entry of Object.values(session || {})) {
      if (!entry || !['pageview','navigation'].includes(entry.type) || !timestamp(Number(entry.at))) continue;
      const customer = resolve(entry.phone,entry.analyticsId);
      if (customer?.isAdmin) continue;
      const at = Number(entry.at);
      increment(views,at);
      const visitor = customer?.id || entry.visitorId || entry.sessionId;
      if (visitor) {
        if (at>=today) visitors.today.add(visitor);
        if (at>=week) visitors.week.add(visitor);
        if (at>=month) visitors.month.add(visitor);
      }
      const day = dayMap.get(dayKey(at));
      if (day) day.views++;
      const route = String(entry.path || '').split('?')[0].replace(/\/$/,'') || '/';
      const game = paths.get(route);
      if (game) increment(game.views,at);
      if (customer) {
        increment(customer.views,at);
        customer.lastVisit = Math.max(customer.lastVisit || 0,at);
      }
    }
  }

  for (const entry of Object.values(data.entries || {})) {
    if (!entry || !timestamp(Number(entry.enteredAt))) continue;
    const customer = resolve(entry.phone,entry.analyticsId);
    if (customer?.isAdmin) continue;
    const at = Number(entry.enteredAt);
    increment(plays,at);
    const game = byId.get(String(entry.gameId));
    if (game) increment(game.plays,at);
    const day = dayMap.get(dayKey(at));
    if (day) day.plays++;
    if (customer) {
      increment(customer.plays,at);
      customer.lastVisit = Math.max(customer.lastVisit || 0,at);
      if (game) {
        const activity = customer.gameActivity[game.slug] ||= {name:game.name,count:0,lastAt:null};
        activity.count++;
        activity.lastAt = Math.max(activity.lastAt || 0,at);
      }
    }
  }

  const list = [...customers.values()].map(({codes,...customer})=>{
    const matches = game=>codes.has(game.code) || (game.slug==='photos-1' && (codes.has('1850') || codes.has('17007')));
    const ownedGames = games.filter(matches).map(game=>{
      if (!customer.isAdmin) game.owners++;
      return {slug:game.slug,name:game.name};
    });
    return {...customer,ownedGames,ownedCount:ownedGames.length};
  }).sort((a,b)=>(b.lastVisit || 0)-(a.lastVisit || 0));

  for (const game of games) {
    game.recordedPlayCount = Math.max(game.plays.total,Number(data.totals?.[String(game.id)]?.count) || 0);
  }
  const sessions = Object.keys(data.sessions || {}).length;
  const playEntries = Object.keys(data.entries || {}).length;
  const visible = list.filter(customer=>!customer.isAdmin);
  const receipts = [...Object.values(data.activations || {}), ...Object.values(data.accountActivations || {})];
  return {
    activations:buildActivationStats(receipts,games,periods,resolve,checkoutOrders),
    generatedAt:now,timeZone,periods:{today,week,month},views,plays,registrations,
    uniqueVisitors:Object.fromEntries(Object.entries(visitors).map(([period,ids])=>[period,ids.size])),
    online:countOnline(data.online,now),
    customerCount:visible.length,emailAccountCount:visible.filter(customer=>customer.id.startsWith('email:')).length,
    totalOwnerships:visible.reduce((total,customer)=>total+customer.ownedCount,0),
    customers:list,games,days,
    coverage:{sessions,playEntries,limited:sessions>=5000 || playEntries>=50000,
      customerViewsFrom:'الزيارات السابقة المرتبطة بالجوال محفوظة. ربط زيارات وتشغيل حسابات الإيميل يبدأ من تحديث التتبّع.'}
  };
}

async function adminStats(store, accounts) {
  const refs = {
    customers:store.ref('customers'),
    sessions:storeSessions(store),
    entries:store.ref('analytics/gameEntryLogs').orderByKey().limitToLast(50000),
    totals:store.ref('analytics/gameEntries'),
    online:store.ref('analytics/online'),
    activations:store.ref('activationReceiptsV1'),
    emailAccounts:accounts.ref('baynanaEmailAuth'),
    links:accounts.ref('zamnPurchaseLinks/accounts'),
    emailOrders:store.ref('emailPurchasesV1'),
    accountActivations:accounts.ref('activationReceiptsV1')
  };
  const data = Object.fromEntries(await Promise.all(
    Object.entries(refs).map(async ([key,ref])=>[key,(await ref.get()).val()])
  ));
  data.players = {};
  const verified = verifiedAccounts(data.emailAccounts);
  // Read only the library and its payment receipts, avoiding each player's game and round data.
  for (let offset=0;offset<verified.length;offset+=32) {
    await Promise.all(verified.slice(offset,offset+32).map(async ([id])=>{
      const ref = accounts.ref('baynanaEmailPlayers/'+id);
      const [games, streamPurchases, tabbyPurchases] = await Promise.all([
        ref.child('games').get(), ref.child('zamnStreamPurchases').get(), ref.child('zamnTabbyPurchases').get()
      ]);
      data.players[id] = { games: games.val(), streamPurchases: streamPurchases.val(), tabbyPurchases: tabbyPurchases.val() };
    }));
  }
  return buildAdminStats(data);
}

module.exports = { ADMIN_GAMES, adminStats, buildAdminStats, buildCustomerSuggestions, countOnline, customerSuggestions, onlinePresence };
