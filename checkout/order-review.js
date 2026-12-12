import { checkoutLogin, startPayment, startTabbyPayment, paymentAvailability, startTamara, tabbyCheckoutPath } from '/checkout/payment-start.js?v=pay-15';

const amount = new Intl.NumberFormat('ar-SA', { numberingSystem: 'latn', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const quantity = new Intl.NumberFormat('ar-SA');
const marks = '/baynana/checkout/payment-marks';
const currency = '<span class="zamn-review-riyal" role="img" aria-label="ريال سعودي"></span>';
let catalogRequest;
let review;
let styles;

export function paymentRedirectNotice() {
  return `<div class="zamn-payment-redirect" role="status" aria-live="polite" hidden>
    <img src="/images/zamn-mark.webp" alt="ألعاب زامن" width="36" height="36">
    <span>جارٍ تحويلك إلى صفحة الدفع…</span>
  </div>`;
}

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
      { label: discount.originalLabel || 'السعر قبل الخصم', value: discount.originalHalalas, kind: 'original' },
      { label: item.selection ? "وفّرت مع العرض" : `خصم ${discount.label}`, value: discount.originalHalalas - halalas, kind: 'saving' }
    ]
    : [{ label: item.selection?'سعر السلة':item.games ? 'سعر الباقة' : 'سعر اللعبة', value: halalas }];
  if(item.coupon && hasDiscount){
    const before=item.beforeCoupon?.originalHalalas;
    rows[1].label='خصم الكوبون';
    if(Number.isSafeInteger(before)&&before>discount.originalHalalas){
      rows[0].value=before;
      rows.splice(1,0,{label:item.selection?'خصم العرض':'خصم المنتج',value:before-discount.originalHalalas,kind:'saving'});
    }
  }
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
  if(slug.startsWith('cart1-') || slug==='new-games-offer'){
    const res=await fetch('/api/zamn-stream?basket='+encodeURIComponent(slug),{signal:AbortSignal.timeout(6000)});
    if(!res.ok) return;
    const item=await res.json();
    if(slug!=='new-games-offer'||!item.firstPurchase)return item;
    return {...item,slug,name:'عرض الألعاب الجديدة'};
  }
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
    sheet.href = '/checkout/order-review.css?v=pay-14';
    sheet.onload = resolve;
    sheet.onerror = () => { sheet.remove(); styles = null; reject(new Error('Review styles unavailable')); };
    document.head.append(sheet);
  });
  return styles;
}

export function paymentChoices() {
  return `<fieldset class="zamn-payment-choices" hidden>
    <legend>اختر طريقة الدفع</legend>
    <div class="zamn-payment-options">
      <label class="zamn-payment-option">
        <input type="radio" name="payment-method" value="stream" checked>
        <span class="zamn-payment-copy">
          <strong>بطاقة أو محفظة</strong>
          <span class="zamn-payment-brands">
            <span class="pay-mark"><img src="${marks}/mada.svg" alt="مدى" width="62" height="36"></span>
            <span class="pay-mark"><img src="${marks}/visa.svg" alt="Visa" width="62" height="36"></span>
            <span class="pay-mark"><img src="${marks}/mastercard.svg" alt="Mastercard" width="62" height="36"></span>
            <span class="pay-mark"><img src="${marks}/apple-pay.svg" alt="Apple Pay" width="62" height="36"></span>
            <span class="pay-mark"><img class="zamn-payment-samsung" src="${marks}/samsung-pay.png" alt="Samsung Pay" width="67" height="30"></span>
          </span>
        </span>
      </label>
      <label class="zamn-payment-option zamn-payment-option-tabby" hidden>
        <input type="radio" name="payment-method" value="tabby">
        <span class="zamn-payment-copy">
          <span class="zamn-tabby-badge" dir="ltr" aria-hidden="true">tabby</span><span class="pay-caption">ادفع مع تابي</span>
        </span>
      </label>
      <label class="zamn-payment-option zamn-tamara" hidden>
        <input type="radio" name="payment-method" value="tamara"><span class="zamn-payment-copy"><strong aria-hidden="true">تمارا</strong><span class="pay-caption">ادفع مع تمارا</span></span>
      </label>
      <label class="zamn-tamara-phone" hidden>رقم الجوال لتمارا
        <input type="tel" required dir="ltr" autocomplete="tel" placeholder="05XXXXXXXX" pattern="(0|[+]?966)?5[0-9]{8}">
      </label>
      <label hidden class="zamn-payment-option zamn-bank-option">
        <input type="radio" name="payment-method" value="bank">
        <svg aria-hidden="true" viewBox="0 0 24 24" width="21" height="21" fill="currentColor"><path d="M12 2 2 7v2h20V7L12 2Zm0 3a1 1 0 1 1 0 2 1 1 0 0 1 0-2ZM4 11h3v8H4zm6.5 0h3v8h-3zm6.5 0h3v8h-3zM2 20h20v2H2z"/></svg>
        <span>تحويل بنكي</span>
      </label>
    </div>
    <div role="status" data-method-status hidden></div>
    <label class="zamn-gift">
      <input type="checkbox" data-gift>
      <span><strong>إرسال كهدية</strong><small>بتحصل على كود ترسله لمن تحب، وتنضاف الألعاب لحسابه أول ما يستخدمه.</small></span>
      <svg width="26" height="26" viewBox="0 0 24 24" fill="#ffda78" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M4 10h16v11H4zM2 6.5h20v4H2zM12 6.5V21M12 6.5c-1-7-10-5-6 0zm0 0c1-7 10-5 6 0z"/></svg>
    </label>
  </fieldset>`;
}

