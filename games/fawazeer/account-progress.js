import { questions } from './questions.js?v=fawazeer-account';

export { questions };
const standardCounts = [10, 15, 20];

export function questionCountOptions(remaining) {
  const counts = standardCounts.filter(count => count <= remaining);
  if (remaining > 0 && remaining < 20 && !counts.includes(remaining)) counts.push(remaining);
  return counts;
}

export function availableQuestions(completed) {
  const played = new Set(completed);
  return questions.filter(question => !played.has(question.id));
}

export function chooseQuestions(pool, count) {
  const candidates = [...pool];
  for (let i = 0; i < count; i++) {
    const index = i + Math.floor(Math.random() * (candidates.length - i));
    [candidates[i], candidates[index]] = [candidates[index], candidates[i]];
  }
  return candidates.slice(0, count);
}

export async function requestProgress(action, fields = {}) {
  const response = await fetch('/api/fawazeer-progress', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...fields }),
  });
  if (!response.ok) {
    const error = new Error(response.status === 401 || response.status === 409
      ? 'تغيّر تسجيل الدخول. افتح فوازير من حسابك مرة ثانية.'
      : 'تعذّر تحميل سجل الأسئلة أو حفظه. حاول مرة ثانية.');
    error.status = response.status;
    throw error;
  }
  return response.json();
}
