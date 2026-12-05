const receiptKey = 'zamn-purchase-feedback';
const purchaseHash = '#purchase-confirmed';
const lifetime = 15 * 60_000;
const slugPattern = /^[a-z0-9][a-z0-9-]*$/;

function destinationKey(url) {
  return url.pathname.replace(/\/$/, '') + url.search;
}

export function rememberPurchase(destination, games) {
  const url = new URL(destination, location.origin);
  if (url.origin !== location.origin || !Array.isArray(games) || !games.length ||
      games.some(game => typeof game !== 'string' || !slugPattern.test(game))) return false;
  try {
    sessionStorage.setItem(receiptKey, JSON.stringify({
      destination: destinationKey(url), games, expiresAt: Date.now() + lifetime
    }));
    return true;
  } catch {
    return false;
  }
}

export function showPurchaseFeedback(anchor, ownedGames, message) {
  if (!anchor || location.hash !== purchaseHash) return;
  try {
    const receipt = JSON.parse(sessionStorage.getItem(receiptKey));
    if (receipt?.expiresAt < Date.now()) sessionStorage.removeItem(receiptKey);
    const url = new URL(location.href);
    const owned = new Set(ownedGames);
    if (!receipt || !(receipt.expiresAt > Date.now()) || receipt.destination !== destinationKey(url) ||
        !Array.isArray(receipt.games) || !receipt.games.length ||
        !receipt.games.every(game => owned.has(game))) return;

    sessionStorage.removeItem(receiptKey);
    url.hash = '';
    history.replaceState(history.state, '', url);
  } catch {
    return;
  }

  if (!document.getElementById('zamnPurchaseFeedbackStyle')) {
    const link = document.createElement('link');
    link.id = 'zamnPurchaseFeedbackStyle';
    link.rel = 'stylesheet';
    link.href = '/checkout/purchase-feedback.css?v=1';
    document.head.append(link);
  }

  const notice = document.createElement('p');
  notice.id = 'zamnPurchaseFeedback';
  notice.setAttribute('role', 'status');
  anchor.after(notice);
  requestAnimationFrame(() => { notice.textContent = message; });
}
