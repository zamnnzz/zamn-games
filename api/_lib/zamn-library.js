const crypto = require('node:crypto');
const { CODES } = require('./activation-catalog');

const links = 'zamnPurchaseLinks';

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

async function purchaseRecoveryAvailable(db, id) {
  const [legacy, decision] = await Promise.all([
    linkedPhone(db, id),
    db.ref(links + '/recoveries/' + id).get().then(snap => snap.val())
  ]);
  return !legacy && !decision;
}

async function recoverPurchases(db, store, id, phone) {
  const credential = (await db.ref('baynanaEmailAuth/' + id).get()).val();
  if (!credential?.offersPurchaseRecovery) return 'recovery_closed';
  const ref = db.ref(links);
  const previous = (await ref.child('recoveries/' + id).get()).val();
  if (previous) return (previous.phone || null) === phone ? null : 'recovery_closed';
  if (await linkedPhone(db, id)) return 'recovery_closed';

  if (phone) {
    if (!store) return 'purchase_unavailable';
    const bucket = Math.floor(Date.now() / 900000);
    const quota = await db.ref('zamnPurchaseRecoveryQuota/' + id).transaction(current => {
      const count = current?.bucket === bucket ? current.count : 0;
      return count < 12 ? { bucket, count: count + 1 } : undefined;
    });
    if (!quota.committed) return 'too_many_attempts';
    if (!credential.purchaseKey) return 'no_matching_purchases';
    const [byEmail, byPhone] = await Promise.all([
      store.ref('emailPurchasesV1/' + credential.purchaseKey).get().then(snap => snap.val()),
      store.ref('customers/' + phone + '/purchases').get().then(snap => snap.val())
    ]);
    // Only store-recorded orders qualify. Unrelated games on the legacy profile stay there.
    const matched = Object.entries(byEmail || {}).some(([orderId, order]) => {
      const phoneCodes = Object.hasOwn(byPhone || {}, orderId) && byPhone[orderId]?.gameCodes;
      return Array.isArray(phoneCodes) && Array.isArray(order?.gameCodes) &&
        order.gameCodes.some(code => phoneCodes.includes(code));
    });
    if (!matched) return 'no_matching_purchases';
  }

  const result = await ref.transaction(current => {
    const { accounts = {}, phones = {}, recoveries = {} } = current || {};
    if (accounts[id] || recoveries[id] || (phone && phones[phone] && phones[phone] !== id)) return;
    const decision = phone ? { phone } : { skipped: true };
    return {
      ...current,
      phones: phone ? { ...phones, [phone]: id } : phones,
      recoveries: { ...recoveries, [id]: decision }
    };
  });
  const state = result.snapshot.val();
  const decision = state?.recoveries?.[id];
  if (decision && (decision.phone || null) === phone) return null;
  return decision || state?.accounts?.[id] ? 'recovery_closed' : 'phone_already_linked';
}

async function readLibrary(db, store, id) {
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
    store && phone ? store.ref('customers/' + phone + '/games').get().then(snap => snap.val()) : null,
    store && phone ? store.ref('customers/' + phone + '/purchases').get().then(snap => snap.val()) : null,
    store && key ? store.ref('emailPurchasesV1/' + key).get().then(snap => snap.val()) : null
  ]);
  const codes = new Set([...Object.values(phoneOrders || {}), ...Object.values(emailOrders || {})]
    .flatMap(order => Array.isArray(order?.gameCodes) ? order.gameCodes : []));
  for (const grants of [direct, oldGames]) {
    for (const [code, enabled] of Object.entries(grants || {})) {
      if (enabled === true) codes.add(code);
    }
  }
  if (codes.has('1850') || codes.has('17007')) codes.add(CODES['photos-1']);
  return { games: Object.keys(CODES).filter(slug => codes.has(CODES[slug])), phoneLinked: Boolean(phone), storeAvailable: Boolean(store) };
}

module.exports = { emailPurchaseKey, linkedPhone, normalizePurchasePhone, purchaseRecoveryAvailable, recoverPurchases, readLibrary };
