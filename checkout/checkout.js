import { showBankPreview, getItem, formatTotal, renderPriceBreakdown, paymentChoices, configurePaymentChoices, paymentRedirectNotice } from '/checkout/order-review.js?v=tamara-2';
import { checkoutLogin, checkoutRequest, clearPaymentAttempt, openStreamCheckout, purchaseDestination, purchaseSuccessDestination, startPayment, startTabbyPayment, clearTabbyAttempt, paymentAvailability, startTamara, clearTamaraAttempt, tabbyCheckoutPath } from '/checkout/payment-start.js?v=tamara-2';

(() => {
  const params = new URLSearchParams(location.search);
  const product = params.get('product');
  const invoiceId = params.get('invoice_id');
  const provider = ['tabby','tamara'].includes(params.get('provider')) ? params.get('provider') : 'stream';
  const usingTabby = provider === 'tabby';
  const returning = params.has('return');
  const status = document.getElementById('status');
  const retry = document.getElementById('retry');
  const library = document.getElementById('library');
  const continuePayment = document.getElementById('continue-payment');
  const orderId = params.get('order');
  const paymentMethods = document.getElementById('payment-methods');
  status.insertAdjacentHTML('beforebegin', paymentRedirectNotice());
  const redirect = status.previousElementSibling;
  let busy = false;

  function setRedirecting(pending) {
    redirect.hidden = !pending;
    const choices = paymentMethods.firstElementChild;
    if (choices) choices.disabled = pending;
    if (pending) continuePayment.setAttribute('aria-disabled', 'true');
    else continuePayment.removeAttribute('aria-disabled');
  }

  window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    busy = false;
    setRedirecting(false);
  });

  function finishPurchase(result) {
    if (provider === 'tamara') clearTamaraAttempt(product);
    else if (usingTabby) clearTabbyAttempt(product);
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

  async function prepare(fromReview = false, selectedProvider = provider) {
    const viaTabby = selectedProvider === 'tabby';
    if (busy) return;
    const phone = paymentMethods.querySelector('input[type=tel]');
    if (!returning && selectedProvider === 'tamara' && !phone.disabled && !phone.reportValidity()) return;
    busy = true;
    retry.hidden = true;
    let navigating = false;
    status.textContent = returning ? 'جارٍ التحقق من الدفع…' : '';
    if (!returning) setRedirecting(true);
    try {
      if (!returning) {
        const target = await (selectedProvider === 'tamara' ? startTamara(product, phone.value) : viaTabby ? startTabbyPayment(product) : startPayment(product));
        navigating = true;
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
      if (provider !== 'stream' && result.state === 'failed') {
        if (usingTabby) clearTabbyAttempt(product);
        else clearTamaraAttempt(product);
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
        navigating = true;
        if (fromReview) location.assign(checkoutLogin(next));
        else location.replace(checkoutLogin(next));
        return;
      }
      if (error.code === 'phone_required') {
        phone.parentElement.dataset.required = '1';
        phone.parentElement.hidden = phone.disabled = false;
        status.textContent = 'أدخل رقم الجوال للمتابعة مع تمارا.';
        return;
      }
      if (viaTabby && ['incomplete_account', 'tabby_unavailable_for_order'].includes(error.code)) {
        clearTabbyAttempt(product);
        status.textContent = error.code === 'incomplete_account'
          ? 'تأكد من وجود اسم وبريد مؤكّد في حسابك.'
          : 'تابي غير متاح لهذا الطلب. تقدر تختار وسيلة دفع ثانية.';
        if (!fromReview) {
          continuePayment.href = '/checkout/?' + new URLSearchParams({ product });
          continuePayment.textContent = 'العودة لمراجعة الطلب';
          continuePayment.hidden = false;
        }
        return;
      }
      status.textContent = returning ? 'تعذّر التحقق من الدفع الآن. أعد التحقق قبل محاولة الدفع مرة ثانية.' : 'تعذّر تجهيز الدفع حاليًا.';
      retry.textContent = returning ? 'إعادة التحقق' : 'إعادة المحاولة';
      retry.hidden = fromReview;
    } finally {
      if (!navigating) {
        setRedirecting(false);
        busy = false;
      }
    }
  }

  retry.addEventListener('click', () => prepare(!returning && params.get('pay') !== '1'));
  async function start() {
    try {
      if (returning && (provider === 'stream' ? invoiceId : orderId)) return prepare();
      const resume = params.get('resume');
      if (!returning && product && resume) {
        location.replace(openStreamCheckout(product, resume));
        return;
      }
      const payNow = !returning && product && params.getAll('product').length === 1 && params.get('pay') === '1';
      if (payNow && provider !== 'tamara') return prepare();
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
      if (!returning) {
        const payment = new URL(location.href);
        payment.searchParams.set('pay', '1');
        const container = paymentMethods;
        container.innerHTML = paymentChoices();
        const tabby = await paymentAvailability(product);
        let selectedProvider;
        configurePaymentChoices(container.firstElementChild, item, tabby, selected => {
          selectedProvider = selected;
          continuePayment.href = selected === 'tabby' ? tabbyCheckoutPath(product) : payment.pathname + payment.search;
          if (selected === 'tamara') continuePayment.href = '/checkout/?product=' + encodeURIComponent(product);
          if (selected === 'bank') continuePayment.href = '#bank-transfer';
          continuePayment.textContent = selected === 'tamara' ? 'تابع مع تمارا' : selected === 'bank' ? 'عرض تفاصيل التحويل' : selected === 'tabby' ? 'تابع مع تابي' :
            Number.isInteger(item.halalas) ? `ادفع ${formatTotal(item.halalas)} ريال` : 'انتقل للدفع';
        });
        continuePayment.addEventListener('click', event => {
          if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          if (selectedProvider === 'bank') return showBankPreview(item);
          prepare(true, selectedProvider);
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
