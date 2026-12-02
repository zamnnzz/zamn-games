import { getItem, formatTotal } from '/checkout/order-review.js?v=2';

(() => {
  const endpoint = '/api/zamn-stream';
  const params = new URLSearchParams(location.search);
  const product = params.get('product');
  const status = document.getElementById('status');
  const retry = document.getElementById('retry');
  const library = document.getElementById('library');
  const hosted = document.getElementById('hosted');
  const continuePayment = document.getElementById('continue-payment');
  const returning = params.has('return');
  const storageKey = 'zamn-stream-order:' + product;
  let attempt = returning ? params.get('order') : null;
  try { if (!returning) attempt = sessionStorage.getItem(storageKey); } catch {}
  let busy = false;
  let sdk;

  function setAttempt(value) {
    attempt = value;
    try {
      if (value) sessionStorage.setItem(storageKey, value);
      else sessionStorage.removeItem(storageKey);
    } catch {}
  }

  function loadSdk() {
    sdk ??= new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://stream-embed.streampay.sa/sdk/embed.min.js';
      const timeout = setTimeout(() => { script.remove(); reject(new Error('Stream SDK timed out')); }, 10000);
      script.onload = () => { clearTimeout(timeout); resolve(); };
      script.onerror = () => { clearTimeout(timeout); reject(new Error('Stream SDK unavailable')); };
      document.head.append(script);
    });
    return sdk;
  }

  function showPaid() {
    setAttempt(null);
    status.textContent = 'تم تأكيد الدفع وإضافة مشترياتك إلى حساب ألعاب زامن.';
    library.hidden = false;
  }

  async function prepare() {
    if (busy) return;
    busy = true;
    retry.hidden = true;
    status.textContent = returning ? 'جارٍ التحقق من الدفع…' : 'جارٍ تجهيز صفحة الدفع…';
    try {
      if (!returning && !attempt) setAttempt(crypto.randomUUID());
      const response = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(20000),
        body: JSON.stringify(returning
          ? { action: 'confirm', orderId: attempt, invoiceId: params.get('invoice_id') }
          : { action: 'create', orderId: attempt, product })
      });
      const result = await response.json();
      if (response.status === 401) {
        const account = new URLSearchParams({ section: 'zamn', checkout: location.pathname + location.search });
        location.replace('/baynana/account/?' + account);
        return;
      }
      if (result.error === 'new_attempt_required') setAttempt(null);
      if (!response.ok) throw new Error('Checkout request failed');
      if (result.state === 'paid') return showPaid();
      if (returning) {
        status.textContent = 'لم يتأكد الدفع بعد. تقدر تعيد التحقق من هنا.';
        retry.hidden = false;
        return;
      }
      if (result.storeUrl) {
        const store = new URL(result.storeUrl);
        if (store.origin !== 'https://zamn1.com' || store.username || store.password) throw new Error('Invalid store URL');
        setAttempt(null);
        location.replace(store.href);
        return;
      }
      const link = new URL(result.url);
      if (link.origin !== 'https://streampay.sa' || !/^\/(?:s|ds)\/[a-zA-Z0-9_-]+\/?$/.test(link.pathname)) throw new Error('Invalid Stream URL');
      hosted.href = link.href;
      try {
        await loadSdk();
        await window.Stream.Checkout({ paymentLink: link.href, container: '#stream-checkout' });
        status.textContent = 'أكمل الدفع عبر Stream.';
      } catch {
        status.textContent = 'تعذّر فتح نموذج الدفع داخل الصفحة.';
        hosted.hidden = false;
      }
    } catch {
      status.textContent = returning ? 'تعذّر التحقق من الدفع الآن. أعد التحقق قبل محاولة الدفع مرة ثانية.' : 'تعذّر تجهيز الدفع حاليًا.';
      retry.hidden = false;
    } finally {
      busy = false;
    }
  }

  retry.addEventListener('click', prepare);
  async function start() {
    try {
      const item = await getItem(params);
      if (!item) {
        status.textContent = 'اختر لعبة أو باقة من ألعاب زامن.';
        return;
      }
      document.getElementById('product-name').textContent = item.name;
      const price = document.getElementById('price');
      price.parentElement.hidden = !Number.isInteger(item.halalas);
      if (!price.parentElement.hidden) price.textContent = formatTotal(item.halalas);
      document.querySelector('.summary').hidden = false;
      if (!returning && params.get('pay') !== '1') {
        const payment = new URL(location.href);
        payment.searchParams.set('pay', '1');
        continuePayment.href = payment.pathname + payment.search;
        continuePayment.textContent = Number.isInteger(item.halalas) ? `ادفع ${formatTotal(item.halalas)} ريال` : 'انتقل للدفع';
        continuePayment.hidden = false;
        status.textContent = item.provider === 'stream' ? 'يُستخدم اسمك وبريد حسابك في زامن لإتمام الدفع وإرسال الإيصال.' : 'راجع الطلب قبل متابعة الدفع.';
        return;
      }
      if (returning && !params.has('invoice_id')) {
        status.textContent = 'لم نتلقَّ تأكيدًا للدفع. إذا انخصم المبلغ، راجع ألعابي أو تواصل مع الدعم قبل إعادة الدفع.';
        library.hidden = false;
        return;
      }
      await prepare();
    } catch { status.textContent = 'صفحة الدفع غير متاحة حاليًا.'; }
  }

  start();
})();
