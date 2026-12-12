(() => {
  if(new URLSearchParams(location.search).get('section')!=='zamn') return;
  const dashboard=document.getElementById('sharedAccountDashboard');
  const panel=document.getElementById('orderPanel');
  const libraryPanel=document.getElementById('libraryPanel');
  const libraryTab=document.getElementById('accountPurchasesTitle');
  const ordersTab=document.getElementById('ordersTab');
  const list = document.querySelector('#list');
  const message = document.querySelector('#message');
  const refresh = document.querySelector('#refresh');
  const games = new Map((window.ZAMN_GAMES || []).map(game=>[game.slug,game]));
  const methods = {stream:'بطاقة أو محفظة',tabby:'تابي',tamara:'تمارا',bank:'تحويل بنكي'};
  const states = {pending:'قيد المراجعة',completed:'مكتمل',rejected:'مرفوض'};
  const date = new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn',{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Riyadh'});
  let orders = [], timer, controller;
  function add(parent,tag,text,style) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (style) node.className = style;
    parent.append(node);
    return node;
  }
  function render() {
    list.replaceChildren();
    message.textContent = orders.length ? '' : 'ما عندك طلبات مسجلة حتى الآن.';
    for (const order of orders) {
      const article = add(list,'article','','ticket');
      const row = add(article,'div','','row');
      const image = add(row,'img');
      image.alt = '';
      image.loading='lazy';
      image.src = order.games.length===1 ? games.get(order.games[0])?.squareImage || '/images/zamn-mark.webp' : '/images/zamn-mark.webp';
      const title = add(row,'div');
      add(title,'h2',order.title);
      add(title,'p',methods[order.method]+(order.date?' · '+date.format(order.date):''),'meta');
      add(row,'strong',order.halalas==null?'':(order.halalas/100).toFixed(2)+' ر.س');
      add(row,'span',states[order.status],'badge '+order.status);
      if (order.status==='pending') add(article,'p','استلمنا إيصالك ونراجع وصول المبلغ. ما تحتاج تحوّل مرة ثانية.','info');
      if (order.status==='rejected') add(article,'p',order.reason?'سبب الرفض — '+order.reason:'تواصل مع الدعم لمعرفة سبب رفض الحوالة.','info');
      if(order.gift){
        const box=add(article,'div','','order-gift');
        add(box,'strong',order.giftUsed?'🎁 تم استخدام الهدية':order.giftCode?'🎁 كود الهدية · استخدام واحد':order.status==='pending'?'🎁 يظهر الكود بعد اعتماد الحوالة':'🎁 طلب هدية');
        if(order.giftCode){
          const code=add(box,'bdi',order.giftCode);
          code.dir='ltr';
          const giftMessage=[
            '🎁 وصلتك هدية!',
            '',
            'شخص يحبك أهدى لك '+order.title+' من ألعاب زامن 💜',
            '',
            '🔑 كود الهدية',
            order.giftCode,
            '',
            'سجّل دخولك وافتح «ألعابي»، ثم أدخل الكود واضغط «تفعيل الكود».',
            '',
            '🔗 رابط التفعيل',
            location.origin+'/baynana/account/?section=zamn&account=1#games',
            '',
            'الكود صالح للاستخدام مرة واحدة فقط.',
            '',
            'استمتع باللعب، وجمعتكم أحلى مع زامن! 🎮'
          ].join('\n');
          const copy=add(box,'button','نسخ الرسالة');
          copy.type='button';
          copy.onclick=async()=>{
            try{
              await navigator.clipboard.writeText(giftMessage);
              copy.textContent='تم النسخ';
            }catch{
              let field=box.querySelector('textarea');
              if(!field){
                field=add(box,'textarea','');
                field.readOnly=true;
                field.rows=6;
                field.style.width='100%';
                field.setAttribute('aria-label','رسالة الهدية');
              }
              field.value=giftMessage;
              field.focus();
              field.select();
              copy.textContent='انسخ الرسالة المحددة';
            }
          };
          const share=add(box,'a','إرسال الهدية','wa-action');
          share.setAttribute('aria-label','إرسال الهدية عبر واتساب');
          // Keep the UTF-8 text in one URL without the wa.me redirect.
          const mobile=/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
            (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1);
          const endpoint=mobile?'https://api.whatsapp.com/send':'https://web.whatsapp.com/send';
          share.href=endpoint+'?text='+encodeURIComponent(giftMessage);
          share.target='_blank';
          share.rel='noopener noreferrer';
        }
      }
      const actions = add(article,'div','','actions');
      add(actions,'span','رقم الطلب');
      add(actions,'bdi','#'+order.ref).dir='ltr';
      const support = add(actions,'a','دعم واتساب','wa-action');
      support.href='https://wa.me/966557739847?text='+encodeURIComponent('أحتاج مساعدة بخصوص الطلب رقم '+order.ref);
      support.target='_blank';
      support.rel='noopener noreferrer';
    }
  }
  async function load() {
    if(panel.hidden || dashboard.hidden || document.hidden) return;
    clearTimeout(timer);
    controller?.abort();
    const current = controller = new AbortController();
    refresh.disabled=true;
    message.textContent='جارٍ تحديث الطلبات…';
    const deadline=setTimeout(()=>current.abort(),15000);
    async function request(action) {
      const response=await fetch('/api/game-access',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action}),signal:current.signal,cache:'no-store'});
      if (!response.ok) throw response.status;
      return response.json();
    }
    try {
      const data=await request('orders');
      if(controller!==current) return;
      if(!window.ZAMN_GAMES) await new Promise(resolve=>{
        const script=document.createElement('script');
        script.src='/js/games.js';
        script.onload=script.onerror=resolve;
        document.head.append(script);
      });
      if(controller!==current) return;
      for(const game of window.ZAMN_GAMES||[]) games.set(game.slug,game);
      orders=data.orders;
      render();
      if(orders.some(o=>o.status==='pending')) timer=setTimeout(load,60000);
    } catch(error) {
      if(controller!==current) return;
      list.replaceChildren();
      message.textContent=error===401?'سجّل دخولك لعرض طلباتك. ':'تعذّر تحديث الطلبات. حاول مرة ثانية.';
      if(error===401) add(message,'a','تسجيل الدخول','play').href='/baynana/account/?section=zamn';
    } finally {
      clearTimeout(deadline);
      if(controller===current) refresh.disabled=false;
    }
  }
  refresh.onclick=load;
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden) clearTimeout(timer);
    else load();
  });
  window.addEventListener('pageshow',event=>{if(event.persisted) load()});
  function switchView(){
    const show=location.hash==='#orders';
    libraryPanel.hidden=show;
    panel.hidden=!show;
    libraryTab.setAttribute('aria-pressed',String(!show));
    ordersTab.setAttribute('aria-pressed',String(show));
    clearTimeout(timer);
    controller?.abort();
    controller=null;
    list.replaceChildren();
    orders=[];
    if(show && !dashboard.hidden) {
      load();
    }
  }
  ordersTab.onclick=()=>{location.hash='orders'};
  libraryTab.onclick=()=>{location.hash='games'};
  window.addEventListener('hashchange',switchView);
  new MutationObserver(switchView).observe(dashboard,{attributes:true,attributeFilter:['hidden']});
  switchView();
})();
