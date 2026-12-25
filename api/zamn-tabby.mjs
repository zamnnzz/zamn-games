import tamara from './_lib/zamn-tamara.mjs';
import { checkoutProduct, liveCustomer } from './_lib/zamn-checkout.mjs';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { createRequire } from 'node:module';
import { priceInHalalas, uuid } from './_lib/zamn-stream-client.mjs';

const require = createRequire(import.meta.url);
const { CODES } = require('./_lib/activation-catalog');
const { hasVerifiedCredential, isCurrentSession, readSession } = require('./_lib/baynana-email-session');
const { isAdminAccount } = require('./_lib/zamn-admin-session');

const completeBundle = 'bundle-complete';
function orderProduct(order) {
  if (order.product === undefined && order.halalas === undefined) return checkoutProduct(completeBundle);
  const item = checkoutProduct(order.product) || require('./_lib/cart').cartProduct(order.product,true);
  if (!item || !Number.isSafeInteger(order.halalas) || order.halalas <= 0) return null;
  return { ...item, slug:order.product, halalas: order.halalas };
}

const amount = item => (item.halalas / 100).toFixed(2);
const paidOrder = (item,gift=false) => ({ state: 'paid', product: item.slug, ...(gift?{gift:true,games:[]}:{games:item.games}) });

const liveOrigin = 'https://zamn.games';
const webhookUrl = liveOrigin + '/api/zamn-tabby?webhook=1';
const webhookTitle = 'x-zamn-tabby-webhook';
const settingsPath = 'zamnTabbyLiveSettingsV1';
const apiOrigin = 'https://api.tabby.sa';
const reply = (body, status = 200) => Response.json(body, {
  status, headers: { 'Cache-Control': 'no-store' }
});

function config(env) {
  const key = env.TABBY_SECRET_KEY;
  if (!env.BAYNANA_EMAIL_SECRET) return null;
  if (env.VERCEL_ENV === 'production' && /^sk_(?!test_)[a-zA-Z0-9_-]+$/.test(key || '')) {
    return { key, merchant: env.TABBY_MERCHANT_CODE || 'ZACGL', test: false,
      orders: 'zamnTabbyOrdersV1', limits: 'zamnTabbyLimitsV1' };
  }
  if (env.VERCEL_ENV !== 'preview' || !key?.startsWith('sk_test_') ||
      !env.TABBY_TEST_DATABASE_URL || env.BAYNANA_EMAIL_FIREBASE_URL !== env.TABBY_TEST_DATABASE_URL ||
      !env.BAYNANA_EMAIL_FIREBASE_CREDENTIALS) return null;
  return { key, merchant: env.TABBY_MERCHANT_CODE || 'ZACGL', test: true,
    orders: 'zamnTabbyTestOrdersV1', limits: 'zamnTabbyTestLimitsV1' };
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
    headers: { Authorization: 'Bearer ' + settings.key, 'Content-Type': 'application/json',
      'X-Merchant-Code': settings.merchant },
    body: body && JSON.stringify(body), signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw Object.assign(new Error('Tabby request failed'), { status: response.status });
  return response.json();
}

function checkoutBody(origin, orderId, merchant, customer, item,gift=false) {
  const price = amount(item);
  const callback = outcome => {
    const url = new URL('/checkout/', origin);
    url.search = new URLSearchParams({ product: item.slug, provider: 'tabby', order: orderId, return: outcome,...(gift?{gift:1}:{}) });
    return url.href;
  };
  return {
    payment: {
      amount: price, currency: 'SAR', description: item.name,
      ...customer,
      order: {
        reference_id: orderId,
        items: [{ title: item.name, quantity: 1, unit_price: price, category: 'Video Games' }]
      },
      order_history: []
    },
    merchant_code: merchant, lang: 'ar',
    merchant_urls: { success: callback('success'), cancel: callback('cancel'), failure: callback('failure') }
  };
}

function testCustomer() {
  return {
    buyer: { name: 'Zamn Test Customer', email: 'otp.success@tabby.ai', phone: '+966500000001' },
    shipping_address: { city: 'Riyadh', address: 'Digital order - test only', zip: '12211' },
    buyer_history: { registered_since: new Date().toISOString(), loyalty_level: 0 }
  };
}

