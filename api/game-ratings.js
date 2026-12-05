const { emailDatabase, purchaseDatabase } = require('./_lib/baynana-email-database');
const { readSession, isCurrentSession, matches, sign } = require('./_lib/baynana-email-session');
const { requireAdmin } = require('./_lib/zamn-admin-session');
const { readLibrary } = require('./_lib/zamn-library');
const { CODES } = require('./_lib/activation-catalog');
const { ADMIN_GAMES } = require('./_lib/admin-tracking');

const collection = 'zamnGameRatingsV1';
const gameNames = new Map(ADMIN_GAMES.map(game => [game.slug, game.name]));
const pageSize = 30;
const commentLimit = 500;

function requirePrivateDatabaseConfig() {
  const url = process.env.BAYNANA_EMAIL_FIREBASE_URL;
  const credentials = process.env.BAYNANA_EMAIL_FIREBASE_CREDENTIALS;
  if (!url || !credentials || new URL(url).hostname.split('.')[0] === 'zamn-games-default-rtdb') {
    throw new Error('Ratings need the private account database');
  }
}


async function reviewer(db, id) {
  const [account, legacyName, legacyEmail] = await Promise.all([
    db.ref('baynanaEmailAuth/' + id).get().then(snapshot => snapshot.val()),
    db.ref('baynanaEmailPlayers/' + id + '/name').get().then(snapshot => snapshot.val()),
    db.ref('baynanaEmailPlayers/' + id + '/email').get().then(snapshot => snapshot.val())
  ]);
  const email = [account?.email, legacyEmail]
    .filter(value => typeof value === 'string')
    .map(value => value.trim().toLowerCase())
    .find(value => matches(sign('email:' + value), id));
  return { name: account?.name || legacyName || 'لاعب', email: email || '' };
}

async function adminPage(db, cursor) {
  if (cursor !== undefined && typeof cursor !== 'string') return null;
  const parsed = /^(\d{13}):([a-f0-9]{64}_[a-z0-9-]+)$/.exec(cursor || '');
  if (cursor && !parsed) return null;
  let query = db.ref(collection).orderByPriority();
  if (parsed) query = query.startAfter(-Number(parsed[1]), parsed[2]);
  const snapshot = await query.limitToFirst(pageSize + 1).get();
  const rows = [];
  snapshot.forEach(row => { rows.push({ key: row.key, ...row.val() }); });
  const page = rows.slice(0, pageSize);
  const people = new Map();
  const ratings = await Promise.all(page.map(({ key, slug, stars, comment, createdAt }) => {
    const id = key.slice(0, 64);
    if (!people.has(id)) people.set(id, reviewer(db, id));
    return people.get(id).then(person => ({ ...person, game: gameNames.get(slug) || slug, stars, comment, createdAt }));
  }));
  const last = page.at(-1);
  return { ratings, nextCursor: rows.length > pageSize ? last.createdAt + ':' + last.key : null };
}

module.exports = async function gameRatings(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  const reply = (status, data) => res.status(status).json(data);
  if (req.method !== 'GET' && req.method !== 'POST') return reply(405, { error: 'method' });
  try {
    if (req.method === 'GET') {
      requirePrivateDatabaseConfig();
      const db = await requireAdmin(req);
      const page = await adminPage(db, req.query?.after);
      return page ? reply(200, { ok: true, ...page }) : reply(422, { error: 'invalid_cursor' });
    }
    const origin = req.headers.origin;
    if (origin && origin !== 'https://' + req.headers.host && origin !== 'http://' + req.headers.host) {
      return reply(403, { error: 'forbidden' });
    }
    const session = readSession(req);
    const { action, emailAccount, slug, stars, comment = '' } =
      (typeof req.body === 'string' ? JSON.parse(req.body) : req.body) || {};
    if (!session || emailAccount !== 'email:' + session.id) return reply(401, { error: 'login_required' });
    requirePrivateDatabaseConfig();
    const db = emailDatabase();
    if (!await isCurrentSession(db, session)) return reply(401, { error: 'login_required' });
    const prefix = session.id + '_';
    const ratings = db.ref(collection);
    if (action === 'list') {
      const snapshot = await ratings.orderByKey().startAt(prefix).endAt(prefix + '\uf8ff').get();
      const rated = {};
      snapshot.forEach(row => {
        const { slug, stars } = row.val();
        if (Object.hasOwn(CODES, slug)) rated[slug] = stars;
      });
      return reply(200, { ok: true, rated });
    }
    if (action !== 'save' || typeof slug !== 'string' || !Object.hasOwn(CODES, slug) ||
        !Number.isInteger(stars) || stars < 1 || stars > 5 ||
        typeof comment !== 'string' || comment.length > commentLimit) {
      return reply(422, { error: 'invalid_rating' });
    }
    const library = await readLibrary(db, purchaseDatabase(), session.id);
    if (!library.games.includes(slug)) return reply(403, { error: 'ownership_required' });
    const createdAt = Date.now();
    const result = await ratings.child(prefix + slug).transaction(current => {
      if (current !== null) return;
      return { slug, stars, comment: comment.trim(), createdAt, '.priority': -createdAt };
    });
    const savedStars = result.snapshot.val()?.stars;
    return result.committed
      ? reply(201, { ok: true, stars: savedStars })
      : reply(409, { error: 'already_rated', stars: savedStars });
  } catch (error) {
    if (error.message === 'unauthorized') return reply(403, { error: 'forbidden' });
    if (error instanceof SyntaxError) return reply(422, { error: 'invalid_rating' });
    return reply(503, { error: 'ratings_unavailable' });
  }
};