const namesFor=ids=>ids.map(slug=>window.ZAMN_GAMES?.find(game=>game.slug===slug)?.name||slug).join('، ');
export function checkPurchases(choices,product,signal){
  const gift=choices.querySelector('[data-gift]');
  const note=document.createElement('div');
  note.className='purchase-note';
  note.setAttribute('role','status');
  choices.parentElement.querySelector('.purchase-note')?.remove();
  choices.after(note);
  let data;
  function render(){
    const owned=gift.checked?[]:data?.owned||[];
    const pending=(gift.checked?data?.pendingGifts:data?.pending)||[];
    note.replaceChildren();
    if(owned.length){
      note.append('عندك في ألعابي: '+namesFor(owned)+'. اختر «إرسال كهدية» أو عدّل طلبك.');
    }
    if(pending.length){
      const link=document.createElement('a');
      link.href='/baynana/account/?section=zamn&account=1#orders';
      link.textContent='راجع طلباتي';
      note.append(' عندك حوالة '+(gift.checked?'هدية ':'')+'قيد المراجعة لـ '+namesFor(pending)+'. لا تدفع مرة ثانية. ',link);
    }
    note.hidden=!owned.length&&!pending.length;
    return !owned.length;
  }
  note.hidden=true;
  gift.onchange=render;
  gift.disabled=false;
  const ready=fetch('/api/game-access',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action:'cart-status',product}),signal:AbortSignal.timeout(6000)})
    .then(res=>res.ok?res.json():null).catch(()=>null).then(value=>{
      if(!signal?.aborted){data=value;gift.disabled=!!(gift.checked && value?.owned?.length);render()}
    });
  return async ()=>{
    await ready;
    if(signal?.aborted)return false;
    if(!render()){note.scrollIntoView({block:'nearest'});return false}
    return true;
  };
}

