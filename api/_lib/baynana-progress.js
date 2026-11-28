const questions = require('./baynana-questions.json');
const byId = new Map(questions.map(question => [question.id, question]));
const byCategory = new Map();
for (const question of questions) {
  if (!byCategory.has(question.category)) byCategory.set(question.category, []);
  byCategory.get(question.category).push(question.id);
}

function readProgress(data) {
  const used = {};
  const remaining = {};
  for (const [category, ids] of byCategory) {
    const active = new Set(data.cycles?.[category]?.used || []);
    for (const entry of Object.values(data.usedQuestions || {})) {
      if (!data.cycles?.[category] && byId.get(entry.id)?.category === category) active.add(entry.id);
    }
    used[category] = ids.filter(id => active.has(id));
    if (used[category].length === ids.length) used[category] = [];
    remaining[category] = Math.max(0, Math.floor(ids.length / 6) - Math.floor(used[category].length / 6));
  }
  return { used, remaining };
}

function recordQuestion(data, questionId, receipt) {
  const category = byId.get(questionId).category;
  const receipts = data.receipts || {};
  if (Object.hasOwn(receipts, receipt)) return data;
  const { used } = readProgress(data);
  const next = new Set(used[category]);
  next.add(questionId);
  return {
    ...data,
    receipts: { ...receipts, [receipt]: true },
    cycles: { ...data.cycles, [category]: { used: [...next] } }
  };
}

module.exports = { byId, readProgress, recordQuestion };
