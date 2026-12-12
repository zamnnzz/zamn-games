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
  const ratingDialog = $('gameRatingDialog');
  const ratingForm = $('gameRatingForm');
  const ratingStatus = $('gameRatingStatus');
  const ratingCancel = $('gameRatingCancel');
  const ratingSave = $('gameRatingSave');
  const scripts = new Map();
  let activeRating;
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
      if (!response.ok || !result.ok) throw Object.assign(new Error(result.error), { code: result.error, status: response.status, result });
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

  function showSavedRating(control, stars) {
    const saved = document.createElement('span');
    saved.className = 'account-rating-saved';
    saved.setAttribute('aria-label', `تم التقييم: ${stars} من 5 نجوم`);
    saved.textContent = `★ ${stars}/5`;
    control.replaceWith(saved);
    return saved;
  }

  function openRating(game, control) {
    activeRating = { slug: game.slug, control, current: view, emailAccount: profile.account };
    ratingForm.reset();
    ratingStatus.textContent = '';
    $('gameRatingTitle').textContent = `قيّم ${game.name}`;
    ratingDialog.showModal();
  }

  ratingCancel.addEventListener('click', () => ratingDialog.close());
  ratingDialog.addEventListener('cancel', event => {
    if (ratingSave.disabled) event.preventDefault();
  });
  ratingForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (!activeRating || ratingSave.disabled) return;
    const { slug, control, current, emailAccount } = activeRating;
    const data = new FormData(ratingForm);
    ratingCancel.disabled = ratingSave.disabled = true;
    ratingStatus.textContent = 'جارٍ حفظ تقييمك…';
    function finish(stars) {
      ratingDialog.close();
      const saved = showSavedRating(control, stars);
      saved.tabIndex = -1;
      saved.focus();
    }
    try {
      const result = await request('/api/game-ratings', {
        action: 'save', emailAccount, slug, stars: Number(data.get('stars')), comment: data.get('comment')
      });
      if (current === view) finish(result.stars);
    } catch (error) {
      if (current !== view) return;
      if (error.code === 'already_rated') return finish(error.result.stars);
      if (error.status === 401) return leaveDashboard();
      ratingStatus.textContent = error.code === 'ownership_required'
        ? 'التقييم متاح للألعاب الموجودة في ألعابي.'
        : 'تعذّر حفظ التقييم. حاول مرة ثانية.';
    } finally {
      ratingCancel.disabled = ratingSave.disabled = false;
    }
  });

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
    const ratingControls = new Map();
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
      const title = document.createElement('strong');
      title.className = 'library-game-title';
      title.textContent = game.name;
      const play = document.createElement('span');
      play.className = 'library-play';
      play.textContent = 'افتح اللعبة';
      link.setAttribute('aria-label', 'افتح اللعبة، ' + game.name);
      link.append(img, title, play);
      const rate = document.createElement('button');
      rate.type = 'button';
      rate.className = 'account-rating-trigger';
      rate.disabled = true;
      rate.textContent = '★ قيّم اللعبة';
      rate.setAttribute('aria-label', `قيّم ${game.name}`);
      rate.setAttribute('aria-haspopup', 'dialog');
      rate.addEventListener('click', () => openRating(game, rate));
      ratingControls.set(game.slug, rate);
      item.append(link, rate);
      return item;
    }));
    gamesStatus.textContent = storeStatus;
    request('/api/game-ratings', { action: 'list', emailAccount: profile.account }).then(({ rated }) => {
      if (current !== view) return;
      for (const [slug, control] of ratingControls) {
        if (rated[slug] && control.isConnected) {
          showSavedRating(control, rated[slug]);
        }
      }
    }).catch(() => {}).finally(() => {
      for (const control of ratingControls.values()) control.disabled = false;
    });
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
    if (ratingDialog.open) ratingDialog.close();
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
    const heading = $('sharedAccountName');
    heading.textContent = name || 'لاعب';
    heading.dir = 'auto';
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
    const code = /^ZAMN/i.test(input.value.trim()) ? input.value.trim() : digits(input.value);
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
      if (current === view) gamesStatus.textContent = /^ZAMN/i.test(code)?'تمت إضافة هديتك إلى ألعابي.':'تم حفظ اللعبة أو الباقة في حسابك.';
    } catch (error) {
      if (current !== view) return;
      if (error.status === 401) return leaveDashboard();
      gamesStatus.textContent = error.code === 'gift_used' ? 'سبق استخدام كود الهدية.' : error.code === 'invalid_code' ? 'كود التفعيل غير صحيح.' : 'تعذّر تفعيل الكود. حاول مرة ثانية.';
    } finally {
      button.disabled = false;
    }
  });

  window.ZamnDashboard = { show, request, onLogout: handler => { onLogout = handler; } };
})();