export function configurePaymentChoices(choices, item, checks, onChange) {
  const stream = choices.querySelector('[value="stream"]');
  const notice = choices.querySelector('[data-method-status]');
  const names = {tabby:'تابي', tamara:'تمارا', bank:'التحويل البنكي'};
  const pending = new Set(checks);
  const failed = new Set();
  function renderNotice() {
    notice.replaceChildren();
    notice.hidden = !pending.size && !failed.size;
    if (pending.size) {
      notice.textContent = 'جارٍ تحميل ' + Array.from(pending, c => names[c.provider]).join(' و') + '…';
    } else if (failed.size) {
      notice.textContent = 'تعذّر تحميل ' + Array.from(failed, c => names[c.provider]).join(' و') + ' ';
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.textContent = 'إعادة المحاولة';
      retry.onclick = () => {
        for (const check of failed) {
          pending.add(check);
          apply(check, check.retry());
        }
        failed.clear();
        renderNotice();
      };
      notice.append(retry);
    }
  }
  async function apply(check, result) {
    const value = await result;
    if (check.signal?.aborted) return;
    pending.delete(check);
    if (value === undefined) failed.add(check);
    if (value && (check.provider !== 'bank' || value.halalas === (item.coupon?item.discount.originalHalalas:item.halalas))) {
      if (check.provider === 'bank') bankDetails.set(item, value);
      const input = choices.querySelector('[value="' + check.provider + '"]');
      input.disabled = false;
      input.closest('label').hidden = false;
      choices.hidden = false;
    }
    renderNotice();
  }
  for (const check of checks) {
    const input = choices.querySelector('[value="' + check.provider + '"]');
    input.disabled = input.closest('label').hidden = true;
    apply(check, check.result);
  }
  renderNotice();
  const phone = choices.querySelector('.zamn-tamara-phone');
  phone.hidden = true;
  delete phone.dataset.required;
  phone.querySelector('input').value = '';
  const update = () => {
    const selected = choices.querySelector('input[name=payment-method]:checked').value;
    phone.hidden = selected !== 'tamara' || !phone.dataset.required;
    phone.querySelector('input').disabled = phone.hidden;
    onChange(selected);
  };
  stream.checked = true;
  choices.hidden = item.provider !== 'stream';
  choices.onchange = update;
  update();
}

