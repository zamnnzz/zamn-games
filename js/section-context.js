(() => {
  const params = new URLSearchParams(location.search);
  const isGame = location.pathname.startsWith('/baynana');
  if (!isGame && params.get('section') !== 'baynana') return;
  if (isGame && params.get('account') === '1') {
    location.replace('/baynana/account/');
    return;
  }
  const accountKey = 'baynanaEmailAccount';
  const nameKey = 'baynanaEmailPlayerName';
  document.documentElement.classList.add('challenge-context');

  async function request(action) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch('/api/baynana-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
        signal: controller.signal
      });
      const profile = action === 'session' && response.ok ? await response.json() : null;
      return { ok: response.ok, status: response.status, profile };
    } finally {
      clearTimeout(timeout);
    }
  }

  function setProfile(profile) {
    const before = localStorage.getItem(accountKey);
    if (profile) {
      localStorage.setItem(accountKey, profile.account);
      localStorage.setItem(nameKey, profile.name);
    } else {
      localStorage.removeItem(accountKey);
      localStorage.removeItem(nameKey);
    }
    const after = localStorage.getItem(accountKey);
    if (before !== after) window.dispatchEvent(new StorageEvent('storage', { key: accountKey }));
  }

  async function syncSession() {
    const before = localStorage.getItem(accountKey);
    try {
      const { profile, status } = await request('session');
      if (localStorage.getItem(accountKey) === before) {
        if (profile?.account) setProfile(profile);
        else if (status === 401) setProfile(null);
      }
    } catch {
      // The login form can open while the session service is slow or offline.
    }
    return Boolean(localStorage.getItem(accountKey));
  }

  function wireAccount(link) {
    const render = () => {
      link.textContent = localStorage.getItem(accountKey) ? 'حسابي' : 'تسجيل الدخول';
    };
    render();
    window.addEventListener('storage', event => {
      if (event.key === accountKey) render();
    });
    window.addEventListener('pageshow', render);
    syncSession();
  }

  function init() {
    document.title = document.body.classList.contains('zamn-info-page')
      ? document.title.replace('العاب زامن', 'بيننا تحدّي')
      : 'بيننا تحدّي';
    let icon = document.querySelector('link[rel="icon"]');
    if (!icon) {
      icon = document.createElement('link');
      icon.rel = 'icon';
      document.head.append(icon);
    }
    icon.href = '/baynana/assets/baynana-tab-geometric.png?v=2';
    icon.type = 'image/png';
    icon.setAttribute('sizes', '64x64');
    document.querySelectorAll('.zamn-header-brand').forEach(brand => {
      brand.setAttribute('aria-label', 'بيننا تحدّي');
      brand.innerHTML = '<span class="baynana-header-logo" role="img" aria-label="بيننا تحدّي"><img src="/baynana/assets/baynana-wordmark-v2.webp" alt="" style="width:100%;height:100%;object-fit:contain"></span>';
    });
    document.querySelectorAll('.zamn-header-brand,.challenge-footer-brand>a:first-child').forEach(link => {
      const brand = document.createElement('span');
      brand.className = link.className + ' zamn-brand-static';
      brand.innerHTML = link.innerHTML;
      link.replaceWith(brand);
    });
    if (!isGame) {
      document.querySelectorAll('.zamn-section-nav a').forEach(link => {
        const active = link.getAttribute('href') === '/baynana/';
        link.classList.toggle('is-active', active);
        if (active) link.setAttribute('aria-current', 'true');
        else link.removeAttribute('aria-current');
      });
    }
    document.querySelectorAll('a[href]').forEach(link => {
      const url = new URL(link.href, location.href);
      if (url.origin !== location.origin) return;
      if (['/about/', '/contact/', '/terms/', '/privacy/', '/refund-policy/', '/blog/'].some(path => url.pathname === path || url.pathname === path.slice(0, -1))) {
        url.searchParams.set('section', 'baynana');
        link.href = url.href;
      }
      if (link.classList.contains('legal-home')) link.href = '/baynana/';
      if (link.matches('.zamn-header-login, .unified-header-login')) {
        link.href = '/baynana/account/';
        if (isGame) wireAccount(link);
      }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
