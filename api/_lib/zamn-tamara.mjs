import { createHmac, timingSafeEqual } from 'node:crypto';
import { createRequire } from 'node:module';
import { checkoutProduct, liveCustomer } from './zamn-checkout.mjs';
import { uuid, priceInHalalas } from './zamn-stream-client.mjs';

const require = createRequire(import.meta.url);
const { CODES } = require('./activation-catalog');
const { readSession, isCurrentSession } = require('./baynana-email-session');
const reply = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
const money = halalas => ({ amount: halalas / 100, currency: 'SAR' });

async function riskAssessment(db, account, registered) {
  const sources = ['zamnStreamPurchases', 'zamnTabbyPurchases', 'zamnTamaraPurchases'];
  const histories = await Promise.all(sources.map(source =>
    db.ref('baynanaEmailPlayers/' + account + '/' + source).get()
  ));
  const purchases = histories.flatMap(snapshot => Object.values(snapshot.val() || {}));
  const dates = purchases.map(order => order.activatedAt).filter(Number.isFinite).sort((a,b) => a-b);
  const date = value => value ? new Date(value).toISOString().slice(0,10).split('-').reverse().join('-') : null;
  return {
    is_premium_customer: false, account_creation_date: date(registered),
    total_order_count: purchases.length, date_first_paid: date(dates[0]), date_last_paid: date(dates.at(-1)),
    account_security: {is_email_verified: true, is_phone_verified: false}
  };
}

function authenticated(request, url, key) {
  const token = request.headers.get('authorization')?.replace(/^Bearer /i, '') || url.searchParams.get('tamaraToken');
  const parts = token?.split('.');
  if (parts?.length !== 3) return false;
  const [header, payload, signature] = parts;
  const expected = createHmac('sha256', key).update(header + '.' + payload).digest();
  const actual = Buffer.from(signature, 'base64url');
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return false;
  const claims = JSON.parse(Buffer.from(payload, 'base64url'));
  const now = Date.now() / 1000;
  return JSON.parse(Buffer.from(header, 'base64url')).alg === 'HS256' &&
    (claims.exp === undefined || claims.exp > now) && (claims.nbf === undefined || claims.nbf <= now);
}

