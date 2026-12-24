import { rememberPurchase } from '/checkout/purchase-feedback.js?v=1';

export async function checkoutRequest(body, provider = 'stream') {
  if(body.action==='create' && globalThis.zamnCheckoutCoupon?.product===body.product)body.coupon=globalThis.zamnCheckoutCoupon;
  const endpoint = provider === 'tamara' ? '/api/zamn-tabby?tamara=1' : provider === 'tabby' ? '/api/zamn-tabby' : '/api/zamn-stream';
  const response = await fetch(endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(20000), body: JSON.stringify(body)
  });
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error('Checkout request failed'), {
    status: response.status, code: result.error, method:result.method
  });
  return result;
}

export function checkoutLogin(next) {
  return '/baynana/account/?' + new URLSearchParams({ section: 'zamn', checkout: next });
}

export function purchaseDestination(product) {
  const game = window.ZAMN_GAMES?.find(item => item.slug === product);
  return game ? game.path : '/baynana/account/?section=zamn';
}

export function purchaseSuccessDestination(result) {
  if(result.state==='paid' && result.product){
    for(const key of ['localStorage','sessionStorage']){
      try{
        const store=window[key];
        if(JSON.parse(store.getItem('zamn-cart-v1'))?.slug===result.product)store.removeItem('zamn-cart-v1');
      }catch{}
    }
  }
  if(result.gift) return '/baynana/account/?section=zamn&account=1#orders';
  const destination = purchaseDestination(result.product);
  if (result.state !== 'paid' || !rememberPurchase(destination, result.games)) return destination;
  return destination + '#purchase-confirmed';
}

export function openStreamCheckout(product, orderId) {
  const query = new URLSearchParams({ product, open: orderId });
  return '/api/zamn-stream?' + query;
}

function attemptKey(product) {
  return 'zamn-stream-order:' + product;
}

function isStreamCheckout(link) {
  return (link.origin === 'https://streampay.sa' && /^\/(?:s|ds)\/[a-zA-Z0-9_-]+\/?$/.test(link.pathname)) ||
    (link.origin === 'https://billing.streampay.sa' && /^\/payment-link\/[a-f\d-]{36}$/i.test(link.pathname));
}

export function clearPaymentAttempt(product) {
  try { sessionStorage.removeItem(attemptKey(product)); } catch {}
}

function orderIdFor(product) {
  let orderId;
  try { orderId = sessionStorage.getItem(attemptKey(product)); } catch {}
  if (orderId) return orderId;
  orderId = crypto.randomUUID();
  try { sessionStorage.setItem(attemptKey(product), orderId); } catch {}
  return orderId;
}

async function createCheckout(product, gift=false, embedded=false) {
  const attempt=gift?'gift:'+product:product;
  const makeOrder = () => checkoutRequest({ action: 'create', product, ...(embedded?{embedded:true}:{}), ...(gift?{gift:true}:{}), orderId: orderIdFor(attempt) });
  try {
    return await makeOrder();
  } catch (error) {
    if (!['new_attempt_required', 'invalid_order'].includes(error.code)) throw error;
    clearPaymentAttempt(attempt);
    return makeOrder();
  }
}

export async function startPayment(product, gift=false, embedded=false) {
  const attempt=gift?'gift:'+product:product;
  const result = await createCheckout(product,gift,embedded);
  if (result.state === 'paid') {
    clearPaymentAttempt(attempt);
    return purchaseSuccessDestination(result);
  }
  const link = new URL(result.storeUrl || result.url);
  const valid = result.storeUrl ? link.origin === 'https://zamn1.com' : isStreamCheckout(link);
  if (!valid || link.username || link.password) throw new Error('Invalid checkout URL');
  if (result.storeUrl) {
    clearPaymentAttempt(attempt);
    return link.href;
  }
  const fallback=result.orderId ? openStreamCheckout(product,result.orderId) : link.href;
  return embedded ? {paymentLink:link.href,fallback,validForMs:result.validForMs} : fallback;
}

