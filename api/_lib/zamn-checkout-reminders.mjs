import { createRequire } from 'node:module';
import { normalizeEmail, priceInHalalas, stream, uuid } from './zamn-stream-client.mjs';
import { checkoutReminderEmail } from './zamn-customer-emails.mjs';

const require = createRequire(import.meta.url);
const catalog = require('./zamn-stream-catalog.json');
const { BUNDLES } = require('./activation-catalog');
const { hasVerifiedCredential, sign } = require('./baynana-email-session');
const { emailPurchaseKey, readLibrary } = require('./zamn-library');
const { dispatchNotification } = require('./zamn-notifications');

export const reminderTopic = 'zamn-checkout-reminders';
const delay = 120_000;
const reminderWindow = 10 * 60_000;
const duplicateWindow = 30 * 60_000;
const bundles = new Map(Object.values(BUNDLES).map(bundle => ['bundle-' + bundle.id, bundle.games]));

export async function scheduleCheckoutReminder(ref, orderId) {
  const now = Date.now();
  const result = await ref.child('checkoutOpenedAt').transaction(value => value ?? now);
  const openedAt = result.snapshot.val();
  const age = now - openedAt;
  if (!Number.isSafeInteger(openedAt) || age < 0 || age >= reminderWindow) return;
  const { send } = await import('@vercel/queue');
  await send(reminderTopic, { orderId }, {
    idempotencyKey: orderId,
    delaySeconds: Math.max(0, Math.ceil((openedAt + delay - Date.now()) / 1000)),
    retentionSeconds: reminderWindow / 1000
  });
}

function reminderDue(order, now) {
  return order?.state === 'ready' && !order.invoiceId && !order.reminderSentAt && order.expiresAt > now &&
    Number.isSafeInteger(order.checkoutOpenedAt) && order.checkoutOpenedAt + delay <= now &&
    order.checkoutOpenedAt + reminderWindow > now;
}

async function verifiedStreamLink(config, orderId, order) {
  const link = await stream(config, '/payment_links/' + order.linkId);
  if (link?.id !== order.linkId || link.organization_consumer_id !== order.consumerId ||
      link.custom_metadata?.zamn_order_id !== orderId || link.currency !== 'SAR') {
    throw new Error('Could not verify the checkout link.');
  }
  return link;
}

function isUnpaid(link) {
  const collected = link.amount_collected_in_smallest_unit ?? priceInHalalas(link.amount_collected);
  if (!Number.isSafeInteger(collected) || collected < 0) throw new Error('Could not verify the amount collected.');
  return collected === 0;
}

async function streamHasUnpaidLink(config, orderId, order) {
  const link = await verifiedStreamLink(config, orderId, order);
  return link.status === 'ACTIVE' && isUnpaid(link);
}

export function reminderProduct(slug) {
  const item = Object.hasOwn(catalog, slug) ? catalog[slug] : null;
  if (!item) return null;
  return { name: item.reviewName || item.name, amount: item.halalas, games: item.games || bundles.get(slug) || [slug] };
}

export async function sendCheckoutReminder(db, store, config, orderId) {
  if (!uuid(orderId)) return;
  const ref = db.ref('zamnStreamOrdersV1/' + orderId);
  const order = (await ref.get()).val();
  if (!reminderDue(order, Date.now()) || !Object.hasOwn(catalog, order.slug) ||
      !/^[a-f\d]{64}$/.test(order.account) || !uuid(order.linkId) || !uuid(order.consumerId)) return;
  const {name, games} = reminderProduct(order.slug);
  const [profile, library] = await Promise.all([
    db.ref('baynanaEmailAuth/' + order.account).get().then(snapshot => snapshot.val()),
    readLibrary(db, store, order.account)
  ]);
  const email = normalizeEmail(profile?.email);
  if (!emailPurchaseKey(email) || sign('email:' + email) !== order.account ||
      !hasVerifiedCredential(order.account, profile.credential) || games.every(game => library.games.includes(game))) return;
  if (!await streamHasUnpaidLink(config, orderId, order)) return;

  // Deduplicate repeated attempts for the same product without blocking retries for this order.
  const guard = db.ref('zamnCheckoutRemindersV1/' + order.account + '/' + order.slug);
  const now = Date.now();
  const claim = await guard.transaction(previous => {
    if (previous?.orderId === orderId) return previous;
    if (previous?.until > now) return;
    return { orderId, until: now + duplicateWindow };
  });
  if (!claim.committed) return;
  const [current, currentLibrary] = await Promise.all([ref.get(), readLibrary(db, store, order.account)]);
  if (!reminderDue(current.val(), Date.now()) || games.every(game => currentLibrary.games.includes(game))) return;

  const resume = new URL('/checkout/', config.origin);
  resume.search = new URLSearchParams({ product: order.slug, resume: orderId });
  const notification = await dispatchNotification('zamn-checkout-reminder/' + orderId, {
    to: [email],
    ...checkoutReminderEmail({
      origin: config.origin, name: profile.name, orderId,
      product: name, amount: order.halalas, games: games.length,
      href: resume.href
    })
  });
  if (notification.status !== 'accepted') throw new Error('Checkout reminder email was not accepted.');
  await ref.child('reminderSentAt').set(notification.updatedAt);
}

export async function checkoutResendContent(db, store, config, account, orderId, profile) {
  if (!store || !config.key) throw new Error('mail_unavailable');
  const ref = db.ref('zamnStreamOrdersV1/' + orderId);
  const order = (await ref.get()).val();
  const product = reminderProduct(order?.slug);
  if (order?.account !== account || !product || order.state !== 'ready' || order.invoiceId ||
      !uuid(order.linkId) || !uuid(order.consumerId) || !Number.isSafeInteger(order.expiresAt)) return null;
  const link = await verifiedStreamLink(config, orderId, order);
  if (!isUnpaid(link)) return null;

  const [current, library] = await Promise.all([ref.get(), readLibrary(db, store, account)]);
  if (current.val()?.state !== 'ready' || current.val()?.invoiceId ||
      product.games.every(game => library.games.includes(game))) return null;

  const useOriginal = link.status === 'ACTIVE' && order.expiresAt > Date.now();
  const resume = new URL('/checkout/', config.origin);
  resume.searchParams.set('product', order.slug);
  resume.searchParams.set(useOriginal ? 'resume' : 'sourceOrder', orderId);
  return checkoutReminderEmail({
    origin: config.origin, name: profile.name, orderId, product: product.name,
    amount: useOriginal ? order.halalas : product.amount, games: product.games.length,
    href: resume.href, freshCheckout: !useOriginal
  });
}
