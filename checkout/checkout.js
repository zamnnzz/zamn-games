import { getItem, formatTotal, renderPriceBreakdown, paymentChoices, configurePaymentChoices } from '/checkout/order-review.js?v=tabby-live-1';
import { checkoutLogin, checkoutRequest, clearPaymentAttempt, openStreamCheckout, purchaseDestination, purchaseSuccessDestination, startPayment, startTabbyPayment, clearTabbyAttempt, tabbyOptions, tabbyCheckoutPath } from '/checkout/payment-start.js?v=tabby-live-1';

(() => {
  const params = new URLSearchParams(location.search);
  const product = params.get('product');
  const invoiceId = params.get('invoice_id');
  const provider = params.get('provider') === 'tabby' ? 'tabby' : 'stream';
  const usingTabby = provider === 'tabby';
  const returning = params.has('return');
  const status = document.getElementById('status');
  const retry = document.getElementById('retry');
  const library = document.getElementById('library');
  const continuePayment = document.getElementById('continue-payment');
  const orderId = params.get('order');
  const details = document.getElementById('tabby-details');
  const tabbySubmit = details.querySelector('button');
  let busy = false;
  let customer;

  details.addEventListener('submit', event => {
    event.preventDefault();
    customer = Object.fromEntries(new FormData(details));
    prepare();
  });

  function finishPurchase(result) {
    if (usingTabby) clearTabbyAttempt();
    else clearPaymentAttempt(result.product);
    const destination = purchaseSuccessDestination(result);
    const game = purchaseDestination(result.product) !== '/baynana/account/?section=zamn';
    status.textContent = game ? 'تم الدفع. جارٍ الرجوع إلى صفحة اللعبة…' : 'تم الدفع. جارٍ فتح مشترياتك…';
    library.href = destination;
    library.textContent = game ? 'العودة إلى صفحة اللعبة' : 'عرض المشتريات';
    library.hidden = false;
    // Stream and its bank verification pages add their own browser history entries.
    location.replace(destination);
  }

  async function prepare(fromReview = false) {
    if (busy) return;
    busy = true;
    tabbySubmit.disabled = true;
    retry.hidden = true;
    status.textContent = returning ? 'جارٍ التحقق من الدفع…' : usingTabby ? 'جارٍ فتح صفحة تابي…' : 'جارٍ فتح صفحة ستريم…';
    try {
      if (!returning) {
        const target = await (usingTabby ? startTabbyPayment(product, customer) : startPayment(product));
        if (fromReview) location.assign(target);
        else location.replace(target);
        return;
      }
      const confirmPayment = () => checkoutRequest({ action: 'confirm', orderId, invoiceId }, provider);
      let result = await confirmPayment();
      for (const delay of [1000, 2500, 5000]) {
        if (result.state !== 'pending') break;
        await new Promise(resolve => setTimeout(resolve, delay));
        result = await confirmPayment();
      }
      if (result.state === 'paid') return finishPurchase(result);
      if (usingTabby && result.state === 'failed') {
        clearTabbyAttempt();
        status.textContent = 'ما اكتمل الدفع.';
        continuePayment.href = '/checkout/?' + new URLSearchParams({ product });
        continuePayment.textContent = 'العودة لمراجعة الطلب';
        continuePayment.hidden = false;
        return;
      }
      status.textContent = 'لم يتأكد الدفع بعد. تقدر تعيد التحقق من هنا.';
      retry.textContent = 'إعادة التحقق';
      retry.hidden = false;
    } catch (error) {
      if (error.status === 401) {
        const next = fromReview ? continuePayment.getAttribute('href') : location.pathname + location.search;
        if (fromReview) location.assign(checkoutLogin(next));
        else location.replace(checkoutLogin(next));
        return;
      }
      if (usingTabby && error.code === 'invalid_customer_details') {
        clearTabbyAttempt();
        status.textContent = 'تأكد من رقم الجوال والعنوان والرمز البريدي، ومن وجود اسم وبريد مؤكّد في حسابك.';
        return;
      }
      if (usingTabby && error.code === 'tabby_unavailable_for_order') {
        clearTabbyAttempt();
        details.hidden = true;
        status.textContent = 'تابي غير متاح لهذا الطلب.';
        continuePayment.href = '/checkout/?' + new URLSearchParams({ product });
        continuePayment.textContent = 'العودة لمراجعة الطلب';
        continuePayment.hidden = false;
        return;
      }
      status.textContent = returning ? 'تعذّر التحقق من الدفع الآن. أعد التحقق قبل محاولة الدفع مرة ثانية.' : 'تعذّر تجهيز الدفع حاليًا.';
      retry.textContent = returning ? 'إعادة التحقق' : 'إعادة المحاولة';
      retry.hidden = false;
    } finally {
      busy = false;
      tabbySubmit.disabled = false;
    }
  }

  retry.addEventListener('click', () => prepare(!returning && params.get('pay') !== '1'));
  async function start() {
    try {
      if (returning && (usingTabby ? orderId : invoiceId)) return prepare();
      const resume = params.get('resume');
      if (!returning && product && resume) {
        location.replace(openStreamCheckout(product, resume));
        return;
      }
      const payNow = !returning && product && params.getAll('product').length === 1 && params.get('pay') === '1';
      if (payNow && !usingTabby) return prepare();
      const options = payNow ? await tabbyOptions(product) : null;
      if (options && !options.requiresDetails) return prepare();
      if (options?.requiresDetails && !options.signedIn) {
        location.replace(checkoutLogin(location.pathname + location.search));
        return;
      }
      if (payNow && !options) {
        status.textContent = 'تابي غير متاح لهذا الطلب.';
        continuePayment.href = '/checkout/?' + new URLSearchParams({ product });
        continuePayment.textContent = 'العودة لمراجعة الطلب';
        continuePayment.hidden = false;
        return;
      }
      const item = await getItem(params);
      if (!item) {
        status.textContent = 'اختر لعبة أو باقة من ألعاب زامن.';
        return;
      }
      document.getElementById('product-name').textContent = item.name;
      const price = document.getElementById('price');
      const breakdown = document.getElementById('price-breakdown');
      const discounted = renderPriceBreakdown(breakdown, item);
      breakdown.hidden = !discounted;
      price.parentElement.hidden = !Number.isInteger(item.halalas) || discounted;
      if (!price.parentElement.hidden) price.textContent = formatTotal(item.halalas);
      document.querySelector('.summary').hidden = false;
      if (payNow && options?.requiresDetails) {
        document.querySelector('h1').textContent = 'إتمام الشراء مع تابي';
        status.textContent = '';
        details.hidden = false;
        return;
      }
      if (!returning && params.get('pay') !== '1') {
        const payment = new URL(location.href);
        payment.searchParams.set('pay', '1');
        const container = document.getElementById('payment-methods');
        container.innerHTML = paymentChoices();
        const tabby = Boolean(await tabbyOptions(product));
        let selectedProvider;
        configurePaymentChoices(container.firstElementChild, item, tabby, selected => {
          selectedProvider = selected;
          continuePayment.href = selected === 'tabby' ? tabbyCheckoutPath(product) : payment.pathname + payment.search;
          continuePayment.textContent = selected === 'tabby' ? 'تابع مع تابي' :
            Number.isInteger(item.halalas) ? `ادفع ${formatTotal(item.halalas)} ريال` : 'انتقل للدفع';
        });
        continuePayment.addEventListener('click', event => {
          if (selectedProvider === 'tabby') return;
          if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          prepare(true);
        });
        continuePayment.hidden = false;
        status.textContent = '';
        return;
      }
      if (returning && !invoiceId) {
        if (params.get('return') === 'failure' && params.get('status') === 'failed') {
          clearPaymentAttempt(product);
          status.textContent = 'تعذّرت عملية الدفع.';
          continuePayment.href = '/checkout/?' + new URLSearchParams({ product });
          continuePayment.textContent = 'العودة لمراجعة الطلب';
          continuePayment.hidden = false;
          return;
        }
        status.textContent = 'لم نتلقّ تأكيدًا للدفع. إذا انخصم المبلغ، راجع ألعابي أو تواصل مع الدعم قبل إعادة الدفع.';
        library.hidden = false;
        return;
      }
      await prepare();
    } catch { status.textContent = 'صفحة الدفع غير متاحة حاليًا.'; }
  }

  start();
})();
