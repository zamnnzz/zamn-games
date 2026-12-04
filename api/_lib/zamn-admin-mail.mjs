import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { checkoutReminderSubject, welcomeSubject } from './zamn-customer-emails.mjs';
import { checkoutResendContent } from './zamn-checkout-reminders.mjs';
import { normalizeEmail, uuid } from './zamn-stream-client.mjs';

const require = createRequire(import.meta.url);
const { hasVerifiedCredential, sign } = require('./baynana-email-session');
const { purchaseDatabase } = require('./baynana-email-database');
const { emailPurchaseKey } = require('./zamn-library');
const { dispatchNotification } = require('./zamn-notifications');
const { welcomeResendContent } = require('./zamn-welcome-mail');

const subjects = new Map([
  [checkoutReminderSubject, 'checkout'],
  ['باقي خطوة وتكمل طلبك في ألعاب زامن', 'checkout'],
  [welcomeSubject, 'welcome']
]);
const canRetry = new Set(['delivered', 'opened', 'clicked', 'failed']);
const events = new Set(['queued', 'scheduled', 'sent', 'delivered', 'opened', 'clicked',
  'delivery_delayed', 'bounced', 'complained', 'suppressed', 'failed', 'canceled']);
const leaseTime = 60_000;

function senderAddress(value) {
  if (typeof value !== 'string') return '';
  return normalizeEmail(/<([^<>]+)>\s*$/.exec(value)?.[1] || value);
}

function identify(message) {
  const sender = senderAddress(process.env.SUPPORT_EMAIL_FROM);
  const kind = subjects.get(message?.subject);
  if (!sender || !kind || !uuid(message.id) || senderAddress(message.from) !== sender ||
      !Array.isArray(message.to) || message.to.length !== 1 || message.cc?.length || message.bcc?.length) return null;
  const email = normalizeEmail(message.to[0]);
  if (!emailPurchaseKey(email)) return null;
  const status = events.has(message.last_event) ? message.last_event : 'unknown';
  return { id: message.id, kind, email, status, sentAt: Date.parse(message.created_at) || null };
}

async function providerGet(path) {
  const key = (process.env.RESEND_EMAIL_READ_API_KEY || process.env.RESEND_API_KEY || '').trim();
  if (!key) throw new Error('mail_read_not_configured');
  const response = await fetch('https://api.resend.com/emails' + path, {
    headers: { Authorization: 'Bearer ' + key },
    redirect: 'error',
    signal: AbortSignal.timeout(5000)
  });
  if ([401, 403].includes(response.status)) throw new Error('mail_read_denied');
  if (response.status === 429) throw new Error('mail_rate_limited');
  if (response.status === 404) throw new Error('mail_not_found');
  if (!response.ok) throw new Error('mail_unavailable');
  return response.json();
}

export async function listCustomerMail(db, kind, cursor) {
  if (!['checkout', 'welcome'].includes(kind) || (cursor && !uuid(cursor))) throw new Error('mail_invalid');
  if (!senderAddress(process.env.SUPPORT_EMAIL_FROM)) throw new Error('mail_read_not_configured');

  const query = new URLSearchParams({ limit: '50' });
  if (cursor) query.set('after', cursor);
  const page = await providerGet('?' + query);
  if (!Array.isArray(page?.data)) throw new Error('mail_unavailable');
  const rows = page.data.map(identify).filter(row => row?.kind === kind);
  const names = new Map();
  await Promise.all([...new Set(rows.map(row => row.email))].map(async email => {
    const id = sign('email:' + email);
    const name = (await db.ref('baynanaEmailAuth/' + id + '/name').get()).val();
    if (typeof name === 'string') names.set(email, name.slice(0, 100));
  }));
  const tail = page.data.at(-1)?.id;
  return {
    messages: rows.map(row => ({...row, name: names.get(row.email) || '', canRetry: canRetry.has(row.status)})),
    nextCursor: page.has_more && uuid(tail) ? tail : null
  };
}

function findOrderId(message, origin) {
  // Recover the original order from this application's existing Resend templates.
  const links = String(message.text || '').match(/https:\/\/[^\s<>"]+/g) || [];
  for (const link of links) {
    try {
      const url = new URL(link);
      if (url.origin !== origin || url.pathname !== '/checkout/') continue;
      const id = url.searchParams.get('resume') || url.searchParams.get('sourceOrder');
      if (uuid(id)) return id;
    } catch {
      // Ignore plain-text links which do not parse.
    }
  }
  return null;
}

export async function resendCustomerMail(db, req, id) {
  if (!uuid(id)) throw new Error('mail_invalid');
  const origin = process.env.ZAMN_STREAM_ORIGIN;
  if (process.env.VERCEL_ENV !== 'production' || !origin || req.headers.origin !== origin ||
      new URL(origin).protocol !== 'https:' || new URL(origin).origin !== origin) throw new Error('forbidden');

  const message = await providerGet('/' + id);
  const row = identify(message);
  if (!row || row.id !== id) throw new Error('mail_not_found');
  if (!canRetry.has(row.status)) throw new Error('mail_not_retryable');
  const account = sign('email:' + row.email);
  const profile = (await db.ref('baynanaEmailAuth/' + account).get()).val();
  if (normalizeEmail(profile?.email) !== row.email || !hasVerifiedCredential(account, profile?.credential)) {
    throw new Error('mail_not_retryable');
  }
  const orderId = row.kind === 'checkout' ? findOrderId(message, origin) : null;
  if (row.kind === 'checkout' && !orderId) throw new Error('mail_not_retryable');

  // One lease per account and order, including when the operator selects an earlier copy.
  const guard = db.ref('zamnAdminMailV1/' + account + '/' + (orderId || 'welcome'));
  const now = Date.now();
  const lease = randomUUID();
  const result = await guard.transaction(previous => {
    if (previous?.until > now) return;
    const attempt = !previous?.accepted && previous?.createdAt + 86_000_000 > now ? previous : null;
    return { lease, until: now + leaseTime, attempt: attempt?.attempt || lease, createdAt: attempt?.createdAt || now };
  });
  if (!result.committed) throw new Error('mail_rate_limited');

  const store = purchaseDatabase();
  const content = row.kind === 'checkout'
    ? await checkoutResendContent(db, store, { key: process.env.ZAMN_STREAM_API_KEY, origin }, account, orderId, profile)
    : await welcomeResendContent(db, store, origin, account, profile);
  if (!content) throw new Error('mail_no_longer_eligible');

  const send = await dispatchNotification('zamn-admin-mail/' + result.snapshot.val().attempt, {
    to: [row.email], ...content
  });
  if (send.status !== 'accepted') throw new Error('mail_send_failed');
  await guard.transaction(current => current?.lease === lease
    ? {...current, accepted: true, until: Date.now() + leaseTime} : undefined);
  return { id: send.providerId, kind: row.kind, email: row.email, name: String(profile.name || '').slice(0, 100),
    status: 'queued', sentAt: send.updatedAt, canRetry: false };
}
