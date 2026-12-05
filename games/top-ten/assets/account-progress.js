export async function requestProgress(action, fields = {}) {
  const response = await fetch('/api/top-ten-progress', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...fields }),
  });
  if (!response.ok) {
    const error = new Error(response.status === 401
      ? 'انتهى ربط الحساب. افتح اللعبة من حسابك وشارك رابط المقدم من جديد.'
      : 'تعذّر حفظ أو تحميل أسئلة توب تن. جرّب مرة ثانية.');
    error.status = response.status;
    throw error;
  }
  return response.json();
}

export function completedQuestions(progress) {
  return Object.fromEntries(Object.entries(progress || {}).map(([category, state]) => [category, state.completed]));
}
