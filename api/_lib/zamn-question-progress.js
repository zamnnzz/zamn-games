const bank = require('../../games/family-feud/questions.js');
const { matches, sign } = require('./baynana-email-session');

// Use the prompt as the key so inserting or reordering questions preserves progress.
const known = new Set(bank.map(({ q }) => q));

const photoQuestions = new Set(Array.from({ length: 141 }, (_, i) => 'img/' + (i + 1) + '.png'));
const millionQuestions = new Set(require('../../games/million/questions.js').map(({ id }) => id));
const { eyeRounds, voiceRounds, mouthRounds } = require('../../khmn/play/questions.js');
const guessQuestions = new Set([...eyeRounds, ...voiceRounds, ...mouthRounds].map(({ id }) => id));
const modes = {
  'family-feud-progress': { store: 'familyFeudSeenQuestions', scope: 'family-feud-progress:', questions: known },
  'photos-progress': { store: 'photosSeenAnswers', scope: 'photos-progress:', questions: photoQuestions },
  'million-progress': { store: 'millionResolvedQuestions', scope: 'million-progress:', questions: millionQuestions },
  'guess-person-progress': { store: 'guessPersonResolvedQuestions', scope: 'guess-person-progress:', questions: guessQuestions }
};


function knownQuestions(value, known) {
  return Array.isArray(value) ? [...new Set(value.filter(question => known.has(question)))] : [];
}

async function questionProgress(db, id, action, owner, questions) {
  const { store, scope, questions: known } = modes[action];
  const ref = db.ref('baynanaEmailPlayers/' + id + '/' + store);
  const accountOwner = sign(scope + id);
  if (questions === undefined) {
    return {
      status: 200,
      body: { ok: true, owner: accountOwner, seen: knownQuestions((await ref.get()).val(), known) }
    };
  }
  if (typeof owner !== 'string' || !/^[a-f0-9]{64}$/.test(owner) || !matches(accountOwner, owner)) {
    return { status: 409, body: { ok: false, error: 'account_changed' } };
  }
  if (!Array.isArray(questions) || !questions.length || questions.length > known.size ||
      questions.some(question => !known.has(question))) {
    return { status: 422, body: { ok: false, error: 'invalid_questions' } };
  }
  await ref.transaction(value => [...new Set([...knownQuestions(value, known), ...questions])]);
  return { status: 200, body: { ok: true } };
}

module.exports = { questionProgress };
