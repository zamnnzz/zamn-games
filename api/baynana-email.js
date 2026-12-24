const crypto = require('node:crypto');
const { promisify } = require('node:util');
const { emailDatabase } = require('./_lib/baynana-email-database');
const { emailPurchaseKey, linkedPhone } = require('./_lib/zamn-library');
const { isAdminAccount } = require('./_lib/zamn-admin-session');
const { analyticsAccountId, credentialProof, sign, matches, readSession, isCurrentSession, setSession } = require('./_lib/baynana-email-session');
const { handleWelcomeUnsubscribe, recordWelcomePresence, welcomeOrigin, welcomeUntil } = require('./_lib/zamn-welcome-mail');

const scrypt = promisify(crypto.scrypt);
const minute = 60_000;
const sender = 'verify@zamn.games';

async function passwordHash(id, password, salt) {
  const input = sign('baynana-password:' + id + ':' + password);
  const key = await scrypt(input, salt, 32, { N: 65536, r: 8, p: 2, maxmem: 80 * 1024 * 1024 });
  return key.toString('hex');
}

function codeHash(id, purpose, challenge, code, credentialHash, name) {
  // A pending registration created before name collection uses the original code format.
  const prefix = purpose === 'reset' ? 'baynana-reset-otp:' : 'baynana-otp:';
  return sign(prefix + id + ':' + challenge + ':' + code + ':' + credentialHash + (name ? ':' + name : ''));
}

function resetHash(id, token, credential) {
  return sign('baynana-reset-grant:' + id + ':' + token + ':' + credential.hash);
}

async function newCredential(id, password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = await passwordHash(id, password, salt);
  return { salt, hash };
}

async function sendCode(email, code, purpose) {
  const title = purpose === 'reset' ? 'رمز إعادة تعيين كلمة المرور' : 'رمز تفعيل حسابك';
  let response;
  let result;
  try {
    response = await fetch('https://api.sendpulse.com/smtp/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + process.env.SENDPULSE_API_KEY, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        email: {
          subject: title + ' في زامن',
          text: title + ': ' + code + '\nصلاحية الرمز عشر دقائق.',
          html: Buffer.from('<div dir="rtl">' + title + ' في زامن <strong>' +
            code + '</strong><p>صلاحية الرمز عشر دقائق.</p></div>').toString('base64'),
          from: { name: 'زامن', email: sender },
          to: [{ email }]
        }
      })
    });
    result = await response.json();
  } catch (error) {
    console.warn('SendPulse verification request failed', {
      status: response?.status ?? null,
      timedOut: error?.name === 'TimeoutError'
    });
    throw error;
  }
  if (!response.ok || result?.result !== true) {
    const providerCode = result?.error_code ?? result?.code;
    console.warn('SendPulse rejected verification email', {
      status: response.status,
      providerCode: Number.isSafeInteger(providerCode) ? providerCode : null
    });
    throw new Error('Email provider rejected the message');
  }
}

async function accountProfile(db, id, name) {
  if (name === undefined) name = (await db.ref('baynanaEmailAuth/' + id + '/name').get()).val();
  if (!name) name = (await db.ref('baynanaEmailPlayers/' + id + '/name').get()).val();
  return { ok: true, account: 'email:' + id, name: name || 'لاعب', admin: isAdminAccount(id) };
}

async function accountEmail(db, id) {
  const saved = (await db.ref('baynanaEmailAuth/' + id + '/email').get()).val();
  if (saved) return saved;
  const legacy = (await db.ref('baynanaEmailPlayers/' + id + '/email').get()).val();
  const email = typeof legacy === 'string' ? legacy.trim().toLowerCase() : '';
  return email && sign('email:' + email) === id ? email : null;
}

function emailQuota(db, client, now) {
  const hour = Math.floor(now / (60 * minute));
  return db.ref('baynanaEmailHourlyQuota').transaction(current => {
    const data = current?.hour === hour ? current : { hour, total: 0, clients: {} };
    const count = data.clients?.[client] || 0;
    if (data.total >= 40 || count >= 6) return;
    return { hour, total: data.total + 1, clients: { ...data.clients, [client]: count + 1 } };
  });
}