// Only retry availability checks. Never repeat payment creation here.
export function paymentAvailability(product, signal) {
  async function check(provider) {
    const bank = provider === 'bank';
    const query = new URLSearchParams({ product });
    if (provider === 'tamara') query.set('tamara', '1');
    for (const timeout of [4500, 8000]) {
      if (!product || signal?.aborted) return null;
      try {
        const deadline = AbortSignal.timeout(timeout);
        const options = {signal: signal && AbortSignal.any ? AbortSignal.any([signal, deadline]) : deadline};
        if (bank) Object.assign(options, {
          method:'POST', headers:{'Content-Type':'application/json'},
          body:JSON.stringify({action:'bank-info',product})
        });
        const response = await fetch(bank ? '/api/game-access' : '/api/zamn-tabby?' + query, options);
        if(bank&&response.status===401)return {product,loginRequired:true};
        const conflict=bank && response.status===409 ? await response.json() : null;
        if(conflict?.error==='offer_pending')return {product,pending:conflict};
        if(conflict?.error==='already_owned'){
          const giftResponse=await fetch('/api/game-access',{...options,body:JSON.stringify({action:'bank-info',product,gift:true})});
          if(!giftResponse.ok)return null;
          const giftBank=(await giftResponse.json()).bank;
          return giftBank?.product===product?{...giftBank,giftOnly:true}:null;
        }
        if (response.status === 408 || response.status >= 500) continue;
        if (!response.ok) return null;
        const data = await response.json();
        return bank ? (data.bank?.product === product ? data.bank : null) : data.product === product;
      } catch {
        if (signal?.aborted) return null;
      }
    }
    return undefined;
  }
  return ['tabby','tamara','bank'].map(provider => ({
    provider, result:check(provider), retry:()=>check(provider), signal
  }));
}

export function tabbyCheckoutPath(product) {
  return '/checkout/?' + new URLSearchParams({ product, provider: 'tabby', pay: '1' });
}

function tabbyAttemptKey(product) {
  return product === 'bundle-complete' ? 'zamn-tabby-order' : 'zamn-tabby-order:' + product;
}

export function clearTabbyAttempt(product) {
  try { sessionStorage.removeItem(tabbyAttemptKey(product)); } catch {}
}

export async function startTabbyPayment(product, gift=false) {
  const attempt=gift?'gift:'+product:product;
  function makeOrder() {
    let orderId;
    try { orderId = sessionStorage.getItem(tabbyAttemptKey(attempt)); } catch {}
    if (!orderId) {
      orderId = crypto.randomUUID();
      try { sessionStorage.setItem(tabbyAttemptKey(attempt), orderId); } catch {}
    }
    return checkoutRequest({ action: 'create', product, ...(gift?{gift:true}:{}), orderId }, 'tabby');
  }

  let result;
  try { result = await makeOrder(); }
  catch (error) {
    if (!['new_attempt_required', 'invalid_order'].includes(error.code)) throw error;
    clearTabbyAttempt(attempt);
    result = await makeOrder();
  }
  if (result.state === 'paid') {
    clearTabbyAttempt(attempt);
    return purchaseSuccessDestination(result);
  }
  const link = new URL(result.url);
  if (!['https://checkout.tabby.ai', 'https://checkout.tabby.sa'].includes(link.origin) || link.username || link.password) {
    throw new Error('Invalid Tabby checkout URL');
  }
  return link.href;
}

export function clearTamaraAttempt(product) {
  try { sessionStorage.removeItem('zamn-tamara:' + product); } catch {}
}

export async function startTamara(product, phone, gift=false) {
  const attempt=gift?'gift:'+product:product;
  const key = 'zamn-tamara:' + attempt;
  let orderId;
  try { orderId = sessionStorage.getItem(key); } catch {}
  orderId ||= crypto.randomUUID();
  try { sessionStorage.setItem(key, orderId); } catch {}
  let result;
  try {
    result = await checkoutRequest({action:'create', product, ...(gift?{gift:true}:{}), phone, orderId}, 'tamara');
  } catch (error) {
    if (['phone_required','new_attempt_required'].includes(error.code) || error.status === 401) clearTamaraAttempt(attempt);
    throw error;
  }
  if (result.state === 'paid') {
    clearTamaraAttempt(attempt);
    return purchaseSuccessDestination(result);
  }
  const target = new URL(result.url);
  if (target.protocol !== 'https:' || !target.hostname.endsWith('.tamara.co') || target.username || target.password) {
    throw new Error('Invalid Tamara URL');
  }
  return target.href;
}
