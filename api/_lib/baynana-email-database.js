const admin = require('firebase-admin');

const appName = 'baynana-email';

module.exports = function emailDatabase() {
  const databaseURL = process.env.BAYNANA_EMAIL_FIREBASE_URL;
  const credentials = process.env.BAYNANA_EMAIL_FIREBASE_CREDENTIALS;
  if (!databaseURL || !credentials) throw new Error('Email Firebase is not configured');
  const app = admin.apps.find(entry => entry?.name === appName) || admin.initializeApp({
    databaseURL,
    credential: admin.credential.cert(JSON.parse(credentials))
  }, appName);
  return app.database();
};
