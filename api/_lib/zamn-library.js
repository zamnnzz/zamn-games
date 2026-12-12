const crypto = require('node:crypto');
const { CODES } = require('./activation-catalog');

const links = 'zamnPurchaseLinks';
const gameCodes = new Set([...Object.values(CODES), '1850', '17007']);

function emailPurchaseKey(value) {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ? crypto.createHash('sha256').update(email).digest('hex') : null;
}

function linkedPhone(db, id) {
  return db.ref(links + '/accounts/' + id).get().then(snap => snap.val());
}

function normalizePurchasePhone(value) {
  if (typeof value !== 'string' || value.length > 32 || !/^[+\d٠-٩۰-۹() .-]+$/.test(value.trim())) return null;
  let phone = value.replace(/[٠-٩۰-۹]/g, digit => String('٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'.indexOf(digit) % 10)).replace(/\D/g, '');
  if (phone.startsWith('00')) phone = phone.slice(2);
  if (/^05\d{8}$/.test(phone)) phone = '966' + phone.slice(1);
  else if (/^5\d{8}$/.test(phone)) phone = '966' + phone;
  return /^[1-9]\d{9,14}$/.test(phone) ? phone : null;
}

function purchasePhoneKeys(phone) {
  const number = normalizePurchasePhone(phone);
  const national = /^966(5\d{8})$/.exec(number)?.[1];
  if (!national) return [phone];
  return [...new Set([phone, number, '0' + national, national])];
}

async function readPhoneEntries(store, phone, field) {
  if (!store || !phone) return [];
  return Promise.all(purchasePhoneKeys(phone).map(key =>
    store.ref('customers/' + key + '/' + field).get().then(snap => snap.val())
  ));
}

function orderCodes(orders) {
  return Object.values(orders || {}).flatMap(order => Array.isArray(order?.gameCodes) ? order.gameCodes : []);
}

function grantCodes(grants) {
  return Object.keys(grants || {}).filter(code => grants[code] === true);
}

async function hasPhonePurchases(store, phone) {
  const [grants, orders] = await Promise.all([
    readPhoneEntries(store, phone, 'games'), readPhoneEntries(store, phone, 'purchases')
  ]);
  return [...grants.flatMap(grantCodes), ...orders.flatMap(orderCodes)].some(code => gameCodes.has(code));
}

function phoneClaimedByAnother(state, id, phone, keys) {
  return keys.some(key => state?.phones?.[key] && state.phones[key] !== id) ||
    Object.entries(state?.accounts || {}).some(([account, linked]) => account !== id && normalizePurchasePhone(linked) === phone);
}

function recoveryRequestRef(db, id) {
  return db.ref(links + '/requests/' + id);
}

async function purchaseRecoveryStatus(db, id) {
  const [phone, request] = await Promise.all([
    linkedPhone(db, id),
    recoveryRequestRef(db, id).get().then(snap => snap.val())
  ]);
  return phone ? 'approved' : request?.status || 'available';
}

async function requestPhoneRecovery(db, id, phone) {
  const credential = (await db.ref('baynanaEmailAuth/' + id).get()).val();
  if (!credential?.credential?.hash) return {error: 'login_required'};

  const now = Date.now();
  const request = {
    requestId: crypto.randomUUID(), phone, createdAt: now,
    name: String(credential.name || 'لاعب').slice(0, 40),
    email: emailPurchaseKey(credential.email) ? credential.email : '',
    status: 'pending',
    notification: {status: 'pending'}
  };
  const result = await db.ref(links).transaction(current => {
    const state = current || {};
    const previous = state.requests?.[id];
    if (state.accounts?.[id] || previous?.status === 'approved' || previous?.status === 'pending') return;
    if (previous?.reviewedAt && now - previous.reviewedAt < 15 * 60 * 1000) return;
    return {
      ...state,
      requests: {...state.requests, [id]: request},
      pendingRequests: {...state.pendingRequests, [id]: request.requestId}
    };
  });
  const state = result.snapshot.val();
  const saved = state?.requests?.[id];
  if (state?.accounts?.[id] || saved?.status === 'approved') return {status: 'approved'};
  if (saved?.status === 'pending') return {status: 'pending', request: saved, created: saved.requestId === request.requestId};
  return {error: 'recovery_retry_later'};
}

async function listRecoveryRequests(db, after = '') {
  let query = db.ref(links + '/pendingRequests').orderByKey();
  if (after) query = query.startAt(after);
  const snapshot = await query.limitToFirst(after ? 51 : 50).get();
  const ids = Object.keys(snapshot.val() || {}).sort().filter(id => id !== after);
  const entries = await Promise.all(ids.map(async id => {
    const request = (await recoveryRequestRef(db, id).get()).val();
    return request?.status === 'pending' ? {id, ...request} : null;
  }));
  return {requests: entries.filter(Boolean), nextCursor: ids.length === 50 ? ids.at(-1) : null};
}

