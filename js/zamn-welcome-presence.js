(() => {
  'use strict';
  if (window.ZamnWelcomePresence) return;

  const key = 'zamnWelcomeUntil';
  let page;
  let sequence = 0;
  let open = false;

  function announcement(closed) {
    if (typeof crypto.randomUUID !== 'function') return;
    page ||= crypto.randomUUID();
    const body = JSON.stringify({ action: 'welcome-presence', page, sequence: ++sequence, closed });
    fetch('/api/baynana-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body, keepalive: true
    }).catch(() => {});
  }

  function enter() {
    let expiry = 0;
    try { expiry = Number(localStorage.getItem(key)); } catch {}
    if (!open && expiry > Date.now()) {
      open = true;
      announcement(false);
    }
  }

  window.ZamnWelcomePresence = {
    begin(until) {
      if (!Number.isSafeInteger(until) || until <= Date.now()) return;
      try { localStorage.setItem(key, String(until)); } catch { return; }
      enter();
    }
  };
  window.addEventListener('pageshow', enter);
  window.addEventListener('storage', event => {
    if (event.key === key) enter();
  });
  window.addEventListener('pagehide', () => {
    if (open) announcement(true);
    open = false;
  });
  enter();
})();