async function createCheckout(db, settings, account, orderId, origin, customer, item,gift=false,coupon=null) {
  const ref = db.ref(settings.orders + '/' + orderId);
  const now = Date.now();
  const reserved = await ref.transaction(current => current === null
    ? { account, gift, coupon, product: item.slug, halalas: item.halalas, state: 'creating', createdAt: now }
    : undefined);
  const order = reserved.snapshot.val();
  if (order?.account !== account || !!order.gift!==gift) return reply({ error: 'invalid_order' }, 404);
  if((coupon||order.coupon)&&!require('./_lib/coupons').same(coupon,order.coupon))return reply({error:'new_attempt_required'},409);
  const scheduledItem = orderProduct(order);
  if (scheduledItem?.slug !== item.slug) return reply({ error: 'invalid_order' }, 404);
  if (!reserved.committed) {
    if (order.state === 'paid') return reply(paidOrder(scheduledItem,order.gift));
    if (order.state === 'ready' && order.createdAt + 30 * 60000 > now && checkoutUrl(order.url)) {
      return reply({ url: order.url });
    }
    const pending = order.state === 'creating' && order.createdAt + 30000 > now;
    return reply({ error: pending ? 'checkout_pending' : 'new_attempt_required' }, 409);
  }
  const bucket = Math.floor(now / 900000);
  const limit = await db.ref(settings.limits + '/' + account).transaction(current => {
    const count = current?.bucket === bucket ? current.count : 0;
    if (count < 12) return { bucket, count: count + 1 };
  });
  if (!limit.committed) {
    await ref.update({ state: 'failed' });
    return reply({ error: 'rate_limited' }, 429);
  }
  try {
    if(coupon&&!await require('./_lib/coupons').change(db,account,coupon,'T_'+orderId,'hold')){
      await ref.update({state:'failed'});
      return reply({error:'coupon_unavailable'},409);
    }
    const result = await tabby(settings, '/api/v2/checkout', checkoutBody(origin, orderId, settings.merchant, customer, item,gift));
    const url = checkoutUrl(result.configuration?.available_products?.installments?.[0]?.web_url);
    if (result.status !== 'created' || !uuid(result.payment?.id) || result.payment.is_test !== settings.test || !url) {
      if(coupon)await require('./_lib/coupons').change(db,account,coupon,'T_'+orderId,'release');
      await ref.update({ state: 'failed' });
      return reply({ error: 'tabby_unavailable_for_order' }, 422);
    }
    await ref.update({ state: 'ready', url, paymentId: result.payment.id });
    return reply({ url });
  } catch (error) {
    await ref.update({ state: 'failed' });
    if(coupon)await require('./_lib/coupons').change(db,account,coupon,'T_'+orderId,'release');
    if ([400, 422].includes(error.status)) return reply({ error: 'tabby_unavailable_for_order' }, 422);
    return reply({ error: 'checkout_unavailable' }, 503);
  }
}

function verified(settings, payment, orderId, paymentId, item) {
  return payment.id === paymentId && payment.order?.reference_id === orderId &&
    payment.currency === 'SAR' && payment.is_test === settings.test && priceInHalalas(payment.amount) === item.halalas;
}

function captured(payment, item) {
  return payment.status?.toUpperCase() === 'CLOSED' &&
    payment.captures?.length === 1 && priceInHalalas(payment.captures[0].amount) === item.halalas &&
    !payment.refunds?.length;
}

