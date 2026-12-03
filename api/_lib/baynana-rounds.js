const roundId = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const slot = /^[0-5]-[0-5]$/;
const aidNames = new Set(['إجابتين', 'دبلها', 'كلّم المطنوخ', 'بلوك', 'تحايل']);
const effectKeys = ['doubleTeam', 'blockedTeam', 'secondChanceTeam'];
const batchLimit = 12;

function validList(value, min, max, check) {
  return Array.isArray(value) && value.length >= min && value.length <= max && value.every(check);
}

function text(value, max) {
  return typeof value === 'string' && value.length > 0 && value.length <= max;
}

function normalizeRound(round) {
  if (typeof round?.id !== 'string' || !roundId.test(round.id) ||
    !Number.isSafeInteger(round.updatedAt) || round.updatedAt < 0 || round.updatedAt > 8.64e15) return null;
  const { session, turn, scores, used, awaitingDraw } = round;
  if (!text(session?.name, 80) || !validList(session.teams, 2, 4, value => text(value, 40))) return null;
  if (!validList(session.categories, 1, 2, group => validList(group, 1, 6, value => text(value, 100))) ||
    session.categories.flat().length !== 6 || !validList(session.aids, 0, 5, value => aidNames.has(value))) return null;
  const teamCount = session.teams.length;
  const isTeam = value => Number.isInteger(value) && value >= 0 && value < teamCount;
  const isSlot = value => typeof value === 'string' && slot.test(value);
  const aidUsed = round.aidUsed ?? session.teams.map(() => []);
  const questionAids = round.questionAids ?? [];
  if (!isTeam(turn) || !validList(scores, teamCount, teamCount, Number.isSafeInteger) ||
    !validList(used, 0, 36, isSlot) || new Set(used).size !== used.length ||
    !validList(aidUsed, teamCount, teamCount, names => validList(names, 0, 5, name => aidNames.has(name))) ||
    !validList(questionAids, 0, 36, entry => Array.isArray(entry) && isSlot(entry[0]) &&
      entry[1] && effectKeys.every(key => entry[1][key] === undefined || isTeam(entry[1][key])))) return null;

  const game = { name: session.name, categories: session.categories, teams: session.teams, aids: session.aids };
  if (session.questionIds !== undefined) {
    if (!validList(session.questionIds, 36, 36, value => value === null || text(value, 120))) return null;
    game.questionIds = session.questionIds;
  }
  if (session.cycleRepeats !== undefined) {
    if (!validList(session.cycleRepeats, 0, 36, value => text(value, 120))) return null;
    game.cycleRepeats = session.cycleRepeats;
  }

  return {
    id: round.id,
    updatedAt: round.updatedAt,
    session: game,
    turn,
    awaitingDraw: awaitingDraw === true,
    scores,
    used,
    aidUsed,
    questionAids: questionAids.map(([key, effect]) => [key,
      Object.fromEntries(effectKeys.filter(name => effect[name] !== undefined).map(name => [name, effect[name]]))])
  };
}

async function saveRounds(ref, batch) {
  const rounds = batch.map(normalizeRound).filter(Boolean);
  await Promise.all(rounds.map(round => ref.child(round.id).transaction(current => {
    const count = round.used.length;
    if (current?.count > count || (current?.count === count && current.updatedAt >= round.updatedAt)) return;
    // JSON preserves empty lists, which Firebase Realtime Database treats as empty nodes.
    return { count, updatedAt: round.updatedAt, snapshot: JSON.stringify(round) };
  })));
  return rounds.map(round => round.id);
}

async function listRounds(ref) {
  const records = (await ref.get()).val() || {};
  const rounds = [];
  for (const record of Object.values(records)) {
    try {
      const round = normalizeRound(JSON.parse(record?.snapshot));
      if (round) rounds.push(round);
    } catch {
      // An unreadable snapshot must not prevent opening the rest of the history.
    }
  }
  return rounds;
}

module.exports = { batchLimit, saveRounds, listRounds };
