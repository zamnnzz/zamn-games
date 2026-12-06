window.createZamnQuestionProgress = function ({ action, prefix, requireAccess = false }) {
  let account;
  let saving;

  async function request(fields = {}, keepalive = false) {
    const response = await fetch('/api/game-access', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...fields }),
      signal: AbortSignal.timeout(8000),
      keepalive
    });
    if (requireAccess && [401, 403].includes(response.status)) {
      throw Object.assign(new Error('Game access required'), { code: 'play_access_required' });
    }
    if (response.status === 401 || response.status === 409) return null;
    if (!response.ok) throw new Error('Progress request failed');
    return response.json();
  }

  function storageKey(owner, question, epoch) {
    return prefix + owner + ':' + (epoch ? epoch + ':' : '') + question;
  }

  function apply(data, bank) {
    const previous = account?.owner === data.owner ? account : null;
    const resetAt = data.resetAt || {};
    const pending = new Map();
    for (const { q } of bank) {
      const epoch = resetAt[q] || 0;
      const key = storageKey(data.owner, q, epoch);
      let stored = false;
      try { stored = localStorage.getItem(key) === '1'; } catch {}
      if (stored || previous?.pending.get(q) === epoch) pending.set(q, epoch);
    }
    clearTimeout(previous?.retry);
    account = {
      owner: data.owner, revision: data.revision || 0, resetAt, pending,
      seen: new Set([...data.seen, ...pending.keys()]), failures: 0
    };
    return bank.flatMap(({ q }, index) => account.seen.has(q) ? [] : [index]);
  }

  function flush() {
    if (saving || !account || account.blocked || !account.pending.size) return saving;
    const state = account;
    clearTimeout(state.retry);
    const entries = [...state.pending];
    saving = request({ owner: state.owner, questions: entries.map(([q]) => q), revision: state.revision }, true)
      .then(data => {
        if (!data) {
          if (account?.owner === state.owner) account.blocked = true;
          return;
        }
        state.failures = 0;
        for (const [q, epoch] of entries) {
          if (account?.owner === state.owner && account.pending.get(q) === epoch) account.pending.delete(q);
          try { localStorage.removeItem(storageKey(state.owner, q, epoch)); } catch {}
        }
      })
      .catch(() => {
        if (account === state && ++state.failures <= 3) state.retry = setTimeout(flush, 2500 * state.failures);
      })
      .finally(() => { saving = null; });
    return saving;
  }

  async function remaining(bank) {
    try {
      await saving;
      const data = await request();
      if (!data) {
        clearTimeout(account?.retry);
        account = null;
        return bank.map((_, index) => index);
      }
      const indices = apply(data, bank);
      flush();
      return indices;
    } catch (error) {
      if (error.code === 'play_access_required') throw error;
      throw Object.assign(new Error('Progress unavailable'), { code: 'progress_unavailable' });
    }
  }

  function markAnswerOpened(question, revision = account?.revision) {
    if (!account || account.seen.has(question)) return;
    const epoch = account.resetAt[question] || 0;
    if (epoch > revision) return;
    account.seen.add(question);
    account.pending.set(question, epoch);
    try { localStorage.setItem(storageKey(account.owner, question, epoch), '1'); } catch {}
    const inFlight = saving;
    if (inFlight) inFlight.then(flush);
    else flush();
    return true;
  }

  async function reset(bank, scope = 'all') {
    const owner = account?.owner;
    const revision = account?.revision;
    if (!owner) throw new Error('Account required');
    await saving;
    if (account?.owner !== owner || account.revision !== revision) throw new Error('Account changed');
    await flush();
    const data = await request({ owner, revision, reset: scope });
    if (!data) throw new Error('Account changed');
    const indices = apply(data, bank);
    flush();
    return indices;
  }

  window.addEventListener('online', flush);
  return { remaining, markAnswerOpened, reset, revision: () => account?.revision || 0, owner: () => account?.owner || null };
};

window.bindZamnQuestionReplay = function (button, onReplay, status) {
  button.addEventListener('click', async () => {
    if (button.disabled) return;
    button.disabled = true;
    status.textContent = '';
    try {
      await onReplay();
    } catch {
      status.textContent = 'تعذّرت إعادة الأسئلة. حاول مرة ثانية.';
    } finally {
      button.disabled = false;
    }
  });
};
