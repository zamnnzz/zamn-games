const { emailDatabase } = require('./baynana-email-database');
const { matches, readSession, sign } = require('./baynana-email-session');

const ownerEmail = 'm.o.a.t1427@gmail.com';

function isAdminAccount(id) {
  return Boolean(id) && matches(id, sign('email:' + ownerEmail));
}

async function requireAdmin(req) {
  const session = readSession(req);
  if (!session || !isAdminAccount(session.id)) throw Error('unauthorized');
  const db = emailDatabase();
  const account = (await db.ref('baynanaEmailAuth/' + session.id).get()).val();
  const credential = account?.credential;
  if (!credential || (account.sessionVersion || null) !== session.version ||
      !matches(credential.proof, sign('baynana-verified:' + session.id + ':' + credential.salt + ':' + credential.hash))) {
    throw Error('unauthorized');
  }
  return db;
}

module.exports = { isAdminAccount, ownerEmail, requireAdmin };
