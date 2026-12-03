(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const owner = '966591216299';

  async function request(action, body) {
    const response = await fetch('/api/support' + (body ? '' : '?action=' + action), {
      method: body ? 'POST' : 'GET',
      cache: 'no-store',
      credentials: 'same-origin',
      ...(body && {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...body })
      })
    });
    const result = await response.json();
    if (!response.ok) throw Object.assign(new Error(result.error), { status: response.status });
    return result;
  }

  const launch = byId('reportQuestion');
  if (launch) {
    const dialog = byId('questionReport');
    const form = byId('questionReportForm');
    const notice = byId('questionReportNotice');
    const message = byId('questionReportMessage');
    const submit = form.querySelector('[type="submit"]');
    let questionId;
    launch.onclick = () => {
      questionId = launch.dataset.questionId;
      if (!questionId) return;
      form.reset();
      submit.disabled = false;
      notice.textContent = '';
      dialog.showModal();
    };
    byId('closeQuestionReport').onclick = () => dialog.close();
    form.onsubmit = async event => {
      event.preventDefault();
      if (submit.disabled) return;
      if (!message.value.trim()) {
        notice.textContent = 'اكتب الخطأ اللي لاحظته.';
        message.focus();
        return;
      }
      submit.disabled = true;
      try {
        await request('baynana-report', { questionId, message: message.value });
        notice.textContent = 'وصل بلاغك للإدارة.';
      } catch (error) {
        notice.textContent = error.status === 429 ? 'جرّب إرسال البلاغ بعد شوي.' : 'تعذّر إرسال البلاغ. حاول مرة ثانية.';
        submit.disabled = false;
      }
    };
    function showAdminLink() {
      byId('baynanaAdminLink').hidden = localStorage.getItem('playerPhone') !== owner;
    }
    showAdminLink();
    window.addEventListener('zamn-account-change', showAdminLink);
    window.addEventListener('storage', showAdminLink);
    return;
  }

  const login = byId('reportAdminLogin');
  if (!login) return;
  const inbox = byId('reportAdminInbox');
  const notice = byId('reportAdminNotice');
  const list = byId('reportAdminList');

  async function refresh() {
    try {
      const { reports } = await request('baynana-reports');
      list.replaceChildren(...reports.map(report => {
        const card = document.createElement('article');
        const title = document.createElement('h2');
        const message = document.createElement('p');
        const details = document.createElement('p');
        title.textContent = report.category || 'بلاغ سؤال';
        message.textContent = report.message;
        details.textContent = [report.points, report.questionId, new Date(report.createdAt).toLocaleString('ar-SA')].filter(Boolean).join(' · ');
        card.append(title, details, message);
        return card;
      }));
      login.hidden = true;
      inbox.hidden = false;
      notice.textContent = reports.length ? '' : 'ما فيه بلاغات إلى الآن.';
    } catch (error) {
      if (error.status === 401) {
        login.hidden = false;
        inbox.hidden = true;
        list.replaceChildren();
        notice.textContent = 'سجّل الدخول برقم المالك ورمز الإدارة.';
        return;
      }
      notice.textContent = 'تعذّر تحميل البلاغات.';
    }
  }

  login.onsubmit = async event => {
    event.preventDefault();
    const submit = login.querySelector('[type="submit"]');
    const digits = byId('reportAdminPhone').value
      .replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit))).replace(/\D/g, '');
    const phone = digits.length === 9 ? '966' + digits : digits.replace(/^0/, '966');
    const pin = byId('reportAdminPin');
    submit.disabled = true;
    try {
      await request('admin-login', { phone, pin: pin.value, baynanaReports: true });
      pin.value = '';
      await refresh();
    } catch (error) {
      notice.textContent = error.status === 401 ? 'رقم الجوال أو رمز الإدارة غير صحيح.' : 'تعذّر تسجيل الدخول. حاول مرة ثانية.';
    } finally {
      submit.disabled = false;
    }
  };
  byId('refreshReports').onclick = refresh;
  byId('logoutReports').onclick = async () => {
    try {
      await request('admin-logout', {});
      await refresh();
    } catch {
      notice.textContent = 'تعذّر تسجيل الخروج. حاول مرة ثانية.';
    }
  };
  refresh();
})();
