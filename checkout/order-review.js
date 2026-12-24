const amount = new Intl.NumberFormat('ar-SA', { numberingSystem: 'latn', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const marks = '/baynana/checkout/payment-marks';
const currency = '<span class="zamn-review-riyal" role="img" aria-label="ريال سعودي"></span>';
let catalogRequest;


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
function purchaseStatus(product){
  return fetch('/api/game-access',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action:'cart-status',product}),signal:AbortSignal.timeout(6000)})
    .then(res=>res.ok?res.json():null).catch(()=>null);
}
export function checkPurchases(choices,product,signal,request=purchaseStatus(product)){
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
      const bank=choices.querySelector('[value="bank"]')?.checked;
      note.append((bank?'ما نعرض بيانات التحويل حتى ما تدفع مرتين. ':'لا يمكنك شراء نفس اللعبة مرتين. ')+
        'موجود في «ألعابي»: '+namesFor(owned)+'. للإهداء اختر «إهداء» من صفحة اللعبة.');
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
  const ready=request.then(value=>{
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
    if (value && (check.provider !== 'bank' || value.loginRequired || value.pending || value.halalas === (item.coupon?item.discount.originalHalalas:item.halalas))) {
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
  choices.onchange = event => {
    if (!event || event.target.matches('[name=payment-method],[data-gift]')) update();
  };
  update();
}

export function showPending(mount,details,onAvailable){
  const product=new URLSearchParams(location.search).get('product');
  const name=({tabby:'تابي',tamara:'تمارا',stream:'البطاقة أو المحفظة',bank:'التحويل البنكي'})[details.method];
  const label=document.createElement('span');
  const button=document.createElement('button');
  const orders=document.createElement('a');
  orders.href='/baynana/account/?section=zamn&account=1#orders';
  orders.textContent='طلباتي';
  button.type='button';
  button.textContent='إعادة التحقق';
  button.style.cssText='font:inherit;color:inherit;background:transparent;border:0;text-decoration:underline;cursor:pointer;min-height:44px';
  label.textContent='نتحقق من الدفعة السابقة'+(name?' عبر '+name:'')+'… ';
  mount.replaceChildren(label,button,orders);
  const active=()=>label.isConnected&&mount.contains(label);
  async function verify(){
    if(!active()||button.disabled)return;
    button.disabled=true;
    try{
      const res=await fetch('/api/game-access',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:'offer-status',product}),signal:AbortSignal.timeout(6000)});
      if(!res.ok)throw Error();
      const {state}=await res.json();
      if(!active())return;
      if(state==='paid'){
        label.textContent='سبق استخدام العرض. راجع طلباتك قبل الدفع. ';
        button.remove();
      }else if(state==='available'){
        mount.textContent='تقدر الآن تختار طريقة الدفع وتكمل طلبك.';
        if(onAvailable)await onAvailable();
      }else label.textContent='ما تأكدت نتيجة الدفع بعد. إذا انخصم المبلغ، لا تدفع مرة ثانية. ';
    }catch{if(active())label.textContent='تعذّر التحقق. راجع طلباتك قبل إعادة الدفع. '}
    finally{button.disabled=false}
  }
  button.onclick=verify;
  setTimeout(verify,1600);
}
const bankDetails = new WeakMap();
export async function showBankTransfer(item,gift,mount) {
  let bank = bankDetails.get(item);
  if(bank?.loginRequired){
    const next=new URLSearchParams({product:bank.product});
    if(new URLSearchParams(location.search).get('cart')==='1')next.set('cart','1');
    if(gift)next.set('gift','1');
    const login=document.createElement('a');
    login.href='/baynana/account/?'+new URLSearchParams({section:'zamn',checkout:'/checkout/?'+next});
    login.textContent='تسجيل الدخول للمتابعة';
    login.style.cssText='display:block;text-align:center;background:#6029ac;color:white;border-radius:14px;padding:12px;margin-top:10px;font-weight:800';
    mount.replaceChildren('سجّل دخولك لعرض بيانات التحويل البنكي.',login);
    return;
  }
  if(bank?.pending||bank?.product?.startsWith('cart1-')||bank?.product==='new-games-offer'){
    const response=await fetch('/api/game-access',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action:'bank-info',product:bank.product,gift,selectBank:true}),signal:AbortSignal.timeout(9000)});
    const data=await response.json();
    if(data.error==='offer_pending'){showPending(mount,data,()=>showBankTransfer(item,gift,mount).catch(()=>{mount.textContent='أعد اختيار التحويل البنكي.'}));return}
    if(!response.ok||data.bank?.product!==bank.product||data.bank.halalas!==(item.coupon?item.discount.originalHalalas:item.halalas))throw Error();
    bank=data.bank;
  }
  const coupon=item.coupon?{code:item.coupon,net:item.halalas}:undefined;
  if(coupon&&bank){
    try{
      const res=await fetch('/api/game-access',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:'bank-info',product:bank.product,gift,coupon}),signal:AbortSignal.timeout(10000)});
      const next=(await res.json()).bank;
      if(!res.ok||!next?.hold||next.product!==bank.product||next.halalas!==coupon.net)throw Error();
      bank=next;
    }catch{
      mount.textContent=('تعذّر حجز الخصم للتحويل. لا تحوّل الآن، تأكد من الكوبون وحاول مجددًا.');
      return;
    }
  }
  if (!mount.isConnected) return;
  if (!bank) { mount.textContent='تعذّر تحميل بيانات الحساب.'; return; }
  if(bank.giftOnly && !gift){
    mount.textContent=('اللعبة موجودة في حسابك. للإهداء اختر «إهداء» من صفحة اللعبة.');
    return;
  }
  const dialog = document.createElement('section');
  const copyIcon = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><rect x="3" y="3" width="13" height="13" rx="2"/><path d="M19 10h1a1 1 0 0 1 1 1v8a2 2 0 0 1-2 2h-8a1 1 0 0 1-1-1v-1"/></svg>';
  dialog.className = 'zamn-bank-preview';
  dialog.dir = 'rtl';
  dialog.setAttribute('aria-label', 'تفاصيل التحويل البنكي');
  dialog.innerHTML = `<div class="zamn-bank-body">
      <div class="zamn-review-item"><strong>المبلغ المطلوب</strong><span class="zamn-review-price" dir="ltr">${currency}<bdi>${formatTotal(item.halalas)}</bdi></span></div>
      ${coupon&&Number.isFinite(bank.holdUntil)?'<p>الخصم محجوز حتى '+new Date(bank.holdUntil).toLocaleTimeString('ar-SA',{hour:'2-digit',minute:'2-digit'})+' بتوقيت جهازك. أرفق الإيصال قبل انتهاء الحجز.</p>':''}
      <dl class="zamn-bank-account">
        <div class="zamn-bank-fixed"><dt>حساب التحويل</dt><dd>مصرف الراجحي</dd></div>
        <div class="zamn-bank-beneficiary"><dt>اسم صاحب الحساب</dt><dd><bdi></bdi><button type="button" aria-label="نسخ اسم صاحب الحساب" data-copy>${copyIcon}</button></dd></div>
        <div><dt>رقم الحساب</dt><dd><bdi dir="ltr"></bdi><button type="button" aria-label="نسخ رقم الحساب" data-copy>${copyIcon}</button></dd></div>
        <div><dt>رقم الآيبان</dt><dd><bdi dir="ltr"></bdi><button type="button" aria-label="نسخ الآيبان" data-copy>${copyIcon}</button></dd></div>
      </dl>
      <form class="zamn-transfer-form">
        <div class="zamn-transfer-intro"><strong>إثبات التحويل</strong>
          <p>أدخل اسم المحوّل وأرفق الإيصال لمراجعة طلبك.</p>
        </div>
        <label><span>اسم صاحب الحساب المحوّل منه <span class="zamn-required" aria-hidden="true">*</span></span><input minlength="2" maxlength="90" name="sender" required placeholder="أدخل الاسم"></label>
        <fieldset class="zamn-receipt"><legend>أرفق صورة إيصال التحويل.</legend>
          <div><label>صورة أو PDF حتى ٣ م.ب<input name="receipt" type="file" accept="image/jpeg,image/png,image/webp,application/pdf"></label>
          <button type="button" data-camera>تصوير الإيصال</button></div>
          <output hidden></output>
          <span class="zamn-receipt-error" role="alert" hidden>أرفق صورة إيصال التحويل.</span>
        </fieldset>
        <button class="zamn-review-pay" type="submit">إرسال الإيصال للمراجعة</button>
      </form>
      <small role="status"></small>
    </div>`;
  dialog.querySelectorAll('.zamn-bank-account bdi').forEach((el,i)=>{
    el.textContent=[bank.name,bank.account,bank.iban][i];
  });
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
          if (status.textContent.startsWith('تم نسخ')) status.textContent = '';
          button.innerHTML = copyIcon;
          button.classList.remove('is-copied');
        }, 2000);
      } catch {
        status.textContent = 'حدّد الرقم وانسخه يدويًا.';
      }
    };
  }
  const form = dialog.querySelector('form');
  const { receipt } = form.elements;
  const attachment = form.querySelector('output');
  const receiptError = form.querySelector('.zamn-receipt-error');
  receipt.required = true;
  receipt.addEventListener('invalid', event => {
    event.preventDefault();
    receiptError.hidden = false;
    receipt.setAttribute('aria-invalid','true');
  });
  receipt.onchange = () => {
    receiptError.hidden=true;
    receipt.removeAttribute('aria-invalid');
    attachment.textContent=receipt.files[0]?.name || '';
    attachment.hidden=!receipt.files.length;
  };
  const cameraButton=form.querySelector('[data-camera]');
  cameraButton.onclick=async()=>{
    if(cameraButton.disabled)return;
    cameraButton.disabled=true;
    status.textContent='';
    const viewer=document.createElement('dialog');
    viewer.className='receipt-camera';
    viewer.setAttribute('aria-label','تصوير الإيصال');
    viewer.innerHTML='<video autoplay muted playsinline></video><p role="status">جارٍ تشغيل الكاميرا…</p><button type="button" disabled>التقاط الصورة</button> <button type="button">إلغاء</button>';
    const video=viewer.querySelector('video');
    const [snap,cancel]=viewer.querySelectorAll('button');
    const message=viewer.querySelector('p');
    let stream;
    function closeCamera(){
      stream?.getTracks().forEach(track=>track.stop());
      video.srcObject=null;
      if(viewer.open)viewer.close();
      viewer.remove();
      cameraButton.disabled=false;
      window.removeEventListener('pagehide',closeCamera);
    }
    cancel.onclick=closeCamera;
    viewer.oncancel=closeCamera;
    window.addEventListener('pagehide',closeCamera);
    document.body.append(viewer);
    try{
      viewer.showModal();
      stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920}},audio:false});
      if(!viewer.open)return closeCamera();
      video.srcObject=stream;
      await video.play();
      message.textContent='خلّ الإيصال كامل داخل الإطار';
      snap.disabled=false;
    }catch{
      if(viewer.open)status.textContent='تعذّر تشغيل الكاميرا. تأكد من إذن الكاميرا أو أرفق ملف الإيصال.';
      closeCamera();
      return;
    }
    snap.onclick=()=>{
      if(!video.videoWidth||!video.videoHeight)return;
      snap.disabled=true;
      const canvas=document.createElement('canvas');
      const scale=Math.min(1,1920/Math.max(video.videoWidth,video.videoHeight));
      canvas.width=video.videoWidth*scale;
      canvas.height=video.videoHeight*scale;
      canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);
      canvas.toBlob(blob=>{
        if(!viewer.open)return;
        try{
          if(!blob?.size||blob.size>3145728)throw Error();
          const transfer=new DataTransfer();
          transfer.items.add(new File([blob],'receipt.jpg',{type:'image/jpeg'}));
          receipt.files=transfer.files;
          receipt.dispatchEvent(new Event('change'));
          status.textContent='تم إرفاق الصورة. تقدر تعيد التصوير قبل الإرسال.';
        }catch{status.textContent='تعذّر إرفاق الصورة. حاول مرة ثانية أو اختر ملفًا.'}
        closeCamera();
      },'image/jpeg',0.88);
    };
  };
  const submit = form.querySelector('[type=submit]');
  form.onsubmit = async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const sender = form.elements.sender.value.trim();
    const file = receipt.files[0];
    if (sender.length < 2) { status.textContent='أدخل اسم صاحب الحساب المحوّل منه.'; return; }
    if (!file || file.size > 3145728) { status.textContent='أرفق إيصالًا لا يتجاوز ٣ ميجابايت.'; return; }
    if (!file.size || !['image/jpeg','image/png','image/webp','application/pdf'].includes(file.type)) {
      status.textContent='اختر صورة JPG أو PNG أو WebP أو ملف PDF صالحًا.'; return;
    }
    const locked = [...document.querySelectorAll('#payment-methods input:not(:disabled),#bank-inline input:not(:disabled),#bank-inline [data-camera]:not(:disabled),#coupon button:not(:disabled),#coupon-applied button:not(:disabled)')];
    locked.forEach(control => control.disabled=true);
    submit.disabled = true;
    form.dispatchEvent(new Event('zamn:bank-submitting',{bubbles:true}));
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
    } finally {
      if (!form.hidden) {
        locked.forEach(control => control.disabled=false);
        submit.disabled=false;
      }
    }
  };
  mount.replaceChildren(dialog);
}

// Keep older storefront scripts pointing at the same checkout page.
export function showOrderReview(url) {
  if(url.origin===location.origin && url.pathname==='/checkout/')location.assign(url.href);
}

export { purchaseStatus };
