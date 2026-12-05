import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import database from './_lib/baynana-email-database.js';
import sessions from './_lib/baynana-email-session.js';
import { questionBank } from '../games/top-ten/assets/question-bank.js';

const { emailDatabase } = database;
const { readSession, isCurrentSession, sign } = sessions;
const grantDuration = 8 * 60 * 60 * 1000;
const validCode = /^[A-Z0-9]{6}$/;
const categoryKey = category => createHash('sha256').update(category).digest('hex');
const grantKey = () => Buffer.from(sign('zamn:top-ten:host-grant:v1'), 'hex');

function sealGrant(session, game) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', grantKey(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify({
    ...session, game, expires: Date.now() + grantDuration,
  })), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url');
}

function openGrant(token, game) {
  if (typeof token !== 'string' || !/^[\w-]{40,400}$/.test(token) || !validCode.test(game || '')) return null;
  try {
    const data = Buffer.from(token, 'base64url');
    const cipher = createDecipheriv('aes-256-gcm', grantKey(), data.subarray(0, 12));
    cipher.setAuthTag(data.subarray(12, 28));
    const session = JSON.parse(Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]));
    return session.game === game && session.expires > Date.now() ? session : null;
  } catch {
    return null;
  }
}

function categoryProgress(value, questions) {
  const completed = Array.isArray(value?.completed) ? value.completed : [];
  const validQuestions = new Set(questions.map(({ question }) => question));
  return {
    cycle: Number.isSafeInteger(value?.cycle) ? value.cycle : 0,
    completed: [...new Set(completed.filter(question => validQuestions.has(question)))],
  };
}

function publicProgress(data) {
  return Object.fromEntries(Object.entries(questionBank).map(([category, questions]) => [
    category, categoryProgress(data?.[categoryKey(category)], questions),
  ]));
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const reply = (code, data) => res.status(code).json(data);
  if (req.method !== 'POST') return reply(405, { error: 'method' });
  try {
    if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) {
      return reply(403, { error: 'origin' });
    }
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    const { action, game, grant, category, question, cycle } = body || {};
    if (!['read', 'link', 'complete', 'reset'].includes(action)) return reply(422, { error: 'action' });
    // Only the signed-in display can mint a grant. The QR gives the presenter
    // access to Top Ten progress for that game without exposing the account cookie.
    const session = action !== 'link' && grant ? openGrant(grant, game) : readSession(req);
    if (!session) return reply(401, { error: 'login_required' });
    const db = emailDatabase();
    if (!await isCurrentSession(db, session)) return reply(401, { error: 'login_required' });
    const ref = db.ref('baynanaEmailPlayers/' + session.id + '/topTenQuestionProgress');
    if (action === 'read') return reply(200, { progress: publicProgress((await ref.get()).val()) });
    if (action === 'link') {
      if (!validCode.test(game || '')) return reply(422, { error: 'invalid_game' });
      return reply(200, { grant: sealGrant(session, game) });
    }
    if (!Object.hasOwn(questionBank, category) || !Number.isSafeInteger(cycle) || cycle < 0) {
      return reply(422, { error: 'invalid_category' });
    }
    const questions = questionBank[category];
    if (action === 'complete' && !questions.some(entry => entry.question === question)) {
      return reply(422, { error: 'invalid_question' });
    }
    const target = ref.child(categoryKey(category));
    const result = await target.transaction(value => {
      const latest = categoryProgress(value, questions);
      if (latest.cycle !== cycle) return latest;
      if (action === 'reset') {
        return latest.completed.length === questions.length ? { cycle: cycle + 1, completed: [] } : latest;
      }
      if (latest.completed.includes(question)) return latest;
      return { cycle, completed: [...latest.completed, question] };
    });
    return reply(200, { category, progress: categoryProgress(result.snapshot.val(), questions) });
  } catch {
    return reply(503, { error: 'progress_unavailable' });
  }
}
