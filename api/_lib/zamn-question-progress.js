const bank = require('../../games/family-feud/questions.js');
const { matches, sign } = require('./baynana-email-session');

// Use the prompt as the key so inserting or reordering questions preserves progress.
const known = new Set(bank.map(({ q }) => q));

const photoQuestions = new Set(Array.from({ length: 141 }, (_, i) => 'img/' + (i + 1) + '.png'));
const millionQuestions = new Set(require('../../games/million/questions.js').map(({ id }) => id));
const { eyeRounds, voiceRounds, mouthRounds } = require('../../khmn/play/questions.js');
const guessQuestions = new Set([...eyeRounds, ...voiceRounds, ...mouthRounds].map(({ id }) => id));
const zoomQuestions = new Set(require('../../z/catalog.js').map(({ id }) => id));
const mnAnaRounds = require('../../games/mn-ana/questions.js');
const mnAnaCategories = Object.fromEntries(Object.entries(mnAnaRounds)
  .map(([round, items]) => [round, new Set(items.map(({ id }) => id))]));
const mnAnaQuestions = new Set(Object.values(mnAnaRounds).flat().map(({ id }) => id));
const modes = {
  'family-feud-progress': { store: 'familyFeudSeenQuestions', scope: 'family-feud-progress:', questions: known },
  'photos-progress': { store: 'photosSeenAnswers', scope: 'photos-progress:', questions: photoQuestions },
  'million-progress': { store: 'millionResolvedQuestions', scope: 'million-progress:', questions: millionQuestions },
  'guess-person-progress': { store: 'guessPersonResolvedQuestions', scope: 'guess-person-progress:', questions: guessQuestions },
  'zoom-progress': { store: 'zoomRevealedImages', scope: 'zoom-progress:', questions: zoomQuestions },
  'mn-ana-progress': { store: 'mnAnaCompletedQuestions', scope: 'mn-ana-progress:', questions: mnAnaQuestions }
};


const guessCategories = {
  eye: new Set(eyeRounds.map(({ id }) => id)),
  voice: new Set(voiceRounds.map(({ id }) => id)),
  mouth: new Set(mouthRounds.map(({ id }) => id)),
  mix: guessQuestions
};

const questionKey = question => Buffer.from(question).toString('base64url');

function normalize(value, known) {
  const seen = Array.isArray(value) ? value : Object.values(value?.seen || {});
  return {
    seen: [...new Set(seen.filter(question => known.has(question)))],
    revision: Number.isSafeInteger(value?.revision) && value.revision >= 0 ? value.revision : 0,
    resetAt: value?.resetAt || {}
  };
}

async function questionProgress(db, id, action, owner, questions, options = {}) {
  const { store, scope, questions: known } = modes[action];
  const ref = db.ref('baynanaEmailPlayers/' + id + '/' + store);
  const accountOwner = sign(scope + id);
  const { reset, revision = 0 } = options;
  const reply = (status, body) => ({ status, body });
  const result = data => {
    const progress = normalize(data, known);
    return reply(200, {
      ok: true, owner: accountOwner, seen: progress.seen, revision: progress.revision,
      resetAt: Object.fromEntries([...known].filter(q => progress.resetAt[questionKey(q)])
        .map(q => [q, progress.resetAt[questionKey(q)]]))
    });
  };
  if (questions === undefined && reset === undefined) return result((await ref.get()).val());

  if (typeof owner !== 'string' || !/^[a-f0-9]{64}$/.test(owner) || !matches(accountOwner, owner)) {
    return reply(409, { ok: false, error: 'account_changed' });
  }
  if (!Number.isSafeInteger(revision) || revision < 0) {
    return reply(422, { ok: false, error: 'invalid_revision' });
  }
  if (reset !== undefined) {
    const categories = action === 'guess-person-progress' ? guessCategories
      : action === 'mn-ana-progress' ? mnAnaCategories : null;
    const target = categories
      ? (typeof reset === 'string' && Object.hasOwn(categories, reset) ? categories[reset] : null)
      : (reset === 'all' ? known : null);
    if (!target || questions !== undefined) return reply(422, { ok: false, error: 'invalid_reset' });
    const update = await ref.transaction(value => {
      const progress = normalize(value, known);
      if (progress.revision !== revision) return value;
      const seen = new Set(progress.seen);
      if (![...target].every(question => seen.has(question))) return value;
      const next = revision + 1;
      const resetAt = { ...progress.resetAt };
      for (const question of target) {
        seen.delete(question);
        resetAt[questionKey(question)] = next;
      }
      return { seen: [...seen], revision: next, resetAt };
    });
    return result(update.snapshot.val());
  }
  if (!Array.isArray(questions) || !questions.length || questions.length > known.size ||
      questions.some(question => !known.has(question))) {
    return reply(422, { ok: false, error: 'invalid_questions' });
  }
  const update = await ref.transaction(value => {
    const progress = normalize(value, known);
    if (revision > progress.revision) return value;
    const current = questions.filter(question => (progress.resetAt[questionKey(question)] || 0) <= revision);
    return { ...progress, seen: [...new Set([...progress.seen, ...current])] };
  });
  return result(update.snapshot.val());
}

module.exports = { questionProgress };
