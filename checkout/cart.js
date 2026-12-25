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
  // Keep gifting beside the cart, with one action only for owned products.
  const giftButton=document.createElement('button');
  giftButton.type='button';
  giftButton.id='giftCartGame';
  giftButton.innerHTML=giftIcon+'إهداء';
  giftButton.hidden=true;
  giftButton.onclick=()=>{
    const game=window.ZAMN_CURRENT_GAME;
    if(game?.buyLink)sendGift(game.slug);
  };
  const productTools=document.createElement('div');
  productTools.className='product-tools';
  add.before(productTools);
  productTools.append(add,giftButton);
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
          <div class="cart-base" id="cartBase">سعر الألعاب<bdi data-base>—</bdi></div>
          <div class="cart-saving" id="cartSaving">خصم العرض<bdi data-save>—</bdi></div>
          <div class="cart-total"><span>الإجمالي</span><bdi data-total>—</bdi></div>
          <button class="cart-breakdown" type="button" aria-controls="cartBase cartSaving" aria-expanded="false">
            <span><span data-total-label>الإجمالي</span> <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m3 10 5-5 5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><del data-mobile-base hidden></del></span>
            <bdi data-mobile-total>…</bdi>
          </button>
          <button class="cart-pay" type="button" disabled><span>متابعة الدفع</span><span aria-hidden="true">←</span></button>
          <p role="status"></p>
        </aside>
        <section class="cart-extras" aria-labelledby="extrasTitle"><h2 id="extrasTitle"><svg width="26" height="26" aria-hidden="true" viewBox="0 0 28 28" fill="#ffdb75" stroke="#472169" stroke-width="1.7" stroke-linejoin="round"><path d="m12 3 3 8 8 3-8 3-3 9-3-9-8-3 8-3zM22 1l1.5 4L27 6.5 23.5 8 22 12l-1.5-4L17 6.5 20.5 5z"/></svg>ألعاب ذات صلة</h2><div></div></section>
      </div>
    </div>`;
  document.body.append(dialog);
  const el=selector=>dialog.querySelector(selector);
  const summary=el('.cart-summary');
  const breakdown=el('.cart-breakdown');
  breakdown.onclick=()=>{
    const expanded=summary.classList.toggle('expanded');
    breakdown.setAttribute('aria-expanded',String(expanded));
  };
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
  let catalog,quote,version=0,catalogRequest,accountLoading,quoteRequest,queuedPayment=false;
  function loadCatalog(){
    if(!catalogRequest)catalogRequest=read('').then(data=>{
      if(!data.catalog)throw Error();
      catalog=data.catalog;
      renderNotice();
      count();
    }).finally(()=>{catalogRequest=null});
    return catalogRequest;
  }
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
  const weeklyRow=newButton?.closest('.games-new-row');
  const ordinaryRow=document.querySelector('#games-list .games-row-4');
  const allCards=[...document.querySelectorAll('#games-list .games-row > .game-card[data-game-slug]')];
  const original=allCards.slice(0,3).map(card=>card.dataset.gameSlug);
  let newGames=original.map(id=>games.find(g=>g.slug===id)).filter(Boolean);
  // Reuse existing small covers for thumbnails. Keep the full original on dense screens.
  function setCover(image,game,smallSize){
    const original=game.squareImage||game.image;
    image.decoding='async';
    if(smallSize){
      image.sizes=smallSize;
      image.srcset='/images/bundles/games/'+game.slug+'-96.webp 96w, '+original+' 512w';
      image.addEventListener('error',()=>{
        image.removeAttribute('srcset');
        image.src=original;
      },{once:true});
    }
    image.src=original;
  }
  function displayWeekly(slugs,initial=false){
    const ranked=slugs.length===3;
    const ids=ranked?slugs:original;
    const top=ids.map(id=>allCards.find(c=>c.dataset.gameSlug===id));
    const items=ids.map(id=>games.find(game=>game.slug===id));
    if(top.includes(undefined)||items.includes(undefined)||new Set(ids).size!==3)throw Error('Invalid lineup');
    const title=ranked?'الأكثر لعبًا هذا الأسبوع':'اختيارات زامن';
    weeklyRow.setAttribute('aria-label',title);
    weeklyRow.querySelector('h3').textContent=title;
    weeklyRow.classList.add('is-weekly');
    weeklyRow.classList.toggle('week-unranked',!ranked);
    // Rebuild from the original order, never from last week's sorted list.
    weeklyRow.querySelectorAll('[data-place]').forEach(card=>card.remove());
    if(ranked)ordinaryRow.append(...allCards.filter(card=>!top.includes(card)),...top);
    else ordinaryRow.append(...allCards);
    top.forEach((source,i)=>{
      const card=document.createElement('a');
      card.href=source.getAttribute('href');
      card.className='weekly-link';
      card.dataset.gameSlug=source.dataset.gameSlug;
      const caption=source.querySelector('.game-title').cloneNode(true);
      card.dataset.title=caption.textContent.trim()+(ranked?'، المركز '+['الأول','الثاني','الثالث'][i]:'');
      card.append(caption);
      weeklyRow.append(card);
      card.dataset.place=String(i+1);
      const medal=document.createElement('span');
      medal.className='week-medal';
      medal.textContent=['١','٢','٣'][i];
      medal.setAttribute('aria-hidden','true');
      const cover=new Image();
      if(initial){
        // Avoid downloading three large temporary covers while the ranking loads.
        cover.src='/images/bundles/games/'+items[i].slug+'-96.webp';
        cover.decoding='async';
      }else setCover(cover,items[i],i===0?'(min-width:760px) 104px, clamp(74px,24vw,108px)':'clamp(66px,21.2vw,96px)');
      cover.alt='';
      cover.className='weekly-cover';
      const art=document.createElement('span');
      art.className='weekly-art';
      if(ranked&&i===0)art.innerHTML=`<svg class="weekly-crown" viewBox="0 0 88 34" aria-hidden="true">
        <path fill="#fff1ad" d="M12 10q1 7 7 8-6 1-7 8-1-7-7-8 6-1 7-8M76 6q1 6 6 7-5 1-6 7-1-6-6-7 5-1 6-7"/>
        <path fill="#ffbd31" stroke="#fff2a3" stroke-width="2" stroke-linejoin="round" d="M28 25 24 9l11 7 9-12 9 12 11-7-4 16Z"/>
        <path fill="#ffe67a" d="m35 16 9-12 9 12-3 9H38Z"/>
        <path fill="#b35079" d="m44 12 4 5-4 5-4-5Z"/>
        <path d="M29 30h30" stroke="#ffe375" stroke-width="4" stroke-linecap="round"/>
        <g fill="#fff4b4"><circle cx="24" cy="9" r="3"/><circle cx="64" cy="9" r="3"/><circle cx="44" cy="4" r="3"/></g>
      </svg>`;
      art.append(cover);
      if(ranked)art.append(medal);
      card.append(art);
    });
    newGames=items;
    count();
  }
  function watchWeekly(){
    if(!weeklyRow||!ordinaryRow)return;
    displayWeekly([],true);
    let deadline=0,timer,busy=false;
    async function refresh(){
      if(busy||document.hidden)return;
      clearTimeout(timer);
      const now=Date.now();
      if(now>=deadline){
        busy=true;
        const controller=new AbortController();
        const cancel=setTimeout(()=>controller.abort(),6500);
        try{
          const response=await fetch('/api/game-access?weekly=1',{signal:controller.signal,credentials:'omit'});
          if(!response.ok)throw Error();
          const result=await response.json();
          const left=result.next-result.now-Number(response.headers.get('age')||0)*1000;
          if(!(left>0&&left<=604800000))throw Error();
          deadline=Date.now()+left;
          displayWeekly(result.slugs);
        }catch{
          if(weeklyRow.classList.contains('is-weekly'))displayWeekly([]);
          deadline=Date.now()+300000;
        }finally{clearTimeout(cancel);busy=false}
      }
      timer=setTimeout(refresh,Math.max(1000,deadline-Date.now()+300));
    }
    document.addEventListener('visibilitychange',refresh);
    window.addEventListener('pageshow',refresh);
    refresh();
  }
  const missingNew=()=>newGames.filter(g=>!owned(g.slug)&&!selected.has(g.slug));
  function estimate(ids,eligible){
    const price=id=>catalog[id]?.halalas;
    const base=ids.reduce((sum,id)=>sum+price(id),0);
    const free=eligible&&ids.length>=3?ids.slice(0,3).sort((a,b)=>price(a)-price(b)).slice(0,1):[];
    return {base,free,estimated:base-(free.length?price(free[0]):0)};
  }
  const weekPrice=document.getElementById('weekPrice');
  function updateWeeklyPrice(){
    if(!deal)return;
    const ids=newGames.map(g=>g.slug);
    const eligible=accountReady&&cartAccount?.firstPurchase!==false&&ids.length===3&&
      !ids.some(owned)&&[...selected].slice(0,3).every(id=>ids.includes(id));
    deal.hidden=!eligible;
    if(!weekPrice)return;
    weekPrice.hidden=!eligible||!ids.every(id=>Number.isSafeInteger(catalog?.[id]?.halalas)&&catalog[id].halalas>0);
    if(weekPrice.hidden)return;
    const {base,estimated}=estimate(ids,true);
    const values=[money(base),money(estimated),'وفّرت '+money(base-estimated)];
    values.forEach((value,i)=>{
      if(weekPrice.children[i].textContent!==value)weekPrice.children[i].textContent=value;
    });
  }
  function estimatePending(pending){
    const ids=pending.map(g=>g.slug);
    if(!ids.every(id=>Number.isSafeInteger(catalog?.[id]?.halalas)&&catalog[id].halalas>0))return null;
    return estimate(ids,false).base;
  }
  function count(){
    updateWeeklyPrice();
    if(newButton){
      const pending=missingNew();
      const missing=pending.length;
      const ownedCount=accountReady?newGames.filter(g=>owned(g.slug)).length:0;
      const complete=ownedCount===3;
      const review=ownedCount>0&&!complete&&!missing;
      const extraPrice=ownedCount&&missing?estimatePending(pending):null;
      newButton.classList.toggle('week-priced',!!extraPrice);
      weeklyRow?.classList.toggle('week-complete',complete);
      for(const card of weeklyRow?.querySelectorAll('[data-place]')||[]){
        const mine=accountReady&&owned(card.dataset.gameSlug);
        const inCart=ownedCount>0&&!mine&&selected.has(card.dataset.gameSlug);
        card.classList.toggle('week-owned',!!mine);
        card.classList.toggle('week-cart',!!inCart);
        card.setAttribute('aria-label',card.dataset.title+(mine?'، مملوكة':inCart?'، في السلة':''));
      }
      newButton.hidden=complete;
      newButton.disabled=!missing&&!review;
      const action=!accountReady?(newButton.dataset.waiting?'جارٍ الإضافة…':'أضف للسلة'):
        review?'عرض السلة':ownedCount?(missing===2?'أضف اللعبتين للسلة':'أضف اللعبة للسلة'):
        ['✓ في السلة','أضف لعبة للسلة','أضف لعبتين للسلة','أضف الثلاث للسلة'][missing];
      newButton.innerHTML=((missing||review)&&!extraPrice?icon:'')+'<span>'+action+'</span>';
      if(extraPrice){
        const amount=document.createElement('bdi');
        amount.textContent=money(extraPrice);
        newButton.append(amount);
      }
      newButton.setAttribute('aria-label',extraPrice?action+'، '+money(extraPrice):action);
    }
    const badge=trigger.querySelector('b');
    badge.hidden=!selected.size;
    badge.textContent=selected.size;
    trigger.setAttribute('aria-label','سلة الألعاب، عدد الألعاب '+selected.size);
    const game=window.ZAMN_CURRENT_GAME;
    const gift=!!owned(game?.slug);
    const inCart=selected.has(game?.slug);
    const buy=document.getElementById('gameBuyBtn');
    if(buy && game && (gift || !game.buyLink))buy.hidden=true;
    productTools.hidden=!game?.buyLink;
    giftButton.hidden=gift||!game?.buyLink;
    add.disabled=!!add.dataset.waiting || (!gift && inCart);
    add.innerHTML=(gift?giftIcon:icon)+'<span></span>';
    add.querySelector('span').textContent=add.dataset.waiting?'جارٍ التحقق…':gift?'إهداء':inCart?'في السلة':'أضف للسلة';
  }
  // Mirror the active product controls only after they have scrolled above the screen.
  function setupProductActions(){
    const panel=add.closest('.game-actions-panel');
    const buy=document.getElementById('gameBuyBtn');
    const play=document.getElementById('gamePlayBtn');
    if(!panel||!buy||!play)return;
    const bar=document.createElement('div');
    bar.id='mobileGameBar';
    bar.hidden=true;
    bar.setAttribute('role','group');
    bar.setAttribute('aria-label','خيارات اللعبة السريعة');
    bar.innerHTML='<bdi></bdi><button type="button" class="quick-main"></button><button type="button" class="quick-extra"></button>';
    const [main,extra]=bar.querySelectorAll('button');
    const price=bar.querySelector('bdi');
    document.body.append(bar);
    let past=false;
    function sync(){
      const game=window.ZAMN_CURRENT_GAME;
      const mine=!!owned(game?.slug);
      const primary=mine?play:buy;
      const amount=catalog?.[game?.slug]?.halalas??Math.round(game?.priceValue*100);
      bar.hidden=!past||!game||!accountReady||dialog.open||
        primary.hidden||!primary.getClientRects().length||(!mine&&(!play.hidden||!Number.isFinite(amount)));
      if(bar.hidden)return;
      price.hidden=mine;
      price.textContent=mine?'':money(amount);
      main.textContent=mine?'العب الآن':'اشتر الآن';
      const inCart=selected.has(game.slug);
      extra.innerHTML=mine?giftIcon+'إهداء':icon+(inCart?'عرض السلة':'');
      extra.setAttribute('aria-label',mine?'إهداء':inCart?'عرض السلة':'أضف للسلة');
      extra.disabled=!mine&&!inCart&&add.disabled;
    }
    main.onclick=()=>{
      sync();
      if(!bar.hidden)(owned(window.ZAMN_CURRENT_GAME.slug)?play:buy).click();
    };
    extra.onclick=()=>{
      sync();
      if(bar.hidden)return;
      const slug=window.ZAMN_CURRENT_GAME.slug;
      if(!owned(slug)&&selected.has(slug))trigger.click();
      else addProduct(extra);
    };
    // Extend below the viewport so jumping past the panel also updates the bar.
    new IntersectionObserver(([entry])=>{
      past=!entry.isIntersecting&&entry.boundingClientRect.bottom<=0;
      sync();
    },{rootMargin:'0px 0px 10000px 0px'}).observe(panel);
    const changes=new MutationObserver(sync);
    changes.observe(panel,{attributes:true,attributeFilter:['hidden','disabled','href'],childList:true,subtree:true});
    changes.observe(dialog,{attributes:true,attributeFilter:['open']});
    window.addEventListener('zamn-page-view',sync);
    window.addEventListener('pageshow',sync);
  }
  const notice=document.createElement('div');
  notice.id='cartNotice';
  notice.hidden=true;
  notice.innerHTML='<span class="notice-check" aria-hidden="true">✓</span><div role="status" aria-live="polite" aria-atomic="true"><strong></strong><span></span></div>';
  let noticeTimer,noticeStart;
  function hideNotice(){
    clearTimeout(noticeTimer);
    notice.hidden=true;
  }
  function notifyAdded(previousCount){
    hideNotice();
    noticeStart=previousCount;
    (dialog.open?dialog:document.body).append(notice);
    notice.hidden=false;
    renderNotice();
    if(!dialog.open && innerWidth>=791){
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
        notice.getAnimations?.().forEach(animation=>animation.cancel());
        notice.animate?.([
          {opacity:0,transform:'translateY(-16px) scale(.88)'},
          {opacity:1,transform:'translateY(3px) scale(1.055)',offset:.62},
          {opacity:1,transform:'none'}
        ],{duration:520,easing:'ease-out'});
      }
      const box=trigger.getBoundingClientRect();
      const left=Math.max(16,Math.min(innerWidth-notice.offsetWidth-16,box.left+box.width/2-notice.offsetWidth/2));
      notice.style.setProperty('--notice-left',left+'px');
      notice.style.setProperty('--notice-top',(box.bottom>0&&box.bottom<innerHeight/2?box.bottom+14:20)+'px');
    }
    noticeTimer=setTimeout(hideNotice,3000);
  }
  function renderNotice(){
    if(notice.hidden)return;
    let title='تمت الإضافة للسلة',detail='';
    if(accountReady&&cartAccount?.firstPurchase===true&&noticeStart<3){
      if(selected.size===1)detail='باقي لعبتين على العرض';
      else if(selected.size===2)detail='باقي لك لعبة وتاخذ وحدة مجانًا';
      else if(selected.size>=3){
        const first=[...selected].slice(0,3);
        if(first.every(id=>Number.isSafeInteger(catalog?.[id]?.halalas))){
          const {base,estimated}=estimate(first,true);
          const saved=quote?quote.discount?.originalHalalas-quote.halalas:base-estimated;
          if(saved>0){
            title='تفعّل العرض! وفّرت '+money(saved);
            detail='حصلت على لعبة مجانًا';
          }
        }
      }
    }
    notice.querySelector('strong').textContent=title;
    notice.querySelector('[role=status] span').textContent=detail;
  }
  window.addEventListener('pagehide',hideNotice);
  window.addEventListener('zamn-page-view',hideNotice);
  function save(){
    count();
    try{storage?.setItem(key,JSON.stringify({games:[...selected],suggestions,slug:quote?.slug}))}catch{}
  }
  async function read(query,signal){
    const deadline=AbortSignal.timeout(7000);
    const response=await fetch('/api/zamn-stream'+query,{signal:signal&&AbortSignal.any?AbortSignal.any([deadline,signal]):deadline});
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
  // Display data only. Checkout and play still validate with the server.
  let snapshot;
  const accountKey=()=>{try{return localStorage.getItem('baynanaEmailAccount')||''}catch{return null}};
  function currentSnapshot(){
    if(!snapshot||snapshot.key!==accountKey()||Date.now()>=snapshot.until)return null;
    return snapshot;
  }
  window.zamnStoreOwnership={
    current:currentSnapshot,
    async refreshSoon(){
      if(accountLoading||dialog.open)return;
      if(await loadAccount(false,true))window.dispatchEvent(new Event('zamn-ownership-updated'));
    },
    async read(){
      const cached=currentSnapshot();
      if(cached)return cached;
      if(!await loadAccount())return null;
      return currentSnapshot();
    },
    invalidate(){
      snapshot=null;
      ++accountRequest;
      accountLoading=null;
      cartAccount=null;
      accountReady=false;
      if(dialog.open)open();else loadAccount();
    }
  };
  function loadAccount(full=false,background=false){
    // A full request may satisfy the storefront, never the reverse.
    if(accountLoading&&(!full||accountLoading.full))return accountLoading.promise;
    const request={full};
    request.promise=checkAccount(full,background).finally(()=>{
      if(accountLoading===request)accountLoading=null;
    });
    accountLoading=request;
    return request.promise;
  }
  async function checkAccount(full,background){
    const id=++accountRequest;
    const keyAtStart=accountKey();
    if(!background){
      hideNotice();
      accountReady=false;
      count();
    }
    try{
      const res=await fetch('/api/game-access',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:'cart-status',scope:full?'cart':'storefront'}),cache:'no-store',signal:AbortSignal.timeout(7000)});
      if(!res.ok && res.status!==401)throw Error();
      const data=res.ok?await res.json():null;
      if(id!==accountRequest)return false;
      if(keyAtStart!==accountKey()){
        window.zamnStoreOwnership.invalidate();
        return false;
      }
      cartAccount=data;
      snapshot=keyAtStart!==null && !full && (!data||Array.isArray(data.owned))?
        {key:keyAtStart,until:Date.now()+30000,games:data?.owned||[],guest:!data,storeAvailable:data?.storeAvailable!==false}:null;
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
      if(!background&&id===accountRequest){
        if(newButton)delete newButton.dataset.waiting;
        delete add.dataset.waiting;
        count();
      }
      return false;
    }
  }
  function setEligibility(eligible){
    promo.hidden=!eligible;
    el('.cart-saving').hidden=!eligible;

  }
  function makeRow(game,chosen,preview=false){
    const row=document.createElement('div');
    row.dataset.slug=game.slug;
    row.innerHTML='<img alt=""><strong></strong><small></small><button type="button"></button>';
    setCover(row.querySelector('img'),game,'(max-width:600px) 60px, 88px');
    row.querySelector('strong').textContent=game.name;
    row.querySelector('small').textContent=preview?'…':money(catalog[game.slug].halalas);
    const button=row.querySelector('button');
    button.disabled=preview;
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
      const restoreFocus=chosen && document.activeElement===button;
      const neighbor=restoreFocus && (row.nextElementSibling||row.previousElementSibling);
      if(chosen)selected.delete(game.slug);
      else {
        if(!selected.size)suggestions=[];
        selected.add(game.slug);
      }
      const origin=chosen?null:button.getBoundingClientRect();
      refresh();
      if(restoreFocus){
        const next=neighbor?.querySelector('button')||el('.cart-top button');
        next.focus({preventScroll:true});
        if(next.getBoundingClientRect().top<0)next.scrollIntoView({block:'nearest'});
      }
      if(chosen)hideNotice();
      else {notifyAdded(selected.size-1);fly(game,button,0,true,origin)}
    };
    return row;
  }
  function previewItems(){
    // Local selection is for artwork and titles only. Don't reuse prices or permissions.
    const rows=[];
    for(const slug of selected){
      const game=games.find(g=>g.slug===slug);
      if(game)rows.push(makeRow(game,true,true));
    }
    list.setAttribute('aria-busy','true');
    list.replaceChildren(...rows);
  }
  function render(){
    list.removeAttribute('aria-busy');
    accountNotes();
    if(!promo.hidden)renderOfferArt();
    const existing=new Map();
    for(const row of Array.from(list.children)){
      if(selected.has(row.dataset.slug))existing.set(row.dataset.slug,row);
      else row.remove();
    }
    const extras=el('.cart-extras div');
    el('.cart-title b').textContent=selected.size;
    if(selected.size)empty.remove();
    else list.after(empty);
    const progress=Math.min(3,selected.size);
    dialog.querySelectorAll('.cart-progress i').forEach((bar,i)=>bar.classList.toggle('filled',i<progress));
    // Keep unchanged rows, image decodes and keyboard focus across recalculations.
    let cursor=list.firstElementChild;
    for(const slug of selected){
      const game=games.find(g=>g.slug===slug);
      if(!game||!catalog[slug])continue;
      const row=existing.get(slug)||makeRow(game,true);
      row.querySelector('button').disabled=false;
      if(row!==cursor)list.insertBefore(row,cursor);
      cursor=row.nextElementSibling;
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
      button.textContent=added?'✓ في السلة':'أضف للسلة';
      button.setAttribute('aria-label',(added?'في السلة ':'إضافة ')+row.querySelector('strong').textContent);
    }
    el('.cart-extras').hidden=!extras.children.length;
  }
  function displayPrice(total,base,free,eligible){
    setEligibility(eligible);
    showOffer(free.length);
    for(const row of list.children){
      const gift=free.includes(row.dataset.slug);
      row.classList.toggle('free',gift);
      row.querySelector('small').textContent=gift?'مجانًا':money(catalog[row.dataset.slug].halalas);
    }
    const before=el('[data-mobile-base]');
    before.hidden=base<=total;
    before.textContent=before.hidden?'':money(base);
    el('[data-total-label]').textContent=before.hidden?'الإجمالي':'قبل';
    breakdown.setAttribute('aria-label',before.hidden?'الإجمالي '+money(total)+'، تفاصيل الطلب':'قبل الخصم '+money(base)+'، بعد الخصم '+money(total)+'، تفاصيل الطلب');
    el('[data-base]').textContent=money(base);
    el('[data-save]').textContent=(free.length?'− ':'')+money(base-total);
    el('[data-total]').textContent=el('[data-mobile-total]').textContent=money(total);
    status.textContent=!selected.size?'أضف لعبة للمتابعة':!eligible?'':free.length?'وفّرت '+money(base-total):selected.size===2?'أضيفوا الثالثة وخذوا الأرخص مجانًا':'أضيفوا لعبتين لتفعيل العرض';
  }
  function requestPrice(){
    quoteRequest?.abort();
    quoteRequest=new AbortController();
    return read('?'+new URLSearchParams({cart:[...selected].join(',')}),quoteRequest.signal);
  }
  function resetPayment(){
    quote=null;
    queuedPayment=false;
    pay.disabled=true;
    pay.classList.remove('checking');
    pay.querySelector('span').textContent='متابعة الدفع';
    summary.classList.remove('price-error');
    cartLoadFailed=false;
  }
  let cartLoadFailed=false;
  function recoverCart(seq,attempt){
    cartLoadFailed=true;
    if(!attempt && navigator.onLine)setTimeout(()=>{
      if(dialog.open && seq===version && cartLoadFailed)open(1);
    },700);
  }
  window.addEventListener('online',()=>{
    if(dialog.open && cartLoadFailed)open(1);
    else if(!dialog.open && !accountReady)loadAccount();
  });
  async function refresh(persist=true,preload,attempt=0){
    const seq=++version;
    resetPayment();
    if(!selected.size)suggestions=[];
    suggestions=suggestions.filter(slug=>catalog[slug]&&!owned(slug));
    if(suggestions.length<3)suggestions=[...new Set([...suggestions,...relatedGames()])].slice(0,3);
    if(persist)save();
    render();
    const ids=[...selected],eligible=cartAccount?.firstPurchase!==false;
    const {base,free,estimated}=estimate(ids,eligible);
    if(Number.isSafeInteger(estimated))displayPrice(estimated,base,free,eligible);
    if(!ids.length){quoteRequest?.abort();return}
    pay.disabled=!Number.isSafeInteger(estimated);
    try{
      const data=await (preload || requestPrice());
      if(seq!==version)return;
      if(!data?.slug || data.selection?.join(',')!==ids.join(',') || !Number.isSafeInteger(data.halalas)||!Array.isArray(data.free))throw Error();
      if(cartAccount)cartAccount.firstPurchase=data.firstPurchase!==false;
      updateWeeklyPrice();
      displayPrice(data.halalas,data.discount?.originalHalalas??data.halalas,data.free,data.firstPurchase!==false);
      quote=data;
      renderNotice();
      if(persist)save();
      pay.classList.remove('checking');
      pay.querySelector('span').textContent='متابعة الدفع';
      pay.disabled=false;
      if(estimated!==data.halalas){
        summary.classList.add('price-error');
        status.textContent='تغيّر السعر، راجع الإجمالي قبل المتابعة';
      }else if(queuedPayment&&dialog.open)pay.onclick();
    }catch{
      if(seq!==version)return;
      resetPayment();
      summary.classList.add('price-error');
      status.textContent='تعذّر تأكيد السعر.';
      recoverCart(seq,attempt);
    }
  }
  async function open(attempt=0){
    document.dispatchEvent(new Event('zamn:cart-open'));
    hideNotice();
    const seq=++version;
    resetPayment();
    restore();
    promo.hidden=true;
    el('.cart-extras').hidden=true;
    el('.cart-notes').hidden=true;
    const before=[...selected].join(',');
    const preload=before?requestPrice().catch(()=>null):null;
    empty.remove();
    previewItems();
    for(const field of summary.querySelectorAll('bdi'))field.textContent='…';
    el('.cart-title b').textContent=selected.size;
    el('[data-mobile-base]').hidden=true;
    el('[data-total-label]').textContent='الإجمالي';
    breakdown.setAttribute('aria-label','ملخّص الطلب');
    summary.classList.add('loading');
    breakdown.setAttribute('aria-expanded','false');
    summary.classList.remove('expanded');
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;
    status.textContent='جارٍ تحميل الألعاب…';
    try{
      const [ready]=await Promise.all([loadAccount(true),catalog?null:loadCatalog()]);
      if(seq!==version)return;
      if(!ready||[...selected].some(id=>!Number.isSafeInteger(catalog[id]?.halalas)))throw Error();
      summary.classList.remove('loading');
      refresh(true,before===[...selected].join(',')?preload:null,attempt);
    }catch{
      if(seq!==version)return;
      summary.classList.remove('loading');
      summary.classList.add('price-error');
      for(const field of summary.querySelectorAll('bdi'))field.textContent='—';
      list.removeAttribute('aria-busy');
      list.replaceChildren();
      status.textContent='تعذّر تحميل الألعاب';recoverCart(seq,attempt);
    }
  }
  function renderOfferArt(){
    const art=el('.cart-art');
    const covers=[...new Set([...selected,'horof-bell','million','zoom',...games.map(g=>g.slug)])]
      .map(slug=>games.find(g=>g.slug===slug)).filter(Boolean);
    const ids=covers.map(g=>g.slug).join(',');
    if(art.dataset.covers===ids)return;
    art.dataset.covers=ids;
    const images=covers.map((game,i)=>{
      const image=new Image();
      image.alt='';
      setCover(image,game,i<3?null:'34px');
      return image;
    });
    art.replaceChildren(...images.slice(0,3));
    el('.offer-mini').replaceChildren(...images.slice(3));
  }
  pay.onclick=()=>{
    if(pay.disabled || !dialog.open || !selected.size)return;
    if(!quote){
      queuedPayment=true;
      pay.disabled=true;
      pay.classList.add('checking');
      pay.querySelector('span').textContent='جارٍ التأكيد…';
      return;
    }
    pay.disabled=true;
    pay.querySelector('span').textContent='جارٍ فتح الدفع…';
    save();
    const next='/checkout/?'+new URLSearchParams({product:quote.slug,cart:'1'});
    location.assign(cartAccount?next:'/baynana/account/?'+new URLSearchParams({section:'zamn',checkout:next}));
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
    if(event.key==='baynanaEmailAccount'||event.key===null)window.zamnStoreOwnership.invalidate();
    if(event.key!==key && event.key!==null)return;
    hideNotice();
    ++version;
    quote=null;
    restore();
    for(const slug of selected)if(owned(slug))selected.delete(slug);
    count();
    if(dialog.open && catalog && accountReady){summary.classList.remove("loading");refresh(false)}else if(dialog.open)open();
  });
  dialog.addEventListener('close',()=>{
    hideNotice();
    ++version;
    quoteRequest?.abort();
    if(cartPath()){
      if(history.state?.zamnCart)history.back();
      else history.replaceState(null,'','/');
    }
  });
  function fly(game,source=add,delay=0,last=true,origin=null){
    if(matchMedia('(prefers-reduced-motion: reduce)').matches || !source.animate)return;
    const cover=source===newButton && (document.querySelector('.games-new-row [data-game-slug="'+game.slug+'"] .weekly-cover')||document.querySelector('.games-new-row [data-game-slug="'+game.slug+'"] img'));
    const rect=cover && cover.getBoundingClientRect();
    const from=rect && rect.width && rect.top+rect.height/2<innerHeight && rect.top>0
      ?rect:origin||source.getBoundingClientRect();
    const to=trigger.getBoundingClientRect();
    const inDialog=dialog.open&&(!!origin||dialog.contains(source));
    const target=inDialog?el('.cart-title b').getBoundingClientRect():to;
    // A cold cover request can take longer than the entire flight.
    const tile=document.createElement('span');
    tile.className='cart-flight';
    tile.setAttribute('aria-hidden','true');
    tile.style.cssText='position:fixed;inset:0 auto auto 0;pointer-events:none;z-index:2147483646;display:grid;place-items:center;overflow:hidden;background:#612ba7;color:#ffe284';
    tile.innerHTML='<svg width="66%" height="66%" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4h3l3 12h10l2-8H7M14 3v8m-3-3 3 3 3-3"/><circle cx="10" cy="20" r="1"/><circle cx="18" cy="20" r="1"/></svg>';
    const art=new Image();
    art.alt='';
    art.style.cssText='width:100%;height:100%;object-fit:cover;display:block';
    art.onload=()=>tile.replaceChildren(art);
    art.src=cover?.currentSrc||game.squareImage||game.image;
    const size=Math.round(Math.min(116,Math.max(60,innerWidth*.049)));
    const half=size/2;
    tile.style.width=tile.style.height=size+'px';
    const x=Math.max(0,Math.min(innerWidth-size,from.left+from.width/2-half));
    const y=Math.max(0,Math.min(innerHeight-size,from.top+from.height/2-half));
    const endX=Math.max(0,Math.min(innerWidth-size,target.width?target.left+target.width/2-half:innerWidth/2-half));
    const endY=Math.max(2,Math.min(innerHeight-size,target.top+target.height/2-half));
    const bend=(x<innerWidth/2?1:-1)*Math.min(96,innerWidth*.16);
    const lift=Math.min(105,Math.max(18,(y-endY)*.4),Math.max(0,Math.min(y,endY)-8)+Math.abs(y-endY)/4);
    const frames=Array.from({length:41},(_,i)=>{
      const t=i/40,arc=4*t*(1-t);
      const left=x+(endX-x)*t+bend*arc,top=y+(endY-y)*t-lift*arc;
      const scale=.96+.29*Math.sin(t*Math.PI)-.76*t*t;
      return {transform:'translate3d('+left+'px,'+top+'px,0) scale('+scale+') rotate('+(-6*arc)+'deg)',
        opacity:Math.min(1,t*12,(1-t)*10)};
    });
    (inDialog?dialog:document.body).append(tile);
    const motion=tile.animate(frames,{duration:Math.min(1600,Math.max(1180,Math.hypot(endX-x,endY-y)*.78)),delay,fill:'both',easing:'cubic-bezier(.32,.06,.26,1)'});
    motion.oncancel=()=>tile.remove();
    motion.onfinish=()=>{
      tile.remove();
      if(last&&!inDialog)trigger.animate([{transform:'scale(1)'},{transform:'scale(1.13)'},{transform:'scale(1)'}],{duration:360,easing:'ease-out'});
    };
  }
  if(newButton)newButton.onclick=async()=>{
    if(newButton.dataset.waiting)return;
    if(accountReady&&!missingNew().length&&newGames.some(g=>!owned(g.slug)))return open();
    const chosen=newGames;
    if(!accountReady){
      newButton.dataset.waiting='1';
      count();
      const ready=await loadAccount();
      delete newButton.dataset.waiting;
      if(!ready)return;
      count();
      if(!newButton.isConnected)return;
    }
    if(chosen!==newGames && chosen.some(g=>!newGames.includes(g)))return;
    const pending=missingNew();
    if(!pending.length)return;
    ++version;
    if(!selected.size)suggestions=[];
    for(const game of pending)selected.add(game.slug);
    quote=null;
    save();
    if(dialog.open)return open();
    notifyAdded(selected.size-pending.length);
    pending.forEach((game,i)=>fly(game,newButton,i*210,i===pending.length-1));
  };
  add.onclick=()=>addProduct(add);
  async function addProduct(source){
    const game=window.ZAMN_CURRENT_GAME;
    if(!game||add.dataset.waiting)return;
    if(!accountReady){
      add.dataset.waiting='1';
      count();
      const ready=await loadAccount();
      delete add.dataset.waiting;
      add.disabled=false;
      if(!ready)return;
      count();
      if(game.slug!==window.ZAMN_CURRENT_GAME?.slug||owned(game.slug))return;
    }
    if(owned(game.slug))return sendGift(game.slug);
    if(selected.has(game.slug))return;
    ++version;
    if(!selected.size)suggestions=[];
    selected.add(game.slug);
    quote=null;
    save();
    if(dialog.open)return open();
    notifyAdded(selected.size-1);
    fly(game,source);
  };
  window.addEventListener('zamn-page-view',count);
  window.addEventListener('pageshow',event=>{
    if(!event.persisted)return;
    snapshot=null;
    restore();
    if(dialog.open)open();else loadAccount();
  });
  window.addEventListener('zamn-admin-games-changed',()=>window.zamnStoreOwnership.invalidate());
  restore();
  if(typeof IntersectionObserver!=="undefined")setupProductActions();
  watchWeekly();
  if(location.hash==='#cart')history.replaceState(null,'','/cart');
  if(cartPath())open();
  else {
    loadAccount();
    loadCatalog().catch(()=>{});
  }
})();
