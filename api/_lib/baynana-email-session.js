const crypto = require('node:crypto');

const cookieName = 'baynana_email_session';
const sessionLifetimeSeconds = 400 * 24 * 60 * 60;

function sign(value) {
  const secret = process.env.BAYNANA_EMAIL_SECRET;
  if (!secret || secret.length < 32) throw new Error('Email login secret is missing');
  return crypto.createHmac('sha256', secret).update(value).digest('hex');
}

function matches(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string' || left.length !== right.length) return false;
  return crypto.timingSafeEqual(Buffer.from(left), Buffer.from(right));
}

function readSession(req) {
  const value = (req.headers.cookie || '').split(/;\s*/)
    .find(cookie => cookie.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
  const parts = /^([a-f0-9]{64})\.(\d+)\.([a-f0-9]{64})$/.exec(value || '');
  if (!parts || Number(parts[2]) <= Date.now()) return null;
  return matches(parts[3], sign('session:' + parts[1] + '.' + parts[2])) ? parts[1] : null;
}

function setSession(res, id) {
  const data = id ? id + '.' + (Date.now() + sessionLifetimeSeconds * 1000) : '';
  const value = id ? data + '.' + sign('session:' + data) : '';
  res.setHeader('Set-Cookie', cookieName + '=' + value +
    '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=' + (id ? sessionLifetimeSeconds : 0));
}

module.exports = { sign, matches, readSession, setSession };
