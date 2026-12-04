(() => {
  const path = location.pathname;
  const onStoreHome = path === '/';
  const onChallengeHome = path === '/baynana/';
  if (!onStoreHome && !onChallengeHome) return;

  const params = new URLSearchParams(location.search);
  const connection = navigator.connection;
  const landing = onStoreHome ? '/baynana/' : '/';
  const hint = document.createElement('link');
  if (!['login', 'account', 'history'].some(key => params.has(key)) && hint.relList.supports('prefetch')) {
    const warmLanding = event => {
      if (hint.isConnected || document.readyState !== 'complete' ||
          connection?.saveData || ['slow-2g', '2g', '3g'].includes(connection?.effectiveType)) return;
      const link = event.target.closest('a[href]');
      if (!link || link.origin !== location.origin || link.pathname !== landing || link.search || link.hash) return;
      hint.rel = 'prefetch';
      hint.href = landing;
      document.head.append(hint);
    };
    document.addEventListener('pointerover', warmLanding, { passive: true });
    document.addEventListener('focusin', warmLanding);
  }

  if (!onStoreHome) return;
  let version;
  let checkedAt = -Infinity;
  let checking = false;
  const onLanding = () => location.pathname === '/' && !document.body.classList.contains('player-open');

  async function checkVersion() {
    if (document.readyState !== 'complete' || checking || document.hidden || !onLanding() || Date.now() - checkedAt < 30000) return;
    checkedAt = Date.now();
    checking = true;
    try {
      const response = await fetch('/version.json', { cache: 'no-store' });
      if (!response.ok || !onLanding()) return;
      const latest = String((await response.json()).version || '').trim();
      if (!latest) return;
      const updated = version && latest !== version;
      if (updated && (document.activeElement?.matches('input, textarea, select, [contenteditable]') ||
          document.querySelector('dialog[open], .support-overlay:not([hidden]), #codeModal:not([hidden])'))) return;
      version = latest;
      localStorage.setItem('zamn_site_version', latest);
      if (updated && onLanding()) {
        const url = new URL(location.href);
        if (url.searchParams.get('v') === latest) return;
        url.searchParams.set('v', latest);
        location.replace(url.href);
      }
    } catch {
      // The current page remains available when the version check fails.
    } finally {
      checking = false;
    }
  }

  window.addEventListener('pageshow', checkVersion);
  window.addEventListener('focus', checkVersion);
  window.setInterval(checkVersion, 120000);
})();
