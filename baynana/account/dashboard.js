(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const gamesStatus = $('zamnGamesStatus');
  const accountTabs = $('baynanaAccountTabs');
  const tabs = [...accountTabs.querySelectorAll('[role="tab"]')];
  const moreRounds = $('accountMoreRounds');
  const earlierRounds = $('accountEarlierRounds');
  const logoutDialog = $('accountLogoutDialog');
  const logoutStatus = $('accountLogoutStatus');
  const logoutConfirm = $('accountLogoutConfirm');
  const logoutCancel = $('accountLogoutCancel');
  const scripts = new Map();
  let view = 0;
  let profile;
  let onLogout;

  async function request(url, data, timeout = 12000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
        signal: controller.signal
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw Object.assign(new Error(result.error), { code: result.error, status: response.status });
      return result;
    } finally {
      clearTimeout(timer);
    }
  }

  function loadScript(url) {
    if (!scripts.has(url)) {
      const pending = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = url;
        script.onload = resolve;
        script.onerror = () => { script.remove(); reject(new Error('script_unavailable')); };
        document.head.append(script);
      });
      scripts.set(url, pending);
      pending.catch(() => scripts.delete(url));
    }
    return scripts.get(url);
  }

  function digits(value) {
    return value.replace(/[٠-٩۰-۹]/g, digit => String('٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'.indexOf(digit) % 10)).replace(/\D/g, '');
  }

  async function renderGames(result, current) {
    const games = $('zamnAccountGames');
    const params = new URLSearchParams(location.search);
    const requested = params.get('section') === 'zamn' && params.get('game');
    if (result.games.length || requested) await loadScript('/js/games.js');
    if (current !== view) return;
    const activeRoute = new URLSearchParams(location.search);
    const target = activeRoute.get('section') === 'zamn' && window.ZAMN_GAMES?.find(game => game.slug === activeRoute.get('game'));
    if (target) $('zamnAccountBack').href = target.path;
    const storeStatus = result.storeAvailable === false ? 'تعذّر عرض مشتريات المتجر حاليًا.' : '';
    if (!result.games.length) {
      games.replaceChildren();
      gamesStatus.textContent = storeStatus || 'ما عندك مشتريات في ألعاب زامن حاليًا.';
      return;
    }
    const owned = new Set(result.games);
    games.replaceChildren(...window.ZAMN_GAMES.filter(game => owned.has(game.slug)).map(game => {
      const item = document.createElement('li');
      const link = document.createElement('a');
      const img = document.createElement('img');
      img.src = game.squareImage || game.image;
      img.alt = '';
      img.width = img.height = 52;
      img.loading = 'lazy';
      link.href = game.path;
      link.target = '_top';
      link.append(img, game.name);
      item.append(link);
      return item;
    }));
    gamesStatus.textContent = storeStatus;
    if (location.hash === '#purchase-confirmed') {
      import('/checkout/purchase-feedback.js?v=1').then(({showPurchaseFeedback}) => {
        if (current !== view) return;
        showPurchaseFeedback($('accountPurchasesTitle'), result.games, 'تم الشراء، أضفنا ألعاب الباقة إلى مشترياتك.');
      }).catch(() => {});
    }
  }

  async function loadLibrary(account, current) {
    gamesStatus.textContent = 'جارٍ تحميل مشتريات ألعاب زامن…';
    try {
      const result = await request('/api/game-access', { action: 'library', emailAccount: account });
      if (current !== view) return;
      await renderGames(result, current);
    } catch (error) {
      if (current !== view) return;
      if (error.status === 401) return leaveDashboard();
      gamesStatus.textContent = 'تعذّر تحميل ألعابك. حاول تحديث صفحة الحساب.';
    }
  }

  async function loadRounds(account, current) {
    const status = $('accountBaynanaStatus');
    status.textContent = 'جارٍ تحميل الجولات…';
    try {
      const result = await request('/api/game-access', { action: 'baynana-rounds', emailAccount: account });
      if (current !== view) return;
      const rows = [...result.rounds].sort((a, b) => b.updatedAt - a.updatedAt).map(round => {
        const item = document.createElement('li');
        item.textContent = round.session.name;
        return item;
      });
      $('accountBaynanaRounds').replaceChildren(...rows.slice(0, 3));
      earlierRounds.replaceChildren(...rows.slice(3));
      moreRounds.hidden = rows.length <= 3;
      status.textContent = rows.length ? '' : 'ما عندك جولات محفوظة حتى الآن.';
    } catch (error) {
      if (current !== view) return;
      if (error.status === 401) return leaveDashboard();
      status.textContent = 'تعذّر تحميل الجولات. حاول تحديث الصفحة.';
    }
  }

  function leaveDashboard() {
    view++;
    profile = null;
    onLogout();
  }

  function selectAccountTab(selected) {
    for (const tab of tabs) {
      const active = tab === selected;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      $(tab.getAttribute('aria-controls')).hidden = !active;
    }
  }

  accountTabs.addEventListener('click', event => {
    const tab = event.target.closest('[role="tab"]');
    if (tab) selectAccountTab(tab);
  });

  accountTabs.addEventListener('keydown', event => {
    const index = tabs.indexOf(event.target);
    const next = {
      ArrowLeft: (index + 1) % tabs.length,
      ArrowRight: (index + tabs.length - 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1
    }[event.key];
    if (index === -1 || next === undefined) return;
    event.preventDefault();
    selectAccountTab(tabs[next]);
    tabs[next].focus();
  });

  function show(currentProfile, zamn) {
    const current = ++view;
    profile = currentProfile;
    const name = String(currentProfile.name || '').trim();
    $('sharedAccountName').textContent = name || 'لاعب';
    $('sharedAccountStatus').textContent = '';
    gamesStatus.textContent = '';
    document.getElementById('zamnPurchaseFeedback')?.remove();
    $('accountBaynanaStatus').textContent = '';
    $('zamnAccountGames').replaceChildren();
    $('accountBaynanaRounds').replaceChildren();
    earlierRounds.replaceChildren();
    moreRounds.hidden = true;
    moreRounds.open = false;
    if (zamn) loadLibrary(profile.account, current);
    else {
      $('baynanaProfileName').textContent = name || 'لاعب';
      $('baynanaProfileEmail').textContent = profile.email || 'يظهر بريدك بعد تسجيل الدخول مرة ثانية.';
      selectAccountTab(tabs[0]);
      loadRounds(profile.account, current);
    }
  }

  $('sharedAccountLogout').addEventListener('click', () => {
    if (logoutConfirm.disabled || logoutDialog.open) return;
    logoutStatus.textContent = '';
    logoutDialog.showModal();
  });
  logoutCancel.addEventListener('click', () => logoutDialog.close());
  logoutDialog.addEventListener('cancel', event => {
    if (logoutConfirm.disabled) event.preventDefault();
  });
  logoutConfirm.addEventListener('click', async () => {
    if (logoutConfirm.disabled) return;
    const current = view;
    logoutConfirm.disabled = logoutCancel.disabled = true;
    logoutStatus.textContent = 'جارٍ تسجيل الخروج…';
    try {
      await request('/api/baynana-email', { action: 'logout' }, 5000);
      if (current === view) leaveDashboard();
    } catch {
      if (current === view) logoutStatus.textContent = 'تعذّر تسجيل الخروج. حاول مرة ثانية.';
    } finally {
      logoutConfirm.disabled = logoutCancel.disabled = false;
    }
  });

  $('accountCodeForm').addEventListener('submit', async event => {
    event.preventDefault();
    const input = $('emailAccountGameCode');
    const code = digits(input.value);
    const button = event.currentTarget.querySelector('[type="submit"]');
    if (!code || button.disabled) return;
    const current = view;
    button.disabled = true;
    gamesStatus.textContent = 'جارٍ تفعيل الكود…';
    try {
      const result = await request('/api/game-access', { action: 'activate', code, emailAccount: profile.account });
      if (current !== view) return;
      input.value = '';
      await renderGames(result, current);
      if (current === view) gamesStatus.textContent = 'تم حفظ اللعبة أو الباقة في حسابك.';
    } catch (error) {
      if (current !== view) return;
      if (error.status === 401) return leaveDashboard();
      gamesStatus.textContent = error.code === 'invalid_code' ? 'كود التفعيل غير صحيح.' : 'تعذّر تفعيل الكود. حاول مرة ثانية.';
    } finally {
      button.disabled = false;
    }
  });

  window.ZamnDashboard = { show, request, onLogout: handler => { onLogout = handler; } };
})();
