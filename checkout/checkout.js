import { showPending, purchaseStatus, checkPurchases, showBankTransfer, getItem, formatTotal, renderPriceBreakdown, paymentChoices, configurePaymentChoices, paymentRedirectNotice } from '/checkout/order-review.js?v=pay-60';
import { checkoutLogin, checkoutRequest, clearPaymentAttempt, openStreamCheckout, purchaseDestination, purchaseSuccessDestination, startPayment, startTabbyPayment, clearTabbyAttempt, paymentAvailability, startTamara, clearTamaraAttempt, tabbyCheckoutPath } from '/checkout/payment-start.js?v=embed-2';

import { paymentPanel, warmStream } from './stream-embed.js?v=11';

(() => {
  const params = new URLSearchParams(location.search);
  const product = params.get('product');
  const invoiceId = params.get('invoice_id');
  const provider = ['tabby','tamara'].includes(params.get('provider')) ? params.get('provider') : 'stream';
  const usingTabby = provider === 'tabby';
  const returning = params.has('return');
  const status = document.getElementById('status');
  const library = document.getElementById('library');
  const continuePayment = document.getElementById('continue-payment');
  const orderId = params.get('order');
  const paymentMethods = document.getElementById('payment-methods');
  status.insertAdjacentHTML('beforebegin', paymentRedirectNotice());
  const redirect = status.previousElementSibling;
  let embedded;
  let busy = false;
  let rejectCoupon;
  const wait=document.getElementById('pay-wait');
  const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  function onReconnect(active,run){
    window.addEventListener('online',()=>{if(active())run()},{once:true});
  }
  // Reveal the controls and enable interaction in the same task.
  function finishWait(){
    wait.hidden=true;
    document.querySelector('.basket').inert=false;
  }

  function setRedirecting(pending) {
    redirect.hidden = !pending;
    document.getElementById('extras').inert=pending;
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
    const attempt=result.gift?'gift:'+result.product:result.product;
    if (provider === 'tamara') clearTamaraAttempt(attempt);
    else if (usingTabby) clearTabbyAttempt(attempt);
    else clearPaymentAttempt(attempt);
    const destination = purchaseSuccessDestination(result);
    if (provider !== 'stream' && !result.gift) {
      status.textContent = 'تم تأكيد الطلب. جارٍ فتح ألعابي…';
      location.replace('/baynana/account/?section=zamn');
      return;
    }
    const game = !result.gift && purchaseDestination(result.product) !== '/baynana/account/?section=zamn';
    status.textContent = result.gift?'تم الدفع. جارٍ عرض كود الهدية في طلباتي…':game ? 'تم الدفع. جارٍ الرجوع إلى صفحة اللعبة…' : 'تم الدفع. جارٍ فتح مشترياتك…';
    library.href = destination;
    library.textContent = game ? 'العودة إلى صفحة اللعبة' : 'عرض المشتريات';
    library.hidden = false;
    // Stream and its bank verification pages add their own browser history entries.
    location.replace(destination);
  }

  async function prepare(fromReview = false, selectedProvider = provider) {
    const gift=document.querySelector('[data-gift]')?.checked ?? (params.get('gift')==='1');
    const viaTabby = selectedProvider === 'tabby';
    if (busy) return;
    const phone = paymentMethods.querySelector('input[type=tel]');
    if (!returning && selectedProvider === 'tamara' && !phone.disabled && !phone.reportValidity()) return;
    busy = true;
    let navigating = false;
    status.textContent = returning ? 'جارٍ التحقق من الدفع…' : '';
    const inline=embedded && selectedProvider==='stream' && !returning;
    if(inline){
      paymentMethods.firstElementChild.disabled=true;
      document.getElementById('extras').inert=true;
      continuePayment.hidden=true;
      status.textContent='جارٍ تجهيز الدفع الآمن…';
    }else if (!returning) {
      if(viaTabby || selectedProvider==='tamara')embedded?.beforeInstallment();
      setRedirecting(true);
    }
    try {
      if (!returning) {
        const target = await (selectedProvider === 'tamara' ? startTamara(product, phone.value,gift) : viaTabby ? startTabbyPayment(product,gift) : startPayment(product,gift,inline));
        if(inline && target.paymentLink){
          await embedded.mount(target.paymentLink,target.fallback,target.validForMs);
          return;
        }
        navigating = true;
        if (fromReview) location.assign(target);
        else location.replace(target);
        return;
      }
      const installment = provider !== 'stream';
      const cancelReturn = installment && params.get('return') === 'cancel';
      const confirmPayment = () => checkoutRequest({
        action: 'confirm', orderId, invoiceId, ...(cancelReturn ? {cancelReturn:true} : {})
      }, provider);
      let result = await confirmPayment();
      for (const delay of [1000, 2500, 5000]) {
        if (result.state !== 'pending') break;
        await pause(delay);
        result = await confirmPayment();
      }
      if (result.state === 'paid') return finishPurchase(result);
      if (installment && product && (result.state === 'failed' || (cancelReturn && result.state === 'unpaid'))) {
        // Preserve a reusable session. Only replace a terminal attempt.
        if (result.state === 'failed') {
          const clear = usingTabby ? clearTabbyAttempt : clearTamaraAttempt;
          clear(gift ? 'gift:'+product : product);
        }
        const next = new URLSearchParams({ product });
        if (gift) next.set('gift','1');
        if (params.get('cart') === '1' || product.startsWith('cart1-')) next.set('cart','1');
        location.replace('/checkout/?' + next);
        return;
      }
      status.textContent='لم يتأكد الدفع بعد. راجع طلباتك قبل الدفع مرة ثانية.';
      library.hidden=false;
    } catch (error) {
      if(inline)continuePayment.hidden=false;
      if (error.status === 401) {
        const next = returning ? location.pathname + location.search : params.get('cart')==='1'||product?.startsWith('cart1-')
          ? '/checkout/?'+new URLSearchParams({product,cart:'1',...(gift?{gift:'1'}:{})})
          : fromReview ? continuePayment.getAttribute('href') : location.pathname + location.search;
        navigating = true;
        if (fromReview) location.assign(checkoutLogin(next));
        else location.replace(checkoutLogin(next));
        return;
      }
      if(error.code==='coupon_unavailable'){
        if(!returning && rejectCoupon && window.zamnCheckoutCoupon){rejectCoupon();return}
        status.textContent='الكوبون غير متاح أو محجوز لطلب آخر. إذا دفعت لا تكرّر الدفع، وراجع طلباتك.';return}
      if(error.code==='offer_pending'){
        showPending(status,error);
        return;
      }
      if(error.code==='price_changed'){
        location.replace('/checkout/?'+new URLSearchParams({product,...(gift?{gift:1}:{})}));
        return;
      }
      if(error.code==='already_owned'){
        status.textContent='عندك لعبة مفعّلة ضمن الطلب. تقدر ترسلها كهدية أو تعدّل السلة.';
        if(!fromReview){
          continuePayment.href='/checkout/?'+new URLSearchParams({product});
          continuePayment.textContent='مراجعة الطلب';
          continuePayment.hidden=false;
        }
        return;
      }
      if (error.code === 'phone_required') {
        phone.parentElement.dataset.required = '1';
        phone.parentElement.hidden = phone.disabled = false;
        status.textContent = 'أدخل رقم الجوال للمتابعة مع تمارا.';
        return;
      }
      if (viaTabby && ['incomplete_account', 'tabby_unavailable_for_order'].includes(error.code)) {
        clearTabbyAttempt(gift?'gift:'+product:product);
        status.textContent = error.code === 'incomplete_account'
          ? 'تأكد من وجود اسم وبريد مؤكّد في حسابك.'
          : 'تابي غير متاح لهذا الطلب. تقدر تختار وسيلة دفع ثانية.';
        if (!fromReview) {
          continuePayment.href = '/checkout/?' + new URLSearchParams({ product,...(params.get('gift')==='1'?{gift:1}:{}) });
          continuePayment.textContent = 'العودة لمراجعة الطلب';
          continuePayment.hidden = false;
        }
        return;
      }
      status.textContent=returning?'تعذّر التحقق من الدفع الآن. راجع طلباتك قبل الدفع مرة ثانية.':'تعذّر تجهيز الدفع حاليًا.';
      if(returning)library.hidden=false;
    } finally {
      if(inline)finishWait();
      if (!navigating) {
        setRedirecting(false);
        busy = false;
      }
    }
  }

  async function start() {
    try {
      if (returning && (provider === 'stream' ? invoiceId : orderId)) return prepare();
      const resume = params.get('resume');
      if (!returning && product && resume) {
        location.replace(openStreamCheckout(product, resume));
        return;
      }
      // Start independent read-only checks together, only for a single product.
      const reviewing = !returning && product && params.getAll('product').length===1;
      if (reviewing && provider==='stream') warmStream();
      const early = reviewing && window.zamnReviewStart?.product === product ? window.zamnReviewStart : null;
      delete window.zamnReviewStart;
      const purchases = early?.purchases ?? (reviewing ? purchaseStatus(product) : undefined);
      const methods = early?.methods ?? (reviewing ? paymentAvailability(product) : null);
      let item = early ? await early.item : await getItem(params).catch(()=>null);
      if(!item && reviewing && navigator.onLine){
        await pause(550);
        item=await getItem(params).catch(()=>null);
      }
      const checks = (await methods) ?? (reviewing ? paymentAvailability(product) : null);
      if (!item) {
        if(reviewing){
          status.textContent='تعذّر تحميل تفاصيل الطلب.';
          onReconnect(()=>!busy && !paymentMethods.firstElementChild,()=>start());
        }else status.textContent = 'اختر لعبة أو باقة من ألعاب زامن.';
        return;
      }
      if(!returning && item.slug && item.slug!==product){
        params.set('product',item.slug);
        params.delete('pay');
        location.replace('/checkout/?'+params);
        return;
      }

      document.getElementById('product-name').textContent = item.name;
      if(params.get('cart')==='1'||product.startsWith('cart1-')){
        const back=document.querySelector('.back');
        back.href='/cart';
        back.textContent='تعديل السلة';
      }
      const contents=item.selection||item.contents||[product];
      if(contents.length){
          const list=document.createElement('ul');
          list.className='checkout-games';
          for(const [index,slug] of contents.entries()){
            const row=document.createElement('li');
            const game=window.ZAMN_GAMES?.find(g=>g.slug===slug);
            if(game?.squareImage||game?.image){
              const cover=new Image(44,44);
              cover.alt='';
              cover.src=game.squareImage||game.image;
              row.append(cover);
            }
            const title=document.createElement('span');
            title.textContent=game?.name||(contents.length===1?item.name:slug);
            row.append(title);
            const free=item.free?.includes(slug);
            const value=document.createElement(free?'strong':'bdi');
            if(free) value.textContent='مجانًا';
            else if(Number.isInteger(item.prices?.[index])) value.textContent=formatTotal(item.prices[index])+' ر.س';
            else if(contents.length===1)value.textContent=formatTotal(item.halalas)+' ر.س';
            if(value.textContent)row.append(value);
            list.append(row);
          }
          const heading=document.getElementById('product-name');
          heading.textContent=contents.length===1?'تفاصيل اللعبة':item.selection?
            'تفاصيل الألعاب ('+contents.length+')':item.name+' ('+contents.length+')';
          heading.after(list);
          const toggle=document.getElementById('order-details-toggle');
          if(product.startsWith('bundle-') && contents.length>1){
            const summary=toggle.closest('.summary');
            summary.classList.add('bundle-summary');
            heading.textContent=item.name;
            toggle.before(heading);
            toggle.firstChild.textContent='عرض التفاصيل';
            toggle.setAttribute('aria-expanded','false');
          }
          toggle.hidden=false;
          toggle.onclick=()=>{
            const open=toggle.getAttribute('aria-expanded')!=='true';
            toggle.setAttribute('aria-expanded',String(open));
            if(toggle.closest('.bundle-summary'))toggle.firstChild.textContent=open?'إخفاء التفاصيل':'عرض التفاصيل';
          };
      }
      const price = document.getElementById('price');
      const breakdown = document.getElementById('price-breakdown');
      const discounted = renderPriceBreakdown(breakdown, item);
      breakdown.hidden = !discounted;
      price.parentElement.hidden = !Number.isInteger(item.halalas) || discounted;
      if (!price.parentElement.hidden) price.textContent = formatTotal(item.halalas);
      document.querySelector('.summary').hidden = false;
      if (!returning) {
        if(Number.isInteger(item.halalas)){
          const offer=product==='new-games-offer'||item.free?.length>0;
          const coupon=document.getElementById('coupon');
          const input=coupon.querySelector('input');
          const message=coupon.querySelector('small');
          coupon.hidden=false;
          if(offer){
            coupon.querySelector('form').hidden=true;
            coupon.querySelector('label').textContent='عرض ٣ بسعر ثنتين مفعّل';
            message.textContent='ما تقدر تجمع العرض مع كوبون خصم.';
          }
          const submit=coupon.querySelector('button'),base=item.halalas,previous=item.discount;
          const applied=document.getElementById('coupon-applied');
          applied.querySelector('button').onclick=()=>{
            if(busy)return;
            reset(base,null);
            input.value='';
            input.focus();
          };
          const reset=(net,code)=>{
            status.textContent='';
            item.halalas=net;
            item.discount=code?{originalHalalas:base,label:'الكوبون'}:previous;
            item.coupon=code;
            item.beforeCoupon=code?previous:null;
            window.zamnCheckoutCoupon=code?{code,net,product}:null;
            for(const key of [product,'gift:'+product]){
              clearPaymentAttempt(key);clearTabbyAttempt(key);clearTamaraAttempt(key);
            }
            breakdown.hidden=!renderPriceBreakdown(breakdown,item);
            price.parentElement.hidden=!breakdown.hidden;
            if(breakdown.hidden)price.textContent=formatTotal(net);
            coupon.hidden=!!code;
            applied.hidden=!code;
            applied.querySelector('bdi').textContent=code||'';
            applied.querySelector('strong').textContent=code?'وفّرت '+formatTotal(base-net)+' ر.س بالكوبون':'';
            message.textContent='';
            paymentMethods.querySelector('fieldset')?.onchange?.();
          };
          rejectCoupon=()=>{
            const code=item.coupon;
            reset(base,null);
            input.value=code;
            message.textContent='تعذّر حجز الكوبون. رجعنا السعر قبل الكوبون. راجع الإجمالي قبل الدفع، وإذا دفعت راجع طلباتك ولا تكرر الدفع.';
            input.focus();
          };
          coupon.querySelector('form').onsubmit=async event=>{
            event.preventDefault();
            if(busy)return;
            if(offer||item.coupon)return;
            submit.disabled=input.disabled=true;
            const lockedPanels=document.querySelectorAll('#stream-panel,#bank-inline,#payment-methods,#add-code,.zamn-gift');
            lockedPanels.forEach(panel=>panel.inert=true);
            try{
              const r=await fetch('/api/game-access',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'coupon-preview',product,code:input.value}),signal:AbortSignal.timeout(6000)});
              const data=await r.json();
              if(r.status===401){
                location.assign(checkoutLogin('/checkout/?'+new URLSearchParams({product,...(giftBox.checked?{gift:1}:{})})));
                return;
              }
              if(r.ok&&data.code&&Number.isInteger(data.net)&&data.net>0&&data.net<base){
                reset(data.net,data.code);
              }else message.textContent=data.error==='coupon_conflict'?'ما تقدر تجمع الكوبون مع عرض ٣ بسعر ثنتين.':data.minimum?'الحد الأدنى للطلب '+formatTotal(data.minimum)+' ر.س':'الكود غير متاح لهذا الطلب.';
            }catch{message.textContent='تعذّر التحقق، حاول مرة ثانية.'}
            finally{submit.disabled=input.disabled=false;lockedPanels.forEach(panel=>panel.inert=false)}
          };
          if(!offer&&location.hash==='#coupon-code')input.focus();
          input.oninput=()=>{message.textContent=''};
        }
        const payment = new URL(location.href);
        payment.searchParams.delete('gift');
        payment.searchParams.set('pay', '1');
        const container = paymentMethods;
        container.innerHTML = paymentChoices();
        const giftBox=container.querySelector('[data-gift]');
        giftBox.checked=params.get('gift')==='1';
        const allowed=checkPurchases(container.firstElementChild,product,undefined,purchases);
        let selectedProvider, bankKey;
        configurePaymentChoices(container.firstElementChild, item, checks, selected => {
          embedded?.change(selected);
          if(selectedProvider && selectedProvider!==selected && status.querySelector('button'))status.replaceChildren();
          const enteringBank=selected==='bank' && selectedProvider!=='bank';
          selectedProvider = selected;
          const panel=document.getElementById('bank-inline');
          const giftLabel=giftBox.closest('.zamn-gift');
          const note=container.querySelector('.purchase-note');
          if(selected==='bank'){
            if(!embedded)container.querySelector('.zamn-payment-options').before(giftLabel);
            container.firstElementChild.append(note);
            if(enteringBank)document.querySelector('.bundle-summary #order-details-toggle[aria-expanded="true"]')?.click();
          }else{
            if(!embedded)container.firstElementChild.append(giftLabel);
            container.firstElementChild.after(note);
          }
          const key=JSON.stringify([product,item.halalas,item.coupon,giftBox.checked]);
          const previous=panel.firstElementChild;
          if(bankKey!==key || (previous && !previous.querySelector('.zamn-transfer-form')) ||
              (item.coupon && !(Number(previous?.dataset.holdUntil)>Date.now()))){
            panel.replaceChildren();
          }
          bankKey=key;
          panel.hidden=selected!=='bank';
          continuePayment.hidden=!panel.hidden;
          if(selected==='bank'){
            if(panel.firstElementChild)return;
            const mount=document.createElement('div');
            panel.append(mount);
            async function loadBank(attempt=0){
              if(!mount.isConnected)return;
              mount.textContent='جارٍ تجهيز بيانات التحويل…';
              try{
                const ok=await allowed();
                if(!mount.isConnected)return;
                if(!ok){panel.replaceChildren();panel.hidden=true;return}
                await showBankTransfer(item,giftBox.checked,mount);
              }catch{
                if(!mount.isConnected)return;
                if(!attempt && navigator.onLine){
                  await pause(600);
                  return loadBank(1);
                }
                mount.textContent='تعذّر تحميل بيانات التحويل.';
                onReconnect(()=>mount.isConnected,()=>loadBank(1));
              }
            }
            loadBank();
            return;
          }
          continuePayment.href = selected === 'tabby' ? tabbyCheckoutPath(product) : payment.pathname + payment.search;
          if (selected === 'tamara') continuePayment.href = '/checkout/?product=' + encodeURIComponent(product);
          if(giftBox.checked) continuePayment.href='/checkout/?product='+encodeURIComponent(product)+'&gift=1';
          if(embedded && selected==='stream'){
            continuePayment.textContent='فتح الدفع بالبطاقة أو المحفظة';
            if(embedded.restore())continuePayment.hidden=true;
            return;
          }
          continuePayment.textContent = selected === 'tamara' ? 'ادفع مع تمارا' : selected === 'tabby' ? 'ادفع مع تابي' :
            Number.isInteger(item.halalas) ? `ادفع ${formatTotal(item.halalas)} ريال` : 'انتقل للدفع';
        });
        if(item.provider==='stream'){
          embedded=paymentPanel({item,formatTotal,cta:continuePayment,methods:container,status});
          if(contents.length===1)document.getElementById('order-details-toggle').setAttribute('aria-expanded','true');
        }
        async function proceed(){
          const method=selectedProvider;
          if(!await allowed() || busy || document.querySelector('#coupon button')?.disabled)return;
          if(method!==selectedProvider || method==='bank')return;
          return prepare(true,method);
        }
        continuePayment.addEventListener('click', event => {
          if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          proceed();
        });
        status.textContent = '';
        if(embedded){
          // Revalidate retired links through the same account-bound order ID.
          const loadCard=()=>{
            if(selectedProvider==='stream' && !embedded.restore())return proceed();
          };
          container.firstElementChild.addEventListener('change',event=>{
            if(event.target.matches('[name=payment-method][value=stream]'))loadCard();
          });
          continuePayment.textContent='فتح الدفع بالبطاقة أو المحفظة';
          if(provider==='stream'){
            const data=await purchases;
            if(data && !busy && location.hash!=='#coupon-code' && !document.querySelector('#coupon input:focus'))await loadCard();
          }
        }
        return;
      }
      if (returning && !invoiceId) {
        if (params.get('return') === 'failure' && params.get('status') === 'failed') {
          // Preserve the existing link until the server confirms a terminal state.
          status.textContent = 'تعذّرت عملية الدفع.';
          continuePayment.href = '/checkout/?' + new URLSearchParams({ product,...(params.get('gift')==='1'?{gift:1}:{}) });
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

  start().finally(finishWait);
})();

// Keep the layout stable when the keyboard only reduces the visual viewport.
(() => {
  const view = window.visualViewport;
  if (!view) return;
  const viewport = document.querySelector('meta[name=viewport]');
  const original = viewport.content;
  let timer, keyboardOpen=false, manualZoom=view.scale>1.01;
  // Ignore intentional pinch zoom, including gestures started before focus.
  document.addEventListener('touchstart', e=>{
    if(e.touches.length>1)manualZoom=true;
  },{passive:true});
  function adjust() {
    const field = document.activeElement;
    const hosted = field?.matches('#stream-frame iframe');
    const editing = field?.matches('#coupon-code, #bank-inline input[name=sender], .zamn-tamara-phone input');
    // Normalize for browser auto-zoom so a magnified page isn't mistaken for a keyboard.
    const covered = innerHeight - view.height * view.scale;
    if (covered >= 100 && (editing || hosted)) keyboardOpen=true;
    if (covered < 100 && keyboardOpen) {
      keyboardOpen=false;
      if (!manualZoom && view.scale>1.01) {
        viewport.content=original+', maximum-scale=1';
        requestAnimationFrame(()=>requestAnimationFrame(()=>{viewport.content=original}));
      }
    }
    if (!keyboardOpen && (!editing && !hosted || view.scale<=1.01)) manualZoom=view.scale>1.01;
    if ((!editing && !hosted) || covered < 100 || view.scale !== 1) {
      document.body.style.removeProperty('--keyboard-inset');
      return;
    }
    document.body.style.setProperty('--keyboard-inset', Math.ceil(covered) + 'px');
    // The payment provider manages focus inside its own frame.
    if (hosted) return;
    const input = field.getBoundingClientRect();
    const form = (field.form || field).getBoundingClientRect();
    const top = view.offsetTop + 12;
    const bottom = view.offsetTop + view.height - 12;
    const end = form.bottom - input.top <= bottom - top ? form.bottom : input.bottom;
    const delta = input.top < top ? input.top - top : Math.max(0, end - bottom);
    if (Math.abs(delta) >= 1) window.scrollBy({top:delta,behavior:'instant'});
  }
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(adjust, 90);
  }
  view.addEventListener('resize', schedule);
  document.addEventListener('focusin', schedule);
  document.addEventListener('focusout', schedule);
  window.addEventListener('pageshow', schedule);
})();