function loginQuota(db, client, id, now) {
  const bucket = Math.floor(now / (15 * minute));
  return db.ref('baynanaEmailLoginQuota/' + client).transaction(current => {
    const data = current?.bucket === bucket ? current : { bucket, total: 0, accounts: {} };
    const count = data.accounts?.[id] || 0;
    if (count >= 10 || data.total >= 40) return;
    return { bucket, total: data.total + 1, accounts: { ...data.accounts, [id]: count + 1 } };
  });
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const reply = (status, data) => res.status(status).json(data);
  try {
    const originForWelcome = welcomeOrigin(req);
    if (originForWelcome && req.query?.unsubscribe) {
      return await handleWelcomeUnsubscribe(req, res, req.query.unsubscribe);
    }
    if (req.method !== 'POST') return reply(405, { error: 'method' });
    if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) {
      return reply(403, { error: 'origin' });
    }
    const { action, email: rawEmail, name: rawName, password, passwordConfirmation, challenge, code, resetToken } = req.body || {};
    const includeProfileEmail = req.body?.includeProfileEmail === true;
    if (action === 'google-config' || action === 'google-login') {
      const google = require('./_lib/zamn-google');
      if (!google.clientId) return reply(503, {error:'unavailable'});
      if (!req.headers.origin || !req.headers['content-type']?.startsWith('application/json')) {
        return reply(403, {error:'origin'});
      }
      if (action === 'google-config') return reply(200,{ok:true,clientId:google.clientId});
      const identity = await google.verify(req.body.credential,google.clientId).catch(()=>null);
      if (!identity) return reply(401,{error:'google_failed'});
      const id = sign('email:' + identity.email);
      if (isAdminAccount(id)) return reply(403,{error:'google_failed'});
      const db = emailDatabase();
      const now = Date.now();
      const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();
      if (!(await loginQuota(db, sign('ip:' + ip), id, now)).committed) return reply(429,{error:'rate'});
      const account = db.ref('baynanaEmailAuth/' + id);
      const result = await account.transaction(current =>
        google.link(current,identity,id,emailPurchaseKey(identity.email),now));
      if (!result.committed) return reply(403,{error:'google_failed'});
      const stored = result.snapshot.val();
      const profile = await accountProfile(db,id,stored.name || null);
      if (originForWelcome && req.body.checkPurchaseRecovery && welcomeUntil(stored)>now) {
        profile.welcomeUntil = welcomeUntil(stored);
      }
      setSession(res,id,stored.sessionVersion);
      return reply(200,profile);
    }
    if (action === 'welcome-presence') {
      if (!originForWelcome || req.headers.origin !== originForWelcome) return reply(403, { error: 'origin' });
      const session = readSession(req);
      if (!session) return reply(401, { error: 'login_required' });
      const db = emailDatabase();
      if (!await isCurrentSession(db, session)) return reply(401, { error: 'login_required' });
      await recordWelcomePresence(db, session.id, req.body);
      return reply(200, { ok: true });
    }
    if (action === 'logout') {
      setSession(res, null);
      return reply(200, { ok: true });
    }
    if (action === 'session') {
      const session = readSession(req);
      if (!session) return reply(401, { error: 'login_required' });
      const db = emailDatabase();
      if (!await isCurrentSession(db, session)) return reply(401, { error: 'login_required' });
      const [profile, phone, email] = await Promise.all([
        accountProfile(db, session.id), linkedPhone(db, session.id),
        includeProfileEmail ? accountEmail(db, session.id) : null
      ]);
      if (includeProfileEmail) profile.email = email;
      if (req.body?.includeAnalyticsId === true) profile.analyticsId = analyticsAccountId(session.id);
      return reply(200, { ...profile, phone });
    }
    if (!['register', 'resend', 'verify', 'login', 'reset-send', 'reset-resend', 'reset-verify', 'reset-password'].includes(action)) {
      return reply(422, { error: 'action' });
    }
    const email = typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return reply(422, { error: 'email' });
    }
    const name = typeof rawName === 'string' ? rawName.trim().replace(/\s+/g, ' ') : '';
    if (action === 'register' && (!name || name.length > 40 || /\p{Cc}/u.test(name))) {
      return reply(422, { error: 'name' });
    }
    const isReset = action.startsWith('reset-');
    const purpose = isReset ? 'reset' : 'register';
    const pendingKey = isReset ? 'reset' : 'pending';
    const isResend = action === 'resend' || action === 'reset-resend';
    const isVerify = action === 'verify' || action === 'reset-verify';
    if (action === 'register' || action === 'login' || action === 'reset-password') {
      if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
        return reply(422, { error: 'password' });
      }
      if (action !== 'login' && password !== passwordConfirmation) {
        return reply(422, { error: 'password_mismatch' });
      }
    }
    if ((isVerify || isResend) && (typeof challenge !== 'string' || !/^[a-f0-9-]{36}$/.test(challenge))) {
      return reply(422, { error: 'challenge' });
    }

    const id = sign('email:' + email);
    const db = emailDatabase();
    const account = db.ref('baynanaEmailAuth/' + id);
    const now = Date.now();
    const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();
    const client = sign('ip:' + ip);

    if (action === 'login') {
      if (!(await loginQuota(db, client, id, now)).committed) return reply(429, { error: 'rate' });
      const stored = (await account.get()).val() || {};
      const { credential, sessionVersion, name: storedName = null, purchaseKey, email: storedEmail } = stored;
      const hash = await passwordHash(id, password, credential?.salt || '0'.repeat(32));
      if (!matches(hash, credential?.hash) || !matches(credentialProof(id, credential), credential.proof)) {
        return reply(401, { error: 'credentials' });
      }
      const updates = {};
      if (!purchaseKey) updates.purchaseKey = emailPurchaseKey(email);
      if (!storedEmail) updates.email = email;
      const [profile] = await Promise.all([
        accountProfile(db, id, storedName),
        account.update({...updates,lastLogin:now}).catch(error => {
          if (Object.keys(updates).length) throw error;
          console.warn('Could not record the account login time.');
        })
      ]);
      if (includeProfileEmail) profile.email = email;
      if (originForWelcome && req.body?.checkPurchaseRecovery === true && welcomeUntil(stored) > now) {
        profile.welcomeUntil = welcomeUntil(stored);
      }
      setSession(res, id, sessionVersion);
      return reply(200, { ...profile });
    }

    if (action === 'reset-password') {
      if (typeof resetToken !== 'string' || !/^[a-f0-9]{64}$/.test(resetToken)) return reply(422, { error: 'reset_expired' });
      function canReset(current) {
        return current?.credential && current.resetGrant?.expiresAt > Date.now() &&
          matches(resetHash(id, resetToken, current.credential), current.resetGrant.hash);
      }
      if (!canReset((await account.get()).val())) return reply(422, { error: 'reset_expired' });
      const credential = await newCredential(id, password);
      credential.proof = credentialProof(id, credential);
      const sessionVersion = crypto.randomUUID();
      const result = await account.transaction(current => {
        if (current === null) return null;
        if (!canReset(current)) return;
        const { reset, resetGrant, ...active } = current;
        return { ...active, credential, sessionVersion };
      });
      if (!result.committed || result.snapshot.child('sessionVersion').val() !== sessionVersion) {
        return reply(422, { error: 'reset_expired' });
      }
      setSession(res, null);
      return reply(200, { ok: true });
    }

    if (isVerify) {
      if (typeof code !== 'string' || !/^\d{6}$/.test(code)) return reply(422, { error: 'code' });
      const profile = isReset ? null : await accountProfile(db, id, null);
      const token = isReset ? crypto.randomBytes(32).toString('hex') : null;
      let grantHash;
      const result = await account.transaction(current => {
        // Firebase can start a transaction with an empty local cache before loading the record.
        if (current === null) return null;
        const pending = current[pendingKey];
        const credential = isReset ? current.credential : pending?.credential;
        if (!credential || (!isReset && current.credential) || pending?.nonce !== challenge ||
          pending.expiresAt <= Date.now() || pending.attempts >= 5) return;
        if (!matches(codeHash(id, purpose, challenge, code, credential.hash, pending.name), pending.hash)) {
          return { ...current, [pendingKey]: { ...pending, attempts: pending.attempts + 1 } };
        }
        if (isReset) {
          grantHash = resetHash(id, token, credential);
          const { reset, ...active } = current;
          return { ...active, resetGrant: { hash: grantHash, expiresAt: Date.now() + 10 * minute } };
        }
        const active = {
          credential: { ...credential, proof: credentialProof(id, credential) },
          email, purchaseKey: emailPurchaseKey(email), verifiedAt: now
        };
        if (pending.name) active.name = pending.name;
        if (originForWelcome && pending.welcomeConsent === true) active.welcomeConsentedAt = now;
        return active;
      });
      if (isReset) {
        if (!result.committed || !grantHash || result.snapshot.child('resetGrant').val()?.hash !== grantHash) {
          return reply(422, { error: 'code' });
        }
        return reply(200, { ok: true, resetToken: token });
      }
      if (!result.committed || !result.snapshot.child('credential').exists()) return reply(422, { error: 'code' });
      setSession(res, id);
      if (includeProfileEmail) profile.email = email;
      const until = welcomeUntil(result.snapshot.val());
      if (until > now) profile.welcomeUntil = until;
      return reply(200, { ...profile, name: result.snapshot.child('name').val() || profile.name });
    }

    if (!process.env.SENDPULSE_API_KEY) return reply(503, { error: 'unavailable' });
    if (!isReset && (await account.child('credential').get()).exists()) return reply(409, { error: 'account_exists' });
    if (!(await emailQuota(db, client, now)).committed) return reply(429, { error: 'rate' });

    const credential = action === 'register' ? await newCredential(id, password) : null;
    const otp = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
    const nonce = crypto.randomUUID();
    const sentAt = Date.now();
    let previous;
    const result = await account.transaction(current => {
      previous = current?.[pendingKey];
      if ((!isReset && current?.credential) || previous?.sentAt > sentAt - minute) return;
      if (isResend && previous?.nonce !== challenge) return current === null ? null : undefined;
      const nextCredential = isReset ? current?.credential : credential || previous.credential;
      const nextName = action === 'register' ? name : !isReset ? previous?.name : undefined;
      const hash = codeHash(id, purpose, nonce, otp, nextCredential?.hash || '', nextName);
      const pending = { hash, nonce, sentAt, expiresAt: sentAt + 10 * minute, attempts: 0 };
      if (!isReset) pending.credential = nextCredential;
      if (nextName) pending.name = nextName;
      if (originForWelcome && !isReset && (isResend ? previous?.welcomeConsent === true :
        req.body?.checkPurchaseRecovery === true && req.body?.welcomeConsent === true)) pending.welcomeConsent = true;
      return { ...current, [pendingKey]: pending };
    });
    const active = result.snapshot.child('credential').exists();
    if (!isReset && active) return reply(409, { error: 'account_exists' });
    const pending = result.snapshot.child(pendingKey).val();
    if (!result.committed || pending?.nonce !== nonce) {
      if (isResend && pending?.nonce !== challenge) return reply(422, { error: 'challenge' });
      return reply(429, { error: 'rate' });
    }
    try {
      if (!isReset || active) await sendCode(email, otp, purpose);
    } catch (error) {
      await account.transaction(current => {
        if (current === null) return null;
        if (current[pendingKey]?.nonce === nonce) {
          const { [pendingKey]: failed, ...other } = current;
          if (previous) return { ...other, [pendingKey]: previous };
          return Object.keys(other).length ? other : null;
        }
      });
      throw error;
    }
    return reply(200, { ok: true, challenge: nonce });
  } catch {
    return reply(503, { error: 'unavailable' });
  }
};
