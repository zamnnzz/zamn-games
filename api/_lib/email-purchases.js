const crypto = require('node:crypto');
const admin = require('firebase-admin');
const { CODES } = require('./activation-catalog');

function normalizeEmail(value) {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : '';
}

function purchasePath(email) {
  return 'emailPurchasesV1/' + crypto.createHash('sha256').update(email).digest('hex');
}

async function purchasedGames(email) {
  const credentials = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!email || !credentials) return null;
  const appName = 'zamn-purchases';
  const app = admin.apps.find(entry => entry?.name === appName) || admin.initializeApp({
    credential: admin.credential.cert(JSON.parse(credentials)),
    databaseURL: 'https://zamn-games-default-rtdb.europe-west1.firebasedatabase.app'
  }, appName);
  const orders = (await app.database().ref(purchasePath(email)).get()).val() || {};
  const purchased = new Set(Object.values(orders).flatMap(order => order?.gameCodes || []));
  return Object.keys(CODES).filter(slug => purchased.has(CODES[slug]));
}

module.exports = { normalizeEmail, purchasePath, purchasedGames };
