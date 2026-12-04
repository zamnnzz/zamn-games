const crypto = require('node:crypto');

const cookieName = 'baynana_email_session';
const maxAge = 7 * 24 * 60 * 60;

function sign(value) {
  const secret = process.env.BAYNANA_EMAIL_SECRET;
  if (!secret || secret.length < 32) throw new Error('Email login secret is missing');
  return crypto.createHmac('sha256', secret).update(value).digest('hex');
}

function matches(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string' || left.length !== right.length) return false;
  return crypto.timingSafeEqual(Buffer.from(left), Buffer.from(right));
}

function credentialProof(id, { salt, hash }) {
  return sign('baynana-verified:' + id + ':' + salt + ':' + hash);
}

function hasVerifiedCredential(id, credential) {
  return Boolean(credential?.hash && credential?.salt && /^[a-f0-9]{64}$/.test(credential.proof) &&
    matches(credential.proof, credentialProof(id, credential)));
}

function analyticsAccountId(id) {
  return sign('zamn-analytics:' + id);
}

function readSession(req) {
  const value = (req.headers.cookie || '').split(/;\s*/)
    .find(cookie => cookie.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
  const parts = /^([a-f0-9]{64})\.(\d+)(?:\.([a-f0-9-]{36}))?\.([a-f0-9]{64})$/.exec(value || '');
  if (!parts || Number(parts[2]) <= Date.now()) return null;
  const data = parts[1] + '.' + parts[2] + (parts[3] ? '.' + parts[3] : '');
  if (!matches(parts[4], sign('session:' + data))) return null;
  return { id: parts[1], version: parts[3] || null };
}

async function isCurrentSession(db, { id, version }) {
  const snapshot = await db.ref('baynanaEmailAuth/' + id + '/sessionVersion').get();
  return version === snapshot.val();
}

function setSession(res, id, version) {
  const data = id ? id + '.' + (Date.now() + maxAge * 1000) + (version ? '.' + version : '') : '';
  const value = id ? data + '.' + sign('session:' + data) : '';
  res.setHeader('Set-Cookie', cookieName + '=' + value +
    '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=' + (id ? maxAge : 0));
}

module.exports = { analyticsAccountId, credentialProof, hasVerifiedCredential, sign, matches, readSession, isCurrentSession, setSession };
