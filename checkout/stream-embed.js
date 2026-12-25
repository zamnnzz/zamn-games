// Card fields and wallet authorization stay inside Stream's payment iframe.
let sdk;
function loadSDK(){
  if(window.Stream?.Checkout)return Promise.resolve(window.Stream);
  return sdk ??= new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    const timer=setTimeout(fail,12000);
    function fail(){
      clearTimeout(timer);
      script.remove();
      sdk=null;
      reject(new Error('Stream SDK unavailable'));
    }
    script.src='https://stream-embed.streampay.sa/sdk/embed.min.js';
    script.onload=()=>{
      if(!window.Stream?.Checkout)return fail();
      clearTimeout(timer);
      resolve(window.Stream);
    };
    script.onerror=fail;
    document.head.append(script);
  });
}

export function warmStream(){ loadSDK().catch(()=>{}); }

export function paymentPanel({item,formatTotal,cta,methods,status}){
  const root=document.querySelector('.basket');
  const title=root.querySelector('h1');
  const edit=document.getElementById('edit-order');
  const mount=document.getElementById('stream-frame');
  const panel=document.getElementById('stream-panel');
  const fallback=document.getElementById('stream-fallback');
  const gift=methods.querySelector('[data-gift]');

  const cover=root.querySelector('.checkout-games img');
  if(cover)document.getElementById('pay-order').prepend(cover.cloneNode());
  const summary=root.querySelector('.summary');
  const extras=document.getElementById('extras');
  const add=document.getElementById('add-code');
  const coupon=document.getElementById('coupon');
  const applied=document.getElementById('coupon-applied');
  const offer=coupon.querySelector('form').hidden;
  const input=coupon.querySelector('input');
  const giftLabel=gift.closest('.zamn-gift');
  root.dataset.step='pay';
  title.textContent='إتمام الدفع';
  extras.hidden=false;
  giftLabel.hidden=true;
  extras.append(coupon,applied);

  methods.querySelector('.zamn-payment-brands').remove();
  methods.querySelector('.zamn-payment-copy strong').textContent='بطاقة أو محفظة';
  methods.querySelector('legend').textContent='طرق الدفع';
  summary.id='order-summary';
  edit.setAttribute('aria-controls',summary.id);
  function details(show){
    summary.hidden=!show;
    edit.setAttribute('aria-expanded',String(show));
    edit.textContent=show?'إخفاء التفاصيل ↑':'تفاصيل الطلب ↓';
  }
  details(false);
  document.getElementById('order-details-toggle').setAttribute('aria-expanded','true');
  edit.onclick=()=>details(summary.hidden);
  function showCode(show){
    coupon.hidden=!show;
    add.setAttribute('aria-expanded',String(show));
    add.textContent=show?'إغلاق الكود':'عندك كود خصم؟';
    if(show)input.focus();
  }
  add.hidden=offer;
  if(!offer)showCode(location.hash==='#coupon-code');
  add.onclick=()=>showCode(coupon.hidden);

  const actions=cta.parentElement;
  const home=actions.parentElement;
  const plan=document.createElement('section');
  plan.className='parts';
  plan.hidden=true;
  plan.setAttribute('aria-live','polite');
  panel.append(plan);
  function schedule(method){
    const tabby=method==='tabby';
    const brand=tabby?'تابي':'تمارا';
    const count=tabby?4:3;
    const base=Math.floor(item.halalas/count);
    const dates=['اليوم','بعد شهر','بعد شهرين','بعد ٣ أشهر'];
    const amounts=dates.slice(0,count).map((label,i)=>{
      const share=base+(i<item.halalas%count?1:0);
      return `<li><i style="--slice:${100*(i+1)/count}%"></i><small>${label}</small><bdi>${formatTotal(share)}</bdi></li>`;
    }).join('');
    panel.dataset.plan=method;
    panel.hidden=plan.hidden=false;
    plan.innerHTML=`<div class="parts-top"><strong>${tabby?'tabby':'تمارا'}</strong><span>✓ متوافق مع الشريعة</span></div>
      <h2>قسّمها على ${tabby?'٤':'٣'} دفعات</h2>
      <p>مثال لتقسيم <bdi>${formatTotal(item.halalas)}</bdi> ريال قبل أي رسوم</p>
      <ol>${amounts}</ol>
      <p class="parts-note">تعتمد الموافقة وعدد الدفعات والرسوم على ${brand}. راجع الخطة قبل تأكيد الدفع.</p>`;
    plan.append(actions);
  }
  let instance;
  let stopWaiting;

  let timedOut=false,savedKey,validUntil=0,ready=false;
  const key=()=>JSON.stringify([item.halalas,item.coupon,gift.checked]);
  function reusable(){
    return (ready || stopWaiting) && instance?.getIframe()?.isConnected && key()===savedKey && Date.now()<validUntil;
  }
  function discardFrame(){
    stopWaiting?.();
    timedOut=false;
    ready=false;
    instance?.destroy();
    instance=null;
    mount.replaceChildren();
    fallback.hidden=true;
  }
  function clear(keep=false){
    if(actions.parentElement!==home)home.append(actions);
    plan.hidden=true;
    delete panel.dataset.plan;
    if(!keep || !reusable())discardFrame();
    panel.hidden=true;
    fallback.hidden=true;
  }
  function sync(keep=false){
    clear(keep);
    document.getElementById('pay-name').textContent=item.name+(gift.checked?' · هدية':'');
    document.getElementById('pay-total').textContent=formatTotal(item.halalas);
    add.hidden=offer||!!item.coupon;
    if(!offer&&!item.coupon)showCode(!coupon.hidden);
  }
  sync();
  document.getElementById('bank-inline').addEventListener('zamn:bank-submitting',()=>clear());
  return {
    beforeInstallment(){
      // The server can retire an exclusive offer when another provider takes over.
      if(offer || item.coupon)discardFrame();
    },
    change(method){
      status.textContent='';
      // Switching an exclusive offer to bank can release its Stream reservation.
      sync(method!=='bank' || !offer);
      if(method==='tabby'||method==='tamara')schedule(method);
    },
    restore(){
      if(!reusable())return false;
      fallback.hidden=!timedOut;
      panel.hidden=false;
      cta.hidden=true;
      return true;
    },
    async mount(url,backup,validForMs){
      clear();
      panel.hidden=false;
      cta.hidden=true;
      savedKey=key();
      validUntil=Date.now()+Math.max(0,(validForMs||0)-30000);
      fallback.href=backup;
      status.textContent='جارٍ تجهيز الدفع الآمن…';
      try{
        const streamSDK=await loadSDK();
        instance=streamSDK.Checkout({paymentLink:url,container:'#stream-frame',minHeightPx:280,maxHeightPx:1050,vhCapPx:480,vhFraction:.59});
        const frame=instance.getIframe();
        status.textContent='';
        await new Promise(resolve=>{
          // Slow frames can still become ready after showing the fallback.
          const timer=setTimeout(()=>{
            timedOut=true;
            if(!panel.hidden && !panel.dataset.plan)fallback.hidden=false;
            resolve();
          },10000);

          function onReady(event){
            if(event.source===frame.contentWindow && event.data?.type==='stream:ready' &&
               /^https:\/\/([a-z0-9-]+\.)*streampay\.sa$/i.test(event.origin))done(true);
          }
          function done(ok){
            clearTimeout(timer);
            window.removeEventListener('message',onReady);
            stopWaiting=null;
            timedOut=false;
            ready=ok;
            fallback.hidden=true;
            resolve();
          }
          stopWaiting=()=>done(false);
          window.addEventListener('message',onReady);
        });
      }catch{
        status.textContent='تعذّر عرض نموذج الدفع. تقدر تفتحه في صفحة ستريم الآمنة.';
        fallback.hidden=false;
      }
    }
  };
}
