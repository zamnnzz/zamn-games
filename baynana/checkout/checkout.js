(() => {
  const plans = new Map([
    ['round', { name: 'باقة الجولة', quantity: 'لعبة واحدة', price: 10 }],
    ['lammah', { name: 'باقة اللمّة', quantity: 'لعبتان', price: 18 }],
    ['championship', { name: 'باقة البطولة', quantity: '٥ لعبات', price: 39 }],
    ['legend', { name: 'باقة الأسطورة', quantity: '١٠ لعبات', price: 69 }],
  ]);
  const formatAmount = new Intl.NumberFormat('ar-SA', {
    numberingSystem: 'latn',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const formatPrice = new Intl.NumberFormat('ar-SA', { numberingSystem: 'latn' });

  function getPlan(searchParams) {
    const ids = searchParams.getAll('plan');
    return ids.length === 1 ? plans.get(ids[0]) : undefined;
  }

  const paymentPage = document.getElementById('checkout-details');
  if (paymentPage) {
    const plan = getPlan(new URLSearchParams(location.search));
    if (!plan) {
      document.getElementById('checkout-unavailable').hidden = false;
      return;
    }

    document.title = `الدفع · ${plan.name} | بيننا تحدّي`;
    document.getElementById('checkout-plan-name').textContent = plan.name;
    document.getElementById('checkout-plan-quantity').textContent = plan.quantity;
    document.getElementById('checkout-total').textContent = formatAmount.format(plan.price);
    paymentPage.hidden = false;
    return;
  }

  function createReview() {
    const dialog = document.createElement('dialog');
    const currency = '<span class="baynana-price-currency" role="img" aria-label="ريال سعودي"></span>';
    // Artwork from https://www.moyasar.com/en/products/accept-payments/.
    const marks = '/baynana/checkout/payment-marks';
    dialog.className = 'baynana-order-review';
    dialog.setAttribute('aria-labelledby', 'baynana-order-title');
    dialog.setAttribute('closedby', 'any');
    dialog.innerHTML = `
      <form method="dialog">
        <header class="order-review-header">
          <span class="order-review-card-icon" aria-hidden="true"></span>
          <h2 id="baynana-order-title">مراجعة طلبك</h2>
          <button type="submit" class="order-review-close" aria-label="إغلاق مراجعة الطلب" autofocus>×</button>
        </header>

        <div class="order-review-body">
          <section class="order-review-plan" aria-labelledby="baynana-order-plan">
            <div class="order-review-plan-label">
              <p id="baynana-order-plan"></p>
              <h3 id="baynana-order-quantity"></h3>
            </div>
            <p class="order-review-plan-price baynana-checkout-price" dir="ltr">${currency}<bdi data-order-price></bdi></p>
          </section>

          <section class="order-review-methods" aria-labelledby="baynana-order-methods">
            <h3 id="baynana-order-methods"><span class="order-review-shield" aria-hidden="true"></span> دفع آمن ومشفّر</h3>
            <ul>
              <li><img src="${marks}/mada.svg" alt="مدى" width="113" height="113"></li>
              <li lang="en"><img src="${marks}/apple-pay.svg" alt="Apple Pay" width="113" height="113"></li>
              <li lang="en"><img src="${marks}/mastercard.svg" alt="Mastercard" width="113" height="113"></li>
              <li lang="en"><img src="${marks}/visa.svg" alt="Visa" width="113" height="113"></li>
            </ul>
          </section>

          <dl class="order-review-amounts">
            <div>
              <dt>سعر الباقة</dt>
              <dd><span class="baynana-checkout-price" dir="ltr">${currency}<bdi data-order-price></bdi></span></dd>
            </div>
            <div class="order-review-total">
              <dt>المبلغ الإجمالي</dt>
              <dd><strong class="baynana-checkout-price" dir="ltr">${currency}<bdi data-order-amount></bdi></strong></dd>
            </div>
          </dl>
        </div>

        <footer class="order-review-actions">
          <button type="button" class="order-review-pay" disabled>
            <span class="order-review-lock" aria-hidden="true"></span>
            ادفع <span class="baynana-checkout-price" dir="ltr">${currency}<bdi data-order-amount></bdi></span>
            <span class="order-review-pay-status">قريبًا</span>
          </button>
          <button type="submit" class="order-review-cancel">إلغاء</button>
        </footer>
      </form>`;
    document.body.append(dialog);
    return dialog;
  }

  if (!document.createElement('dialog').showModal) return;

  let review;
  document.addEventListener('click', event => {
    const link = event.target.closest('a[data-baynana-plan]');
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    const plan = getPlan(new URL(link.href).searchParams);
    if (!plan) return;

    event.preventDefault();
    review ??= createReview();
    review.querySelector('#baynana-order-plan').textContent = plan.name;
    review.querySelector('#baynana-order-quantity').textContent = plan.quantity;
    const amount = formatAmount.format(plan.price);
    const price = formatPrice.format(plan.price);
    review.querySelectorAll('[data-order-price]').forEach(value => { value.textContent = price; });
    review.querySelectorAll('[data-order-amount]').forEach(value => { value.textContent = amount; });
    review.showModal();
    review.scrollTop = 0;
  });
})();
