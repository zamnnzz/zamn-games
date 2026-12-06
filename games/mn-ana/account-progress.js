(() => {
  const rounds = window.MnAnaRounds;
  const questions = Object.values(rounds).flat();
  const bank = questions.map(({ id }) => ({ q: id }));
  const progress = window.createZamnQuestionProgress({
    action: 'mn-ana-progress',
    prefix: 'zamn-mn-ana-pending:',
    requireAccess: true
  });
  const roomKey = session => 'zamn-mn-ana-room:' + session;
  const grouped = indices => {
    const available = new Set(indices.map(index => questions[index].id));
    return Object.fromEntries(Object.entries(rounds).map(([round, items]) =>
      [round, items.filter(({ id }) => available.has(id))]));
  };

  function rememberRoom(session) {
    const owner = progress.owner();
    if (owner) {
      sessionStorage.setItem(roomKey(session), JSON.stringify({ owner, revision: progress.revision() }));
    }
  }

  function trackRoom(session) {
    let marker;
    try { marker = JSON.parse(sessionStorage.getItem(roomKey(session)) || 'null'); } catch {}
    if (!marker?.owner) return () => {};

    const reported = new Set();
    let read = null;
    let ready = false;
    let latest;

    function record() {
      if (progress.owner() !== marker.owner) return;
      for (const { id } of questions) {
        if (latest?.completedQuestions?.[id] !== true || reported.has(id)) continue;
        progress.markAnswerOpened(id, marker.revision);
        reported.add(id);
      }
    }

    function observe(state) {
      latest = state;
      if (ready) {
        record();
      } else if (!read && state?.completedQuestions) {
        read = progress.remaining(bank).then(() => {
          ready = Boolean(progress.owner());
          record();
        }).catch(() => {}).finally(() => { read = null; });
      }
    }

    window.addEventListener('online', () => observe(latest));
    window.addEventListener('focus', () => observe(latest));
    return observe;
  }

  function select(available, count) {
    return Object.fromEntries(Object.entries(available).map(([round, items]) => {
      const pool = items.map(({ id }) => id);
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      return [round, pool.slice(0, count)];
    }));
  }

  window.MnAnaProgress = {
    load: async () => grouped(await progress.remaining(bank)),
    reset: async round => grouped(await progress.reset(bank, round)),
    rememberRoom,
    trackRoom,
    select
  };
})();
