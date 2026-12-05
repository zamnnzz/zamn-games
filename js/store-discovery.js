(() => {
  const filters = document.getElementById('storeFilters');
  if (!filters) return;

  const status = document.getElementById('storeGameStatus');
  const login = document.getElementById('storeLoginLink');
  const retryLibrary = document.getElementById('storeRetryLibrary');
  const offer = document.querySelector('#games-list .new-games-offer');
  const modes = [...filters.querySelectorAll('[data-store-mode]')];
  const games = new Map((window.ZAMN_GAMES || []).map(game => [game.slug, game]));
  const number = new Intl.NumberFormat('ar-SA');
  let mode = 'all';
  let libraryState = 'guest';
  let owned = new Set();

  const rows = [...document.querySelectorAll('#games-list .games-row')].map(row => ({
    row,
    cards: [...row.querySelectorAll('.game-card[data-game-slug]')].map(card => {
      const slug = card.dataset.gameSlug;
      const game = games.get(slug);
      const button = card.querySelector('.game-btn');
      return {card, slug, button, game, fresh: Boolean(card.querySelector('.game-new-badge'))};
    })
  }));

  function render() {
    if (offer) offer.hidden = mode === 'owned';
    let shown = 0;
    for (const {row, cards} of rows) {
      let visibleCards = 0;
      for (const {card, slug, button, game, fresh} of cards) {
        const isOwned = owned.has(slug);
        const matchesMode = mode === 'all' || (mode === 'new' ? fresh : isOwned);
        card.hidden = !matchesMode;
        if (!card.hidden) visibleCards++;
        button.textContent = isOwned ? 'افتح اللعبة' : game?.directPlay ? 'العب الآن' : 'عرض اللعبة';
      }
      row.hidden = !visibleCards && (offer?.parentElement !== row || offer.hidden);
      shown += visibleCards;
    }

    login.hidden = mode !== 'owned' || libraryState !== 'guest';
    retryLibrary.hidden = mode !== 'owned' || !['error', 'partial'].includes(libraryState);
    let message = '';
    if (mode === 'owned' && libraryState === 'guest') message = 'سجّل دخولك لعرض الألعاب اللي تملكها.';
    else if (mode === 'owned' && libraryState === 'loading') message = 'جارٍ تحميل ألعابك…';
    else if (mode === 'owned' && libraryState === 'error') message = 'تعذّر تحميل ألعابك الآن.';
    else if (mode === 'owned' && libraryState === 'partial') message = 'تعذّر عرض بعض مشترياتك. جرّب التحديث.';
    else if (!shown) message = mode === 'owned' ? 'ما عندك ألعاب مملوكة حاليًا.' : 'ما فيه ألعاب في هذا القسم.';
    else if (mode !== 'all') message = 'عرض ' + number.format(shown) + ' من الألعاب';
    if (status.textContent !== message) status.textContent = message;
  }

  function selectMode(next) {
    mode = next;
    for (const option of modes) option.setAttribute('aria-pressed', String(option.dataset.storeMode === mode));
    render();
  }

  for (const button of modes) button.addEventListener('click', () => selectMode(button.dataset.storeMode));
  retryLibrary.addEventListener('click', () => window.ZamnAccount?.refreshProductAccess());
  document.getElementById('browseBtn').addEventListener('click', event => {
    if (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    selectMode('all');
  });
  window.addEventListener('zamn-store-library', ({detail}) => {
    libraryState = detail.state;
    if (libraryState !== 'loading') owned = new Set(detail.games);
    render();
  });

  filters.hidden = false;
  render();
})();
