(() => {
  'use strict';
  const notice = document.getElementById('recoveryNotice');
  const cards = document.getElementById('recoveryCards');
  const reload = document.getElementById('reloadRecovery');
  const more = document.getElementById('moreRecovery');
  if (!cards) return;

  const requests = new Map();
  const date = new Intl.DateTimeFormat('ar-SA-u-ca-gregory', {dateStyle:'medium', timeStyle:'short', timeZone:'Asia/Riyadh'});
  const emailLabels = {accepted:'أُرسل تنبيه البريد', failed:'تعذّر إرسال التنبيه', not_configured:'تنبيه البريد غير مفعّل', pending:'التنبيه قيد الإرسال'};
  const errors = {
    account_not_found:'حساب زامن الخاص بالطلب غير متاح.',
    request_closed:'الطلب تمت مراجعته. حدّث القائمة.',
    request_not_found:'الطلب لم يعد في القائمة. حدّث الطلبات.'
  };
  let active = false;
  let loading = false;
  let cursor = null;
  let session = 0;

  function element(tag, text) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    return node;
  }

  function action(label, handler, style = '') {
    const button = element('button', label);
    button.type = 'button';
    button.className = 'admin-button ' + style;
    button.addEventListener('click', handler);
    return button;
  }

  function card(request) {
    const article = element('article');
    const sender = element('p','اسم المحوّل: '+request.sender);
    const ref = element('p','رقم الطلب: '+request.ref);
    const email = element('p', request.email || 'بريد الحساب غير متاح');
    email.dir = 'auto';
    const time = element('small', date.format(new Date(request.createdAt)));
    const controls = element('div');
    controls.className = 'admin-nav';
    const notification = element('p', emailLabels[request.notification?.status]);
    notification.className = 'admin-notice';
    article.append(element('strong', (request.gift?"🎁 هدية · ":"")+request.title+" · "+(request.halalas/100).toFixed(2)+" ريال"), ref, sender, email, time, notification, controls);

    async function send(update, success) {
      if (!active) return;
      const currentSession = session;
      const buttons = controls.querySelectorAll('button');
      buttons.forEach(button => button.disabled = true);
      try {
        const result = await window.ZamnSupport.request('PATCH', {id:request.id, ...update});
        if (active && session === currentSession) success(result);
      } catch (error) {
        if (active && session === currentSession) notice.textContent = (error.code==='offer_pending'?'عرض ٣ بسعر لعبتين مستخدم أو مرتبط بطلب آخر. راجع الحوالة قبل اعتمادها.':errors[error.code] || error.message);
      } finally {
        buttons.forEach(button => button.disabled = false);
      }
    }

    controls.append(action('تنزيل الإيصال',()=>send({action:'bank-receipt'},result=>{
      if (!result.data) return notice.textContent='الإيصال غير متاح.';
      const bytes=Uint8Array.from(atob(result.data),c=>c.charCodeAt(0));
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}));
      a.download='receipt-'+request.ref+'.'+request.ext;
      a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    })));

    function review(decision) {
      const approved = decision === 'approved';
      const message = approved && request.gift?'تأكدت من وصول المبلغ لإصدار كود هدية للعميل؟':approved ? 'تأكدت من وصول المبلغ وعدم استخدام الحوالة سابقًا؟ سيتم تفعيل الطلب لحساب ' + request.email + '؟' : 'تأكيد رفض طلب التحويل؟';
      if (!window.confirm(message)) return;
      const reason = approved ? '' : window.prompt('سبب الرفض الذي سيظهر للعميل (اختياري، حتى ٢٤٠ حرفًا)');
      if (reason === null) return;
      send({action:'review-bank',decision,reason:reason.slice(0,240)}, () => {
        requests.delete(request.id);
        render();
        notice.textContent = approved && request.gift?'تم إصدار كود الهدية.':approved ? 'تمت الموافقة وربط الألعاب بحساب العميل.' : 'تم رفض الطلب.';
      });
    }

    controls.append(action('موافقة', () => review('approved'), 'approve'), action('رفض', () => review('rejected'), 'reject'));
    if (request.notification?.status !== 'accepted') {
      controls.append(action('إعادة تنبيه البريد', () => send({action:'retry-bank'}, result => {
        requests.set(request.id, {...request, notification:result.notification});
        render();
      })));
    }
    return article;
  }

  function render() {
    const sorted = [...requests.values()].sort((a,b) => a.createdAt - b.createdAt);
    cards.replaceChildren(...sorted.map(card));
    if (!sorted.length) cards.append(element('p', 'ما فيه طلبات بانتظار المراجعة.'));
    more.hidden = !cursor;
  }

  async function load(append = false) {
    if (!active || loading) return;
    const currentSession = session;
    loading = reload.disabled = more.disabled = true;
    notice.textContent = 'جارٍ تحميل الطلبات…';
    try {
      const query = '?action=bank-orders' + (append && cursor ? '&after=' + encodeURIComponent(cursor) : '');
      const result = await window.ZamnSupport.request('GET', null, query);
      if (!active || currentSession !== session) return;
      if (!append) requests.clear();
      result.requests.forEach(request => requests.set(request.id, request));
      cursor = result.nextCursor;
      render();
      notice.textContent = '';
    } catch (error) {
      if (active && currentSession === session) notice.textContent = error.message;
    } finally {
      loading = reload.disabled = more.disabled = false;
    }
  }

  reload.addEventListener('click', () => load());
  more.addEventListener('click', () => load(true));
  window.addEventListener('zamn-admin-session', event => {
    session++;
    active = event.detail?.active === true;
    requests.clear();
    cards.replaceChildren();
    cursor = null;
    more.hidden = true;
    notice.textContent = '';
    if (active) load();
  });
})();
