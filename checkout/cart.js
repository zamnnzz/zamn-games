(() => {
  const account=document.querySelector('.zamn-site-header :is(#homeLogin,.zamn-header-login)');
  if(!account || document.getElementById('headerCart')) return;
  const group=document.createElement('div');
  group.className='cart-account';
  account.before(group);
  const trigger=document.createElement('button');
  trigger.type='button';
  trigger.id='headerCart';
  trigger.setAttribute('aria-haspopup','dialog');
  const icon='<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 3h3l2.5 12.2a2 2 0 0 0 2 1.6H19M6 6h16l-2.3 7H7.2"/><circle cx="10" cy="20.5" r="1"/><circle cx="18" cy="20.5" r="1"/></svg>';
  trigger.innerHTML=icon+'<b hidden></b>';
  const controls=document.createElement('div');
  controls.className='cart-controls';
  group.append(controls);
  controls.append(trigger,account);
  if(group.getBoundingClientRect){
    let floating=false,queued=false;
    function pinControls(){
      queued=false;
      const rect=group.getBoundingClientRect();
      const next=rect.width>0 && rect.top<12;
      if(next){
        controls.style.left=Math.max(12,rect.left)+'px';
        if(!floating){
          group.style.width=rect.width+'px';
          group.style.height=rect.height+'px';
        }
      }else if(floating){
        group.style.width=group.style.height=controls.style.left='';
      }
      if(next!==floating)controls.classList.toggle('is-pinned',next);
      floating=next;
    }
    function schedulePin(){
      if(!queued){queued=true;requestAnimationFrame(pinControls)}
    }
    window.addEventListener('scroll',schedulePin,{passive:true});
    window.addEventListener('pageshow',schedulePin);
    window.addEventListener('resize',()=>{
      controls.classList.remove('is-pinned');
      group.style.width=group.style.height=controls.style.left='';
      floating=false;
      pinControls();
    });
    new ResizeObserver(schedulePin).observe(group);
    schedulePin();
  }
  const add=document.getElementById('addCartGame')||document.createElement('button');
  if(!add.id){
    add.id='addCartGame';
    add.type='button';
    document.getElementById('gameTrialBtn').before(add);
  }
  add.innerHTML=icon+'<span>أضف للسلة</span>';
  add.setAttribute('aria-live','polite');
  const key='zamn-cart-v1';
  let storage;
  try{ storage=localStorage; storage.getItem(key); }catch{ try{storage=sessionStorage}catch{} }
  const cartPath=()=>/^\/cart\/?$/.test(location.pathname);
  let cartAccount=null,accountReady=false,accountRequest=0;
  const owned=slug=>cartAccount?.owned?.includes(slug);
  const giftIcon='<svg width="23" height="23" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8C2 8 5 0 9 3q2 1 3 5c10 0 7-8 3-5q-2 1-3 5Z"/></svg>';
  function sendGift(slug){
    location.assign('/checkout/?'+new URLSearchParams({product:slug,gift:'1'}));
  }
  const gameNames=ids=>ids.map(id=>games.find(g=>g.slug===id)?.name||id).join('، ');
  const dialog=document.createElement('dialog');
  dialog.id='gameCart';
  dialog.setAttribute('aria-labelledby','cartHeading');
  dialog.dir='rtl';
  dialog.innerHTML=`
    <div class="cart-top"><div><button type="button" autofocus><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h16m-7-7 7 7-7 7"/></svg> رجوع</button>
    <strong class="zamn-page-brand"><img src="/images/zamn-mark.webp" width="42" height="42" alt="">ألعاب زامن</strong></div></div>
    <div class="cart-content">
      <div class="cart-title">${icon}<h1 id="cartHeading">سلّة الألعاب</h1><b></b></div>
      <div class="cart-layout">
        <div class="cart-main">
          <div class="cart-promo"><div><span class="first-only"><svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="#fff7cc" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"><path d="M3 7l5 4 4-7 4 7 5-4-2 10H5Z"/><path d="M6 20h12"/></svg>مرة واحدة لكل حساب</span><strong>اختاروا أي ٣ ألعاب بسعر لعبتين</strong>
            <p hidden></p>
            <div class="cart-progress" aria-hidden="true"><i></i><i></i><i></i></div>
          </div><div class="offer-gallery" aria-hidden="true"><div class="cart-art"></div><div class="offer-mini"></div></div></div>
          <div class="cart-notes" role="status" hidden></div>
          <div class="cart-list"></div>
          <div class="cart-empty" hidden>${icon}<strong>سلّتك فاضية</strong><span>اختَر أول لعبة لجمعتكم</span></div>
        </div>
        <aside class="cart-summary"><h2>ملخّص الطلب</h2>
          <div>سعر الألعاب<bdi data-base>—</bdi></div>
          <div class="cart-saving">خصم العرض<bdi data-save>—</bdi></div>
          <div class="cart-total">الإجمالي<bdi data-total>—</bdi></div>
          <button class="cart-pay" type="button" disabled>متابعة الدفع <span aria-hidden="true">←</span></button>
          <p role="status"></p>
          <button type="button" class="cart-retry" hidden>إعادة المحاولة</button>
        </aside>
        <section class="cart-extras" aria-labelledby="extrasTitle"><h2 id="extrasTitle"><svg width="26" height="26" aria-hidden="true" viewBox="0 0 28 28" fill="#ffdb75" stroke="#472169" stroke-width="1.7" stroke-linejoin="round"><path d="m12 3 3 8 8 3-8 3-3 9-3-9-8-3 8-3zM22 1l1.5 4L27 6.5 23.5 8 22 12l-1.5-4L17 6.5 20.5 5z"/></svg>كمّل جمعتكم</h2><div></div></section>
      </div>
    </div>`;
  document.body.append(dialog);
  const el=selector=>dialog.querySelector(selector);
  const summary=el('.cart-summary');
  new ResizeObserver(()=>dialog.style.setProperty('--summary-height',summary.offsetHeight+'px')).observe(summary);
  const list=el('.cart-list'),status=el('[role=status]'),pay=el('.cart-pay');
  const empty=el('.cart-empty');
  empty.remove();
  empty.hidden=false;
  const promo=el('.cart-promo');
  const hint=promo.querySelector('p');

  promo.hidden=true;
  let confirmedFree=0;
  function showOffer(free){
    promo.classList.toggle('is-active',free>0);
    hint.hidden=!free;
    hint.textContent=free?'✓ تفعّل الخصم':'';
    if(free>confirmedFree && dialog.open && !matchMedia('(prefers-reduced-motion: reduce)').matches){
      promo.animate?.([{transform:'none'},{transform:'translateX(4px) rotate(.6deg)'},
        {transform:'translateX(-4px) rotate(-.6deg)'},{transform:'translateX(2px)'},{transform:'none'}],
        {duration:460,easing:'ease-out'});
    }
    confirmedFree=free;
  }
  const selected=new Set();
  const games=window.ZAMN_GAMES||[];
  const money=n=>(n/100).toFixed(2)+' ر.س';
  let catalog,quote,version=0;
  const themes=[
    ['photos-1','zoom','guess-link','guess-person'],
    ['guess-person','mn-ana','alatrash','guess-link'],
    ['family-feud','top-ten','aljawab-almajhool','alatrash'],
    ['horof-bell','fawazeer','million','aljawab-almajhool'],
    ['fawazeer','guess-link','photos-1','horof-bell'],
    ['mn-ana','top-ten','family-feud','guess-person']
  ];
  let suggestions=[];
  function relatedGames(){
    const scores=new Map();
    for(const [index,theme] of themes.entries()){
      const matches=theme.filter(slug=>selected.has(slug)).length;
      for(const slug of theme)scores.set(slug,(scores.get(slug)||0)+matches*(index<4?2:1));
    }
    return games.map(game=>game.slug).filter(slug=>catalog[slug]&&!owned(slug)&&!selected.has(slug))
      .sort((a,b)=>(scores.get(b)||0)-(scores.get(a)||0)).slice(0,3);
  }
  function restore(){
    suggestions=[];
    selected.clear();
    try{
      const saved=JSON.parse(storage?.getItem(key) || sessionStorage.getItem(key));
      if(saved && storage!==sessionStorage && sessionStorage.getItem(key)){
        storage.setItem(key,JSON.stringify(saved));
        sessionStorage.removeItem(key);
      }
      if(Array.isArray(saved?.suggestions))suggestions=[...new Set(saved.suggestions)].filter(slug=>games.some(g=>g.slug===slug)).slice(0,3);
      if(Array.isArray(saved?.games)) for(const slug of saved.games) if(games.some(g=>g.slug===slug)) selected.add(slug);
    }catch{}
    count();
  }
  const deal=document.getElementById('newGamesDeal');
  const newButton=document.getElementById('addNewGames');
  const newGames=['zoom','million','guess-person'].map(slug=>games.find(g=>g.slug===slug)).filter(Boolean);
  const missingNew=()=>newGames.filter(g=>!owned(g.slug)&&!selected.has(g.slug));
  function count(){
    if(deal)deal.hidden=!accountReady||cartAccount?.firstPurchase===false||
      newGames.some(g=>owned(g.slug))||[...selected].slice(0,3).some(id=>!newGames.some(g=>g.slug===id));
    if(newButton){
      const missing=missingNew().length;
      newButton.disabled=!accountReady||!missing;
      const label=!accountReady?'أضف للسلة':!missing?(newGames.every(g=>owned(g.slug))?'في ألعابك':'✓ في السلة'):'أضف للسلة';
      newButton.innerHTML=(missing?icon:'')+'<span>'+label+'</span>';
      newButton.setAttribute('aria-label',missing?'أضف للسلة، عدد الألعاب '+missing:label);
    }
    const badge=trigger.querySelector('b');
    badge.hidden=!selected.size;
    badge.textContent=selected.size;
    trigger.setAttribute('aria-label','سلة الألعاب، عدد الألعاب '+selected.size);
    const game=window.ZAMN_CURRENT_GAME;
    const gift=!!owned(game?.slug);
    const inCart=selected.has(game?.slug);
    const buy=document.getElementById('gameBuyBtn');
    if(buy && game)buy.hidden=gift || !game.buyLink;
    add.disabled=!accountReady || (!gift && inCart);
    add.innerHTML=(gift?giftIcon:icon)+'<span></span>';
    add.querySelector('span').textContent=!accountReady?'جارٍ التحقق…':gift?'إهداء':inCart?'✓ تمت الإضافة للسلة':'أضف للسلة';
  }
  function save(){
    count();
    try{storage?.setItem(key,JSON.stringify({games:[...selected],suggestions,slug:quote?.slug}))}catch{}
  }
  async function read(query){
    const response=await fetch('/api/zamn-stream'+query,{signal:AbortSignal.timeout(7000)});
    if(!response.ok) throw Error();
    return response.json();
  }
  function accountNotes(){
    const notes=el('.cart-notes');
    notes.replaceChildren();
    const matching=ids=>[...selected].filter(id=>ids?.includes(id));
    const pending=matching(cartAccount?.pending);
    if(pending.length){
      const p=document.createElement('div'),link=document.createElement('a');
      link.href='/baynana/account/?section=zamn&account=1#orders';
      link.textContent='راجع طلباتي';
      p.append('عندك حوالة قيد المراجعة لـ '+gameNames(pending)+'. لا تدفع مرة ثانية. ',link);
      notes.append(p);
    }
    notes.hidden=!pending.length;
  }
  async function loadAccount(){
    const id=++accountRequest;
    accountReady=false;
    count();
    try{
      const res=await fetch('/api/game-access',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:'cart-status'}),cache:'no-store',signal:AbortSignal.timeout(7000)});
      if(!res.ok && res.status!==401)throw Error();
      const data=res.ok?await res.json():null;
      if(id!==accountRequest)return false;
      cartAccount=data;
      accountReady=true;
      let changed=false;
      for(const slug of selected)if(owned(slug)){selected.delete(slug);changed=true}
      if(changed){
        quote=null;
        if(!selected.size)suggestions=[];
        save();
      }
      count();
      accountNotes();
      setEligibility(data?.firstPurchase!==false);
      return true;
    }catch{
      if(id===accountRequest){
        if(newButton){newButton.disabled=false;newButton.textContent='إعادة التحقق'}
        add.disabled=false;
        add.querySelector('span').textContent='إعادة التحقق';
      }
      return false;
    }
  }
  function setEligibility(eligible){
    promo.hidden=!eligible;
    el('.cart-saving').hidden=!eligible;

  }
  function render(){
    accountNotes();
    if(!promo.hidden)renderOfferArt();
    list.replaceChildren();
    const extras=el('.cart-extras div');
    el('.cart-title b').textContent=selected.size;
    if(selected.size)empty.remove();
    else list.after(empty);
    const progress=Math.min(3,selected.size);
    dialog.querySelectorAll('.cart-progress i').forEach((bar,i)=>bar.classList.toggle('filled',i<progress));
    function makeRow(game,chosen){
      const row=document.createElement('div');
      row.dataset.slug=game.slug;
      row.innerHTML='<img alt=""><strong></strong><small></small><button type="button"></button>';
      row.querySelector('img').src=game.squareImage||game.image;
      row.querySelector('strong').textContent=game.name;
      row.querySelector('small').textContent=money(catalog[game.slug].halalas);
      const button=row.querySelector('button');
      button.setAttribute('aria-label',(chosen?'إزالة ':'إضافة ')+game.name);
      button.innerHTML=chosen?'<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></svg>':'+ إضافة';
      if(!chosen){
        const art=document.createElement('div');
        art.className='extra-cover';
        art.append(row.querySelector('img'));
        row.prepend(art);

      }
      button.onclick=()=>{
        if(!chosen && !accountReady)return;
        if(!chosen && owned(game.slug))return;
        if(chosen)selected.delete(game.slug);
        else {
          if(!selected.size)suggestions=[];
          selected.add(game.slug);
        }
        refresh();
      };
      return row;
    }
    for(const slug of selected){
      const game=games.find(g=>g.slug===slug);
      if(game && catalog[slug])list.append(makeRow(game,true));
    }
    const ids=suggestions.join(',');
    if(extras.dataset.ids!==ids){
      extras.replaceChildren(...suggestions.map(slug=>makeRow(games.find(g=>g.slug===slug),false)));
      extras.dataset.ids=ids;
    }
    for(const row of extras.children){
      const added=selected.has(row.dataset.slug);
      const button=row.querySelector('button');
      button.disabled=added || !accountReady;
      button.textContent=added?'✓ في السلة':'＋ إضافة';
      button.setAttribute('aria-label',(added?'في السلة ':'إضافة ')+row.querySelector('strong').textContent);
    }
    el('.cart-extras').hidden=!extras.children.length;
  }
  async function refresh(persist=true){
    const seq=++version;
    quote=null;
    pay.disabled=true;
    el('.cart-retry').hidden=true;
    if(!selected.size)suggestions=[];
    suggestions=suggestions.filter(slug=>catalog[slug]&&!owned(slug));
    if(suggestions.length<3)suggestions=[...new Set([...suggestions,...relatedGames()])].slice(0,3);
    if(persist)save();
    render();
    if(selected.size<3)showOffer(0);
    for(const field of dialog.querySelectorAll('aside bdi'))field.textContent=selected.size?'—':money(0);
    if(!selected.size){status.textContent='أضف لعبة للمتابعة';return}
    status.textContent='جارٍ حساب الإجمالي…';
    try{
      const data=await read('?'+new URLSearchParams({cart:[...selected].join(',')}));
      if(seq!==version)return;
      if(!data.slug || !data.selection || !Number.isSafeInteger(data.halalas))throw Error();
      for(const row of list.children)if(data.free.includes(row.dataset.slug)){
        row.classList.add('free');
        row.querySelector('small').textContent='مجانًا';
      }
      setEligibility(data.firstPurchase!==false);
      showOffer(data.discount?data.free.length:0);
      const base=data.discount?.originalHalalas??data.halalas;
      el('[data-base]').textContent=money(base);
      el('[data-save]').textContent=(data.discount?'− ':'')+money(base-data.halalas);
      el('[data-total]').textContent=money(data.halalas);
      status.textContent=data.firstPurchase===false?'':data.discount?'وفّرت '+money(base-data.halalas):selected.size===2?'أضيفوا الثالثة وخذوا الأرخص مجانًا':'أضيفوا لعبتين لتفعيل العرض';
      quote=data;
      if(persist)save();
      pay.disabled=false;
    }catch{if(seq===version){showOffer(0);status.textContent='تعذّر حساب السعر';el('.cart-retry').hidden=false}}
  }
  async function open(){
    restore();
    promo.hidden=true;
    el('.cart-extras').hidden=true;
    const pendingAccount=loadAccount();
    empty.remove();
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;
    pay.disabled=true;
    status.textContent='جارٍ تحميل الألعاب…';
    try{
      catalog??=(await read('')).catalog;
      if(!await pendingAccount)throw Error();
      refresh();
    }catch{status.textContent='تعذّر تحميل الألعاب';el('.cart-retry').hidden=false}
  }
  el('.cart-retry').onclick=()=>open();
  function renderOfferArt(){
    const art=el('.cart-art');
    const covers=[...new Set([...selected,'horof-bell','million','zoom',...games.map(g=>g.slug)])]
      .map(slug=>games.find(g=>g.slug===slug)).filter(Boolean);
    const ids=covers.map(g=>g.slug).join(',');
    if(art.dataset.covers===ids)return;
    art.dataset.covers=ids;
    const images=covers.map(game=>{
      const image=new Image();
      image.alt='';
      image.decoding='async';
      image.src=game.squareImage||game.image;
      return image;
    });
    art.replaceChildren(...images.slice(0,3));
    el('.offer-mini').replaceChildren(...images.slice(3));
  }
  pay.onclick=()=>{
    if(!quote)return;
    save();
    location.assign('/checkout/?'+new URLSearchParams({product:quote.slug,cart:'1'}));
  };
  el('.cart-top button').onclick=()=>dialog.close();
  trigger.onclick=()=>{
    if(!cartPath())history.pushState({zamnCart:true},'', '/cart');
    return open();
  };
  window.addEventListener('popstate',()=>{
    if(cartPath())open();
    else if(dialog.open)dialog.close();
  });
  window.addEventListener('storage',event=>{
    if(event.key!==key && event.key!==null)return;
    ++version;
    quote=null;
    restore();
    for(const slug of selected)if(owned(slug))selected.delete(slug);
    count();
    if(dialog.open && catalog && accountReady)refresh(false);
  });
  dialog.addEventListener('close',()=>{
    if(cartPath()){
      if(history.state?.zamnCart)history.back();
      else history.replaceState(null,'','/');
    }
  });
  function fly(game,source=add,delay=0,last=true){
    if(matchMedia('(prefers-reduced-motion: reduce)').matches || !source.animate)return;
    const cover=source===newButton && document.querySelector('.games-new-row [data-game-slug="'+game.slug+'"] img');
    const rect=cover && cover.getBoundingClientRect();
    const from=rect && rect.width && rect.top+rect.height/2<innerHeight && rect.top>0
      ?rect:source.getBoundingClientRect();
    const to=trigger.getBoundingClientRect();
    if(!to.width)return;
    const tile=document.createElement('img');
    tile.alt='';
    tile.src=cover?.currentSrc||game.squareImage||game.image;
    tile.className='cart-flight';
    const x=from.left+from.width/2-30,y=from.top+from.height/2-30;
    const endX=to.left+to.width/2-30,endY=to.top+to.height/2-30;
    const bend=(x<innerWidth/2?1:-1)*Math.min(96,innerWidth*.16);
    const lift=Math.min(105,Math.max(18,(y-endY)*.4));
    const frames=Array.from({length:41},(_,i)=>{
      const t=i/40,arc=4*t*(1-t);
      const left=x+(endX-x)*t+bend*arc,top=y+(endY-y)*t-lift*arc;
      const scale=.96+.29*Math.sin(t*Math.PI)-.76*t*t;
      return {transform:'translate3d('+left+'px,'+top+'px,0) scale('+scale+') rotate('+(-6*arc)+'deg)',
        opacity:Math.min(1,t*12,(1-t)*10)};
    });
    document.body.append(tile);
    const motion=tile.animate(frames,{duration:1180,delay,fill:'both',easing:'cubic-bezier(.32,.06,.26,1)'});
    motion.oncancel=()=>tile.remove();
    motion.onfinish=()=>{
      tile.remove();
      if(last)trigger.animate([{transform:'scale(1)'},{transform:'scale(1.13)'},{transform:'scale(1)'}],{duration:360,easing:'ease-out'});
    };
  }
  if(newButton)newButton.onclick=()=>{
    if(!accountReady)return loadAccount();
    const pending=missingNew();
    if(!pending.length)return;
    ++version;
    if(!selected.size)suggestions=[];
    for(const game of pending)selected.add(game.slug);
    quote=null;
    save();
    pending.forEach((game,i)=>fly(game,newButton,i*210,i===pending.length-1));
  };
  add.onclick=()=>{
    const game=window.ZAMN_CURRENT_GAME;
    if(!game)return;
    if(!accountReady)return loadAccount();
    if(owned(game.slug))return sendGift(game.slug);
    if(selected.has(game.slug))return;
    ++version;
    if(!selected.size)suggestions=[];
    selected.add(game.slug);
    quote=null;
    save();
    fly(game);
  };
  window.addEventListener('zamn-page-view',count);
  window.addEventListener('pageshow',event=>{
    if(!event.persisted)return;
    restore();
    if(dialog.open)open();else loadAccount();
  });
  window.addEventListener('zamn-admin-games-changed',()=>dialog.open?open():loadAccount());
  restore();
  if(location.hash==='#cart')history.replaceState(null,'','/cart');
  if(cartPath())open();else loadAccount();
})();
