import { createHmac, timingSafeEqual } from 'node:crypto';
import { createRequire } from 'node:module';
import { priceInHalalas, uuid } from './_lib/zamn-stream-client.mjs';

const require = createRequire(import.meta.url);
const { CODES, BUNDLES } = require('./_lib/activation-catalog');
const { isCurrentSession, readSession } = require('./_lib/baynana-email-session');
const catalog = require('./_lib/zamn-stream-catalog.json');

const product = 'bundle-complete';
const item = catalog[product];
const games = Object.values(BUNDLES).find(bundle => bundle.id === 'complete').games;
const price = (item.halalas / 100).toFixed(2);
const orders = 'zamnTabbyTestOrdersV1';
const apiOrigin = 'https://api.tabby.sa';
const reply = (body, status = 200) => Response.json(body, {
  status, headers: { 'Cache-Control': 'no-store' }
});

function config(env) {
  const key = env.TABBY_SECRET_KEY;
  // Both checkout and the account library must use the same, isolated test database.
  if (env.VERCEL_ENV !== 'preview' || !key?.startsWith('sk_test_') ||
      !env.TABBY_TEST_DATABASE_URL || env.BAYNANA_EMAIL_FIREBASE_URL !== env.TABBY_TEST_DATABASE_URL ||
      !env.BAYNANA_EMAIL_FIREBASE_CREDENTIALS || !env.BAYNANA_EMAIL_SECRET) return null;
  return { key, merchant: env.TABBY_MERCHANT_CODE || 'ZACGL' };
}

