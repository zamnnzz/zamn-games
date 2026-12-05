import database from './_lib/baynana-email-database.js';
import sessions from './_lib/baynana-email-session.js';
import { questions } from '../games/fawazeer/questions.js';

const { emailDatabase } = database;
const { readSession, isCurrentSession, matches, sign } = sessions;
const questionIds = new Set(questions.map(({ id }) => id));

function progress(value) {
  return {
    cycle: Number.isSafeInteger(value?.cycle) && value.cycle >= 0 ? value.cycle : 0,
    completed: Array.isArray(value?.completed)
      ? [...new Set(value.completed.filter(id => questionIds.has(id)))]
      : [],
  };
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
    const { action, owner, questionId, cycle } = body || {};
    if (!['read', 'complete', 'reset'].includes(action)) return reply(422, { error: 'action' });
    const session = readSession(req);
    if (!session) return reply(401, { error: 'login_required' });
    const db = emailDatabase();
    if (!await isCurrentSession(db, session)) return reply(401, { error: 'login_required' });
    const accountOwner = sign('fawazeer-progress-owner:' + session.id);
    if (owner !== undefined && !matches(accountOwner, owner)) {
      return reply(409, { error: 'account_changed' });
    }
    const ref = db.ref('baynanaEmailPlayers/' + session.id + '/fawazeerQuestionProgress');
    if (action === 'read') return reply(200, { owner: accountOwner, ...progress((await ref.get()).val()) });
    if (!matches(accountOwner, owner) || !Number.isSafeInteger(cycle) || cycle < 0 ||
       (action === 'complete' && !questionIds.has(questionId))) {
      return reply(422, { error: 'invalid_progress' });
    }
    const result = await ref.transaction(value => {
      const current = progress(value);
      if (cycle !== current.cycle) return current;
      if (action === 'reset') {
        return current.completed.length === questions.length ? { cycle: cycle + 1, completed: [] } : current;
      }
      return current.completed.includes(questionId)
        ? current
        : { cycle, completed: [...current.completed, questionId] };
    });
    return reply(200, { owner: accountOwner, ...progress(result.snapshot.val()) });
  } catch {
    return reply(503, { error: 'progress_unavailable' });
  }
}
