import { checkoutLogin, startPayment, tabbyAvailable, tabbyCheckoutPath } from '/checkout/payment-start.js?v=tabby-preview';

const amount = new Intl.NumberFormat('ar-SA', { numberingSystem: 'latn', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const quantity = new Intl.NumberFormat('ar-SA');
const marks = '/baynana/checkout/payment-marks';
const currency = '<span class="zamn-review-riyal" role="img" aria-label="ريال سعودي"></span>';
let catalogRequest;
let review;
let styles;

export function formatTotal(halalas) {
  return amount.format(halalas / 100);
}

export function renderPriceBreakdown(summary, item) {
  summary.replaceChildren();
  if (!Number.isInteger(item.halalas)) return false;
  const { discount, halalas } = item;
  const hasDiscount = typeof discount?.label === 'string' && Number.isSafeInteger(discount.originalHalalas) && discount.originalHalalas > halalas;
  const rows = hasDiscount
    ? [
      { label: 'السعر قبل الخصم', value: discount.originalHalalas, kind: 'original' },
      { label: `خصم ${discount.label}`, value: discount.originalHalalas - halalas, kind: 'saving' }
    ]
    : [{ label: item.games ? 'سعر الباقة' : 'سعر اللعبة', value: halalas }];
  rows.push({ label: 'المبلغ الإجمالي', value: halalas, kind: 'total' });

  for (const { label, value, kind } of rows) {
    const row = document.createElement('div');
    const tag = kind === 'original' ? 'del' : kind === 'total' ? 'strong' : 'span';
    if (kind) row.className = `zamn-review-${kind}`;
    row.innerHTML = `<dt></dt><dd><${tag} class="zamn-review-price" dir="ltr">${currency}<bdi></bdi></${tag}></dd>`;
    row.querySelector('dt').textContent = label;
    row.querySelector('bdi').textContent = (kind === 'saving' ? '−' : '') + formatTotal(value);
    summary.append(row);
  }
  return hasDiscount;
}

export async function getItem(params) {
  const [slug] = params.getAll('product');
  if (!slug || params.getAll('product').length !== 1) return;
  catalogRequest ??= fetch('/api/zamn-stream', { signal: AbortSignal.timeout(6000) })
    .then(response => {
      if (!response.ok) throw new Error('Catalog unavailable');
      return response.json();
    })
    .then(({ catalog }) => catalog)
    .catch(error => { catalogRequest = null; throw error; });
  const catalog = await catalogRequest;
  if (Object.hasOwn(catalog, slug)) return catalog[slug];
}

function loadStyles() {
  styles ??= new Promise((resolve, reject) => {
    const sheet = document.createElement('link');
    sheet.rel = 'stylesheet';
    sheet.href = '/checkout/order-review.css?v=payment-choice';
    sheet.onload = resolve;
    sheet.onerror = () => { sheet.remove(); styles = null; reject(new Error('Review styles unavailable')); };
    document.head.append(sheet);
  });
  return styles;
}

export function paymentChoices() {
  return `<fieldset class="zamn-payment-choices" hidden>
    <legend>طريقة الدفع</legend>
    <div class="zamn-payment-options">
      <label class="zamn-payment-option">
        <input type="radio" name="payment-method" value="stream" checked>
        <span class="zamn-payment-copy">
          <strong>بطاقة أو محفظة</strong>
          <ul>
            <li><img src="${marks}/mada.svg" alt="مدى" width="62" height="36"></li>
            <li><img src="${marks}/apple-pay.svg" alt="Apple Pay" width="62" height="36"></li>
            <li><img src="${marks}/mastercard.svg" alt="Mastercard" width="62" height="36"></li>
            <li><img src="${marks}/visa.svg" alt="Visa" width="62" height="36"></li>
          </ul>
        </span>
      </label>
      <label class="zamn-payment-option zamn-payment-option-tabby" hidden>
        <input type="radio" name="payment-method" value="tabby">
        <span class="zamn-payment-copy">
          <strong>ادفع لاحقًا</strong>
          <span class="zamn-tabby-badge" dir="ltr">tabby</span>
        </span>
      </label>
    </div>
  </fieldset>`;
}

export function configurePaymentChoices(choices, item, tabby, onChange) {
  const stream = choices.querySelector('[value="stream"]');
  const later = choices.querySelector('[value="tabby"]');
  const update = () => onChange(later.checked ? 'tabby' : 'stream');
  stream.checked = true;
  later.disabled = !tabby;
  later.closest('label').hidden = !tabby;
  choices.hidden = item.provider !== 'stream' && !tabby;
  choices.onchange = update;
  update();
}

function createReview() {
  const dialog = document.createElement('dialog');
  dialog.className = 'zamn-order-review';
  dialog.dir = 'rtl';
  dialog.setAttribute('aria-labelledby', 'zamn-review-title');
  dialog.innerHTML = `
    <header class="zamn-review-header">
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M3 10h18M6 15h5" stroke-linecap="round"/></svg>
      <h2 id="zamn-review-title">مراجعة طلبك</h2>
      <button type="button" class="zamn-review-close" data-review-close aria-label="إغلاق مراجعة الطلب" autofocus>×</button>
    </header>
    <div class="zamn-review-body">
      <p class="zamn-review-status" role="status" data-review-status></p>
      <div class="zamn-review-details" data-review-details hidden>
        <div class="zamn-review-item">
          <div><p data-review-type></p><h3 data-review-name></h3></div>
          <span class="zamn-review-price" dir="ltr" data-review-item-price>${currency}<bdi data-review-total></bdi></span>
        </div>
        <div class="zamn-review-methods">
          <p><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M12 22s7-3 7-8V6l-7-3-7 3v8c0 5 7 8 7 8Z"/><path d="m9 12 2 2 4-4" stroke-linecap="round" stroke-linejoin="round"/></svg> دفع آمن ومشفّر</p>

        </div>
        <dl class="zamn-review-amounts" data-review-amount></dl>
        ${paymentChoices()}
      </div>
    </div>
    <footer class="zamn-review-actions">
      <button type="button" class="zamn-review-pay" data-review-pay hidden>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3"/></svg>
        <span data-pay-label>ادفع</span><span class="zamn-review-price" dir="ltr" data-review-amount>${currency}<bdi data-review-total></bdi></span>
      </button>
      <button type="button" class="zamn-review-cancel" data-review-close>إلغاء</button>
    </footer>`;
  dialog.querySelectorAll('[data-review-close]').forEach(button => button.addEventListener('click', () => dialog.close()));
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted && dialog.open) dialog.close();
  });
  document.body.append(dialog);
  return dialog;
}

