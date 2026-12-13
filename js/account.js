
(() => {

  // Stable mobile/PWA viewport:
  // - keyboard resize must NOT shrink the game player and reveal the site behind it
  // - orientation/fullscreen changes DO refresh the stable screen size after settling
  let zamnViewportTimers=[];
  let zamnStableH=0;
  let zamnStableW=0;
  let zamnOrientationKey="";

  function currentViewport(){
    const vv=window.visualViewport;
    return {
      w:Math.round((vv && vv.width) || window.innerWidth || document.documentElement.clientWidth || 0),
      h:Math.round((vv && vv.height) || window.innerHeight || document.documentElement.clientHeight || 0)
    };
  }

  function orientationKey(){
    const v=currentViewport();
    return v.w>=v.h ? "landscape" : "portrait";
  }

  function applyStableViewport(force){
    const v=currentViewport();
    const key=orientationKey();

    if(force || !zamnStableH || key!==zamnOrientationKey){
      zamnOrientationKey=key;
      zamnStableW=v.w;
      zamnStableH=v.h;
    }else{
      // Width changes normally mean a real rotation/layout change.
      // A large height-only drop is usually the on-screen keyboard: ignore it.
      const widthChanged=Math.abs(v.w-zamnStableW)>40;
      const heightGrew=v.h>zamnStableH;
      if(widthChanged || heightGrew){
        zamnStableW=v.w;
        zamnStableH=v.h;
      }
    }

    if(zamnStableH>0){
      document.documentElement.style.setProperty("--zamn-viewport-height",zamnStableH+"px");
    }
  }

  function settleZamnViewport(force){
    zamnViewportTimers.forEach(clearTimeout);
    zamnViewportTimers=[];
    [0,70,180,360,700].forEach(ms=>{
      zamnViewportTimers.push(setTimeout(()=>applyStableViewport(!!force),ms));
    });
  }

  applyStableViewport(true);

  // Ordinary resize includes keyboard opening, so do not force a smaller height.
  window.addEventListener("resize",()=>settleZamnViewport(false),{passive:true});

  // Real orientation/fullscreen changes need a new stable baseline.
  window.addEventListener("orientationchange",()=>settleZamnViewport(true),{passive:true});
  document.addEventListener("fullscreenchange",()=>settleZamnViewport(true));

  if(window.visualViewport){
    window.visualViewport.addEventListener("resize",()=>settleZamnViewport(false),{passive:true});
    window.visualViewport.addEventListener("scroll",()=>applyStableViewport(false),{passive:true});
  }

  const CFG = window.ZAMN_FIREBASE_CONFIG || {};
  let db=null, firebasePromise=null, phone="", playerName="", analyticsId=null, accountRevision=0, trialTimer=null, playerTopTimer=null;
  const $ = id => document.getElementById(id);

  function loadScript(src){
    return new Promise((resolve,reject)=>{
      const old=[...document.scripts].find(s=>s.src===src);
      if(old){ if(window.firebase) resolve(); else old.addEventListener("load",resolve,{once:true}); return; }
      const s=document.createElement("script");
      s.fetchPriority="low";
      s.src=src;
      s.onload=resolve;
      s.onerror=reject;
      document.head.appendChild(s);
    });
  }
  async function ensureFirebase(){
    if(db) return db;
    if(firebasePromise) return firebasePromise;
    firebasePromise=(async()=>{
      await loadScript("https://www.gstatic.com/firebasejs/8.10.1/firebase-app.js");
      await loadScript("https://www.gstatic.com/firebasejs/8.10.1/firebase-database.js");
      if(!firebase.apps.length) firebase.initializeApp(CFG);
      db=firebase.database();
      return db;
    })();
    return firebasePromise;
  }

  function modal(id,show=true){ const el=$(id); if(el) el.hidden=!show; }
  function message(text,type="info"){
    const el=$("siteMessage"); if(!el)return;
    el.textContent=text; el.className="z-message "+(type==="error"?"error":"ok"); el.hidden=false;
    clearTimeout(message._t); message._t=setTimeout(()=>el.hidden=true,3500);
  }
  let libraryRequest;
  function accessRequest(){
    if(libraryRequest) return libraryRequest;
    const pending=fetch('/api/game-access',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action:'library'}),signal:AbortSignal.timeout(8000)
    }).then(async response=>{
      const result=await response.json().catch(()=>({}));
      if(!response.ok||!result.ok||!Array.isArray(result.games)){
        throw Object.assign(new Error(result.error),{status:response.status});
      }
      return result;
    }).finally(()=>{
      if(libraryRequest===pending) libraryRequest=null;
    });
    libraryRequest=pending;
    return pending;
  }
  let presenceRef, presenceConnected=false, presenceGame=null, presenceEntryType=null;

  function updatePresence(){
    if(!presenceConnected)return;
    const write=document.hidden ? presenceRef.remove() : presenceRef.set({
      visitorId:getAnalyticsVisitorId(), phone:phone||null, analyticsId,
      currentGameId:presenceGame?.id||null,currentGameName:presenceGame?.name||null,
      entryType:presenceEntryType,lastActivity:firebase.database.ServerValue.TIMESTAMP
    });
    write.catch(e=>console.warn("presence",e));
  }

  async function wirePresence(){
    try{
      const database=await ensureFirebase();
      // Separate page connections so closing one tab leaves the others online.
      presenceRef=database.ref("analytics/online").push();
      let connectionVersion=0;
      database.ref(".info/connected").on("value",async snapshot=>{
        const version=++connectionVersion;
        presenceConnected=false;
        if(!snapshot.val())return;
        try{
          await presenceRef.onDisconnect().remove();
          if(version!==connectionVersion)return;
          presenceConnected=true;
          updatePresence();
        }catch(e){ console.warn("presence",e); }
      });
      document.addEventListener("visibilitychange",updatePresence);
      setInterval(()=>{if(!document.hidden)updatePresence();},25000);
    }catch(e){ console.warn("presence",e); }
  }

  async function registerGameEntry(game,entryType){
    presenceGame=game;
    presenceEntryType=entryType;
    updatePresence();
    try{
      await ensureFirebase();
      const log=db.ref("analytics/gameEntryLogs").push();
      const u={};
      u[`analytics/gameEntries/${game.id}/name`]=game.name;
      u[`analytics/gameEntries/${game.id}/count`]=firebase.database.ServerValue.increment(1);
      u[`analytics/gameEntries/${game.id}/lastEntryAt`]=firebase.database.ServerValue.TIMESTAMP;
      u[`analytics/gameEntryLogs/${log.key}`]={
        gameId:game.id,gameName:game.name,phone:phone||null,analyticsId,
        entryType,enteredAt:firebase.database.ServerValue.TIMESTAMP
      };
      await db.ref().update(u);
    }catch(e){ console.warn("analytics",e); }
  }

  function getAnalyticsVisitorId(){
    let visitorId=localStorage.getItem("zamnVisitorId");
    if(!visitorId){
      visitorId="v_"+Date.now()+"_"+Math.random().toString(36).slice(2);
      localStorage.setItem("zamnVisitorId",visitorId);
    }
    return visitorId;
  }

  function safeTargetLabel(el){
    if(!el) return "";
    const aria=el.getAttribute?.("aria-label");
    const title=el.getAttribute?.("title");
    const txt=(el.textContent||"").replace(/\s+/g," ").trim();
    return String(aria||title||txt||el.id||el.tagName||"").slice(0,100);
  }

  async function logVisitorEvent(type,extra={}){
    try{
      await ensureFirebase();
      const visitorId=getAnalyticsVisitorId();
      const sessionId=sessionStorage.getItem("zamnSessionId") || ("s_"+Date.now()+"_"+Math.random().toString(36).slice(2));
      sessionStorage.setItem("zamnSessionId",sessionId);
      const ref=db.ref("analytics/sessionEvents/"+sessionId).push();
      await ref.set({
        visitorId, sessionId, type, phone:phone||null, analyticsId,
        path:location.pathname+location.search,
        title:document.title,
        viewport:Math.round(window.innerWidth||0)+"x"+Math.round(window.innerHeight||0),
        at:firebase.database.ServerValue.TIMESTAMP,
        ...extra
      });
    }catch(e){ console.warn("visitor event",e); }
  }

  function wireVisitorActivity(){
    let lastPath='',lastAt=0;
    const recordPage=()=>{const path=location.pathname;const now=Date.now();if(path===lastPath&&now-lastAt<1000)return;lastPath=path;lastAt=now;logVisitorEvent('pageview',{referrer:(document.referrer||'').slice(0,180)});};
    recordPage();
    window.addEventListener('zamn-page-view',recordPage);
    document.addEventListener("click",e=>{
      const el=e.target.closest?.("a,button,[role='button'],summary");
      if(!el) return;
      const payload={
        target:safeTargetLabel(el),
        element:(el.tagName||"").toLowerCase(),
        href:el.tagName==="A" ? String(el.getAttribute("href")||"").slice(0,220) : null
      };
      // Never capture input values, phone numbers, codes, or typed text.
      logVisitorEvent("click",payload);
    },{passive:true});
    window.addEventListener("popstate",recordPage,{passive:true});
  }

  function openSharedAccount(game=null){
    const query=new URLSearchParams({section:"zamn"});
    if(game) query.set("game",game.slug);
    location.assign("/baynana/account/?"+query);
  }

  function updateHomeLoginLabel(){
    const button=$("homeLogin");
    const signedIn=Boolean(localStorage.getItem("baynanaEmailAccount"));
    if(button) button.innerHTML=(signedIn?"حسابي":"تسجيل الدخول")+' <span aria-hidden="true"><span class="z-icon z-icon-game" aria-hidden="true"></span></span>';
    window.dispatchEvent(new Event("zamn-account-change"));
  }

  async function restoreLogin(){
    const revision=++accountRevision;
    const cached=localStorage.getItem("baynanaEmailAccount");
    updateHomeLoginLabel();
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),5000);
    try{
      const response=await fetch('/api/baynana-email',{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'session',includeAnalyticsId:true}),signal:controller.signal
      });
      const profile=response.ok?await response.json():null;
      if(revision!==accountRevision||localStorage.getItem("baynanaEmailAccount")!==cached)return;
      if(profile?.account){
        phone=profile.phone||"";
        playerName=profile.name||"";
        analyticsId=profile.analyticsId||null;
        localStorage.setItem("baynanaEmailAccount",profile.account);
        localStorage.setItem("baynanaEmailPlayerName",playerName);
        if(phone){
          localStorage.setItem("playerPhone",phone);
          localStorage.setItem("zamnPlayerProfile",JSON.stringify({phone,name:playerName}));
        }
      }else if(response.status===401){
        phone=playerName="";
        analyticsId=null;
        localStorage.removeItem("baynanaEmailAccount");
        localStorage.removeItem("baynanaEmailPlayerName");
      }
      if(cached!==localStorage.getItem('baynanaEmailAccount')&&window.zamnStoreOwnership){
        window.zamnStoreOwnership.invalidate();
        refreshProductAccess();
      }
      updateHomeLoginLabel();
    }catch{
      // The shared account page can open even when the session check is slow.
    }finally{
      clearTimeout(timer);
    }
  }

  function currentGame(){ return window.ZAMN_CURRENT_GAME || null; }

  const ownershipCards = document.querySelectorAll('#homeMain .game-card[data-game-slug]');
  function publishStoreLibrary(state, games = []){
    if(ownershipCards.length){
      window.dispatchEvent(new CustomEvent("zamn-store-library",{detail:{state,games}}));
    }
  }
  function updateOwnedCards(games, state = "ready"){
    const owned = new Set(games);
    for(const card of ownershipCards){
      const cover = card.querySelector('.game-image-box');
      if(!cover) continue;
      const badge = cover.querySelector('.game-owned-badge');
      const slug = card.dataset.gameSlug;
      if(!owned.has(slug)){
        if(badge){
          badge.remove();
          card.removeAttribute('aria-describedby');
        }
        continue;
      }
      if(badge) continue;
      const label = document.createElement('span');
      label.className = 'game-owned-badge';
      label.id = 'game-owned-' + slug;
      const check = document.createElement('span');
      check.setAttribute('aria-hidden','true');
      check.textContent = '✓';
      label.append(check, 'مملوكة');
      cover.append(label);
      card.setAttribute('aria-describedby',label.id);
    }
    publishStoreLibrary(state, games);
  }

  let productAccessRevision=0;
  async function refreshProductAccess(){
    const revision=++productAccessRevision;
    const game=currentGame();
    const update=window.setZamnProductAccess;
    const showProduct=Boolean(game && update && window.ZAMN_PRODUCT_DESIGNS?.[game.slug] && game.directPlay!==true);
    const showCards=!game && ownershipCards.length>0;
    const showOwnedCards=showCards && Boolean(localStorage.getItem("baynanaEmailAccount"));
    if(showCards && !showOwnedCards) updateOwnedCards([], "guest");
    const returningFromPurchase=Boolean(game && location.hash==='#purchase-confirmed');
    if(!showProduct && !showOwnedCards && !returningFromPurchase) return;
    const store=window.zamnStoreOwnership || (window.zamnStoreReady && await window.zamnStoreReady);
    if(revision!==productAccessRevision)return;
    if(returningFromPurchase)store?.invalidate();
    const cached=store?.current();
    if(showProduct&&!cached) update(game,"checking");
    if(showOwnedCards&&!cached) publishStoreLibrary("loading");
    try{
      if(cached && cached.until-Date.now()<15000 && !returningFromPurchase){
        store.refreshSoon();
      }
      const summary=cached || await store?.read();
      if(revision!==productAccessRevision)return;
      const {games,storeAvailable}=summary || await accessRequest();
      if(revision!==productAccessRevision) return;
      if(showProduct) update(game,games.includes(game.slug)?"owned":"available");
      if(showOwnedCards) updateOwnedCards(games, summary?.guest ? "guest" : storeAvailable===false ? "partial" : "ready");
      if(returningFromPurchase && games.includes(game.slug)){
        import('/checkout/purchase-feedback.js?v=1').then(({showPurchaseFeedback})=>{
          if(revision!==productAccessRevision) return;
          showPurchaseFeedback($("detailTitle"), games, 'تم الشراء، لعبتك جاهزة. اضغط «العب الآن» للبدء.');
        }).catch(()=>{});
      }
    }catch(error){
      if(revision!==productAccessRevision) return;
      if(showProduct) update(game,error.status===401?"available":"unavailable");
      if(showOwnedCards) updateOwnedCards([], error.status===401 ? "guest" : "error");
    }
  }

  async function requestPlay(game){
    if(!game)return;
    if(game.directPlay===true){ openPlayer(game,"direct"); return; }
    try{
      const {games}=await accessRequest();
      if(currentGame()?.slug!==game.slug) return;
      if(games.includes(game.slug)){
        window.setZamnProductAccess?.(game,"owned");
        openPlayer(game,"owned");
        return;
      }
      openSharedAccount(game);
    }catch(error){
      if(error.status===401){ openSharedAccount(game); return; }
      message('تعذّر التحقق من ألعاب حسابك. حاول مرة ثانية.','error');
    }
  }

  function openPlayer(game,entryType){
    // أثناء تشغيل اللعبة نُظهر مسار اللعبة القديم فقط، بدون تغيير رابط التشغيل نفسه.
    // صفحات /game/... تبقى خارج الـ sitemap ومعلّمة noindex كما هي.
    try{
      const legacyPath=game.playPath||"/game/"+game.slug;
      history.replaceState(history.state||{},"",legacyPath);
    }catch(_){}
    const overlay=$("gamePlayerOverlay"), iframe=$("gameIframe");
    $("playingGameName").textContent=game.name;
    $("trialCounter").textContent="";
    overlay.hidden=false; document.body.classList.add("player-open"); document.documentElement.classList.add("player-open"); settleZamnViewport(true);
    const playerTop = document.querySelector(".game-player-top");
    if(playerTop){
      playerTop.classList.remove("player-top-hidden");
      clearTimeout(playerTopTimer);
      playerTopTimer=setTimeout(()=>playerTop.classList.add("player-top-hidden"),5000);
    }
    if(game.slug==='guess-person'){
      sessionStorage.setItem('zamn-khmn-access',JSON.stringify({until:Date.now()+(entryType==='trial'?45000:12*60*60*1000)}));
    }
    if(game.slug==="alatrash" && entryType==="owned"){
      iframe.onload=()=>{
        const origin=new URL(game.playLink,location.href).origin;
        const msg={type:"ZAMN_GAME_ACCESS",gameId:"deaf_party",role:"host"};
        [0,500,1500].forEach(ms=>setTimeout(()=>iframe.contentWindow?.postMessage(msg,origin),ms));
      };
    }else iframe.onload=null;
    iframe.src=game.playLink;
    registerGameEntry(game,entryType);
  }

  function closePlayer(restorePath=true){
    sessionStorage.removeItem('zamn-khmn-access');
    clearInterval(trialTimer); trialTimer=null;
    // عند إغلاق اللعبة نرجع لصفحة المنتج المختصرة.
    try{
      const game=currentGame();
      if(restorePath!==false && game?.path) history.replaceState(history.state||{},"",game.path);
    }catch(_){}
    clearTimeout(playerTopTimer); playerTopTimer=null;
    const playerTop=document.querySelector(".game-player-top");
    if(playerTop) playerTop.classList.remove("player-top-hidden");
    $("gameIframe").src="about:blank"; $("gamePlayerOverlay").hidden=true;
    $("trialCounter").textContent=""; document.body.classList.remove("player-open"); document.documentElement.classList.remove("player-open"); settleZamnViewport(true);
    presenceGame=presenceEntryType=null;
    updatePresence();
  }

  window.addEventListener('message',event=>{
    const iframe=$('gameIframe');
    if(event.origin!==location.origin||event.source!==iframe?.contentWindow)return;
    if(event.data?.type!=='ZAMN_EXIT_GAME'||event.data.slug!=='zoom'||currentGame()?.slug!=='zoom')return;
    closePlayer();
  });

  function startTrial(game){
    if(!game || game.trialEnabled===false)return;
    if(localStorage.getItem(game.trialKey)){ message("انتهت التجربة المجانية لهذه اللعبة","error"); return; }
    localStorage.setItem(game.trialKey,"used");
    openPlayer(game,"trial");
    let t=45; $("trialCounter").textContent=`تجربة: ${t}ث`;
    clearInterval(trialTimer);
    trialTimer=setInterval(()=>{
      t--; $("trialCounter").textContent=`تجربة: ${t}ث`;
      if(t<=0){ closePlayer(); message("انتهت التجربة المجانية","error"); }
    },1000);
  }

  function init(){
    const loginParams=new URLSearchParams(location.search);
    $("homeLogin")?.addEventListener("click",event=>{
      const game=currentGame();
      if(event.currentTarget.matches('a[href]')){
        if(!game || event.button!==0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
      }
      openSharedAccount(game);
    });
    if(loginParams.get("login")==="1") openSharedAccount(currentGame());
    $("closeGamePlayer")?.addEventListener("click",closePlayer);
    window.addEventListener("popstate",()=>{
      const overlay=$("gamePlayerOverlay");
      if(overlay && !overlay.hidden) closePlayer(false);
    });

    document.querySelectorAll("[data-close-modal]").forEach(b=>b.addEventListener("click",()=>modal(b.dataset.closeModal,false)));
    document.querySelectorAll(".z-modal").forEach(m=>m.addEventListener("click",e=>{if(e.target===m)m.hidden=true;}));

    $("gamePlayBtn")?.addEventListener("click",e=>{e.preventDefault();requestPlay(currentGame());},true);
    $("gameTrialBtn")?.addEventListener("click",e=>{e.preventDefault();startTrial(currentGame());},true);

    window.addEventListener("zamn-page-view",refreshProductAccess);
    window.addEventListener("zamn-admin-games-changed",()=>queueMicrotask(refreshProductAccess));
    window.addEventListener("zamn-ownership-updated",refreshProductAccess);
    window.addEventListener("pageshow",event=>{if(event.persisted) refreshProductAccess();});
    const hadSavedAccount=Boolean(localStorage.getItem("baynanaEmailAccount"));
    refreshProductAccess();
    let accountReady=restoreLogin();
    if(ownershipCards.length && !hadSavedAccount){
      accountReady.then(()=>{
        if(!currentGame() && localStorage.getItem("baynanaEmailAccount")) refreshProductAccess();
      });
    }
    accountReady.then(wireVisitorActivity);
    accountReady.then(wirePresence);
    window.addEventListener("storage",event=>{
      if(event.key!==null&&event.key!=="baynanaEmailAccount")return;
      phone=playerName="";
      analyticsId=null;
      libraryRequest=null;
      updateOwnedCards([], "loading");
      queueMicrotask(refreshProductAccess);
      accountReady=restoreLogin();
      accountReady.then(updatePresence);
    });
    window.ZamnAccount={
      refreshProductAccess,
      getCustomer:async()=>{await accountReady;return phone && playerName ? {phone,name:playerName} : null;}
    };
  }
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",init); else init();
})();