async function settle(db, settings, orderId, order, returningFromCancel = false) {
  if (order.state === 'paid') return 'paid';
  if (!['ready','failed'].includes(order.state) || !uuid(order.paymentId)) return 'pending';
  const item = orderProduct(order);
  if (!item) throw new Error('Invalid Tabby order product');
  const path = '/api/v2/payments/' + order.paymentId;
  let payment = await tabby(settings, path);
  if (!verified(settings, payment, orderId, order.paymentId, item)) throw new Error('Tabby order mismatch');
  const status = payment.status?.toUpperCase();
  // A cancel redirect can leave a verified, reusable checkout open.
  if (returningFromCancel && status === 'CREATED' && !payment.captures?.length && !payment.refunds?.length) {
    const latest = (await db.ref(settings.orders + '/' + orderId).get()).val();
    if (latest?.account !== order.account || latest.paymentId !== order.paymentId) return 'pending';
    return latest.state === 'paid' ? 'paid' : latest.state === 'ready' ? 'unpaid' : 'pending';
  }
  if (['REJECTED', 'EXPIRED'].includes(status) && !payment.captures?.length) {
    // A delayed return must never overwrite a completed webhook.
    const result = await db.ref(settings.orders + '/' + orderId).transaction(current =>
      current && current.account === order.account && current.paymentId === order.paymentId &&
      current.state === 'ready' ? {...current,state:'failed'} : undefined);
    if (!result.committed) {
      const latest = result.snapshot.val();
      if (latest?.account !== order.account || latest.paymentId !== order.paymentId) return 'pending';
      return latest.state === 'paid' ? 'paid' : latest.state === 'failed' ? 'failed' : 'pending';
    }
    if(order.coupon)await require('./_lib/coupons').change(db,order.account,order.coupon,'T_'+orderId,'release');
    if(!settings.test && require('./_lib/cart').isOffer(item.slug))await require('./_lib/cart').releaseOffer(db,order.account,'tabby:'+orderId);
    return 'failed';
  }
  if (status === 'AUTHORIZED') {
    if(!settings.test && !await require('./_lib/offer-retry').beginCapture(db,order.account,item.slug,'tabby:'+orderId))return 'pending';
    try {
      await tabby(settings, path + '/captures', { amount: amount(item), reference_id: 'capture-' + orderId });
    } catch (error) {
      // Another request may already have captured this order.
      if (![400, 409].includes(error.status)) throw error;
    }
    payment = await tabby(settings, path);
  }
  if (!verified(settings, payment, orderId, order.paymentId, item) || !captured(payment, item)) return 'pending';

  const gameCodes = item.games.map(game => CODES[game]);
  if (gameCodes.some(code => !code)) throw new Error('Missing game activation code');
  if(order.coupon)await require('./_lib/coupons').settle(db,order,'T_'+orderId);
  if(!settings.test)await require('./_lib/cart').redeemOffer(db,order.account,item.slug,'tabby:'+orderId);
  const orderPath = settings.orders + '/' + orderId;
  const player = 'baynanaEmailPlayers/' + order.account;
  const updates = {
    [orderPath + '/state']: 'paid',
    [player + (settings.test ? '/zamnTabbyTestPurchases/' : '/zamnTabbyPurchases/') + orderId]: {
      gameCodes, product: item.slug, halalas: item.halalas, currency: 'SAR', paymentId: order.paymentId,
      activatedAt: payment.captures[0].created_at ? Date.parse(payment.captures[0].created_at) || order.createdAt : order.createdAt
    }
  };
  if(order.gift){
    if(!settings.test) updates[player+'/zamnTabbyPurchases/'+orderId].giftCode=await require('./_lib/gifts').issue(db,updates,'T',orderId,order.account,item.games);
  } else for (const code of gameCodes) updates[player + '/games/' + code] = true;
  await db.ref().update(updates);
  if(!settings.test) await require('./_lib/order-numbers').afterPayment(db,'T',orderId,order.account);
  return 'paid';
}

async function webhook(request, db, settings) {
  const supplied = request.headers.get(webhookTitle) || '';
  const expected = webhookToken(settings);
  if (!/^[a-f\d]{64}$/.test(supplied) || !timingSafeEqual(Buffer.from(supplied), Buffer.from(expected))) {
    return reply({ error: 'invalid_webhook' }, 401);
  }
  const event = await request.json();
  const orderId = event.order?.reference_id;
  if (event.is_test !== settings.test || !uuid(orderId) || !uuid(event.id)) return reply({ ok: true });
  const database = db();
  const order = (await database.ref(settings.orders + '/' + orderId).get()).val();
  if (!order || order.paymentId !== event.id) return reply({ ok: true });
  const state = await settle(database, settings, orderId, order);
  if (!settings.test && state === 'paid' && event.status?.toLowerCase() === 'closed' && isAdminAccount(order.account)) {
    await database.ref(settingsPath + '/verifiedLiveOrder').set(orderId);
  }
  const retry = state === 'pending' && ['authorized', 'closed'].includes(event.status?.toLowerCase());
  return retry ? reply({ error: 'payment_pending' }, 503) : reply({ ok: true });
}

