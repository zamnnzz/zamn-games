import { createHmac, timingSafeEqual } from 'node:crypto';
import { createRequire } from 'node:module';
import { checkoutUrl, normalizeEmail, priceInHalalas, stream, uuid } from './_lib/zamn-stream-client.mjs';
import { scheduleCheckoutReminder } from './_lib/zamn-checkout-reminders.mjs';

const require = createRequire(import.meta.url);
const catalog = require('./_lib/zamn-stream-catalog.json');
const { CODES, BUNDLES } = require('./_lib/activation-catalog');
const { sign, readSession, isCurrentSession } = require('./_lib/baynana-email-session');
const { recordWelcomeCheckout } = require('./_lib/zamn-welcome-mail');
const bundles = new Map(Object.values(BUNDLES).map(bundle => [`bundle-${bundle.id}`, bundle]));
const cart = require('./_lib/cart');
const productGames = slug => cart.cartProduct(slug,true)?.games || catalog[slug]?.games || bundles.get(slug)?.games || [slug];
const paidOrder = (product,gift=false) => ({ state: 'paid', product, ...(gift?{gift:true,games:[]}:{games:productGames(product)}) });
// Legacy shared links are only for settling existing invoices.
const sharedLinks = new Map(Object.entries(catalog).flatMap(([slug, item]) =>
  [item.streamLinkId, item.previousStreamLinkId].filter(Boolean).map(id => [id, slug])));
const reply = (body, status = 200) => Response.json(body, {
  status, headers: { 'Cache-Control': 'no-store' }
});

function getConfig() {
  const { ZAMN_STREAM_API_KEY: key, ZAMN_STREAM_ORIGIN: origin,
    ZAMN_STREAM_WEBHOOK_SECRET: webhookSecret, ZAMN_STREAM_PRODUCT_IDS: mapping } = process.env;
  if (!key || !origin || !webhookSecret) return null;
  const url = new URL(origin);
  if (url.protocol !== 'https:' || origin !== url.origin) return null;
  const entries = Object.entries(JSON.parse(mapping || '{}'));
  if (entries.some(([slug, id]) => !Object.hasOwn(catalog, slug) || !Number.isInteger(catalog[slug].halalas) || !uuid(id))) return null;
  if (new Set(entries.map(([, id]) => id.toLowerCase())).size !== entries.length) return null;
  return { key, origin, webhookSecret, products: new Map(entries) };
}

