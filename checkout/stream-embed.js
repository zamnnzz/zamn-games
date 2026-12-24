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

  let instance;
  function clear(){
    instance?.destroy();
    instance=null;
    mount.replaceChildren();
    panel.hidden=true;
    fallback.hidden=true;
  }
  function sync(){
    clear();
    document.getElementById('pay-name').textContent=item.name+(gift.checked?' · هدية':'');
    document.getElementById('pay-total').textContent=formatTotal(item.halalas);
    add.hidden=offer||!!item.coupon;
    if(!offer&&!item.coupon)showCode(!coupon.hidden);
  }
  sync();
  return {
    change(){
      status.textContent='';
      sync();
    },
    async mount(url,backup){
      clear();
      panel.hidden=false;
      cta.hidden=true;
      fallback.href=backup;
      status.textContent='جارٍ تجهيز الدفع الآمن…';
      try{
        const streamSDK=await loadSDK();
        instance=streamSDK.Checkout({paymentLink:url,container:'#stream-frame',minHeightPx:280,maxHeightPx:1050,vhCapPx:480,vhFraction:.59});
        status.textContent='';
      }catch{
        status.textContent='تعذّر عرض نموذج الدفع. تقدر تفتحه في صفحة ستريم الآمنة.';
        fallback.hidden=false;
      }
    }
  };
}