function webhookToken(settings) {
  const label = settings.test ? 'zamn tabby test webhook v1' : 'zamn tabby live webhook v1';
  return createHmac('sha256', settings.key).update(label).digest('hex');
}

function liveKeyProof(settings) {
  return createHmac('sha256', settings.key).update('zamn tabby live configuration v1').digest('hex');
}

async function liveSettings(db, settings) {
  const stored = (await db.ref(settingsPath).get()).val();
  return stored?.keyProof === liveKeyProof(settings) ? stored : null;
}

async function setup(request, db, settings, session, url) {
  if (settings.test || url.origin !== liveOrigin || !session || !isAdminAccount(session.id)) {
    return reply({ error: 'not_found' }, 404);
  }
  const database = db();
  const account = (await database.ref('baynanaEmailAuth/' + session.id).get()).val();
  if (!hasVerifiedCredential(session.id, account?.credential) || (account.sessionVersion || null) !== session.version) {
    return reply({ error: 'login_required' }, 401);
  }
  const current = await liveSettings(database, settings);
  if (request.method === 'GET') {
    const control = current?.enabled ? '<p>تابي متاح للعملاء.</p>' : current?.verifiedLiveOrder
      ? '<form method="post"><button name="action" value="enable">تفعيل تابي للعملاء</button></form>'
      : current ? '<p>تم تسجيل الإشعارات. جرّب طلبًا مدفوعًا من حساب الإدارة. سيظهر زر التفعيل بعد وصول إشعار إتمام الدفع.</p><a href="/checkout/?product=bundle-complete">مراجعة طلب باقة جميع الألعاب</a> · <a href="/#games-list">اختيار لعبة</a>'
        : '<form method="post"><button name="action" value="register">ربط إشعارات تابي الرسمية</button></form>';
    return new Response('<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>إعداد تابي | زامن</title><main><h1>إعداد تابي في زامن</h1>' + control + '</main></html>', {
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store',
        'Content-Security-Policy': "default-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'" }
    });
  }
  if (request.method !== 'POST' || request.headers.get('origin') !== liveOrigin) return reply({ error: 'forbidden' }, 403);
  const action = (await request.formData()).get('action');
  if (action === 'register' && !current) {
    const token = webhookToken(settings);
    let result;
    try {
      result = await tabby(settings, '/api/v1/webhooks');
    } catch (error) {
      if (error.status !== 404) {
        return reply({ error: 'tabby_webhook_lookup_failed', providerStatus: error.status || null }, 503);
      }
    }
    const hooks = Array.isArray(result) ? result : Array.isArray(result?.webhooks) ? result.webhooks : [result];
    const matches = hook => hook?.url === webhookUrl &&
      hook.header?.title === webhookTitle && hook.header?.value === token && Boolean(hook.id);
    let hook = hooks.find(matches);
    if (!hook) {
      try {
        hook = await tabby(settings, '/api/v1/webhooks', {
          url: webhookUrl, header: { title: webhookTitle, value: token }
        });
      } catch (error) {
        return reply({ error: 'tabby_webhook_create_failed', providerStatus: error.status || null }, 503);
      }
      if (!hook?.id || hook.url !== webhookUrl) return reply({ error: 'webhook_registration_failed' }, 503);
    }
    const ref = database.ref(settingsPath);
    const keyProof = liveKeyProof(settings);
    try {
      await ref.transaction(value => value?.keyProof === keyProof ? undefined : { keyProof, webhookId: hook.id });
    } catch {
      return reply({ error: 'webhook_configuration_save_failed' }, 503);
    }
  } else if (action === 'enable' && current?.verifiedLiveOrder) {
    const result = await database.ref(settingsPath).transaction(value => {
      // Firebase may first call this with an empty local cache, then retry with the server value.
      if (value === null) return null;
      if (value.keyProof !== current.keyProof || !value.verifiedLiveOrder) return;
      return { ...value, enabled: true };
    });
    if (!result.committed || result.snapshot.val()?.enabled !== true) {
      return reply({ error: 'tabby_activation_not_saved' }, 409);
    }
  } else if (action !== 'register' || !current) return reply({ error: 'invalid_action' }, 409);
  return Response.redirect(url.href, 303);
}

