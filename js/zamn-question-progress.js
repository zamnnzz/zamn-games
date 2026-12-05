window.createZamnQuestionProgress = function ({ action, prefix }) {
  let account;

  async function request(fields = {}, keepalive = false) {
    const response = await fetch('/api/game-access', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...fields }),
      signal: AbortSignal.timeout(8000),
      keepalive
    });
    if (response.status === 401 || response.status === 409) return null;
    if (!response.ok) throw new Error('Progress request failed');
    return response.json();
  }

  function storageKey(owner, question) {
    return prefix + owner + ':' + question;
  }

  function pendingQuestions(owner, bank) {
    try {
      return bank.filter(({ q }) => localStorage.getItem(storageKey(owner, q)) === '1').map(({ q }) => q);
    } catch {
      return [];
    }
  }

  async function flush(state) {
    if (state.saving || state.blocked || !state.pending.size) return;
    clearTimeout(state.retry);
    state.saving = true;
    const questions = [...state.pending];
    try {
      const result = await request({ owner: state.owner, questions }, true);
      if (!result) {
        state.blocked = true;
        return;
      }
      state.failures = 0;
      for (const question of questions) {
        state.pending.delete(question);
        try { localStorage.removeItem(storageKey(state.owner, question)); } catch {}
      }
    } catch {
      state.failures++;
      if (state.failures <= 3) state.retry = setTimeout(() => flush(state), 2500 * state.failures);
      return;
    } finally {
      state.saving = false;
    }
    flush(state);
  }

  async function remaining(bank) {
    let data;
    try {
      data = await request();
    } catch {
      throw Object.assign(new Error('Progress unavailable'), { code: 'progress_unavailable' });
    }
    if (!data) {
      account = null;
      return bank.map((_, index) => index);
    }
    const pending = new Set([
      ...pendingQuestions(data.owner, bank),
      ...(account?.owner === data.owner ? account.pending : [])
    ]);
    account = { owner: data.owner, seen: new Set([...data.seen, ...pending]), pending, failures: 0 };
    flush(account);
    return bank.flatMap(({ q }, index) => account.seen.has(q) ? [] : [index]);
  }

  function markAnswerOpened(question) {
    if (!account || account.seen.has(question)) return;
    account.seen.add(question);
    account.pending.add(question);
    try { localStorage.setItem(storageKey(account.owner, question), '1'); } catch {}
    flush(account);
  }

  window.addEventListener('online', () => { if (account) flush(account); });
  return { remaining, markAnswerOpened, owner: () => account?.owner || null };
};