async function reviewPhoneRecovery(db, store, id, requestId, decision) {
  const request = (await recoveryRequestRef(db, id).get()).val();
  if (request?.requestId !== requestId) return 'request_not_found';
  if (request.status !== 'pending') return request.status === decision ? null : 'request_closed';

  const phone = normalizePurchasePhone(request.phone);
  if (decision === 'approved') {
    if (!store) return 'purchase_unavailable';
    if (!phone || !await hasPhonePurchases(store, phone)) return 'no_matching_purchases';
    const credential = (await db.ref('baynanaEmailAuth/' + id + '/credential').get()).val();
    if (!credential?.hash) return 'account_not_found';
  }
  const phoneKeys = phone ? purchasePhoneKeys(phone) : [];
  const reviewedAt = Date.now();
  const result = await db.ref(links).transaction(state => {
    if (state === null) return null;
    const saved = state.requests?.[id];
    if (saved?.requestId !== requestId || saved.status !== 'pending') return;
    if (decision === 'approved' && (state.accounts?.[id] || phoneClaimedByAnother(state, id, phone, phoneKeys))) return;
    const pendingRequests = {...state.pendingRequests};
    delete pendingRequests[id];
    return {
      ...state,
      pendingRequests,
      requests: {...state.requests, [id]: {...saved, status: decision, reviewedAt}},
      ...(decision === 'approved' ? {
        accounts: {...state.accounts, [id]: phone},
        phones: {...state.phones, [phone]: id}
      } : {})
    };
  });
  const state = result.snapshot.val();
  const saved = state?.requests?.[id];
  if (saved?.requestId !== requestId) return 'request_not_found';
  if (saved.status === decision) return null;
  if (saved.status !== 'pending') return 'request_closed';
  return 'phone_already_linked';
}

// A direct grant overwrites a removal. Only orders present at removal stay suppressed.
function matchingOrders(orders, code) {
  const keys = code === CODES['photos-1'] ? [code,'1850','17007'] : [code];
  return Object.keys(orders).filter(id => keys.some(key => orders[id].includes(key)));
}

function collectOrders(...sources) {
  const orders = Object.create(null);
  for (const source of sources) {
    for (const [id,order] of Object.entries(source || {})) {
      if (Array.isArray(order?.gameCodes)) (orders[id] ||= []).push(...order.gameCodes);
    }
  }
  return orders;
}

function applyRemovals(codes, direct, orders) {
  for (const code of Object.values(CODES)) {
    const removal = direct?.[code];
    if (removal?.revoked !== true) continue;
    const previous = new Set(removal.orders || []);
    if (matchingOrders(orders,code).some(id=>!previous.has(id))) continue;
    codes.delete(code);
    if (code === CODES['photos-1']) {
      codes.delete('1850');
      codes.delete('17007');
    }
  }
}

async function readLibrary(db, store, id, removalCode) {
  const [phone, direct, purchaseKey] = await Promise.all([
    linkedPhone(db, id),
    db.ref('baynanaEmailPlayers/' + id + '/games').get().then(snap => snap.val()),
    store ? db.ref('baynanaEmailAuth/' + id + '/purchaseKey').get().then(snap => snap.val()) : null
  ]);
  let key = purchaseKey;
  if (store && !key) {
    const legacyEmail = (await db.ref('baynanaEmailPlayers/' + id + '/email').get()).val();
    key = emailPurchaseKey(legacyEmail);
  }
  const [oldGames, phoneOrders, emailOrders] = await Promise.all([
    readPhoneEntries(store, phone, 'games'),
    readPhoneEntries(store, phone, 'purchases'),
    store && key ? store.ref('emailPurchasesV1/' + key).get().then(snap => snap.val()) : null
  ]);
  const codes = new Set([...phoneOrders.flatMap(orderCodes), ...orderCodes(emailOrders), ...[direct, ...oldGames].flatMap(grantCodes)]);
  if (codes.has('1850') || codes.has('17007')) codes.add(CODES['photos-1']);
  const orders = collectOrders(...phoneOrders,emailOrders);
  applyRemovals(codes,direct,orders);
  return { hasStoreOrders:Object.keys(orders).length>0, ...(removalCode ? {priorOrders:matchingOrders(orders,removalCode)} : {}), games: Object.keys(CODES).filter(slug => codes.has(CODES[slug])), phoneLinked: Boolean(phone), storeAvailable: Boolean(store) };
}

module.exports = { applyRemovals, collectOrders, emailPurchaseKey, linkedPhone, listRecoveryRequests, normalizePurchasePhone, purchaseRecoveryStatus, readLibrary, recoveryRequestRef, requestPhoneRecovery, reviewPhoneRecovery };
