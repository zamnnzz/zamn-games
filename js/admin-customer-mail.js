(() => {
  'use strict';

  const pane = document.getElementById('customerMail');
  const tabs = [...pane.querySelectorAll('[data-mail-kind]')];
  const list = document.getElementById('customerMailList');
  const notice = document.getElementById('customerMailNotice');
  const reload = document.getElementById('reloadCustomerMail');
  const more = document.getElementById('moreCustomerMail');
  const formatter = new Intl.DateTimeFormat('ar-SA-u-ca-gregory', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Riyadh'
  });
  const states = {
    queued: 'قيد الإرسال', scheduled: 'مجدولة', sent: 'بانتظار تأكيد التسليم', delivered: 'وصلت إلى خادم البريد',
    opened: 'وصلت إلى خادم البريد', clicked: 'وصلت إلى خادم البريد', delivery_delayed: 'تأخر التسليم',
    bounced: 'ارتدّت الرسالة', complained: 'بلاغ بريد مزعج', suppressed: 'محظورة لدى مزوّد البريد',
    failed: 'تعذّر التسليم', canceled: 'أُلغي الإرسال', unknown: 'حالة التسليم غير متاحة'
  };
  const errors = {
    mail_read_denied: 'مفتاح Resend الحالي للإرسال فقط أو لا يسمح بقراءة السجل. يلزم مفتاح يتيح القراءة.',
    mail_read_not_configured: 'قراءة سجل Resend غير مفعّلة.',
    mail_rate_limited: 'انتظر قليلًا قبل تحديث السجل أو إعادة إرسال هذه الرسالة.',
    mail_not_found: 'الرسالة غير متاحة في سجل زامن.',
    mail_not_retryable: 'حالة الرسالة أو حساب المستلم لا تسمح بإعادة الإرسال.',
    mail_no_longer_eligible: 'العميل لم يعد مؤهلًا لهذه الرسالة. قد يكون أكمل الطلب أو ألغى استقبال الترحيب.',
    mail_send_failed: 'لم يؤكد مزوّد البريد قبول الإرسال. جرّب التحديث قبل إعادة المحاولة.',
    mail_unavailable: 'تعذّر الاتصال بخدمة سجل البريد. جرّب مرة ثانية.',
    forbidden: 'إعادة الإرسال متاحة من لوحة إدارة الموقع الرسمي.'
  };
  let kind = 'checkout';
  let active = false;
  let revision = 0;
  let cursor = null;
  let busy = false;
  let sending = false;

  function element(tag, label) {
    const node = document.createElement(tag);
    node.textContent = label;
    return node;
  }

  function card(message) {
    const row = document.createElement('li');
    row.className = 'admin-mail-row';
    row.dataset.mailId = message.id;
    const recipient = document.createElement('div');
    recipient.className = 'admin-mail-recipient';
    recipient.append(element('strong', message.name || 'اسم الحساب غير متاح'), element('bdi', message.email));
    const delivery = document.createElement('div');
    delivery.className = 'admin-mail-delivery';
    const badge = element('span', states[message.status] || states.unknown);
    badge.className = 'admin-mail-status';
    if (['delivered', 'opened', 'clicked'].includes(message.status)) badge.dataset.tone = 'success';
    if (['failed', 'bounced', 'suppressed', 'complained'].includes(message.status)) badge.dataset.tone = 'error';
    delivery.append(badge);
    if (message.sentAt) {
      const date = new Date(message.sentAt);
      const time = element('time', formatter.format(date));
      time.dateTime = date.toISOString();
      delivery.append(time);
    }
    row.append(recipient, delivery);
    if (message.canRetry) {
      const button = element('button', 'إعادة الإرسال');
      button.type = 'button';
      button.className = 'admin-button';
      button.setAttribute('aria-label', 'إعادة الإرسال إلى ' + message.email);
      button.addEventListener('click', () => resend(message, button));
      row.append(button);
    }
    return row;
  }

  async function resend(message, button) {
    if (!active || sending || busy) return;
    if (!window.confirm('تأكيد إعادة إرسال الرسالة إلى ' + message.email + '؟')) return;
    const current = revision;
    sending = button.disabled = true;
    notice.textContent = 'جارٍ إعادة الإرسال…';
    try {
      const result = await window.ZamnSupport.request('POST', {action: 'resend-customer-mail', id: message.id});
      if (revision !== current || !active) return;
      list.prepend(card(result.message));
      button.remove();
      notice.textContent = 'قبل مزوّد البريد الرسالة. حدّث حالة التسليم لمعرفة هل وصلت.';
    } catch (error) {
      if (revision === current && active) notice.textContent = errors[error.code] || error.message;
    } finally {
      sending = button.disabled = false;
    }
  }

  async function load(append = false) {
    if (!active || pane.hidden || sending || (append && (!cursor || busy))) return;
    const current = ++revision;
    busy = reload.disabled = more.disabled = true;
    notice.textContent = 'جارٍ تحميل سجل البريد…';
    const query = new URLSearchParams({action: 'customer-mail', kind});
    if (append) query.set('after', cursor);
    try {
      const result = await window.ZamnSupport.request('GET', null, '?' + query);
      if (revision !== current || !active) return;
      if (!append) list.replaceChildren();
      const shown = new Set([...list.children].map(row => row.dataset.mailId));
      list.append(...result.messages.filter(message => !shown.has(message.id)).map(card));
      cursor = result.nextCursor;
      more.hidden = !cursor;
      notice.textContent = list.children.length ? '' : cursor
        ? 'ما فيه رسائل من هذا النوع في الدفعة المعروضة. تقدر تستعرض الرسائل الأقدم.'
        : 'ما فيه رسائل من هذا النوع في السجل.';
    } catch (error) {
      if (revision !== current || !active) return;
      notice.textContent = errors[error.code] || error.message;
    } finally {
      if (revision === current) busy = reload.disabled = more.disabled = false;
    }
  }

  for (const tab of tabs) tab.addEventListener('click', () => {
    if (sending || kind === tab.dataset.mailKind) return;
    kind = tab.dataset.mailKind;
    for (const choice of tabs) choice.setAttribute('aria-pressed', String(choice === tab));
    list.replaceChildren();
    cursor = null;
    more.hidden = true;
    load();
  });
  reload.addEventListener('click', () => load());
  more.addEventListener('click', () => load(true));
  window.addEventListener('zamn-admin-view', event => {
    if (event.detail === 'customerMail') load();
  });
  window.addEventListener('zamn-admin-session', event => {
    revision++;
    active = event.detail?.active === true;
    busy = reload.disabled = more.disabled = false;
    cursor = null;
    more.hidden = true;
    list.replaceChildren();
    notice.textContent = '';
    if (active) load();
  });
})();
