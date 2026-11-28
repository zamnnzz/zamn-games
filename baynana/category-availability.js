(() => {
  'use strict';
  let state = null;
  let account = '';
  let requestId = 0;
  let bankLoaded = false;

  function localUsedQuestions() {
    const used = new Set();
    try {
      const rounds = JSON.parse(localStorage.getItem('baynana-history-v1:' + (account || 'guest'))) || [];
      for (const round of rounds) {
        for (const key of round.used) {
          const [category, slot] = key.split('-').map(Number);
          const id = round.session.questionIds?.[category * 6 + slot];
          if (id) used.add(id);
        }
      }
    } catch {
      return new Set();
    }
    return used;
  }

  function paint() {
    if (!bankLoaded) return;
    const used = localUsedQuestions();
    document.querySelectorAll('#setupCategories .setup-category').forEach(card => {
      let badge = card.querySelector('.category-remaining');
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'category-remaining';
        card.append(badge);
      }
      const name = card.querySelector('strong').textContent;
      const count = state ? (state[name] ?? 0) : window.BaynanaQuestions.roundCount(name, used);
      badge.textContent = new Intl.NumberFormat('ar-SA').format(count);
      badge.setAttribute('aria-label', 'الجولات المتبقية: ' + badge.textContent);
      badge.title = 'الجولات المتبقية: ' + badge.textContent;
    });
  }

  function remainingByCategory(remaining) {
    const counts = {};
    for (const [name, count] of Object.entries(remaining)) {
      counts[window.normalizeBaynanaCategoryName(name)] = count;
    }
    return counts;
  }

  async function request(phone, progress = {}) {
    const response = await fetch('/api/game-access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'baynana-progress', ...(phone.startsWith('email:') ? { emailAccount: phone } : { phone }), ...progress })
    });
    const result = await response.json();
    if (!response.ok || !result.ok) throw new Error('progress_unavailable');
    if (phone === (localStorage.getItem('baynanaEmailAccount') || localStorage.getItem('playerPhone'))) {
      account = phone;
      state = remainingByCategory(result.remaining);
      paint();
    }
    return result;
  }

  async function refresh() {
    if (document.getElementById('categorySetup').hidden) return;
    const phone = (localStorage.getItem('baynanaEmailAccount') || localStorage.getItem('playerPhone')) || '';
    account = phone;
    state = null;
    paint();
    const currentRequest = ++requestId;
    if (!await window.BaynanaQuestions.loadIndex()) return;
    bankLoaded = true;
    if (currentRequest !== requestId) return;
    paint();
    if (!phone) return;
    try {
      await request(phone);
    } catch {
      // Keep the local preview available when the account service is offline.
    }
  }

  window.BaynanaAvailability = {
    refresh,
    async usedQuestions(phone) {
      if (!phone) return new Set();
      const { used } = await request(phone);
      return new Set(Object.values(used).flat());
    },
    async consume(phone, questionId, roundId, slot) {
      if (!phone || !questionId) return;
      if (phone !== (localStorage.getItem('baynanaEmailAccount') || localStorage.getItem('playerPhone'))) throw new Error('account_changed');
      await request(phone, { questionId, roundId, slot });
    }
  };
  const grid = document.getElementById('setupCategories');
  new MutationObserver(paint).observe(grid, { childList: true });
  new MutationObserver(() => {
    if (!document.getElementById('categorySetup').hidden) refresh();
  }).observe(document.getElementById('categorySetup'), { attributes: true, attributeFilter: ['hidden'] });
  window.addEventListener('storage', event => {
    if (['playerPhone','baynanaEmailAccount'].includes(event.key)) refresh();
  });
  window.addEventListener('focus', () => {
    if (account !== ((localStorage.getItem('baynanaEmailAccount') || localStorage.getItem('playerPhone')) || '')) refresh();
  });
  refresh();
})();