const bankDetails = new WeakMap();
export async function showBankTransfer(item,gift=false) {
  let bank = bankDetails.get(item);
  const coupon=item.coupon?{code:item.coupon,net:item.halalas}:undefined;
  if(coupon&&bank){
    try{
      const res=await fetch('/api/game-access',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:'bank-info',product:bank.product,gift,coupon}),signal:AbortSignal.timeout(10000)});
      const next=(await res.json()).bank;
      if(!res.ok||!next?.hold||next.product!==bank.product||next.halalas!==coupon.net)throw Error();
      bank=next;
    }catch{
      window.alert('تعذّر حجز الخصم للتحويل. لا تحوّل الآن، تأكد من الكوبون وحاول مجددًا.');
      return;
    }
  }
  if (!bank) return;
  if(bank.giftOnly && !gift){
    window.alert('اللعبة موجودة في حسابك. اختر «إرسال كهدية» للمتابعة.');
    return;
  }
  const dialog = document.createElement('dialog');
  const copyIcon = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><rect x="3" y="3" width="13" height="13" rx="2"/><path d="M19 10h1a1 1 0 0 1 1 1v8a2 2 0 0 1-2 2h-8a1 1 0 0 1-1-1v-1"/></svg>';
  dialog.className = 'zamn-order-review zamn-bank-preview';
  dialog.dir = 'rtl';
  dialog.setAttribute('aria-label', 'تفاصيل التحويل البنكي');
  dialog.innerHTML = `<header class="zamn-review-header"><div class="zamn-review-heading"><h2>التحويل البنكي</h2><p data-name></p></div><button class="zamn-review-close" aria-label="إغلاق">×</button></header>
    <div class="zamn-bank-body">
      <div class="zamn-review-item"><strong>المبلغ المطلوب</strong><span class="zamn-review-price" dir="ltr">${currency}<bdi>${formatTotal(item.halalas)}</bdi></span></div>
      ${coupon&&Number.isFinite(bank.holdUntil)?'<p>الخصم محجوز حتى '+new Date(bank.holdUntil).toLocaleTimeString('ar-SA',{hour:'2-digit',minute:'2-digit'})+' بتوقيت جهازك. أرفق الإيصال قبل انتهاء الحجز.</p>':''}
      <dl class="zamn-bank-account">
        <div class="zamn-bank-fixed"><dt>اختر الحساب البنكي</dt><dd>مصرف الراجحي - ${bank.name}</dd></div>
        <div class="zamn-bank-beneficiary"><dt>اسم صاحب الحساب</dt><dd><bdi>${bank.name}</bdi><button type="button" aria-label="نسخ اسم صاحب الحساب" data-copy>${copyIcon}</button></dd></div>
        <div><dt>رقم الحساب</dt><dd><bdi dir="ltr">${bank.account}</bdi><button type="button" aria-label="نسخ رقم الحساب" data-copy>${copyIcon}</button></dd></div>
        <div><dt>رقم الآيبان</dt><dd><bdi dir="ltr">${bank.iban}</bdi><button type="button" aria-label="نسخ الآيبان" data-copy>${copyIcon}</button></dd></div>
      </dl>
      <form class="zamn-transfer-form">
        <div class="zamn-transfer-intro"><strong>بيانات التحويل البنكي</strong>
          <p>أرفق إيصال التحويل البنكي، وأدخل اسم صاحب الحساب لإتمام مراجعة طلبك.</p>
        </div>
        <label><span>اسم صاحب الحساب المحوّل منه <span class="zamn-required" aria-hidden="true">*</span></span><input minlength="2" maxlength="90" name="sender" required placeholder="أدخل الاسم"></label>
        <fieldset class="zamn-receipt"><legend>أرفق صورة إيصال التحويل.</legend>
          <div><label>صورة أو PDF حتى ٣ م.ب<input name="receipt" type="file" accept="image/jpeg,image/png,image/webp,application/pdf"></label>
          <label>تصوير الإيصال<input name="camera" type="file" accept="image/*" capture="environment"></label></div>
          <output hidden></output>
          <span class="zamn-receipt-error" role="alert" hidden>أرفق صورة إيصال التحويل.</span>
        </fieldset>
        <button class="zamn-review-pay" type="submit">تأكيد الدفع</button>
      </form>
      <small role="status"></small>
    </div>`;
  dialog.querySelector('[data-name]').textContent = (gift?'هدية · ':'')+item.name;
  dialog.querySelector('.zamn-review-close').onclick = () => dialog.close();
  const status = dialog.querySelector('[role="status"]');
  for (const button of dialog.querySelectorAll('[data-copy]')) {
    let resetFeedback;
    button.onclick = async () => {
      try {
        await navigator.clipboard.writeText(button.previousElementSibling.textContent);
        clearTimeout(resetFeedback);
        button.textContent = 'تم النسخ';
        button.classList.add('is-copied');
        status.textContent = button.getAttribute('aria-label').replace('نسخ', 'تم نسخ');
        resetFeedback = setTimeout(() => {
          if (status.textContent.startsWith('تم نسخ')) status.textContent = instruction;
          button.innerHTML = copyIcon;
          button.classList.remove('is-copied');
        }, 2000);
      } catch {
        status.textContent = 'حدّد الرقم وانسخه يدويًا.';
      }
    };
  }
  const form = dialog.querySelector('form');
  const { receipt, camera } = form.elements;
  const attachment = form.querySelector('output');
  const receiptError = form.querySelector('.zamn-receipt-error');
  receipt.required = true;
  receipt.addEventListener('invalid', event => {
    event.preventDefault();
    receiptError.hidden = false;
    receipt.setAttribute('aria-invalid','true');
  });
  for (const picker of [receipt, camera]) {
    picker.onchange = () => {
      const other = picker === receipt ? camera : receipt;
      if (picker.files.length) other.value = '';
      const file = picker.files[0] || other.files[0];
      receipt.required = !file;
      receiptError.hidden = true;
      receipt.removeAttribute('aria-invalid');
      attachment.textContent = file?.name || '';
      attachment.hidden = !file;
    };
  }
  const instruction = status.textContent;
  const submit = form.querySelector('[type=submit]');
  form.onsubmit = async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const sender = form.elements.sender.value.trim();
    const file = receipt.files[0] || camera.files[0];
    if (sender.length < 2) { status.textContent='أدخل اسم صاحب الحساب المحوّل منه.'; return; }
    if (!file || file.size > 3145728) { status.textContent='أرفق إيصالًا لا يتجاوز ٣ ميجابايت.'; return; }
    submit.disabled = true;
    status.textContent='جارٍ إرسال الإيصال…';
    try {
      const data = await new Promise((resolve,reject)=>{
        const reader = new FileReader();
        reader.onload=()=>resolve(reader.result.split(',')[1]);
        reader.onerror=reject;
        reader.readAsDataURL(file);
      });
      const res=await fetch('/api/game-access',{
        method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(30000),
        body:JSON.stringify({action:'bank-submit',gift,coupon,hold:bank.hold,product:bank.product,token:bank.token,sender,data})
      });
      const result=await res.json();
      if (!res.ok || !result.ok) {
        status.textContent=({
          coupon_unavailable:'تعذّر تأكيد الخصم. لا تكرّر التحويل، تواصل مع الدعم وأرفق الإيصال.',
          offer_pending:'يوجد طلب سابق للخصم. لا تكرّر التحويل، تواصل مع الدعم لمراجعة إيصالك.',
          duplicate:'سبق تقديم هذا الإيصال. تواصل مع الدعم لمراجعة الطلب.',
          refresh:'تغيّرت بيانات الطلب. حدّث الصفحة قبل إعادة إرسال الإيصال.',
          slow_down:'انتظر دقيقة قبل إرسال طلب آخر.',
          invalid_receipt:'تحقق من الاسم وأرفق ملف JPG أو PNG أو WebP أو PDF.',
          login_required:'سجّل الدخول مجددًا لإرسال الإيصال.'
        })[result.error] || 'تعذّر تأكيد الاستلام. لا تكرر التحويل، تواصل مع الدعم.';
        return;
      }
      form.hidden=true;
      dialog.querySelector('.zamn-bank-account').hidden=true;
      status.textContent=(gift?'تلقى كود الهدية في «طلباتي» بعد اعتماد الحوالة.':result.status==='approved'?'تم تفعيل الطلب.':'استلمنا إيصالك. سيتم تفعيل الطلب في حسابك بعد التحقق من وصول المبلغ.')+' رقم الطلب '+result.ref;
      const track = document.createElement('a');
      track.href = '/orders/';
      track.textContent = 'متابعة الطلب';
      status.append(document.createElement('br'),track);
    } catch {
      status.textContent='تعذّر تأكيد الاستلام. أعد إرسال نفس الإيصال دون تكرار التحويل.';
    } finally { submit.disabled=false; }
  };
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
}

