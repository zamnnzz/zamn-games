const { sign, hasVerifiedCredential, credentialProof } = require('./baynana-email-session');
const crypto = require('node:crypto');
const clientId = process.env.ZAMN_GOOGLE_CLIENT_ID || '636074033738-1js658q1q583l49dvabsdbtgt63g0e04.apps.googleusercontent.com';
let keys;

async function verify(token, audience, keySet) {
  if (!audience || typeof token !== 'string' || token.length > 8192) return null;
  const { createRemoteJWKSet, jwtVerify } = await import('jose');
  keys ||= createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
  const { payload:p } = await jwtVerify(token, keySet || keys, {
    issuer:['https://accounts.google.com','accounts.google.com'], audience,
    algorithms:['RS256'], requiredClaims:['exp','iat','sub'], maxTokenAge:'5m', clockTolerance:10
  });
  if (p.aud !== audience || (p.azp && p.azp !== audience) ||
      typeof p.sub !== 'string' || !p.sub || p.email_verified !== true ||
      typeof p.email !== 'string' || p.email.length > 254) return null;
  const email = p.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  if (!email.endsWith('@gmail.com') && !(typeof p.hd === 'string' && p.hd)) return null;
  const name = typeof p.name === 'string' ? p.name.replace(/[<>\p{Cc}]/gu,'').trim().slice(0,40) : '';
  return {email, name:name || 'لاعب', subject:sign('google:' + p.sub)};
}

function link(current, identity, id, purchaseKey, now) {
  if (current?.googleSubject && current.googleSubject !== identity.subject) return;
  if (current?.email && current.email !== identity.email) return;
  if (current?.credential) {
    if (!hasVerifiedCredential(id,current.credential)) return;
    return {...current, email:identity.email, purchaseKey:current.purchaseKey || purchaseKey,
      googleSubject:identity.subject, lastLogin:now};
  }
  // Unusable random password record keeps email recovery and registration guards intact.
  const credential = {salt:crypto.randomBytes(16).toString('hex'), hash:crypto.randomBytes(32).toString('hex')};
  credential.proof = credentialProof(id,credential);
  return {credential, email:identity.email, name:identity.name, purchaseKey,
    googleSubject:identity.subject, verifiedAt:now, lastLogin:now};
}
module.exports = {clientId,verify,link};
