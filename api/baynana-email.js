const crypto = require('node:crypto');
const emailDatabase = require('./_lib/baynana-email-database');
const { normalizeEmail, purchasedGames } = require('./_lib/email-purchases');
const { sign, matches, readSession, setSession } = require('./_lib/baynana-email-session');

const minute = 60_000;
const otpLifetime = 10 * minute;
const initialResend = 30_000;
const sender = 'verify@zamn.games';

async function sendCode(email, code) {
  const response = await fetch('https://api.sendpulse.com/smtp/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + process.env.SENDPULSE_API_KEY, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(8000),
    body: JSON.stringify({
      email: {
        subject: 'رمز تسجيل الدخول إلى بيننا تحدّي',
        text: 'رمز تسجيل الدخول: ' + code + '\nصلاحية الرمز عشر دقائق.',
        html: Buffer.from('<div dir="rtl">رمز تسجيل الدخول إلى بيننا تحدّي <strong>' +
          code + '</strong><p>صلاحية الرمز عشر دقائق.</p></div>').toString('base64'),
        from: { name: 'بيننا تحدّي', email: sender },
        to: [{ email }]
      }
    })
  });
  const result = await response.json();
  if (!response.ok || result.result !== true) throw new Error('Email provider rejected the message');
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const reply = (status, data) => res.status(status).json(data);
  if (req.method !== 'POST') return reply(405, { error: 'method' });
  try {
    if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) {
      return reply(403, { error: 'origin' });
    }
    const { action, email: rawEmail, name: rawName, code, resend } = req.body || {};
    if (action === 'logout') {
      setSession(res, null);
      return reply(200, { ok: true });
    }
    if (action === 'session' || action === 'profile') {
      const account = readSession(req);
      if (!account) return action === 'session'
        ? reply(200, { ok: true, account: null })
        : reply(401, { error: 'login_required' });
      const player = emailDatabase().ref('baynanaEmailPlayers/' + account);
      const name = (await player.child('name').get()).val();
      if (action === 'session') return reply(200, { ok: true, account: name ? 'email:' + account : null, name });
      if (!name) return reply(401, { error: 'login_required' });
      const email = normalizeEmail((await player.child('email').get()).val());
      const games = await purchasedGames(email).catch(() => null);
      return reply(200, { ok: true, name, email, games });
    }
    if (!process.env.SENDPULSE_API_KEY) return reply(503, { error: 'unavailable' });
    const email = normalizeEmail(rawEmail);
    const name = typeof rawName === 'string' ? rawName.trim() : '';
    if (!email) {
      return reply(422, { error: 'email' });
    }
    const id = sign('email:' + email);
    const db = emailDatabase();
    const challenge = db.ref('baynanaEmailChallenges/' + id);
    const now = Date.now();
    if (action === 'send') {
      if (!name || name.length > 40) return reply(422, { error: 'name' });
      const existing = (await challenge.get()).val();
      const wait = (existing?.resendAt ?? (existing ? existing.sentAt + minute : 0)) - now;
      if (resend !== true && existing && !existing.claim && existing.expiresAt > now) {
        return reply(200, { ok: true, codePending: true, retryAfter: Math.max(0, Math.ceil(wait / 1000)) });
      }
      if (wait > 0) return reply(429, {
        error: 'cooldown', retryAfter: Math.ceil(wait / 1000),
        codePending: !existing.claim && existing.expiresAt > now
      });
      // Limit all requests before contacting the provider, including failed delivery attempts.
      const hour = Math.floor(now / (60 * minute));
      const minuteBucket = Math.floor(now / minute);
      const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();
      const quota = await db.ref('baynanaEmailHourlyQuota').transaction(current => {
        const data = current?.hour === hour ? current : { hour, total: 0, clients: {} };
        const client = sign('ip:' + ip);
        const entry = data.clients[client];
        const count = entry?.minuteBucket === minuteBucket ? entry.count : 0;
        if (data.total >= 40 || count >= 6) return;
        return { hour, total: data.total + 1, clients: { ...data.clients, [client]: { minuteBucket, count: count + 1 } } };
      });
      if (!quota.committed) {
        const hourlyFull = quota.snapshot.val()?.total >= 40;
        const interval = hourlyFull ? 60 * minute : minute;
        return reply(429, { error: 'quota', retryAfter: Math.ceil((interval - now % interval) / 1000) });
      }
      const otp = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
      const nonce = crypto.randomUUID();
      const hash = sign('otp:' + id + ':' + nonce + ':' + otp);
      let replaced;
      const pending = await challenge.transaction(previous => {
        if (previous && ((previous.resendAt ?? previous.sentAt + minute) > now ||
          (resend !== true && !previous.claim && previous.expiresAt > now))) return;
        replaced = previous;
        const resendAt = now + (previous && !previous.claim && previous.expiresAt > now ? minute : initialResend);
        return { hash, nonce, name, sentAt: now, resendAt, expiresAt: now + otpLifetime, attempts: 0 };
      });
      if (!pending.committed) {
        const blocked = pending.snapshot.val();
        const codePending = Boolean(blocked && !blocked.claim && blocked.expiresAt > now);
        const retryAfter = Math.max(0, Math.ceil(((blocked?.resendAt ?? now + initialResend) - now) / 1000));
        if (resend !== true && codePending) return reply(200, { ok: true, codePending, retryAfter });
        return reply(429, { error: 'cooldown', retryAfter, codePending });
      }
      try {
        await sendCode(email, otp);
      } catch (error) {
        await challenge.transaction(value => value === null ? null : value.nonce === nonce ? replaced ?? null : undefined);
        throw error;
      }
      return reply(200, { ok: true, retryAfter: (pending.snapshot.val().resendAt - now) / 1000 });
    }
    if (action !== 'verify' || typeof code !== 'string' || !/^\d{6}$/.test(code)) {
      return reply(422, { error: 'code' });
    }
    const claim = crypto.randomUUID();
    let claimedChallenge;
    const result = await challenge.transaction(current => {
      // A cold RTDB client can see null on the first transaction invocation.
      // Returning null lets the server compare state and retry with the stored challenge.
      if (current === null) return null;
      if (!current || current.claim || current.expiresAt <= now || current.attempts >= 5) return;
      const hash = sign('otp:' + id + ':' + current.nonce + ':' + code);
      if (!matches(hash, current.hash)) return { ...current, attempts: current.attempts + 1 };
      claimedChallenge = current;
      return { name: current.name, sentAt: current.sentAt, expiresAt: current.expiresAt, claim };
    });
    const verified = result.snapshot.val();
    if (!result.committed || verified?.claim !== claim) return reply(422, { error: 'code' });
    try {
      await db.ref('baynanaEmailPlayers/' + id).update({ name: verified.name, email });
    } catch (error) {
      await challenge.transaction(value => value === null ? null : value.claim === claim ? claimedChallenge : undefined);
      throw error;
    }
    setSession(res, id);
    return reply(200, { ok: true, account: 'email:' + id, name: verified.name });
  } catch {
    return reply(503, { error: 'unavailable' });
  }
};
