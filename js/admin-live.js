(() => {
  const meter = document.getElementById('adminOnline');
  const count = document.getElementById('adminOnlineCount');
  const visitorPanel = document.getElementById('visitorSessions');
  const list = document.getElementById('liveVisitorList');
  const notice = document.getElementById('liveVisitorNotice');
  const format = new Intl.NumberFormat('ar-SA');
  let active = false;
  let timer;
  let pending;
  let previousSessions = null;

  function renderCount(value) {
    const live = Number.isInteger(value) && value >= 0;
    const label = live ? format.format(value) : '—';
    if (count.textContent !== label) count.textContent = label;
    count.title = live ? '' : 'عدد المتصلين غير متاح حاليًا';
    meter.dataset.live = String(live);
  }

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function renderSessions(sessions, message) {
    if (notice.textContent !== message) notice.textContent = message;
    const signature = JSON.stringify(sessions);
    if (signature === previousSessions) return;
    previousSessions = signature;
    list.replaceChildren(...sessions.map(({profile,game,trial})=>{
      const row = element('li',null,'admin-live-visitor');
      const identity = element('div',null,'admin-live-identity');
      identity.append(element('strong',profile?.name || 'زائر'));
      if (profile?.email) {
        const email = element('bdi',profile.email);
        email.dir = 'ltr';
        identity.append(email);
      }
      const activity = element('div',null,'admin-live-activity');
      const badge = element('span',game ? (trial ? 'يجرّب' : 'يلعب') : 'يتصفّح','admin-live-badge');
      if (game) badge.classList.add('is-playing');
      activity.append(badge);
      if (game) activity.append(element('strong',game));
      row.append(identity,activity);
      return row;
    }));
  }

  async function refresh() {
    if (!active || document.hidden) return;
    const details = !visitorPanel.hidden;
    if (pending?.details === details) return;
    const request = {details};
    pending = request;
    if (details && previousSessions === null) renderSessions([], 'جارٍ جلب المتصلين…');
    try {
      const data = await window.ZamnSupport.request('GET',null,'?action=online-count'+(details ? '&details=1' : ''));
      if (pending !== request) return;
      renderCount(data.online);
      if (details) {
        if (!Array.isArray(data.sessions)) throw Error('missing live sessions');
        renderSessions(data.sessions, data.sessions.length ? '' : 'ما فيه زوار نشطين الآن.');
      }
    } catch {
      if (pending !== request) return;
      if (details) renderSessions([], 'تعذّر تحميل الجلسات المباشرة.');
      else renderCount(null);
    } finally {
      if (pending === request) pending = null;
    }
  }

  window.addEventListener('zamn-admin-session',event=>{
    active = event.detail?.active === true;
    pending = null;
    clearInterval(timer);
    if (active) {
      refresh();
      timer = setInterval(refresh,25000);
    } else {
      renderCount(null);
      renderSessions([], '');
      previousSessions = null;
    }
  });
  window.addEventListener('zamn-admin-view',event=>{
    if (event.detail === visitorPanel.id) refresh();
  });
  document.addEventListener('visibilitychange',refresh);
})();
