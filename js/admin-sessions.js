(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const panel = $('visitorSessions');
  const list = $('visitorSessionList');
  const notice = $('visitorNotice');
  const reload = $('reloadVisitors');
  const labels = {click:'ضغطة', pageview:'فتح صفحة'};
  const date = new Intl.DateTimeFormat('ar-SA-u-ca-gregory', {dateStyle:'short', timeStyle:'short', timeZone:'Asia/Riyadh'});
  let active = false;
  let revision = 0;

  async function load() {
    if (!active || panel.hidden) return;
    const version = ++revision;
    reload.disabled = true;
    notice.textContent = 'جارٍ تحميل الجلسات…';
    try {
      const {sessions} = await window.ZamnSupport.request('GET', null, '?action=visitor-sessions&limit=' + $('visitorLimit').value);
      if (version !== revision) return;
      list.replaceChildren(...sessions.map(session => {
        const box = document.createElement('details');
        const title = document.createElement('summary');
        const events = document.createElement('ul');
        title.textContent = ['جلسة ' + session.id.slice(-8), session.last ? date.format(new Date(session.last)) : '', session.events.length + ' حدث'].filter(Boolean).join(' · ');
        events.append(...session.events.map(event => {
          const row = document.createElement('li');
          row.textContent = [date.format(new Date(event.at)), labels[event.type] || 'تنقّل', event.path, event.target].filter(Boolean).join(' · ');
          return row;
        }));
        box.append(title, events);
        return box;
      }));
      notice.textContent = sessions.length ? '' : 'ما فيه جلسات مسجّلة.';
    } catch (error) {
      if (version === revision) notice.textContent = error.message;
    } finally {
      if (version === revision) reload.disabled = false;
    }
  }

  window.addEventListener('zamn-admin-view',event=>{
    if (event.detail === panel.id) load();
  });
  reload.addEventListener('click', load);
  $('visitorLimit').addEventListener('change', load);
  window.addEventListener('zamn-admin-session', event => {
    active = event.detail?.active === true;
    revision++;
    if (active) load();
    else {
      list.replaceChildren();
      notice.textContent = '';
      reload.disabled = false;
    }
  });
})();