function checkoutRedirect(location) {
  return new Response(null, {
    status: 302, headers: { Location: location, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' }
  });
}

async function openCheckout(request, url, config) {
  const id = url.searchParams.get('open');
  const slug = url.searchParams.get('product');
  if (!config || !uuid(id) || (!Object.hasOwn(catalog, slug) && !cart.cartProduct(slug,true))) return reply({ error: 'invalid_order' }, 404);
  const mode = request.headers.get('sec-fetch-mode');
  if ((mode && mode !== 'navigate') || /prefetch/i.test(
    [request.headers.get('sec-purpose'), request.headers.get('purpose')].join(' '))) {
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  }
  const review = '/checkout/?' + new URLSearchParams({ product: slug });
  const retry = review + '&resume=' + id;
  const login = '/baynana/account/?' + new URLSearchParams({ section: 'zamn', checkout: retry });
  const session = readSession({ headers: { cookie: request.headers.get('cookie') || '' } });
  const { emailDatabase } = require('./_lib/baynana-email-database');
  if (!session) return checkoutRedirect(login);
  const db = emailDatabase();
  if (!await isCurrentSession(db, session)) return checkoutRedirect(login);
  const ref = db.ref('zamnStreamOrdersV1/' + id);
  const order = (await ref.get()).val();
  if (order?.account !== session.id || order.slug !== slug) return checkoutRedirect(review);
  if (order.state === 'paid') return checkoutRedirect(order.gift?'/baynana/account/?section=zamn&account=1#orders':'/baynana/account/?section=zamn');
  if(catalog[slug] && (order.coupon?.total ?? order.halalas) !== catalog[slug].halalas)return checkoutRedirect(review);
  if(await cart.priceChanged(db,session.id,slug))return checkoutRedirect(review);
  if (order.state !== 'ready' || order.expiresAt <= Date.now() || !checkoutUrl(order.url)) return checkoutRedirect(order.gift?review+'&gift=1':review);
  await queueReminder(ref,id,order);
  return checkoutRedirect(order.url);
}

async function queueReminder(ref,id,order){
  if (process.env.VERCEL_ENV === 'production' && !order.gift && !order.slug.startsWith("cart1-") && !order.reminderSentAt) {
    try {
      const { waitUntil } = await import('@vercel/functions');
      waitUntil(scheduleCheckoutReminder(ref, id).catch(() => console.warn('Could not queue a checkout reminder.')));
    } catch {
      console.warn('Could not start checkout reminder scheduling.');
    }
  }
}

async function allowed(db, account, action) {
  const bucket = Math.floor(Date.now() / 900000);
  const limit = action === 'create' ? 12 : 30;
  const result = await db.ref(`zamnStreamLimitsV1/${account}/${action}`).transaction(current => {
    const count = current?.bucket === bucket ? current.count : 0;
    if (count < limit) return { bucket, count: count + 1 };
  });
  return result.committed;
}

async function checkoutCustomer(db, config, account, signal) {
  const auth = (await db.ref(`baynanaEmailAuth/${account}`).get()).val();
  const player = db.ref(`baynanaEmailPlayers/${account}`);
  const email = normalizeEmail(auth?.email || (await player.child('email').get()).val());
  if (!email || sign('email:' + email) !== account) throw new Error('Checkout account has no verified email');
  const name = auth?.name || (await player.child('name').get()).val() || 'لاعب زامن';
  try {
    const customer = await stream(config, '/consumers', {
      name, email, preferred_language: 'AR', communication_methods: ['EMAIL']
    }, signal);
    if (uuid(customer.id) && normalizeEmail(customer.email) === email) return customer.id;
    throw new Error('Stream returned an invalid customer');
  } catch (error) {
    // Stream can reject a duplicate consumer if this customer already paid or another checkout began first.
    if (![400, 409, 422].includes(error.status)) throw error;
    const query = new URLSearchParams({ search_term: email, limit: '100' });
    const { data } = await stream(config, `/consumers?${query}`, undefined, signal);
    const matches = data.filter(row => !row.is_deleted && uuid(row.id) && normalizeEmail(row.email) === email);
    if (matches.length === 1) return matches[0].id;
    throw error;
  }
}

// Only share the ONE_OFF product. Each payment link belongs to one order.
const pendingProducts = new Map();
async function checkoutProduct(db, config, slug, item, signal) {
  const { name, halalas } = item;
  if (!Number.isSafeInteger(halalas) || halalas <= 0 || !name) throw new Error('Invalid catalog price');
  const path = 'zamnStreamNetProductsV1/' + slug + '/' + halalas;
  const ref = db.ref(path);
  const saved = (await ref.get()).val();
  if (uuid(saved)) return saved;
  if (pendingProducts.has(path)) return pendingProducts.get(path);
  const creation = (async () => {
    const product = await stream(config, '/products', {
      name: 'زامن · ' + name.slice(0,75), type: 'ONE_OFF',
      prices: [{ currency: 'SAR', amount: (halalas / 100).toFixed(2) }]
    }, signal);
    if (!uuid(product.id)) throw new Error('Invalid Stream product');
    // Concurrent server instances must agree on one product ID.
    const result = await ref.transaction(current => uuid(current) ? current : product.id);
    const id = result.snapshot.val();
    if (!uuid(id)) throw new Error('Missing Stream product');
    return id;
  })();
  pendingProducts.set(path, creation);
  try { return await creation; } finally { pendingProducts.delete(path); }
}

async function orderProducts(db, config, catalog, slug, item, basket, coupon, signal) {
  if (coupon) return [await checkoutProduct(db, config, slug, item, signal)];
  if (basket) return Promise.all(basket.paid.map(game => checkoutProduct(db, config, game, catalog[game], signal)));
  return checkoutProduct(db, config, slug, item, signal);
}

function usesStream(slug, config) {
  const item = cart.cartProduct(slug) || catalog[slug];
  return Boolean(config && item?.name && Number.isSafeInteger(item.halalas) && item.halalas>0);
}

async function createLink(db, config, account, slug, attemptId, gift=false,coupon=null,embedded=false) {
  if (!uuid(attemptId)) return reply({ error: 'invalid_product' }, 422);
  const basket=cart.cartProduct(slug);
  const item = {...(basket || catalog[slug])};
  if(coupon)item.halalas=coupon.net;
  const order = db.ref(`zamnStreamOrdersV1/${attemptId}`);
  const now = Date.now();
  const reserved = await order.transaction(current => current ?? {
    account, slug, gift, coupon, halalas: item.halalas, expiresAt: now + 30 * 60 * 1000, state: 'creating'
  });
  const existing = reserved.snapshot.val();
  if ((coupon||existing.coupon)&&!require('./_lib/coupons').same(coupon,existing.coupon))return reply({error:'new_attempt_required'},409);
  if (existing.account !== account || existing.slug !== slug || !!existing.gift !== gift) return reply({ error: 'invalid_order' }, 404);
  // Reserve one upstream call per order, even when the browser retries concurrently.
  const lock = await order.child('createLock').transaction(value => value ? undefined : now);
  if (!lock.committed) {
    if (existing.state === 'paid') return reply(paidOrder(existing.slug,existing.gift));
    if (existing.halalas !== item.halalas) return reply({error:"new_attempt_required"},409);
    if (existing.expiresAt <= now || existing.state === 'failed') return reply({ error: 'new_attempt_required' }, 409);
    if (existing.state === 'ready') {
      if (!existing.consumerId) return reply({ error: 'new_attempt_required' }, 409);
      if(embedded)await queueReminder(order,attemptId,existing);
      return reply({ url: existing.url, orderId: attemptId, validForMs: Math.max(0,existing.expiresAt-Date.now()) });
    }
    if (now - lock.snapshot.val() > 60000) return reply({ error: 'new_attempt_required' }, 409);
    return reply({ error: 'checkout_pending' }, 409);
  }

  if (!await allowed(db, account, 'create')) {
    await order.update({ state: 'failed' });
    return reply({ error: 'rate_limited' }, 429);
  }

  const callback = new URL('/checkout/', config.origin);
  callback.search = new URLSearchParams({ product: slug, order: attemptId,...(gift?{gift:1}:{}) });
  const success = new URL(callback);
  success.searchParams.set('return', 'success');
  const failure = new URL(callback);
  failure.searchParams.set('return', 'failure');
  try {
    const signal = AbortSignal.timeout(15000);
    if(coupon&&!await require('./_lib/coupons').change(db,account,coupon,'S_'+attemptId,'hold')){
      await order.update({state:'failed'});
      return reply({error:'coupon_unavailable'},409);
    }
    const [productId, consumerId] = await Promise.all([
      orderProducts(db,config,catalog,slug,item,basket,coupon,signal),
      checkoutCustomer(db,config,account,signal)
    ]);
    const ids = Array.isArray(productId) ? productId : [productId];
    const link = await stream(config, '/payment_links', {
      name: basket ? 'سلة زامن · '+basket.games.length+' ألعاب' : `ألعاب زامن - ${item.name}`, currency: 'SAR', contact_information_type: 'EMAIL',
      organization_consumer_id: consumerId,
      coupons: [],items: ids.map(product_id=>({product_id, quantity:1, allow_custom_quantity:false})),
      max_number_of_payments: 1, valid_until: new Date(existing.expiresAt).toISOString(),
      payment_methods: { visa: true, mastercard: true, installment: false, bnpl: false, bank_transfer: false },
      success_redirect_url: success.href, failure_redirect_url: failure.href,
      custom_metadata: { zamn_order_id: attemptId }
    }, signal);
    if (!uuid(link.id) || link.status !== 'ACTIVE' || link.currency !== 'SAR' || link.organization_consumer_id !== consumerId ||
        priceInHalalas(link.amount) !== item.halalas || !checkoutUrl(link.url)) {
      throw new Error('Invalid Stream link');
    }
    await order.update({ state: 'ready', productId, consumerId, linkId: link.id, url: link.url });
    if(embedded)await queueReminder(order,attemptId,existing);
    return reply({ url: link.url, orderId: attemptId, validForMs: Math.max(0,existing.expiresAt-Date.now()) });
  } catch {
    if(coupon)await require('./_lib/coupons').change(db,account,coupon,'S_'+attemptId,'release');
    await order.update({ state: 'failed' });
    return reply({ error: 'checkout_unavailable' }, 503);
  }
}

function verifiedInvoiceAmount(invoice, expectedHalalas, productId) {
  const total = priceInHalalas(invoice.total_amount);
  if (invoice.status !== 'COMPLETED' || invoice.currency !== 'SAR' ||
      invoice.subscription_id || invoice.metered_subscription_id ||
      !total || total > expectedHalalas || priceInHalalas(invoice.paid_amount) !== total ||
      !Array.isArray(invoice.items)) return null;
  if(Array.isArray(productId)){
    if(!productId.length || total!==expectedHalalas || invoice.items.length!==productId.length) return null;
    const expected=[...productId].sort();
    if(invoice.items.some(i=>!i || Number(i.quantity)!==1) ||
       invoice.items.map(i=>i.product_id).sort().some((id,i)=>id!==expected[i])) return null;
    return total;
  }
  if(invoice.items.length!==1) return null;

  const [item] = invoice.items;
  if (!item || Number(item.quantity) !== 1 || (productId && item.product_id !== productId)) return null;
  if (total === expectedHalalas) return total;

  // Stream can include coupons in the calculation metadata for the invoice or its item.
  const hasCoupon = [invoice, item].some(source =>
    [source.coupon_calculation_metadata?.coupons, source.coupons].some(coupons =>
      Array.isArray(coupons) && coupons.some(coupon => uuid(coupon?.coupon_id))));
  return hasCoupon && priceInHalalas(invoice.original_amount) === expectedHalalas ? total : null;
}

function purchaseUpdates(invoiceId, account, slug, halalas, activatedAt, giftCode) {
  const gameCodes = productGames(slug).map(game => CODES[game]);
  if (!gameCodes.length || gameCodes.some(code => !code)) return null;
  const accountPath = `baynanaEmailPlayers/${account}`;
  const purchase = { gameCodes, product: slug, halalas, currency: 'SAR' };
  if (activatedAt) purchase.activatedAt = activatedAt;
  const updates = { [`${accountPath}/zamnStreamPurchases/${invoiceId}`]: purchase };
  if(giftCode) purchase.giftCode=giftCode;
  else for (const code of gameCodes) updates[`${accountPath}/games/${code}`] = true;
  return updates;
}

async function settle(db, orderId, order, invoice) {
  if (invoice.id === order.invoiceId && order.state === 'paid') return true;
  if (!['ready','inactive'].includes(order.state) || invoice.payment_link_id !== order.linkId ||
      (order.consumerId && invoice.organization_consumer_id !== order.consumerId)) return false;
  const paidHalalas = verifiedInvoiceAmount(invoice, order.halalas, order.productId);
  if (paidHalalas !== order.halalas) return false;
  if(order.coupon)await require('./_lib/coupons').settle(db,order,'S_'+orderId);
  await require('./_lib/cart').redeemOffer(db,order.account,order.slug,'stream:'+orderId);
  const extra={};
  const giftCode=order.gift?await require('./_lib/gifts').issue(db,extra,'S',invoice.id,order.account,productGames(order.slug)):null;
  const updates = purchaseUpdates(invoice.id, order.account, order.slug, paidHalalas, Date.now(),giftCode);
  if(updates) Object.assign(updates,extra);
  if (!updates) return false;
  // A single update and deterministic keys make browser returns and duplicate webhooks safe together.
  updates[`zamnStreamOrdersV1/${orderId}/invoiceId`] = invoice.id;
  updates[`zamnStreamOrdersV1/${orderId}/state`] = 'paid';
  await db.ref().update(updates);
  await require('./_lib/order-numbers').afterPayment(db,'S',invoice.id,order.account);
  return true;
}

async function settleShared(db, config, slug, invoice) {
  const { halalas, streamProductId } = catalog[slug];
  const paidHalalas = verifiedInvoiceAmount(invoice, halalas, streamProductId || config.products.get(slug));
  if (paidHalalas === null) return;
  const email = invoice.organization_consumer?.email;
  if (typeof email !== 'string' || email.length > 254 || !email.includes('@')) return;
  const normalized = email.trim().toLowerCase();
  const account = sign('email:' + normalized);
  const auth = (await db.ref(`baynanaEmailAuth/${account}`).get()).val();
  if (!auth?.verifiedAt || auth.email !== normalized) return;
  // Keep a shared invoice with its first verified recipient even if the payer's contact changes later.
  const activatedAt = Date.now();
  const reservation = await db.ref(`zamnStreamSharedInvoicesV1/${invoice.id}`)
    .transaction(current => current ?? { account, slug, activatedAt });
  const registered = reservation.snapshot.val();
  if (registered?.account !== account || registered?.slug !== slug) return;
  const updates = purchaseUpdates(invoice.id, account, slug, paidHalalas, registered.activatedAt);
  if (updates) {
    await db.ref().update(updates);
    await require('./_lib/order-numbers').afterPayment(db,'S',invoice.id,account);
  }
}

async function webhook(request, config, getDb) {
  const header = /^t=(\d{1,15}),\s*v1=([a-f\d]{64})$/i.exec(request.headers.get('x-webhook-signature') || '');
  if (!header) return reply({ error: 'invalid_signature' }, 401);
  const raw = Buffer.from(await request.arrayBuffer());
  const expected = createHmac('sha256', config.webhookSecret).update(`${header[1]}.`).update(raw).digest();
  if (!timingSafeEqual(expected, Buffer.from(header[2], 'hex'))) return reply({ error: 'invalid_signature' }, 401);
  const event = JSON.parse(raw.toString('utf8'));
  if (event.event_type !== 'INVOICE_COMPLETED' || !uuid(event.entity_id)) return reply({ ok: true });
  const invoice = await stream(config, '/invoices/' + event.entity_id);
  if (invoice.id !== event.entity_id || !uuid(invoice.payment_link_id)) return reply({ ok: true });
  const shared = sharedLinks.get(invoice.payment_link_id);
  if (shared) {
    await settleShared(getDb(), config, shared, invoice);
    return reply({ ok: true });
  }
  const link = await stream(config, '/payment_links/' + invoice.payment_link_id);
  const orderId = link.custom_metadata?.zamn_order_id;
  if (!uuid(orderId)) return reply({ ok: true });
  const db = getDb();
  const order = (await db.ref('zamnStreamOrdersV1/' + orderId).get()).val();
  if (!order || order.linkId !== invoice.payment_link_id) return reply({ ok: true });
  return await settle(db, orderId, order, invoice) ? reply({ ok: true }) : reply({ error: 'not_verified' }, 409);
}

export default {
  async fetch(request) {
    try {
      const url = new URL(request.url);
      const savedConfig = getConfig();
      const config = savedConfig?.origin === url.origin ? savedConfig : null;
      if (request.method === 'GET') {
        if (url.searchParams.has('open')) return await openCheckout(request, url, config);
        if(url.searchParams.has('cart') || url.searchParams.has('basket')){
          const basket=url.searchParams.get('basket');
          const selection=url.searchParams.has('cart')?url.searchParams.get('cart').split(','):
            basket==='new-games-offer'?catalog[basket].games:cart.cartProduct(basket)?.games;
          if(!cart.cartQuote(selection))return reply({error:'invalid_cart'},422);
          const session=readSession({headers:{cookie:request.headers.get('cookie')||''}});
          let eligible=true;
          if(session){
            const db=require('./_lib/baynana-email-database').emailDatabase();
            if(!await isCurrentSession(db,session))return reply({error:'login_required'},401);
            eligible=await cart.firstPurchase(db,session.id);
          }
          return reply({...cart.summary(cart.cartQuote(selection,eligible)),firstPurchase:eligible});
        }
        const products = config ? Object.keys(catalog).filter(slug => usesStream(slug, config)) : [];
        const summaries = Object.fromEntries(Object.entries(catalog).map(([slug, item]) => {
          const games = item.games || bundles.get(slug)?.games;
          const originalHalalas = games
            ? games.reduce((total, game) => total + (catalog[game]?.halalas ?? NaN), 0)
            : item.originalHalalas;
          const discount = Number.isSafeInteger(originalHalalas) && originalHalalas > item.halalas
            ? {
              label: item.discountLabel || (games ? 'الباقة' : 'اللعبة'),
              originalHalalas,
              ...(games && !item.discountLabel ? { originalLabel: 'سعر الألعاب منفردة' } : {})
            }
            : undefined;
          return [slug, {
            name: item.reviewName || item.name, halalas: item.halalas, games: games?.length, contents: games || [slug],
            provider: usesStream(slug, config) ? 'stream' : 'store', discount
          }];
        }));
        return reply({ products, catalog: summaries });
      }
      if (request.method !== 'POST') return reply({ error: 'method_not_allowed' }, 405);
      if (url.searchParams.get('webhook') === '1') {
        if (!config) return reply({ error: 'checkout_unavailable' }, 503);
        const { emailDatabase } = require('./_lib/baynana-email-database');
        return await webhook(request, config, emailDatabase);
      }
      if (request.headers.get('origin') !== url.origin) return reply({ error: 'forbidden' }, 403);
      const session = readSession({ headers: { cookie: request.headers.get('cookie') || '' } });
      if (!session) return reply({ error: 'login_required' }, 401);
      const { emailDatabase } = require('./_lib/baynana-email-database');
      const db = emailDatabase();
      if (!await isCurrentSession(db, session)) return reply({ error: 'login_required' }, 401);
      const body = await request.json();
      if (body?.action === 'create') {
        if (typeof body.product !== 'string' || (!Object.hasOwn(catalog, body.product) && !cart.cartProduct(body.product))) return reply({ error: 'invalid_product' }, 422);
        const [changed, owned] = await Promise.all([
          cart.priceChanged(db,session.id,body.product),
          cart.alreadyOwned(db,session.id,body.product,productGames(body.product),body.gift)
        ]);
        if(changed)return reply({error:'price_changed'},409);
        if(owned)return reply({error:'already_owned'},409);
        if (process.env.VERCEL_ENV === 'production' && config) {
          const tracking = recordWelcomeCheckout(db, session.id).catch(() => console.warn('Could not record checkout for the welcome email.'));
          try {
            const { waitUntil } = await import('@vercel/functions');
            waitUntil(tracking);
          } catch { await tracking; }
        }
        const coupon=require('./_lib/coupons').request(body,{slug:body.product,halalas:(cart.cartProduct(body.product)||catalog[body.product]).halalas});
        if(coupon===false)return reply({error:'coupon_unavailable'},409);
        if (!usesStream(body.product, config)) return reply({ error: 'checkout_unavailable' }, 503);
        if(!uuid(body.orderId))return reply({error:'invalid_order'},422);
        if(cart.isOffer(body.product)){
          const prior=(await db.ref('zamnStreamOrdersV1/'+body.orderId).get()).val();
          if(prior?.account===session.id&&prior.state==='inactive')return reply({error:'new_attempt_required'},409);
        }
        const attempt='stream:'+body.orderId;
        const conflict={};
        if(!await cart.reserveOffer(db,session.id,body.product,attempt,conflict))return reply({error:'offer_pending',method:conflict.method},409);
        const result=await createLink(db,config,session.id,body.product,body.orderId,body.gift===true,coupon,body.embedded===true);
        if(!result.ok && result.status!==409 && cart.isOffer(body.product))await cart.releaseOffer(db,session.id,attempt);
        return result;
      }
      if (body?.action !== 'confirm' || !uuid(body.orderId) || !uuid(body.invoiceId)) return reply({ error: 'invalid_order' }, 422);
      if (!config) return reply({ error: 'checkout_unavailable' }, 503);
      const order = (await db.ref('zamnStreamOrdersV1/' + body.orderId).get()).val();
      if (!order || order.account !== session.id) return reply({ error: 'invalid_order' }, 404);
      if (order.state === 'paid' && order.invoiceId === body.invoiceId) return reply(paidOrder(order.slug,order.gift));
      if (!['ready','inactive'].includes(order.state)) return reply({ state: 'pending' });
      if (!await allowed(db, session.id, 'confirm')) return reply({ error: 'rate_limited' }, 429);
      const invoice = await stream(config, '/invoices/' + body.invoiceId);
      const paid = invoice.id === body.invoiceId && await settle(db, body.orderId, order, invoice);
      return reply(paid ? paidOrder(order.slug,order.gift) : { state: 'pending' });
    } catch {
      return reply({ error: 'checkout_unavailable' }, 503);
    }
  }
};
