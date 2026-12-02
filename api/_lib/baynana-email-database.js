const admin = require('firebase-admin');

function databaseFor(name, databaseURL, credentials) {
  const app = admin.apps.find(entry => entry?.name === name) || admin.initializeApp({
    databaseURL,
    credential: admin.credential.cert(JSON.parse(credentials))
  }, name);
  return app.database();
}

function purchaseDatabase() {
  const credentials = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!credentials) return null;
  try {
    return databaseFor('zamn-purchases', 'https://zamn-games-default-rtdb.europe-west1.firebasedatabase.app', credentials);
  } catch {
    console.error('purchase Firebase: configuration unavailable');
    return null;
  }
}

function emailDatabase() {
  const databaseURL = process.env.BAYNANA_EMAIL_FIREBASE_URL;
  const credentials = process.env.BAYNANA_EMAIL_FIREBASE_CREDENTIALS;
  if (databaseURL && credentials) return databaseFor('baynana-email', databaseURL, credentials);
  if (!databaseURL && !credentials) {
    const shared = purchaseDatabase();
    if (shared) return shared;
  }
  throw new Error('Email Firebase is not configured');
}

module.exports = { emailDatabase, purchaseDatabase };
