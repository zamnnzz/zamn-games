import { questions } from './questions.js?v=questions-80';

export { questions };
export const storageKey = 'zamn-alatrash-progress-owner';

export function availableQuestions(progress, currentRoomQuestions = []) {
  const completed = new Set(progress?.completed);
  return questions.map((pair, index) => ({ ...pair, index })).filter(pair =>
    !completed.has(pair.id) && !currentRoomQuestions.includes(pair.index)
  );
}

export async function requestProgress(action, fields = {}) {
  const response = await fetch('/api/alatrash-progress', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...fields }),
  });
  if (!response.ok) {
    if (response.status === 401) throw new Error('سجّل دخولك في زامن عشان تحفظ تقدمك.');
    if (response.status === 409) throw new Error('تغيّر الحساب. افتح اللعبة من مكتبة حسابك.');
    throw new Error('تعذّر تحميل تقدم الأطرش أو حفظه. حاول مرة ثانية.');
  }
  return response.json();
}