function createReview() {
  const dialog = document.createElement('dialog');
  dialog.className = 'zamn-order-review';
  dialog.dir = 'rtl';
  dialog.setAttribute('aria-labelledby', 'zamn-review-title');
  dialog.innerHTML = `
    <header class="zamn-review-header">
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M3 10h18M6 15h5" stroke-linecap="round"/></svg>
      <div class="zamn-review-heading"><p>ألعاب زامن</p><h2 id="zamn-review-title">مراجعة طلبك</h2></div>
      <button type="button" class="zamn-review-close" data-review-close aria-label="إغلاق مراجعة الطلب" autofocus>×</button>
    </header>
    <div class="zamn-review-body">
      <p class="zamn-review-status" role="status" data-review-status></p>
      ${paymentRedirectNotice()}
      <div class="zamn-review-details" data-review-details hidden>
        <div class="zamn-review-item">
          <div><p data-review-type></p><h3 data-review-name></h3></div>
          <span class="zamn-review-price" dir="ltr" data-review-item-price>${currency}<bdi data-review-total></bdi></span>
        </div>
        <dl class="zamn-review-amounts" data-review-amount></dl>
        <button type="button" data-review-coupon style="align-self:start;background:none;border:0;color:#612ca9;font:inherit;font-weight:700;text-decoration:underline;cursor:pointer;padding:6px">عندك كود خصم؟</button>
        ${paymentChoices()}
      </div>
    </div>
    <footer class="zamn-review-actions">
      <button type="button" class="zamn-review-pay" data-review-pay hidden>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3"/></svg>
        <span data-pay-label>ادفع</span><span class="zamn-review-price" dir="ltr" data-review-amount>${currency}<bdi data-review-total></bdi></span>
      </button>
      <p class="zamn-review-secure" data-review-secure hidden>صفحة دفع آمنة ومشفّرة</p>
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
  const redirect = review.querySelector('.zamn-payment-redirect');
  const details = review.querySelector('[data-review-details]');
  const pay = review.querySelector('[data-review-pay]');
  const choices = review.querySelector('.zamn-payment-choices');
  const product = url.searchParams.get('product');
  const attempt = new AbortController();
  const checks = paymentAvailability(product, attempt.signal);
  review.addEventListener('close', () => attempt.abort(), { once: true });
  const secure = review.querySelector('[data-review-secure]');
  status.hidden = redirect.hidden = details.hidden = pay.hidden = secure.hidden = true;
  choices.disabled = false;
  pay.disabled = false;
  const show = item => {
    if (!item) {
      status.textContent = 'تعذّر تحميل تفاصيل الطلب. أغلق النافذة وحاول مرة ثانية.';
      status.hidden = false;
      return;
    }
    if(item.slug && item.slug!==product){
      location.replace('/checkout/?'+new URLSearchParams({product:item.slug,...(url.searchParams.get('gift')==='1'?{gift:1}:{})}));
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
    const couponButton=review.querySelector('[data-review-coupon]');
    couponButton.hidden=!priced||product==='new-games-offer'||!!item.free?.length;
    couponButton.onclick=()=>{
      const query=new URLSearchParams({product});
      if(choices.querySelector('[data-gift]').checked)query.set('gift','1');
      location.assign('/checkout/?'+query+'#coupon-code');
    };
    url.searchParams.set('pay', '1');
    choices.querySelector('[data-gift]').checked=url.searchParams.get('gift')==='1';
    const allowed=checkPurchases(choices,product,attempt.signal);
    let provider;
    configurePaymentChoices(choices, item, checks, selected => {
      provider = selected;
      review.querySelector('[data-pay-label]').textContent = selected === 'tamara' ? 'ادفع مع تمارا' : selected === 'bank' ? 'عرض تفاصيل التحويل' : selected === 'tabby' ? 'ادفع مع تابي' : priced ? 'ادفع' : 'انتقل للدفع';
      pay.querySelector('.zamn-review-price').hidden = selected !== 'stream' || !priced;
    });
    pay.onclick = async () => {
      if(!await allowed() || pay.disabled)return;
      const gift=choices.querySelector('[data-gift]').checked;
      if (provider === 'bank') return showBankTransfer(item,gift);
      const phone = choices.querySelector('input[type=tel]');
      if (provider === 'tamara' && !phone.disabled && !phone.reportValidity()) return;
      const viaTabby = provider === 'tabby';
      const payLabel = review.querySelector('[data-pay-label]');
      const payPrice = pay.querySelector('.zamn-review-price');
      const label = payLabel.textContent;
      pay.disabled = choices.disabled = true;
      status.hidden = payPrice.hidden = true;
      redirect.hidden = false;
      payLabel.textContent = 'جارٍ التحويل…';
      try {
        const target = await (provider === 'tamara' ? startTamara(product, phone.value,gift) : viaTabby ? startTabbyPayment(product,gift) : startPayment(product,gift));
        if (!attempt.signal.aborted) location.assign(target);
      } catch (error) {
        if (attempt.signal.aborted) return;
        if (error.status === 401) {
          const next = gift ? '/checkout/?product='+encodeURIComponent(product)+'&gift=1' : provider === 'tamara' ? '/checkout/?product=' + encodeURIComponent(product) : viaTabby ? tabbyCheckoutPath(product) : url.pathname + url.search;
          location.assign(checkoutLogin(next));
          return;
        }
        redirect.hidden = true;
        if (error.code === 'phone_required') {
          phone.parentElement.dataset.required = '1';
          phone.parentElement.hidden = phone.disabled = false;
        }
        status.textContent = error.code === 'offer_pending' ? 'خصم أول شراء مرتبط بطلب آخر. راجع طلباتك أو أكمل محاولة الدفع السابقة.' : error.code === 'price_changed' ? 'تغيّرت أهلية خصم أول شراء. افتح الطلب من جديد لمراجعة السعر.' : error.code === 'already_owned' ? 'اللعبة مفعّلة عندك. تقدر ترسلها كهدية.' : error.code === 'phone_required' ? 'أدخل رقم الجوال للمتابعة مع تمارا.' : error.code === 'tabby_unavailable_for_order'
          ? 'تابي غير متاح لهذا الطلب. تقدر تختار وسيلة دفع ثانية.'
          : 'تعذّر فتح الدفع الآن. حاول مرة ثانية.';
        status.hidden = false;
        pay.disabled = choices.disabled = false;
        payLabel.textContent = label;
        payPrice.hidden = provider !== 'stream' || !priced;
      }
    };
    details.hidden = pay.hidden = secure.hidden = false;
  };
  status.textContent = 'جارٍ تحميل تفاصيل الطلب…';
  status.hidden = false;
  review.showModal();
  review.scrollTop = 0;
  const { item } = await itemRequest;
  if (attempt.signal.aborted) return;
  status.hidden = true;
  show(item);
}

