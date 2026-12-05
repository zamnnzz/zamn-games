// Questions are consumed after confirming the answer.
window.MillionQuestionHistory = (() => {
  const storageKey = 'zamn-million-question-history-v1';
  let memory = {cycle:0, seen:[], recent:[]};
  function read(validIds) {
    try {
      const raw=localStorage.getItem(storageKey);
      if(raw){const value=JSON.parse(raw);if(value && Number.isSafeInteger(value.cycle) && value.cycle>=0 && Array.isArray(value.seen) && Array.isArray(value.recent))memory=value;}
    } catch (_) {}
    return {cycle:memory.cycle,seen:[...new Set(memory.seen.filter(id=>validIds.has(id)))],recent:memory.recent.filter(id=>validIds.has(id)).slice(-50)};
  }
  function show({bank,used,target,preferred,render}) {
    const history=read(new Set(bank.map(q=>q.id)));
    const seen=new Set(history.seen);
    let available=bank.filter(q=>!seen.has(q.id) && !used.has(q.id));
    if(!available.length)available=bank.filter(q=>!seen.has(q.id));
    const recent=new Set(history.recent.slice(-25));
    const lessRecent=available.filter(q=>!recent.has(q.id));
    if(lessRecent.length)available=lessRecent;
    let question=available.find(q=>q.id===preferred?.id);
    if(!question){const distance=Math.min(...available.map(q=>Math.abs(q.level-target)));const choices=available.filter(q=>Math.abs(q.level-target)===distance);question=choices[Math.floor(Math.random()*choices.length)];}
    if (question) render(question);
  }
  function write(history) {
    memory = history;
    try { localStorage.setItem(storageKey, JSON.stringify(history)); } catch (_) {}
  }
  function remaining(bank) {
    return bank.length - read(new Set(bank.map(q => q.id))).seen.length;
  }
  function record(bank, id) {
    const validIds = new Set(bank.map(q => q.id));
    const history = read(validIds);
    if (!validIds.has(id) || history.seen.includes(id)) return;
    write({
      ...history,
      seen: [...history.seen, id],
      recent: [...history.recent.filter(recent => recent !== id), id].slice(-50)
    });
  }
  function reset(bank) {
    const history = read(new Set(bank.map(q => q.id)));
    if (history.seen.length !== bank.length) return;
    write({ ...history, cycle: history.cycle + 1, seen: [] });
  }
  return { show, remaining, record, reset };
})();