export function makeHandler({ env = process.env, getDb = () => require('./_lib/baynana-email-database').emailDatabase() } = {}) {
  return async function handle(request) {
    const settings = config(env);
    if (!settings) return request.method === 'GET' ? reply({ product: null }) : reply({ error: 'checkout_unavailable' }, 503);
    try {
      const url = new URL(request.url);
      const req = { headers: { cookie: request.headers.get('cookie') || '' } };
      if (url.searchParams.get('setup') === '1') return await setup(request, getDb, settings, readSession(req), url);
      if (!settings.test && url.origin !== liveOrigin) return reply({ product: null }, 404);
      if (request.method === 'GET') {
        const item = checkoutProduct(url.searchParams.get('product') ?? completeBundle);
        const product = item?.slug ?? null;
        if (!product || settings.test) return reply({ product });
        const db = getDb();
        const live = await liveSettings(db, settings);
        const session = readSession(req);
        const admin = live && session && isAdminAccount(session.id) && await isCurrentSession(db, session);
        return reply({ product: live?.enabled || admin ? product : null });
      }
      if (request.method !== 'POST') return reply({ error: 'method_not_allowed' }, 405);
      if (url.searchParams.get('webhook') === '1') return await webhook(request, getDb, settings);
      if (request.headers.get('origin') !== url.origin) return reply({ error: 'forbidden' }, 403);
      const session = readSession(req);
      if (!session) return reply({ error: 'login_required' }, 401);
      const db = getDb();
      if (!await isCurrentSession(db, session)) return reply({ error: 'login_required' }, 401);
      const body = await request.json();
      if (!uuid(body?.orderId)) return reply({ error: 'invalid_order' }, 422);
      if (body.action === 'create') {
        const item = checkoutProduct(body.product);
        if (!item) return reply({ error: 'invalid_order' }, 422);
        if (!settings.test) {
          const live = await liveSettings(db, settings);
          if (!live || (!live.enabled && !isAdminAccount(session.id))) return reply({ error: 'checkout_unavailable' }, 503);
        }
        const cart=require('./_lib/cart');
        const [changed,owned,customer]=await Promise.all([
          cart.priceChanged(db,session.id,item.slug),
          settings.test ? false : cart.alreadyOwned(db,session.id,item.slug,item.games,body.gift),
          settings.test ? testCustomer() : liveCustomer(db,session.id)
        ]);
        if(changed)return reply({error:'price_changed'},409);
        if(owned)return reply({error:'already_owned'},409);
        if(!customer)return reply({error:'incomplete_account'},422);
        const coupon=require('./_lib/coupons').request(body,item);
        if(coupon===false||coupon&&settings.test)return reply({error:'coupon_unavailable'},409);
        if(coupon)item.halalas=coupon.net;
        const attempt='tabby:'+body.orderId;
        const conflict={};
        if(!settings.test && !await cart.reserveOffer(db,session.id,item.slug,attempt,conflict))return reply({error:'offer_pending',method:conflict.method},409);
        const result=await createCheckout(db,settings,session.id,body.orderId,url.origin,customer,item,body.gift===true,coupon);
        if(!settings.test && !result.ok && result.status!==409 && cart.isOffer(item.slug))await cart.releaseOffer(db,session.id,attempt);
        return result;
      }
      if (body.action !== 'confirm') return reply({ error: 'invalid_order' }, 422);
      const order = (await db.ref(settings.orders + '/' + body.orderId).get()).val();
      if (order?.account !== session.id) return reply({ error: 'invalid_order' }, 404);
      if (order.state === 'failed' && !order.paymentId) return reply({ state: 'failed' });
      const state = await settle(db, settings, body.orderId, order, body.cancelReturn === true);
      const item = orderProduct(order);
      if (state === 'paid') return item ? reply(paidOrder(item,order.gift)) : reply({ error: 'invalid_order' }, 422);
      return reply({ state });
    } catch {
      return reply({ error: 'checkout_unavailable' }, 503);
    }
  };
}

const tabbyHandler = makeHandler();
export default {
  fetch(request) {
    return new URL(request.url).searchParams.get('tamara') === '1' ? tamara.fetch(request) : tabbyHandler(request);
  }
};
