(() => {
  'use strict';
  const prefix = 'baynana-history-v1:';
  const memory = new Map();
  const pending = new Map();
  const downloads = new Map();
  let timer;
  let sending = false;

  function key() {
    const account = localStorage.getItem('baynanaEmailAccount') || localStorage.getItem('playerPhone');
    return prefix + (account || 'guest');
  }

  function emailAccount(historyKey) {
    return historyKey.startsWith(prefix + 'email:') ? historyKey.slice(prefix.length) : null;
  }

  function read(historyKey) {
    if (memory.has(historyKey)) return memory.get(historyKey);
    try {
      const rounds = JSON.parse(localStorage.getItem(historyKey));
      if (Array.isArray(rounds)) {
        return rounds.filter(round => Array.isArray(round?.session?.categories) &&
          round.session.categories.every(Array.isArray) && Array.isArray(round.used));
      }
    } catch {
      // Continue with cloud history if local storage is unavailable.
    }
    return [];
  }

  function write(historyKey, rounds) {
    try {
      localStorage.setItem(historyKey, JSON.stringify(rounds));
      memory.delete(historyKey);
    } catch {
      memory.set(historyKey, rounds);
    }
  }

  function newer(round, previous) {
    return !previous || round.used.length > previous.used.length ||
      (round.used.length === previous.used.length && round.updatedAt > previous.updatedAt);
  }

  async function request(historyKey, rounds) {
    const response = await fetch('/api/game-access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: rounds?.length === 1,
      body: JSON.stringify({ action: 'baynana-rounds', emailAccount: emailAccount(historyKey), rounds })
    });
    if (!response.ok) throw new Error('round_storage_unavailable');
    return response.json();
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(flush, 300);
  }

  function queue(historyKey, round) {
    if (!pending.has(historyKey)) pending.set(historyKey, new Map());
    const rounds = pending.get(historyKey);
    if (newer(round, rounds.get(round.id))) rounds.set(round.id, round);
    schedule();
  }

  async function flush() {
    const historyKey = key();
    const rounds = pending.get(historyKey);
    if (sending || !rounds?.size) return;
    sending = true;
    try {
      while (rounds.size && key() === historyKey) {
        const batch = [...rounds.values()].slice(0, 12);
        await request(historyKey, batch);
        for (const round of batch) {
          if (rounds.get(round.id) === round) rounds.delete(round.id);
        }
      }
    } catch {
      // Keep local rounds and retry on reconnect or when history is opened.
    } finally {
      sending = false;
      if (key() !== historyKey && pending.get(key())?.size) schedule();
    }
  }

  function save(historyKey, round) {
    const rounds = read(historyKey);
    const previous = rounds.find(item => item.id === round.id);
    if (!newer(round, previous)) return;
    write(historyKey, [round, ...rounds.filter(item => item.id !== round.id)]);
    if (emailAccount(historyKey)) queue(historyKey, round);
  }

  async function fetchHistory(historyKey) {
    const { rounds } = await request(historyKey);
    if (key() !== historyKey) return;
    const merged = new Map(rounds.map(round => [round.id, round]));
    for (const round of read(historyKey)) {
      if (!newer(round, merged.get(round.id))) continue;
      merged.set(round.id, round);
      queue(historyKey, round);
    }
    write(historyKey, [...merged.values()].sort((a, b) => b.updatedAt - a.updatedAt));
  }

  function sync(historyKey) {
    if (!emailAccount(historyKey)) return Promise.resolve();
    if (!downloads.has(historyKey)) {
      downloads.set(historyKey, fetchHistory(historyKey).finally(() => downloads.delete(historyKey)));
    }
    return downloads.get(historyKey);
  }

  window.addEventListener('online', flush);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flush();
  });
  window.BaynanaRoundStorage = { key, read, save, sync, emailAccount };
})();
