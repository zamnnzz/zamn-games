export async function checkoutRequest(body) {
  const response = await fetch('/api/zamn-stream', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(20000), body: JSON.stringify(body)
  });
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error('Checkout request failed'), {
    status: response.status, code: result.error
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

function attemptKey(product) {
  return 'zamn-stream-order:' + product;
}

const checkoutNavigationKey = 'zamn-stream-navigation';

function isStreamCheckout(link) {
  return (link.origin === 'https://streampay.sa' && /^\/(?:s|ds)\/[a-zA-Z0-9_-]+\/?$/.test(link.pathname)) ||
    (link.origin === 'https://billing.streampay.sa' && /^\/payment-link\/[a-f\d-]{36}$/i.test(link.pathname));
}

function checkoutNavigation() {
  try { return JSON.parse(sessionStorage.getItem(checkoutNavigationKey)); } catch { return null; }
}

function clearCheckoutNavigation() {
  try { sessionStorage.removeItem(checkoutNavigationKey); } catch {}
}

export function navigateToCheckout(target, product, replace = false) {
  if (isStreamCheckout(new URL(target, location.origin))) {
    try {
      const orderId = sessionStorage.getItem(attemptKey(product));
      if (orderId) {
        history.replaceState({ ...history.state, zamnCheckoutOrder: orderId }, '');
        // Trim any old forward entries and replace this new slot with the hosted checkout.
        history.pushState(null, '');
        sessionStorage.setItem(checkoutNavigationKey, JSON.stringify({ orderId, anchorLength: history.length - 1 }));
        replace = true;
      }
    } catch {}
  }
  if (replace) location.replace(target);
  else location.assign(target);
}

export function returnFromCheckout(orderId, product) {
  const destination = purchaseDestination(product);
  const checkout = checkoutNavigation();
  const offset = checkout?.anchorLength - history.length;
  if (orderId && checkout?.orderId === orderId && Number.isInteger(offset) && checkout.anchorLength >= 1 && offset < 0) {
    try {
      sessionStorage.setItem(checkoutNavigationKey, JSON.stringify({ ...checkout, confirmedProduct: product }));
      history.go(offset);
      const fallback = setTimeout(() => {
        clearCheckoutNavigation();
        location.replace(destination);
      }, 2000);
      window.addEventListener('pagehide', () => clearTimeout(fallback), { once: true });
      return;
    } catch { clearCheckoutNavigation(); }
  }
  location.replace(destination);
}

export function resumeCheckoutReturn() {
  const orderId = history.state?.zamnCheckoutOrder;
  if (!orderId) return false;
  const checkout = checkoutNavigation();
  if (checkout?.orderId !== orderId || !checkout.confirmedProduct) return false;
  clearCheckoutNavigation();
  const { zamnCheckoutOrder, ...state } = history.state;
  history.replaceState(state, '');
  const destination = purchaseDestination(checkout.confirmedProduct);
  // A new entry discards the forward entries left by Stream when we return to the saved page.
  if (location.pathname + location.search + location.hash === destination) {
    history.pushState(state, '', destination);
    location.reload();
  } else {
    location.assign(destination);
  }
  return true;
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

async function createCheckout(product) {
  const makeOrder = () => checkoutRequest({ action: 'create', product, orderId: orderIdFor(product) });
  try {
    return await makeOrder();
  } catch (error) {
    if (!['new_attempt_required', 'invalid_order'].includes(error.code)) throw error;
    clearPaymentAttempt(product);
    return makeOrder();
  }
}

export async function startPayment(product) {
  const result = await createCheckout(product);
  if (result.state === 'paid') {
    clearPaymentAttempt(product);
    return purchaseDestination(result.product);
  }
  const link = new URL(result.storeUrl || result.url);
  const valid = result.storeUrl ? link.origin === 'https://zamn1.com' : isStreamCheckout(link);
  if (!valid || link.username || link.password) throw new Error('Invalid checkout URL');
  if (result.storeUrl) clearPaymentAttempt(product);
  return link.href;
}