export async function showOrderReview(url) {
  const itemRequest = getItem(url.searchParams).then(item => ({ item }), () => ({}));
  await loadStyles();
  review ??= createReview();
  if (review.open) return;
  const status = review.querySelector('[data-review-status]');
  const details = review.querySelector('[data-review-details]');
  const pay = review.querySelector('[data-review-pay]');
  const choices = review.querySelector('.zamn-payment-choices');
  const product = url.searchParams.get('product');
  const tabbyRequest = tabbyAvailable(product);
  const attempt = new AbortController();
  review.addEventListener('close', () => attempt.abort(), { once: true });
  status.hidden = details.hidden = pay.hidden = true;
  pay.disabled = false;
  const show = (item, tabby) => {
    if (!item) {
      status.textContent = 'تعذّر تحميل تفاصيل الطلب. أغلق النافذة وحاول مرة ثانية.';
      status.hidden = false;
      return;
    }
    const priced = Number.isInteger(item.halalas);
    review.querySelector('[data-review-type]').textContent = item.games
      ? item.games === 2 ? 'لعبتان' : `${quantity.format(item.games)} ألعاب`
      : priced ? 'لعبة من ألعاب زامن' : 'عرض ألعاب زامن';
    review.querySelector('[data-review-name]').textContent = item.name;
    review.querySelectorAll('[data-review-amount]').forEach(element => { element.hidden = !priced; });
    const discounted = renderPriceBreakdown(review.querySelector('.zamn-review-amounts'), item);
    review.querySelector('[data-review-item-price]').hidden = !priced || discounted;
    review.querySelectorAll('[data-review-total]').forEach(element => { element.textContent = priced ? formatTotal(item.halalas) : ''; });
    url.searchParams.set('pay', '1');
    let provider;
    configurePaymentChoices(choices, item, tabby, selected => {
      provider = selected;
      review.querySelector('[data-pay-label]').textContent = selected === 'tabby' ? 'تابع مع تابي' : priced ? 'ادفع' : 'انتقل للدفع';
      pay.querySelector('.zamn-review-price').hidden = selected === 'tabby' || !priced;
    });
    pay.onclick = async () => {
      if (provider === 'tabby') {
        location.assign(tabbyCheckoutPath(product));
        return;
      }
      pay.disabled = true;
      status.textContent = 'جارٍ تجهيز الدفع…';
      status.hidden = false;
      try {
        const target = await startPayment(url.searchParams.get('product'));
        if (!attempt.signal.aborted) location.assign(target);
      } catch (error) {
        if (attempt.signal.aborted) return;
        if (error.status === 401) {
          location.assign(checkoutLogin(url.pathname + url.search));
          return;
        }
        status.textContent = 'تعذّر فتح الدفع الآن. حاول مرة ثانية.';
        pay.disabled = false;
      }
    };
    details.hidden = pay.hidden = false;
  };
  status.textContent = 'جارٍ تحميل تفاصيل الطلب…';
  status.hidden = false;
  review.showModal();
  review.scrollTop = 0;
  const [{ item }, tabby] = await Promise.all([itemRequest, tabbyRequest]);
  if (attempt.signal.aborted) return;
  status.hidden = true;
  show(item, tabby);
}

