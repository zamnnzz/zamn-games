import { getItem, formatTotal } from '/checkout/order-review.js?v=7';
import {
  checkoutLogin, checkoutRequest, clearPaymentAttempt, navigateToCheckout, purchaseDestination,
  resumeCheckoutReturn, returnFromCheckout, startPayment
} from '/checkout/payment-start.js?v=2';

(() => {
  const params = new URLSearchParams(location.search);
  const product = params.get('product');
  const invoiceId = params.get('invoice_id');
  const returning = params.has('return');
  const status = document.getElementById('status');
  const retry = document.getElementById('retry');
  const library = document.getElementById('library');
  const continuePayment = document.getElementById('continue-payment');
  const orderId = params.get('order');
  let busy = false;

  function finishPurchase(confirmedProduct) {
    clearPaymentAttempt(confirmedProduct);
    const destination = purchaseDestination(confirmedProduct);
    const game = destination !== '/baynana/account/?section=zamn';
    status.textContent = game ? 'تم الدفع. جارٍ الرجوع إلى صفحة اللعبة…' : 'تم الدفع. جارٍ فتح مشترياتك…';
    library.href = destination;
    library.textContent = game ? 'العودة إلى صفحة اللعبة' : 'عرض المشتريات';
    library.hidden = false;
    returnFromCheckout(orderId, confirmedProduct);
  }

  async function prepare(fromReview = false) {
    if (busy) return;
    busy = true;
    retry.hidden = true;
    status.textContent = returning ? 'جارٍ التحقق من الدفع…' : 'جارٍ فتح صفحة ستريم…';
    try {
      if (!returning) {
        const target = await startPayment(product);
        navigateToCheckout(target, product, !fromReview);
        return;
      }
      const confirmPayment = () => checkoutRequest({ action: 'confirm', orderId, invoiceId });
      let result = await confirmPayment();
      for (const delay of [1000, 2500, 5000]) {
        if (result.state !== 'pending') break;
        await new Promise(resolve => setTimeout(resolve, delay));
        result = await confirmPayment();
      }
      if (result.state === 'paid') return finishPurchase(result.product);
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
      status.textContent = returning ? 'تعذّر التحقق من الدفع الآن. أعد التحقق قبل محاولة الدفع مرة ثانية.' : 'تعذّر تجهيز الدفع حاليًا.';
      retry.textContent = returning ? 'إعادة التحقق' : 'إعادة المحاولة';
      retry.hidden = false;
    } finally {
      busy = false;
    }
  }

  retry.addEventListener('click', () => prepare(!returning && params.get('pay') !== '1'));
  async function start() {
    try {
      if (!returning && product && params.getAll('product').length === 1 && params.get('pay') === '1') return prepare();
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
        continuePayment.addEventListener('click', event => {
          if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          prepare(true);
        });
        continuePayment.textContent = Number.isInteger(item.halalas) ? `ادفع ${formatTotal(item.halalas)} ريال` : 'انتقل للدفع';
        continuePayment.hidden = false;
        status.textContent = item.provider === 'stream' ? 'بيفتح الدفع في ستريم.' : 'راجع الطلب قبل متابعة الدفع.';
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

  window.addEventListener('pageshow', event => {
    if (event.persisted) resumeCheckoutReturn();
  });
  if (!resumeCheckoutReturn()) start();
})();