export function makeHandler({env = process.env, getDb = () => require('./baynana-email-database').emailDatabase(), send = fetch} = {}) {
  const live = env.TAMARA_MODE === 'live' || (!env.TAMARA_MODE && env.VERCEL_ENV === 'production');
  const origin = live ? 'https://zamn.games' : env.TAMARA_SANDBOX_ORIGIN;
  const orders = live ? 'zamnTamaraOrders' : 'zamnTamaraTestOrders';
  async function api(path, body) {
    const response = await send((live ? 'https://api.tamara.co' : 'https://api-sandbox.tamara.co') + path, {
      method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(6000),
      headers: { Authorization: 'Bearer ' + env.TAMARA_API_TOKEN, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    if (!response.ok) {
      const needsPhone = path === '/checkout' && [400,422].includes(response.status) && /phone|mobile.number|جوال/i.test(await response.text());
      throw Object.assign(new Error('Tamara request failed'), {status: response.status, needsPhone});
    }
    return response.json();
  }

  async function settle(db, id, order, returningFromCancel = false) {
    const paid = {state:'paid', product: order.product, ...(order.gift?{gift:true,games:[]}:{games:order.games})};
    if (order.state === 'paid') return paid;
    if (!uuid(order.remote)) throw new Error('Session pending');
    const path = '/orders/' + order.remote;
    const check = async () => {
      const result = await api(path);
      if (result.order_id !== order.remote || result.order_reference_id !== id ||
          result.total_amount?.currency !== 'SAR' || priceInHalalas(result.total_amount.amount) !== order.halalas) {
        throw new Error('Order mismatch');
      }
      return result.status;
    };
    let state = await check();
    const latestOutcome = async () => {
      const latest = (await db.ref(orders + '/' + id).get()).val();
      if (latest?.account !== order.account || latest.remote !== order.remote) return {state:'pending'};
      if (latest.state === 'paid') return paid;
      return latest.state === 'ready' ? null : {state:'pending'};
    };
    if (returningFromCancel && state === 'new') return (await latestOutcome()) || {state:'unpaid'};
    async function advance(endpoint, body) {
      try { await api(endpoint, body); }
      catch (error) { if (![400,409,422].includes(error.status)) throw error; }
      return check();
    }
    if(live && ['approved','authorised'].includes(state) &&
       !await require('./offer-retry').beginCapture(db,order.account,order.product,'tamara:'+id))return {state:'pending'};
    if (state === 'approved') state = await advance(path + '/authorise', {});
    if (state === 'authorised') {
      state = await advance('/payments/capture', {
        order_id: order.remote, total_amount: money(order.halalas),
        shipping_info: {shipped_at: new Date().toISOString(), shipping_company: 'Zamn Digital'}
      });
    }
    if (['canceled','cancelled','declined','expired','fully_refunded'].includes(state)){
      const latest = await latestOutcome();
      if (latest) return latest;
      if(order.coupon)await require('./coupons').change(db,order.account,order.coupon,'M_'+id,'release');
      if(live && require('./cart').isOffer(order.product))await require('./cart').releaseOffer(db,order.account,'tamara:'+id);
      return {state:'failed'};
    }
    if (state !== 'fully_captured') return {state:'pending'};
    const player = 'baynanaEmailPlayers/' + order.account;
    const updates = { [orders + '/' + id + '/state']: 'paid' };
    if (live) {
      if(order.coupon)await require('./coupons').settle(db,order,'M_'+id);
      await require('./cart').redeemOffer(db,order.account,order.product,'tamara:'+id);
      const gameCodes = order.games.map(game => CODES[game]);
      if (gameCodes.some(code => !code)) throw new Error('Unknown game');
      updates[player + '/zamnTamaraPurchases/' + id] = {
        product: order.product, paymentId: order.remote, halalas: order.halalas,
        currency:'SAR', gameCodes, activatedAt: Date.now()
      };
      if(order.gift) updates[player+'/zamnTamaraPurchases/'+id].giftCode=await require('./gifts').issue(db,updates,'M',id,order.account,order.games);
      else for (const code of gameCodes) updates[player + '/games/' + code] = true;
    }
    await db.ref().update(updates);
    if(live) await require('./order-numbers').afterPayment(db,'M',id,order.account);
    return paid;
  }

  return async request => {
    const url = new URL(request.url);
    const enabled = (live || env.TAMARA_MODE === 'sandbox') && origin === url.origin &&
      env.TAMARA_API_TOKEN && env.TAMARA_NOTIFICATION_TOKEN;
    if (request.method === 'GET') {
      const item = checkoutProduct(url.searchParams.get('product'));
      if (!enabled || !item) return reply({product:null});
      return reply({product:item.slug});
    }
    if (!enabled || request.method !== 'POST') return reply({error:'unavailable'},503);
    let release;
    try {
      const hook = url.searchParams.has('webhook');
      if (hook && !authenticated(request,url,env.TAMARA_NOTIFICATION_TOKEN)) return reply({},403);
      if (!hook && request.headers.get('origin') !== origin) return reply({},403);
      const body = await request.json();
      const id = hook ? body.order_reference_id : body.orderId;
      if (hook && !uuid(id)) return reply({});
      if (!uuid(id)) return reply({error:'invalid_order'},422);
      const db = getDb();
      const ref = db.ref(orders + '/' + id);
      if (hook) {
        const order = (await ref.get()).val();
        if (!order) return reply({});
        if (!order.remote || order.remote !== body.order_id) return reply({},409);
        const result = await settle(db,id,order);
        return reply({}, result.state === 'pending' ? 503 : 200);
      }
      const session = readSession({headers:{cookie:request.headers.get('cookie')}});
      if (!session || !await isCurrentSession(db,session)) return reply({},401);
      if (body.action === 'confirm') {
        const order = (await ref.get()).val();
        if (order?.account !== session.id) return reply({},404);
        return reply(await settle(db,id,order,body.cancelReturn === true));
      }
      const item = checkoutProduct(body.product);
      const phone = String(body.phone || '').replace(/[ +()-]/g,'').replace(/^(966|0)/,'');
      if (body.action !== 'create' || !item || (body.phone && !/^5\d{8}$/.test(phone))) return reply({error:'invalid_order'},422);
      const cart=require('./cart');
      const [changed,owned,customer]=await Promise.all([
        cart.priceChanged(db,session.id,item.slug),
        cart.alreadyOwned(db,session.id,item.slug,item.games,body.gift),
        liveCustomer(db,session.id)
      ]);
      if(changed)return reply({error:'price_changed'},409);
      if(owned)return reply({error:'already_owned'},409);
      if(!customer)return reply({error:'incomplete_account'},422);
      const coupon=require('./coupons').request(body,item);
      if(coupon===false||coupon&&!live)return reply({error:'coupon_unavailable'},409);
      if(coupon)item.halalas=coupon.net;
      if(live && cart.isOffer(item.slug)){
        const conflict={};
        if(!await cart.reserveOffer(db,session.id,item.slug,'tamara:'+id,conflict))return reply({error:'offer_pending',method:conflict.method},409);
        release=()=>cart.releaseOffer(db,session.id,'tamara:'+id);
      }
      const now = Date.now();
      const reserved = await ref.transaction(current => current === null ? {
        account:session.id, coupon, gift:body.gift===true, product:item.slug, halalas:item.halalas, games:item.games, createdAt:now, state:'creating'
      } : undefined);
      if (!reserved.committed) {
        const existing = reserved.snapshot.val();
        if(!require('./coupons').same(existing?.coupon,coupon))return reply({error:'new_attempt_required'},409);
        if (existing?.account !== session.id || existing.product !== item.slug || !!existing.gift!==(body.gift===true)) return reply({},409);
        if (existing.remote) {
          const result = await settle(db,id,existing);
          if (result.state === 'paid') return reply(result);
          if(existing.coupon&&now-existing.createdAt>=1800000)return reply({error:'new_attempt_required'},409);
          if (result.state === 'pending' && existing.halalas === item.halalas) return reply({url:existing.url});
        }
        return reply({error: now - existing.createdAt < 30000 && !existing.remote ? 'pending' : 'new_attempt_required'},409);
      }
      const back = origin + '/checkout/?' + new URLSearchParams({product:item.slug,provider:'tamara',order:id,...(body.gift===true?{gift:1}:{})}) + '&return=';
      const [first, ...rest] = customer.buyer.name.split(/\s+/);
      if(coupon){
        if(!await require('./coupons').change(db,session.id,coupon,'M_'+id,'hold'))return reply({error:'coupon_unavailable'},409);
        release=()=>require('./coupons').change(db,session.id,coupon,'M_'+id,'release');
      }
      const total = money(item.halalas);
      const result = await api('/checkout', {
        order_reference_id:id, total_amount:total, shipping_amount:money(0), tax_amount:money(0),
        risk_assessment: await riskAssessment(db, session.id, customer.buyer_history.registered_since),
        description:item.name, country_code:'SA', locale:'ar_SA', platform:'web',
        is_mobile:/Mobile|Android/i.test(request.headers.get('user-agent') || ''),
        consumer:{first_name:first,last_name:rest.join(' ') || first,email:customer.buyer.email,phone_number:phone ? '+966'+phone : undefined},
        items:[{name:item.name,reference_id:item.slug,sku:item.slug,type:'Digital',quantity:1,unit_price:total,total_amount:total,tax_amount:money(0),discount_amount:money(0)}],
        merchant_url:{success:back+'success',failure:back+'failure',cancel:back+'cancel',notification:origin+'/api/zamn-tabby?tamara=1&webhook=1'}
      });
      const target = new URL(result.checkout_url);
      if (!uuid(result.order_id) || target.protocol !== 'https:' || !target.hostname.endsWith('.tamara.co') || target.username || target.password) throw new Error('Invalid checkout');
      await ref.update({remote:result.order_id,checkoutId:result.checkout_id,url:target.href,state:'ready'});
      return reply({url:target.href});
    } catch (error) {
      if(release && [400,422].includes(error.status))await release();
      if (error.needsPhone) return reply({error:'phone_required'},422);
      return reply({error:'checkout_unavailable'},503);
    }
  };
}
export default {fetch:makeHandler()};
