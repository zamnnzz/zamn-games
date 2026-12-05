(() => {
  'use strict';

  const panel = document.getElementById('gameRatings');
  const notice = document.getElementById('gameRatingsNotice');
  const list = document.getElementById('gameRatingsList');
  const more = document.getElementById('moreGameRatings');
  const reload = document.getElementById('reloadGameRatings');
  const date = new Intl.DateTimeFormat('ar-SA-u-ca-gregory', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Riyadh'
  });
  let active = false;
  let nextCursor = null;
  let pending;

  function element(tag, content, className = '') {
    const node = document.createElement(tag);
    if (content !== undefined) node.textContent = content;
    if (className) node.className = className;
    return node;
  }

  function card({ name, email, game, stars, comment, createdAt }) {
    const row = element('li', undefined, 'admin-rating-row');
    const details = element('div', undefined, 'admin-mail-recipient');
    const gameTitle = element('strong', game);
    const address = element('bdi', email || 'البريد غير متاح');
    const person = element('span', name);
    details.append(gameTitle, person, address);
    const score = element('span', '★'.repeat(stars) + '☆'.repeat(5 - stars), 'admin-rating-score');
    score.dir = 'ltr';
    score.setAttribute('aria-label', `${stars} من 5 نجوم`);
    const time = element('time', date.format(createdAt));
    time.dateTime = new Date(createdAt).toISOString();
    row.append(details, score, time);
    if (comment) {
      const message = element('p', comment, 'admin-rating-comment');
      message.dir = 'auto';
      row.append(message);
    }
    return row;
  }

  async function load(append = false) {
    if (!active || pending) return;
    const request = new AbortController();
    pending = request;
    reload.disabled = more.disabled = true;
    notice.textContent = 'جارٍ تحميل التقييمات…';
    try {
      const url = '/api/game-ratings' + (append && nextCursor ? '?after=' + encodeURIComponent(nextCursor) : '');
      const response = await fetch(url, { signal: request.signal, cache: 'no-store' });
      if (!response.ok) throw new Error('ratings_unavailable');
      const result = await response.json();
      if (pending !== request) return;
      const cards = result.ratings.map(card);
      if (append) list.append(...cards);
      else list.replaceChildren(...cards);
      nextCursor = result.nextCursor;
      more.hidden = !nextCursor;
      notice.textContent = list.childElementCount ? '' : 'ما فيه تقييمات حتى الآن.';
    } catch {
      if (pending === request) notice.textContent = 'تعذّر تحميل التقييمات. جرّب التحديث مرة ثانية.';
    } finally {
      if (pending === request) {
        pending = null;
        reload.disabled = more.disabled = false;
      }
    }
  }

  reload.addEventListener('click', () => load());
  more.addEventListener('click', () => load(true));
  window.addEventListener('zamn-admin-view', event => {
    if (event.detail === 'gameRatings') load();
  });
  window.addEventListener('zamn-admin-session', event => {
    pending?.abort();
    pending = null;
    active = event.detail?.active === true;
    list.replaceChildren();
    nextCursor = null;
    more.hidden = true;
    reload.disabled = more.disabled = false;
    notice.textContent = '';
    if (!panel.hidden) load();
  });
})();
