const { emailDatabase } = require('./baynana-email-database');
const { hasVerifiedCredential, matches, sign } = require('./baynana-email-session');
const { emailPurchaseKey, readLibrary } = require('./zamn-library');
const { dispatchNotification } = require('./zamn-notifications');

const welcomeWindow = 60 * 60_000;
const welcomeDelay = 3 * 60_000;
const navigationGrace = 15_000;
const accountPattern = /^[a-f0-9]{64}$/;
const pagePattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const campaign = id => 'zamnWelcomeMailV1/' + id;

function welcomeOrigin(req) {
  if (process.env.VERCEL_ENV !== 'production') return null;
  const origin = process.env.ZAMN_STREAM_ORIGIN;
  if (!origin) return null;
  try {
    const url = new URL(origin);
    return url.protocol === 'https:' && url.origin === origin && req.headers.host === url.host ? origin : null;
  } catch {
    return null;
  }
}

function welcomeUntil(profile) {
  const verified = profile?.welcomeConsentedAt;
  return Number.isSafeInteger(verified) && verified > 0 ? verified + welcomeWindow : 0;
}

async function recordWelcomeCheckout(db, id) {
  const consented = (await db.ref('baynanaEmailAuth/' + id + '/welcomeConsentedAt').get()).val();
  if (welcomeUntil({ welcomeConsentedAt: consented }) <= Date.now()) return;
  await db.ref(campaign(id) + '/checkoutStarted').set(true);
}

async function recordWelcomePresence(db, id, { page, sequence, closed }) {
  if (typeof page !== 'string' || !pagePattern.test(page) ||
      !Number.isSafeInteger(sequence) || sequence < 1 || typeof closed !== 'boolean') return;
  const now = Date.now();
  const consented = (await db.ref('baynanaEmailAuth/' + id + '/welcomeConsentedAt').get()).val();
  if (welcomeUntil({ welcomeConsentedAt: consented }) <= now) return;

  const result = await db.ref(campaign(id)).transaction(previous => {
    const state = previous || {};
    if (state.sentAt || state.checkoutStarted || state.unsubscribed || state.tooManyPages) return;
    const pages = state.pages || {};
    const latest = pages[page];
    if ((closed && !latest) || sequence <= (latest?.sequence || 0)) return;
    // Bound the short-lived state without treating unknown tabs as closed.
    if (!latest && Object.keys(pages).length >= 80) return { ...state, tooManyPages: true };
    return { ...state, pages: { ...pages, [page]: { sequence, closed, at: now } } };
  });
  if (!closed) return;
  const state = result.snapshot.val();
  const entry = state?.pages?.[page];
  if (!entry?.closed || entry.sequence !== sequence || state.sentAt || state.checkoutStarted || state.unsubscribed ||
      state.tooManyPages || Object.values(state.pages).some(tab => !tab.closed)) return;

  const { reminderTopic } = await import('./zamn-checkout-reminders.mjs');
  const { send } = await import('@vercel/queue');
  const due = Math.max(consented + welcomeDelay, entry.at + navigationGrace);
  await send(reminderTopic, { kind: 'welcome', accountId: id }, {
    idempotencyKey: 'welcome/' + id + '/' + page + '/' + sequence,
    delaySeconds: Math.max(0, Math.ceil((due - Date.now()) / 1000)),
    retentionSeconds: welcomeWindow / 1000
  });
}

function canSend(state, now) {
  if (!state?.pages || state.sentAt || state.checkoutStarted || state.unsubscribed || state.tooManyPages) return false;
  const pages = Object.values(state.pages);
  return pages.length > 0 && pages.every(page => page.closed && page.at + navigationGrace <= now);
}

async function sendWelcomeReminder(db, store, origin, id) {
  if (typeof id !== 'string' || !accountPattern.test(id)) return;
  const auth = db.ref('baynanaEmailAuth/' + id);
  const ref = db.ref(campaign(id));
  const [snapshot, profileSnap] = await Promise.all([ref.get(), auth.get()]);
  const now = Date.now();
  const profile = profileSnap.val();
  if (!canSend(snapshot.val(), now) || welcomeUntil(profile) <= now || profile.verifiedAt + welcomeDelay > now) return;
  const email = typeof profile.email === 'string' ? profile.email.trim().toLowerCase() : '';
  if (!emailPurchaseKey(email) || sign('email:' + email) !== id || !hasVerifiedCredential(id, profile.credential)) return;
  if (!store) throw new Error('Could not check prior purchases for welcome email.');
  const [library, orders] = await Promise.all([
    readLibrary(db, store, id),
    db.ref('baynanaEmailPlayers/' + id + '/zamnStreamPurchases').get()
  ]);
  if (library.games.length || orders.exists() || !canSend((await ref.get()).val(), Date.now())) return;

  const delivery = await dispatchNotification('zamn-welcome/' + id, {
    to: [email],
    ...await welcomeContent(origin, id, profile.name)
  });
  if (delivery.status !== 'accepted') throw new Error('Welcome email was not accepted.');
  await ref.child('sentAt').set(delivery.updatedAt);
}

async function welcomeContent(origin, id, name) {
  const { welcomeEmail } = await import('./zamn-customer-emails.mjs');
  const unsubscribe = origin + '/api/baynana-email?unsubscribe=' + id + '.' + sign('zamn-welcome-unsubscribe:' + id);
  return {
    ...welcomeEmail({ origin, name, unsubscribe }),
    headers: {
      'List-Unsubscribe': '<' + unsubscribe + '>',
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click'
    }
  };
}

async function welcomeResendContent(db, store, origin, id, profile) {
  if (!store) throw new Error('mail_unavailable');
  const [state, library, orders] = await Promise.all([
    db.ref(campaign(id)).get(),
    readLibrary(db, store, id),
    db.ref('baynanaEmailPlayers/' + id + '/zamnStreamPurchases').get()
  ]);
  const campaignState = state.val();
  if (!profile.welcomeConsentedAt || campaignState?.unsubscribed || campaignState?.checkoutStarted ||
      library.games.length || orders.exists()) return null;
  return welcomeContent(origin, id, profile.name);
}

async function handleWelcomeUnsubscribe(req, res, token) {
  const parts = typeof token === 'string' && /^([a-f0-9]{64})\.([a-f0-9]{64})$/.exec(token);
  if (!parts || !matches(parts[2], sign('zamn-welcome-unsubscribe:' + parts[1]))) {
    return res.status(400).send('رابط الإلغاء غير صالح.');
  }
  if (!['GET', 'POST'].includes(req.method)) return res.status(405).end();
  if (req.method === 'POST') await emailDatabase().ref(campaign(parts[1]) + '/unsubscribed').set(true);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Referrer-Policy', 'no-referrer');
  return res.status(200).send(`<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1"><title>رسائل ألعاب زامن</title>
    <body style="font-family:Tahoma,Arial,sans-serif;color:#352052;background:#f8f2fc"><main style="max-width:30rem;margin:3rem auto;padding:1rem">
    <h1>رسائل ألعاب زامن</h1>${req.method === 'POST' ? '<p>تم إلغاء الاشتراك في رسائل الترحيب.</p>'
      : '<form method="post"><p>تقدر تلغي الاشتراك في رسائل الترحيب من هنا.</p><button type="submit">إلغاء الاشتراك</button></form>'}
    </main></body></html>`);
}

module.exports = { handleWelcomeUnsubscribe, recordWelcomeCheckout, recordWelcomePresence, sendWelcomeReminder, welcomeResendContent, welcomeOrigin, welcomeUntil };