function checkoutUrl(value) {
  try {
    const url = new URL(value);
    return ['https://checkout.tabby.ai', 'https://checkout.tabby.sa'].includes(url.origin) &&
      !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

async function tabby(settings, path, body) {
  const response = await fetch(apiOrigin + path, {
    method: body ? 'POST' : 'GET', redirect: 'error',
    headers: { Authorization: 'Bearer ' + settings.key, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body), signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw Object.assign(new Error('Tabby request failed'), { status: response.status });
  return response.json();
}

function checkoutBody(origin, orderId, merchant) {
  const callback = outcome => {
    const url = new URL('/checkout/', origin);
    url.search = new URLSearchParams({ product, provider: 'tabby', order: orderId, return: outcome });
    return url.href;
  };
  // These are Tabby's documented KSA success credentials and a fictional delivery address.
  return {
    payment: {
      amount: price, currency: 'SAR', description: item.name,
      buyer: { name: 'Zamn Test Customer', email: 'otp.success@tabby.ai', phone: '+966500000001' },
      shipping_address: { city: 'Riyadh', address: 'Digital order - test only', zip: '12211' },
      order: {
        reference_id: orderId,
        items: [{ title: item.name, quantity: 1, unit_price: price, category: 'Video Games' }]
      },
      buyer_history: { registered_since: new Date().toISOString(), loyalty_level: 0 },
      order_history: []
    },
    merchant_code: merchant, lang: 'ar',
    merchant_urls: { success: callback('success'), cancel: callback('cancel'), failure: callback('failure') }
  };
}

async function createCheckout(db, settings, account, orderId, origin) {
  const ref = db.ref(orders + '/' + orderId);
  const now = Date.now();
  const reserved = await ref.transaction(current => current === null
    ? { account, state: 'creating', createdAt: now }
    : undefined);
  const order = reserved.snapshot.val();
  if (order?.account !== account) return reply({ error: 'invalid_order' }, 404);
  if (!reserved.committed) {
    if (order.state === 'paid') return reply({ state: 'paid', product, games });
    if (order.state === 'ready' && order.createdAt + 30 * 60000 > now && checkoutUrl(order.url)) {
      return reply({ url: order.url });
    }
    const pending = order.state === 'creating' && order.createdAt + 30000 > now;
    return reply({ error: pending ? 'checkout_pending' : 'new_attempt_required' }, 409);
  }
  const bucket = Math.floor(now / 900000);
  const limit = await db.ref('zamnTabbyTestLimitsV1/' + account).transaction(current => {
    const count = current?.bucket === bucket ? current.count : 0;
    if (count < 12) return { bucket, count: count + 1 };
  });
  if (!limit.committed) {
    await ref.update({ state: 'failed' });
    return reply({ error: 'rate_limited' }, 429);
  }
  try {
    const result = await tabby(settings, '/api/v2/checkout', checkoutBody(origin, orderId, settings.merchant));
    const url = checkoutUrl(result.configuration?.available_products?.installments?.[0]?.web_url);
    if (result.status !== 'created' || !uuid(result.payment?.id) || !url) {
      await ref.update({ state: 'failed' });
      return reply({ error: 'tabby_unavailable_for_order' }, 422);
    }
    await ref.update({ state: 'ready', url, paymentId: result.payment.id });
    return reply({ url });
  } catch {
    await ref.update({ state: 'failed' });
    return reply({ error: 'checkout_unavailable' }, 503);
  }
}

function verified(payment, orderId, paymentId) {
  return payment.id === paymentId && payment.order?.reference_id === orderId &&
    payment.currency === 'SAR' && payment.is_test !== false && priceInHalalas(payment.amount) === item.halalas;
}

function captured(payment) {
  return payment.status?.toUpperCase() === 'CLOSED' &&
    payment.captures?.length === 1 && priceInHalalas(payment.captures[0].amount) === item.halalas &&
    !payment.refunds?.length;
}

async function settle(db, settings, orderId, order) {
  if (order.state === 'paid') return 'paid';
  if (order.state !== 'ready' || !uuid(order.paymentId)) return 'pending';
  const path = '/api/v2/payments/' + order.paymentId;
  let payment = await tabby(settings, path);
  if (!verified(payment, orderId, order.paymentId)) throw new Error('Tabby order mismatch');
  const status = payment.status?.toUpperCase();
  if (['REJECTED', 'EXPIRED'].includes(status) || payment.is_expired) {
    await db.ref(orders + '/' + orderId).update({ state: 'failed' });
    return 'failed';
  }
  if (status === 'AUTHORIZED') {
    try {
      await tabby(settings, path + '/captures', { amount: price, reference_id: 'capture-' + orderId });
    } catch (error) {
      // Another request may already have captured this order.
      if (![400, 409].includes(error.status)) throw error;
    }
    payment = await tabby(settings, path);
  }
  if (!verified(payment, orderId, order.paymentId) || !captured(payment)) return 'pending';

  const gameCodes = games.map(game => CODES[game]);
  if (gameCodes.some(code => !code)) throw new Error('Missing game activation code');
  const orderPath = orders + '/' + orderId;
  const player = 'baynanaEmailPlayers/' + order.account;
  const updates = {
    [orderPath + '/state']: 'paid',
    [player + '/zamnTabbyTestPurchases/' + orderId]: {
      gameCodes, product, halalas: item.halalas, currency: 'SAR', paymentId: order.paymentId
    }
  };
  for (const code of gameCodes) updates[player + '/games/' + code] = true;
  await db.ref().update(updates);
  return 'paid';
}

async function webhook(request, db, settings) {
  const supplied = request.headers.get('x-zamn-tabby-webhook') || '';
  const expected = createHmac('sha256', settings.key).update('zamn tabby test webhook v1').digest('hex');
  if (!/^[a-f\d]{64}$/.test(supplied) || !timingSafeEqual(Buffer.from(supplied), Buffer.from(expected))) {
    return reply({ error: 'invalid_webhook' }, 401);
  }
  const event = await request.json();
  const orderId = event.order?.reference_id;
  if (event.is_test !== true || !uuid(orderId) || !uuid(event.id)) return reply({ ok: true });
  const database = db();
  const order = (await database.ref(orders + '/' + orderId).get()).val();
  if (!order || order.paymentId !== event.id) return reply({ ok: true });
  const state = await settle(database, settings, orderId, order);
  const retry = state === 'pending' && ['authorized', 'closed'].includes(event.status?.toLowerCase());
  return retry ? reply({ error: 'payment_pending' }, 503) : reply({ ok: true });
}

export function makeHandler({ env = process.env, getDb = () => require('./_lib/baynana-email-database').emailDatabase() } = {}) {
  return async function handle(request) {
    const settings = config(env);
    if (request.method === 'GET') return reply({ product: settings ? product : null });
    if (request.method !== 'POST') return reply({ error: 'method_not_allowed' }, 405);
    if (!settings) return reply({ error: 'checkout_unavailable' }, 503);
    try {
      const url = new URL(request.url);
      if (url.searchParams.get('webhook') === '1') return await webhook(request, getDb, settings);
      if (request.headers.get('origin') !== url.origin) return reply({ error: 'forbidden' }, 403);
      const session = readSession({ headers: { cookie: request.headers.get('cookie') || '' } });
      if (!session) return reply({ error: 'login_required' }, 401);
      const db = getDb();
      if (!await isCurrentSession(db, session)) return reply({ error: 'login_required' }, 401);
      const body = await request.json();
      if (!uuid(body?.orderId)) return reply({ error: 'invalid_order' }, 422);
      if (body.action === 'create' && body.product === product) {
        return await createCheckout(db, settings, session.id, body.orderId, url.origin);
      }
      if (body.action !== 'confirm') return reply({ error: 'invalid_order' }, 422);
      const order = (await db.ref(orders + '/' + body.orderId).get()).val();
      if (order?.account !== session.id) return reply({ error: 'invalid_order' }, 404);
      if (order.state === 'failed') return reply({ state: 'failed' });
      const state = await settle(db, settings, body.orderId, order);
      return reply(state === 'paid' ? { state, product, games } : { state });
    } catch {
      return reply({ error: 'checkout_unavailable' }, 503);
    }
  };
}

export default { fetch: makeHandler() };
