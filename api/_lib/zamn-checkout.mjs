import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { CODES, BUNDLES } = require('./activation-catalog');
const { sign, hasVerifiedCredential } = require('./baynana-email-session');
const catalog = require('./zamn-stream-catalog.json');

const bundles = new Map(Object.values(BUNDLES).map(bundle => ['bundle-' + bundle.id, bundle.games]));

export function checkoutProduct(slug) {
  if (typeof slug==='string' && slug.startsWith('cart1-')) return require('./cart').cartProduct(slug);
  if (typeof slug !== 'string' || !Object.hasOwn(catalog, slug)) return null;
  const item = catalog[slug];
  const games = item.games ?? bundles.get(slug) ?? [slug];
  if (!games.length || games.some(game => !Object.hasOwn(CODES, game)) ||
      !Number.isSafeInteger(item.halalas) || item.halalas <= 0) return null;
  return { slug, name: item.name, halalas: item.halalas, games };
}

function field(value, max) {
  return typeof value === 'string' && value.trim().length <= max ? value.trim() : '';
}

export async function liveCustomer(db, id) {
  const account = (await db.ref('baynanaEmailAuth/' + id).get()).val();
  const player = db.ref('baynanaEmailPlayers/' + id);
  const email = field(account?.email || (await player.child('email').get()).val(), 254).toLowerCase();
  const name = field(account?.name || (await player.child('name').get()).val(), 120);
  const registered = Number(account?.verifiedAt);
  if (!name || !email || sign('email:' + email) !== id || !hasVerifiedCredential(id, account?.credential) ||
      !Number.isFinite(registered) || registered <= 0 || registered > Date.now()) return null;
  return {
    buyer: { name, email },
    buyer_history: { registered_since: new Date(registered).toISOString(), is_email_verified: true }
  };
}
