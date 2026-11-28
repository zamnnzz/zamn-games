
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

  const GAMES = window.ZAMN_GAMES || [];
  const gamePath=g=>g?.path||("/game/"+g.slug);
  const CFG = window.ZAMN_FIREBASE_CONFIG || {};
  const countries = [
    {name:"السعودية",flag:"",code:"966",length:9},{name:"الإمارات",flag:"",code:"971",length:9},
    {name:"البحرين",flag:"",code:"973",length:8},{name:"الكويت",flag:"",code:"965",length:8},
    {name:"عمان",flag:"",code:"968",length:8},{name:"قطر",flag:"",code:"974",length:8},
    {name:"اليمن",flag:"",code:"967",length:9},{name:"الأردن",flag:"",code:"962",length:9},
    {name:"لبنان",flag:"",code:"961",length:8},{name:"سوريا",flag:"",code:"963",length:9},
    {name:"العراق",flag:"",code:"964",length:10},{name:"فلسطين",flag:"",code:"970",length:9},
    {name:"مصر",flag:"",code:"20",length:10},{name:"ليبيا",flag:"",code:"218",length:9},
    {name:"تونس",flag:"",code:"216",length:8},{name:"الجزائر",flag:"",code:"213",length:9},
    {name:"المغرب",flag:"",code:"212",length:9},{name:"موريتانيا",flag:"",code:"222",length:8},
    {name:"السودان",flag:"",code:"249",length:9},{name:"الصومال",flag:"",code:"252",length:8},
    {name:"جيبوتي",flag:"",code:"253",length:8},{name:"جزر القمر",flag:"",code:"269",length:7}
  ];

  let db=null, firebasePromise=null, phone="", playerName="", pendingPhone="", ownedCodes=[], pendingGame=null, trialTimer=null, playerTopTimer=null;
  const $ = id => document.getElementById(id);

  function loadScript(src){
    return new Promise((resolve,reject)=>{
      const old=[...document.scripts].find(s=>s.src===src);
      if(old){ if(window.firebase) resolve(); else old.addEventListener("load",resolve,{once:true}); return; }
      const s=document.createElement("script"); s.src=src; s.onload=resolve; s.onerror=reject; document.head.appendChild(s);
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
  function normalizeDigits(v){
    return String(v||"")
      .replace(/[٠-٩]/g,d=>"0123456789"["٠١٢٣٤٥٦٧٨٩".indexOf(d)])
      .replace(/[۰-۹]/g,d=>"0123456789"["۰۱۲۳۴۵۶۷۸۹".indexOf(d)])
      .replace(/[^0-9]/g,"");
  }

  function normalizeCode(v){ return normalizeDigits(v); }
  async function accessRequest(action, data={}){
    const response=await fetch('/api/game-access',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,phone,...data})});
    const result=await response.json().catch(()=>({}));
    if(!response.ok||!result.ok){
      if(result.error==='invalid_code')throw Error('الكود غير صحيح');
      if(result.error==='too_many_attempts')throw Error('محاولات كثيرة، انتظر قليلًا ثم حاول مجددًا');
      throw Error('تعذر الاتصال بخدمة التفعيل، حاول مجددًا');
    }
    return result;
  }
  async function loadOwnedGames(p){
    const result=await accessRequest('library',{phone:p});
    ownedCodes=Array.isArray(result.games)?result.games:[];
    renderLibrary();return ownedCodes;
  }
  function isOwned(game){return ownedCodes.includes(game.slug);}

  async function updatePresence(game=null,entryType=null){
    try{
      await ensureFirebase();
      let visitorId=localStorage.getItem("zamnVisitorId");
      if(!visitorId){ visitorId="v_"+Date.now()+"_"+Math.random().toString(36).slice(2); localStorage.setItem("zamnVisitorId",visitorId); }
      const ref=db.ref("analytics/online/"+visitorId);
      await ref.onDisconnect().remove();
      await ref.set({
        visitorId, phone:phone||null, playerName:playerName||null,
        currentGameId:game?.id||null,currentGameName:game?.name||null,
        entryType:entryType||null,lastActivity:firebase.database.ServerValue.TIMESTAMP
      });
    }catch(e){ console.warn("presence",e); }
  }
  async function registerGameEntry(game,entryType){
    try{
      await ensureFirebase();
      const log=db.ref("analytics/gameEntryLogs").push();
      const u={};
      u[`analytics/gameEntries/${game.id}/name`]=game.name;
      u[`analytics/gameEntries/${game.id}/count`]=firebase.database.ServerValue.increment(1);
      u[`analytics/gameEntries/${game.id}/lastEntryAt`]=firebase.database.ServerValue.TIMESTAMP;
      u[`analytics/gameEntryLogs/${log.key}`]={
        gameId:game.id,gameName:game.name,phone:phone||null,playerName:playerName||null,
        entryType,enteredAt:firebase.database.ServerValue.TIMESTAMP
      };
      await db.ref().update(u);
      await updatePresence(game,entryType);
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
        visitorId, sessionId, type, phone:phone||null, playerName:playerName||null,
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

  function showLogin(){
    modal("accountModal",true);
    if($("baynanaEmailStage")) $("baynanaEmailStage").hidden=true;
    $("loginStage").hidden=!!phone;
    $("nameStage").hidden=true;
    $("accountStage").hidden=!phone;
    if($("logoutBtn")) $("logoutBtn").hidden=!phone;
    if(phone){
      $("accountName").textContent=playerName||"لاعب";
      $("accountPhone").textContent="+"+phone;
      renderLibrary();
      prepareAccountActivation(pendingGame);
    }
  }

  function updateHomeLoginLabel(){
    const button=$("homeLogin");
    if(button) button.innerHTML=(phone?"العابي":"تسجيل الدخول")+' <span aria-hidden="true"><span class="z-icon z-icon-game" aria-hidden="true"></span></span>';
    if(phone && playerName) localStorage.setItem("zamnPlayerProfile",JSON.stringify({phone,name:playerName}));
    else localStorage.removeItem("zamnPlayerProfile");
    window.dispatchEvent(new Event("zamn-account-change"));
  }

  function ensureAccountActivationCard(){
    if($("accountActivationCard")) return;
    const stage=$("accountStage");
    if(!stage) return;
    const card=document.createElement("div");
    card.className="player-activation-card";
    card.id="accountActivationCard";
    card.innerHTML=`
      <div class="player-activation-icon" aria-hidden="true"><span class="z-icon z-icon-lock" aria-hidden="true"></span></div>
      <div class="player-activation-copy">
        <h3>أدخل كود اللعبة أو الباقة</h3>
        <p id="accountActivationHint">أدخل كود الشراء؛ كود اللعبة يفعّل لعبتها، وكود الباقة يفعّل جميع ألعابها.</p>
      </div>
      <div class="player-activation-row">
        <input autocomplete="one-time-code" class="player-login-input" id="accountGameCodeInput" inputmode="numeric" placeholder="كود اللعبة أو الباقة">
        <button class="player-activation-button" id="activateAccountCodeBtn" type="button">تفعيل الكود</button>
      </div>`;
    const libraryHeading=stage.querySelector(".player-library-heading");
    stage.insertBefore(card,libraryHeading||null);
  }

  function prepareAccountActivation(game=null){
    const hint=$("accountActivationHint");
    if(hint){
      hint.textContent=game
        ? `أدخل كود ${game.name} الذي استلمته بعد الشراء، وستُحفظ اللعبة في حسابك.`
        : "أدخل كود الشراء؛ كود اللعبة يفعّل لعبتها، وكود الباقة يفعّل جميع ألعابها.";
    }
  }

  async function login(){
    const c=countries[+$("countrySelect").value||0];
    const local=normalizeDigits($("phoneInput").value);
    if(local.length!==c.length){ message(`رقم ${c.name} يجب أن يكون ${c.length} أرقام`,"error"); return; }
    const full=c.code+local;
    if(full==="966591216299"){
      if(!window.ZamnSupport){ message("تعذر فتح إدارة الدعم، حدّث الصفحة","error"); return; }
      if(!await window.ZamnSupport.authenticateOwner()) return;
    }
    try{
      await ensureFirebase();
      const snap=await db.ref("customers/"+full+"/name").get();
      if(snap.exists() && String(snap.val()).trim()){
        phone=full; playerName=String(snap.val()).trim();
        localStorage.setItem("playerPhone",phone);
        await db.ref("customers/"+phone+"/lastLogin").set(Date.now());
        await loadOwnedGames(phone); await updatePresence();
        updateHomeLoginLabel(); showLogin(); message("تم تسجيل الدخول");
        if(full==="966591216299")modal("accountModal",false);
      }else{
        pendingPhone=full;
        $("loginStage").hidden=true; $("nameStage").hidden=false; $("accountStage").hidden=true;
      }
    }catch(e){ message(e.message||"تعذر تسجيل الدخول","error"); }
  }

  async function saveName(){
    const name=$("playerNameInput").value.trim();
    if(!name){ message("اكتب اسم اللاعب","error"); return; }
    if(!$("termsAgree").checked){ message("يجب الموافقة على التعهد أولاً","error"); return; }
    try{
      await ensureFirebase();
      await db.ref("customers/"+pendingPhone+"/name").set(name);
      await db.ref("customers/"+pendingPhone+"/agreeTerms").set(true);
      await db.ref("customers/"+pendingPhone+"/agreeTermsAt").set(Date.now());
      await db.ref("customers/"+pendingPhone+"/lastLogin").set(Date.now());
      phone=pendingPhone; playerName=name; pendingPhone="";
      localStorage.setItem("playerPhone",phone);
      await loadOwnedGames(phone); await updatePresence();
      updateHomeLoginLabel(); showLogin(); message("تم إنشاء الحساب");
      if(phone==="966591216299")modal("accountModal",false);
    }catch(e){ message(e.message||"تعذر الحفظ","error"); }
  }

  async function restoreLogin(){
    const saved=localStorage.getItem("playerPhone");
    if(!saved)return;
    if(saved==="966591216299" && (!window.ZamnSupport || !await window.ZamnSupport.authenticateOwner({prompt:false})))return;
    try{
      await ensureFirebase();
      const snap=await db.ref("customers/"+saved+"/name").get();
      if(snap.exists() && String(snap.val()).trim()){
        phone=saved; playerName=String(snap.val()).trim();
        await loadOwnedGames(phone); await updatePresence();
        updateHomeLoginLabel();
      }else {localStorage.removeItem("playerPhone");localStorage.removeItem("zamnPlayerProfile");}
    }catch(e){ console.warn(e); }
  }

  async function logout(){
    try{ await updatePresence(); }catch{}
    localStorage.removeItem("playerPhone");
    phone="";playerName="";ownedCodes=[];
    pendingGame=null; updateHomeLoginLabel();
    modal("accountModal",false); renderLibrary(); message("تم تسجيل الخروج");
  }

  function renderLibrary(){
    const box=$("ownedGamesList");
    const inline=$("ownedGamesInline");
    const owned=GAMES.filter(isOwned);

    const renderInto=(target,oldStyle=false)=>{
      if(!target)return;
      target.innerHTML="";
      if(!owned.length){
        target.innerHTML='<div class="z-empty">لا توجد العاب محفوظة في حسابك حتى الآن.</div>';
        return;
      }
      owned.forEach(g=>{
        const a=document.createElement("a");
        a.href=gamePath(g);
        if(oldStyle){
          a.className="player-library-game";
          a.innerHTML=`<div class="player-library-image-wrap"><img class="player-library-image" src="${g.squareImage||g.image}" alt="غلاف ${g.name}" width="512" height="512" decoding="async"></div><div class="player-library-game-info"><h4>${g.name}</h4><p>لعبة محفوظة في حسابك</p></div><span class="player-library-open">فتح</span>`;
        }else{
          a.className="owned-game-card";
          a.innerHTML=`<img src="${g.squareImage||g.image}" alt="غلاف ${g.name}" width="512" height="512" decoding="async"><div><strong>${g.name}</strong><span>فتح صفحة اللعبة ←</span></div>`;
        }
        target.appendChild(a);
      });
    };

    renderInto(box,false);
    renderInto(inline,true);
  }

  function currentGame(){ return window.ZAMN_CURRENT_GAME || null; }

  async function requestPlay(game){
    if(!game)return;
    if(game.directPlay===true){ openPlayer(game,"direct"); return; }
    if(!phone){
      pendingGame=game; showLogin(); message("سجل دخولك أولاً","error"); return;
    }
    try{await loadOwnedGames(phone);}catch{message('تعذر التحقق من ألعابك، حاول مجددًا','error');return;}
    if(isOwned(game)){ openPlayer(game,"owned"); return; }
    pendingGame=game;
    showLogin();
    prepareAccountActivation(game);
    $("accountGameCodeInput")?.focus();
    message("أدخل كود اللعبة لإضافتها إلى حسابك");
  }

  async function activateAccountCode(){
    if(!phone){ showLogin(); return; }
    const input=$("accountGameCodeInput");
    const entered=normalizeCode(input?.value);
    if(!entered){ message("أدخل كود اللعبة أو الباقة","error"); return; }
    try{
      const result=await accessRequest('activate',{code:entered});
      ownedCodes=result.games;renderLibrary();
      pendingGame=null;prepareAccountActivation();
      if(input)input.value='';message(result.activation?.type==='bundle'?`تم تفعيل ${result.activation.name} وإضافة ${result.activation.count} ألعاب إلى حسابك`:'تم حفظ اللعبة في حسابك');
    }catch(e){message(e.message||'تعذر حفظ الكود','error');}
  }

  async function verifyCode(){
    const game=pendingGame||currentGame();if(!game)return;
    if(!phone){modal('codeModal',false);showLogin();return;}
    const entered=normalizeCode($('gameCodeInput').value);
    if(!entered){message('أدخل كود اللعبة','error');return;}
    try{
      const result=await accessRequest('activate',{code:entered,slug:game.slug});
      ownedCodes=result.games;renderLibrary();
      modal('codeModal',false);message(result.activation?.type==='bundle'?`تم تفعيل ${result.activation.name} وإضافة ${result.activation.count} ألعاب إلى حسابك`:'تم حفظ اللعبة في حسابك');openPlayer(game,'owned');
    }catch(e){message(e.message||'تعذر حفظ الرمز','error');}
  }

  function openPlayer(game,entryType){
    modal("codeModal",false);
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
    iframe.src=game.playLink;
    registerGameEntry(game,entryType);
    if(Number(game.id)===9 && entryType==="owned"){
      iframe.onload=()=>{
        const origin="https://alatrash.oneapp.dev";
        const msg={type:"ZAMN_GAME_ACCESS",gameId:"deaf_party",role:"host"};
        [0,500,1500].forEach(ms=>setTimeout(()=>iframe.contentWindow?.postMessage(msg,origin),ms));
      };
    }else iframe.onload=null;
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
    updatePresence();
  }

  window.addEventListener('message',event=>{
    const iframe=$('gameIframe');
    if(event.origin!==location.origin||event.source!==iframe?.contentWindow)return;
    if(event.data?.type!=='ZAMN_EXIT_GAME'||event.data.slug!=='zoom'||currentGame()?.slug!=='zoom')return;
    closePlayer();
  });

  function startTrial(game){
    if(!game)return;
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
    ensureAccountActivationCard();
    const select=$("countrySelect");
    countries.forEach((c,i)=>{
      const o=document.createElement("option");o.value=i;o.textContent=`${c.flag} ${c.name} +${c.code}`;select.appendChild(o);
    });

    $("homeLogin")?.addEventListener("click",()=>{
      renderLibrary();
      showLogin();
    });
    const loginParams=new URLSearchParams(location.search);
    if(loginParams.get("section")==="baynana" && loginParams.get("login")==="email"){
      const emailStage=$("baynanaEmailStage");
      const emailStatus=$("baynanaEmailStatus");
      const backButton=document.querySelector('[data-close-modal="accountModal"]');

      $("accountModal").classList.add("baynana-email-account");
      modal("accountModal",true);
      const logo=document.createElement("img");
      logo.className="baynana-email-wordmark";
      logo.src="/baynana/assets/baynana-wordmark-v2.webp";
      logo.alt="بيننا تحدّي";
      $("accountTitle").replaceChildren(logo);
      $("loginStage").hidden=true;
      emailStage.hidden=false;
      $("baynanaPlayerName").focus();

      if(loginParams.get("embeddedAccount")!=="1"){
        backButton.addEventListener("click",()=>location.assign("/baynana/"),{once:true});
      }
      const nameInput=$("baynanaPlayerName");
      const emailInput=$("baynanaPlayerEmail");
      const codeInput=$("baynanaEmailCode");
      const codeStage=$("baynanaEmailCodeStage");
      const submit=emailStage.querySelector('[type="submit"]');
      const resend=$("baynanaResendCode");
      let busy=false;
      let resendUntil=0;
      let countdown;
      const digitsFormat=new Intl.NumberFormat("ar-SA");
      const boxes=[...emailStage.querySelectorAll(".baynana-email-code-boxes span")];
      function paintCode(){
        codeInput.value=codeInput.value.replace(/[٠-٩۰-۹]/g,(digit)=>
          String("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹".indexOf(digit)%10)).replace(/[^0-9]/g,"").slice(0,6);
        boxes.forEach((box,index)=>{box.textContent=codeInput.value[index]||"";});
      }
      function showCodeStep(){
        nameInput.readOnly=emailInput.readOnly=true;
        $("baynanaEmailDetails").hidden=true;
        $("baynanaEmailHeading").textContent="أدخل رمز التحقق";
        $("baynanaEmailDestination").textContent="أرسلنا الرمز إلى "+emailInput.value.trim();
        codeStage.hidden=false;
        codeInput.value="";
        paintCode();
        codeInput.focus();
      }
      codeInput.addEventListener("input",paintCode);
      codeInput.addEventListener("paste",(event)=>{
        if(!event.clipboardData) return;
        event.preventDefault();
        codeInput.value=event.clipboardData.getData("text").trim();
        paintCode();
      });
      function renderResend(){
        const seconds=Math.max(0,Math.ceil((resendUntil-Date.now())/1000));
        resend.disabled=busy||seconds>0;
        const remaining=seconds<60 ? digitsFormat.format(seconds)+" ث"
          : digitsFormat.format(Math.ceil(seconds/60))+" د";
        resend.textContent=seconds?"إعادة الإرسال خلال "+remaining:"إعادة إرسال الرمز";
        submit.disabled=busy||(codeStage.hidden&&seconds>0);
        submit.textContent=codeStage.hidden
          ? (seconds?"يمكن طلب الرمز خلال "+remaining:"إرسال رمز التحقق")
          : "تحقق وسجّل الدخول";
        if(!seconds) clearInterval(countdown);
      }
      function startResendTimer(seconds){
        resendUntil=Date.now()+seconds*1000;
        clearInterval(countdown);
        countdown=setInterval(renderResend,250);
        renderResend();
      }
      async function emailLogin(action,requestNew=false){
        if(busy||(action==="send"&&Date.now()<resendUntil)) return;
        const code=codeInput.value.trim().replace(/[٠-٩۰-۹]/g,(digit)=>
          String("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹".indexOf(digit)%10));
        emailStatus.hidden=false;
        if(action==="verify" && !/^[0-9]{6}$/.test(code)){
          emailStatus.textContent="أدخل رمز التحقق المكوّن من ٦ أرقام.";
          return;
        }
        busy=submit.disabled=true;
        renderResend();
        emailStatus.textContent=action==="send"?"جارٍ إرسال الرمز…":"جارٍ التحقق…";
        try{
          const response=await fetch("/api/baynana-email",{
            method:"POST",headers:{"Content-Type":"application/json"},
            body:JSON.stringify({action,name:nameInput.value,email:emailInput.value,code,resend:requestNew})
          });
          const result=await response.json();
          if(!response.ok || !result.ok){
            if(result.codePending && codeStage.hidden) showCodeStep();
            if(result.retryAfter>0) startResendTimer(result.retryAfter);
            emailStatus.textContent=result.error==="cooldown"?(result.codePending?"استخدم الرمز الموجود في بريدك.":"تقدر تطلب رمزًا جديدًا بعد انتهاء العدّاد.")
              :result.error==="quota"?"بلغ الإرسال الحد المؤقت. حاول بعد انتهاء العدّاد."
              :result.error==="code"?"الرمز غير صحيح أو انتهت صلاحيته."
              :"تعذّر إكمال الطلب. تأكد من البريد وحاول مرة ثانية.";
            return;
          }
          if(action==="send"){
            showCodeStep();
            startResendTimer(result.retryAfter ?? 30);
            emailStatus.textContent=result.codePending?"أدخل الرمز اللي وصلك. ما أرسلنا رمزًا جديدًا.":"تم إرسال رمز التحقق إلى بريدك.";
            return;
          }
          localStorage.setItem("baynanaEmailAccount",result.account);
          localStorage.setItem("baynanaEmailPlayerName",result.name);
          if(loginParams.get("embeddedAccount")==="1"){
            parent.postMessage({type:"zamn-email-login"},location.origin);
          }else{
            location.assign("/baynana/");
          }
        }catch{
          emailStatus.textContent="تعذّر الاتصال بالخادم. حاول مرة ثانية.";
        }finally{
          busy=false;
          renderResend();
        }
      }
      emailStage.addEventListener("submit",(event)=>{
        event.preventDefault();
        emailLogin(codeStage.hidden?"send":"verify");
      });
      resend.addEventListener("click",()=>emailLogin("send",true));
    }else if(loginParams.get("login")==="1"){
      renderLibrary(); showLogin();
      const clean=new URL(location.href);clean.searchParams.delete("login");history.replaceState(null,"",clean.pathname+clean.search+clean.hash);
    }
    $("phoneInput")?.addEventListener("input",(e)=>{
      const raw=e.target.value;
      // Keep Arabic/English numerals accepted; strip letters/symbols only.
      e.target.value=raw.replace(/[^0-9٠-٩۰-۹]/g,"");
    });
    $("gameCodeInput")?.addEventListener("input",(e)=>{
      e.target.value=e.target.value.replace(/[^0-9٠-٩۰-۹]/g,"");
    });
    $("accountGameCodeInput")?.addEventListener("input",(e)=>{
      e.target.value=e.target.value.replace(/[^0-9٠-٩۰-۹]/g,"");
    });
    $("accountGameCodeInput")?.addEventListener("keydown",(e)=>{
      if(e.key==="Enter") activateAccountCode();
    });
        $("loginBtn")?.addEventListener("click",login);
    $("saveNameBtn")?.addEventListener("click",saveName);
    $("logoutBtn")?.addEventListener("click",logout);
    $("activateAccountCodeBtn")?.addEventListener("click",activateAccountCode);
    $("openLibraryBtn")?.addEventListener("click",()=>{
      renderLibrary();
      const list=$("ownedGamesInline");
      if(list) list.scrollIntoView({behavior:"smooth",block:"start"});
    });

    $("ownedGamesInline")?.addEventListener("click",(e)=>{
      const link=e.target.closest("a[href]");
      if(!link)return;
      const href=link.getAttribute("href");
      const normalized=(href||"").replace(/\/$/,"")||"/";
      const game=GAMES.find(g=>gamePath(g).replace(/\/$/,"")===normalized);
      if(!game)return;
      e.preventDefault();
      modal("accountModal",false);
      history.pushState({},"",href);
      if(typeof window.openGame==="function"){
        window.openGame(game,false);
      }else{
        window.location.href=href;
      }
    });
    $("verifyCodeBtn")?.addEventListener("click",verifyCode);
    $("codeBuyBtn")?.addEventListener("click",()=>{ const g=pendingGame||currentGame(); if(g) window.open(g.buyLink,"_blank","noopener"); });
    $("closeGamePlayer")?.addEventListener("click",closePlayer);
    window.addEventListener("popstate",()=>{
      const overlay=$("gamePlayerOverlay");
      if(overlay && !overlay.hidden) closePlayer(false);
    });

    document.querySelectorAll("[data-close-modal]").forEach(b=>b.addEventListener("click",()=>modal(b.dataset.closeModal,false)));
    document.querySelectorAll(".z-modal").forEach(m=>m.addEventListener("click",e=>{if(e.target===m)m.hidden=true;}));

    $("gamePlayBtn")?.addEventListener("click",e=>{e.preventDefault();requestPlay(currentGame());},true);
    $("gameTrialBtn")?.addEventListener("click",e=>{e.preventDefault();startTrial(currentGame());},true);

    const accountReady=restoreLogin();
    accountReady.then(wireVisitorActivity);
    window.ZamnAccount={getCustomer:async()=>{await accountReady;return phone && playerName ? {phone,name:playerName} : null;}};
  }
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",init); else init();
})();
