(() => {
  'use strict';

  const nav = document.getElementById('adminSections');
  const links = [...nav.querySelectorAll('a')];
  const views = new Map([...document.querySelectorAll('[data-admin-view]')].map(view => [view.dataset.adminView, view]));
  const defaultView = 'zamnAdminGrants';

  function showView(hash, focus = false) {
    const key = views.has(hash.slice(1)) ? hash.slice(1) : defaultView;
    for (const [name, view] of views) view.hidden = name !== key;
    for (const link of links) {
      if (link.hash === '#' + key) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    if (focus) views.get(key).querySelector('h2')?.focus();
    window.dispatchEvent(new CustomEvent('zamn-admin-view', {detail: key}));
  }

  nav.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    if (location.hash !== link.hash) history.pushState(null, '', link.hash);
    showView(link.hash, true);
  });
  window.addEventListener('hashchange', () => showView(location.hash));
  showView(location.hash);
})();
