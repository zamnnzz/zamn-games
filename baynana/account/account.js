(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  const params=new URLSearchParams(location.search);
  const zamn=params.get("section")==="zamn";
  const checkout=zamn?params.get("checkout"):null;
  const checkoutReturn=typeof checkout==="string"&&checkout.startsWith("/checkout/?")
    ?new URL(checkout,location.origin):null;
  const content=document.querySelector(".account-content");
  const sessionPanel=$("accountSessionPanel");
  const sessionStatus=$("accountSessionStatus");
  const sessionActions=$("accountSessionActions");
  const dashboard=$("sharedAccountDashboard");
  const profileEmail=$("baynanaProfileEmail");
  const logoutDialog=$("accountLogoutDialog");
  const recovery=$("recoverPurchases");
  const recoveryForm=$("purchaseRecoveryPhone");
  const recoveryStatus=$("recoveryStatus");
  const recoveryKey="zamnPurchaseRecoveryPending";
  let recoveringProfile;
  let currentProfile;

  function normalizeDigits(value){
    return value.replace(/[٠-٩۰-۹]/g,digit=>String("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹".indexOf(digit)%10)).replace(/\D/g,"");
  }

  const stage=$("baynanaEmailStage");
  const status=$("baynanaEmailStatus");
  const register=$("baynanaRegister");
  const login=$("baynanaLogin");
  const credentials=$("baynanaCredentialsForm");
  const verification=$("baynanaEmailCodeStage");
  const resetEmailForm=$("baynanaResetEmailForm");
  const resetPasswordForm=$("baynanaResetPasswordForm");
  const name=$("baynanaPlayerName");
  const email=$("baynanaPlayerEmail");
  const resetEmail=$("baynanaResetEmail");
  const newPassword=$("baynanaNewPassword");
  const welcomeConsent=$("zamnWelcomeConsent");
  const confirmNewPassword=$("baynanaConfirmNewPassword");
  const forgotPassword=$("baynanaForgotPassword");
  const password=$("baynanaPassword");
  const confirmation=$("baynanaConfirmPassword");
  const code=$("baynanaEmailCode");
  const submit=credentials.querySelector('[type="submit"]');
  const buttons=stage.querySelectorAll("button");
  const toggles=stage.querySelectorAll(".baynana-password-toggle");
  const errors={
    rate:"انتظر قليلًا ثم حاول مرة ثانية.",
    name:"اكتب اسم اللاعب، بحد أقصى ٤٠ حرفًا.",
    email:"أدخل بريدًا إلكترونيًا صحيحًا.",
    password:"استخدم كلمة مرور من ٨ إلى ١٢٨ حرفًا.",
    password_mismatch:"كلمتا المرور غير متطابقتين.",
    credentials:"البريد الإلكتروني أو كلمة المرور غير صحيحة. إذا سبق لك الدخول بالرمز فقط، اختر «سجّل جديد» لتعيين كلمة مرور.",
    account_exists:"يوجد حساب بهذا البريد. اختر «لدي حساب» لتسجيل الدخول.",
    code:"الرمز غير صحيح أو انتهت صلاحيته. يمكنك طلب رمز جديد.",
    challenge:"تغيّر طلب التحقق. ابدأ الطلب من جديد.",
    unavailable:"خدمة الحساب غير متاحة مؤقتًا. حاول مرة ثانية.",
    reset_expired:"انتهت مهلة تغيير كلمة المرور. اطلب رمز تحقق جديدًا."
  };
  let mode;
  let pending;
  let resetToken;
  let busy=false;
  let revision=0;

  $(zamn?"zamnAccountSection":"baynanaAccountSection").hidden=false;

  if(!zamn&&document.referrer){
    const source=new URL(document.referrer);
    if(source.origin===location.origin && source.pathname==="/baynana/" && !source.searchParams.has("account")){
      const back=$("baynanaAccountBack");
      if(source.searchParams.get("history")==="1") back.href="/baynana/?history=1";
      back.addEventListener("click",event=>{
        if(history.length<=1 || event.button!==0 || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        history.back();
      });
    }
  }

  function showPassword(toggle,visible){
    $(toggle.getAttribute("aria-controls")).type=visible?"text":"password";
    toggle.querySelector("use").setAttribute("href",visible?"#baynana-eye-closed":"#baynana-eye-open");
    toggle.setAttribute("aria-label",(visible?"إخفاء ":"إظهار ")+toggle.dataset.fieldLabel);
  }

  toggles.forEach(toggle=>{
    const field=$(toggle.getAttribute("aria-controls"));
    toggle.addEventListener("pointerdown",event=>{
      if(document.activeElement===field) event.preventDefault();
    });
    toggle.addEventListener("click",()=>showPassword(toggle,field.type==="password"));
  });

  const viewport=window.visualViewport;
  let viewportWidth=window.innerWidth;
  let fullHeight=viewport?.height??window.innerHeight;
  let fieldScrollTimer;
  let revealRequested=false;

  function revealFocusedField(){
    const height=viewport?.height??window.innerHeight;
    const width=window.innerWidth;
    const field=document.activeElement;
    const isEditing=field?.matches(".account-input")&&content.contains(field);
    const isZoomed=viewport&&Math.abs(viewport.scale-1)>.02;
    const coveredHeight=Math.max(0,document.documentElement.clientHeight-height);

    if(isZoomed){
      content.style.removeProperty("--keyboard-space");
      return;
    }
    if(width!==viewportWidth){
      viewportWidth=width;
      fullHeight=height;
    }else{
      fullHeight=Math.max(fullHeight,height);
    }

    // Some browsers shrink the layout. Others leave part of it under the keyboard.
    const keyboardOpen=isEditing&&Math.max(fullHeight-height,coveredHeight)>=100;
    if(keyboardOpen) content.style.setProperty("--keyboard-space",`${Math.ceil(coveredHeight+height/2)}px`);
    else content.style.removeProperty("--keyboard-space");
    if(!isEditing || !revealRequested) return;

    const top=viewport?.offsetTop??0;
    const bounds=field.getBoundingClientRect();
    const center=(bounds.top+bounds.bottom)/2;
    const fieldCenter=top+height*.45;
    const bottom=top+height;
    let offset=0;
    if(keyboardOpen&&center>fieldCenter+4) offset=center-fieldCenter;
    else if(bounds.bottom>bottom) offset=bounds.bottom-bottom+12;
    else if(bounds.top<top) offset=bounds.top-top-12;
    if(offset) window.scrollBy({top:offset,behavior:"instant"});
  }

  function scheduleFieldScroll(delay){
    revealRequested=true;
    clearTimeout(fieldScrollTimer);
    fieldScrollTimer=setTimeout(revealFocusedField,delay);
  }

  function keepManualScroll(){ revealRequested=false; }

  // Wait for native focus scrolling and keyboard resizing to settle before aligning the input.
  (viewport??window).addEventListener("resize",()=>scheduleFieldScroll(120),{passive:true});
  window.addEventListener("touchmove",keepManualScroll,{passive:true});
  window.addEventListener("wheel",keepManualScroll,{passive:true});
  content.addEventListener("focusin",event=>{
    if(event.target.matches(".account-input")) scheduleFieldScroll(32);
  });

  const nextField=new Map([[name,email],[email,password],[password,confirmation],[newPassword,confirmNewPassword]]);
  content.addEventListener("keydown",event=>{
    if(event.key!=="Enter" || event.isComposing || event.defaultPrevented) return;
    const next=nextField.get(event.target);
    if(!next || next.disabled) return;
    event.preventDefault();
    next.focus();
  });

  function selectMode(next,focus=true){
    mode=next;
    pending=resetToken=null;
    const signingUp=next==="register";
    const recovering=next==="reset";
    register.setAttribute("aria-pressed",String(signingUp));
    login.setAttribute("aria-pressed",String(!signingUp));
    verification.hidden=resetPasswordForm.hidden=true;
    resetEmailForm.hidden=!recovering;
    credentials.hidden=recovering;
    forgotPassword.hidden=signingUp;
    $("baynanaCredentialsTitle").textContent=signingUp?"إنشاء حساب":"تسجيل الدخول";
    $("baynanaNameField").hidden=!signingUp;
    name.disabled=!signingUp;
    name.required=signingUp;
    if (welcomeConsent) {
      $("zamnWelcomeConsentField").hidden=!(zamn&&signingUp);
      welcomeConsent.disabled=!(zamn&&signingUp);
      welcomeConsent.checked=false;
    }
    toggles.forEach(toggle=>showPassword(toggle,false));
    $("baynanaPasswordConfirmation").hidden=!signingUp;
    confirmation.disabled=!signingUp;
    confirmation.required=signingUp;
    password.value=confirmation.value=code.value=newPassword.value=confirmNewPassword.value="";
    password.autocomplete=signingUp?"new-password":"current-password";
    password.enterKeyHint=signingUp?"next":"go";
    if(signingUp) password.setAttribute("aria-describedby","baynanaPasswordHint");
    else password.removeAttribute("aria-describedby");
    submit.textContent=signingUp?"إرسال رمز التحقق":"تسجيل الدخول";
    status.textContent="";
    if(recovering) resetEmail.value=email.value;
    if(focus) (recovering?resetEmail:signingUp?name:email).focus();
  }

  function showAccount(profile,offerRecovery=false){
    revision++;
    if (zamn) window.ZamnWelcomePresence?.begin(profile.welcomeUntil);
    currentProfile=profile;
    localStorage.setItem("baynanaEmailAccount",profile.account);
    localStorage.setItem("baynanaEmailPlayerName",profile.name);
    stage.hidden=sessionPanel.hidden=true;
    if(zamn&&profile.admin&&!checkoutReturn&&params.get("account")!=="1"){
      location.replace("/admin/");
      return;
    }
    recovery.hidden=!offerRecovery;
    dashboard.hidden=offerRecovery;
    if(offerRecovery){
      sessionStorage.setItem(recoveryKey,profile.account);
      recoveringProfile=profile;
      $("recoveryTitle").focus();
    }else{
      recoveringProfile=null;
      sessionStorage.removeItem(recoveryKey);
      if(checkoutReturn?.origin===location.origin&&checkoutReturn.pathname==="/checkout/"){
        location.replace(checkoutReturn.pathname+checkoutReturn.search);
        return;
      }
      window.ZamnDashboard.show(profile,zamn);
      $("zamnAdminLink").hidden=!(zamn&&profile.admin);
      $("openPurchaseRecovery").hidden=!(zamn&&["available","rejected"].includes(profile.recoveryStatus));
      if(zamn){
        const messages={pending:"طلب استرجاع مشترياتك قيد المراجعة.",approved:"مشترياتك القديمة مرتبطة بحسابك.",rejected:"تم رفض طلب استرجاع المشتريات. تأكد من الرقم المستخدم عند الشراء."};
        $("sharedAccountStatus").textContent=messages[profile.recoveryStatus]||"";
      }
    }
  }

  function clearStoredAccount(){
    localStorage.removeItem("baynanaEmailAccount");
    localStorage.removeItem("baynanaEmailPlayerName");
    localStorage.removeItem("playerPhone");
    localStorage.removeItem("zamnPlayerProfile");
    sessionStorage.removeItem(recoveryKey);
  }

  function signedOut(){
    revision++;
    clearStoredAccount();
    recoveringProfile=null;
    currentProfile=null;
    recoveryForm.reset();
    recoveryStatus.textContent="";
    showLogin();
    selectMode("login",false);
  }

  function showLogin(){
    if(logoutDialog.open) logoutDialog.close();
    profileEmail.textContent="";
    sessionPanel.hidden=dashboard.hidden=recovery.hidden=true;
    stage.hidden=false;
  }

  function showSessionPanel(){
    if(logoutDialog.open) logoutDialog.close();
    profileEmail.textContent="";
    stage.hidden=dashboard.hidden=recovery.hidden=true;
    sessionActions.hidden=true;
    sessionStatus.textContent="جارٍ فتح حسابك…";
    sessionPanel.hidden=false;
  }

  async function restoreSession(){
    const current=++revision;
    const pendingAccount=sessionStorage.getItem(recoveryKey);
    showSessionPanel();
    try{
      const profile=await window.ZamnDashboard.request("/api/baynana-email",{action:"session",checkPurchaseRecovery:zamn,includeProfileEmail:!zamn},8000);
      if(revision!==current) return;
      showAccount(profile,zamn&&pendingAccount===profile.account&&profile.recoveryStatus==="available");
    }catch(error){
      if(revision!==current) return;
      if(error.status===401){
        if(localStorage.getItem("baynanaEmailAccount")) clearStoredAccount();
        sessionStorage.removeItem(recoveryKey);
        showLogin();
        return;
      }
      sessionStatus.textContent="تعذّر فتح حسابك الآن.";
      sessionActions.hidden=false;
    }
  }

  async function finishRecovery(skip){
    const profile=recoveringProfile;
    if(!profile||busy) return;
    if(skip){showAccount(profile);return;}
    const revisionAtStart=revision;
    busy=true;
    const controls=recoveryForm.querySelectorAll("button,input");
    controls.forEach(control=>control.disabled=true);
    recoveryStatus.textContent="جارٍ إرسال طلب الاسترجاع…";
    try{
      const result=await window.ZamnDashboard.request("/api/game-access",{action:"recover-purchases",emailAccount:profile.account,phone:$("recoveryPhone").value});
      if(revision!==revisionAtStart) return;
      recoveryForm.reset();
      recoveryStatus.textContent="";
      showAccount({...profile,recoveryStatus:result.recoveryStatus});
    }catch(error){
      if(revision!==revisionAtStart) return;
      if(error.status===401){ signedOut(); return; }
      const messages={
        invalid_phone:"أدخل رقم الجوال المستخدم عند الشراء.",
        recovery_retry_later:"تقدر ترسل طلب جديد بعد ١٥ دقيقة من قرار الطلب السابق."
      };
      recoveryStatus.textContent=messages[error.code]||"تعذّر إكمال الطلب. حاول مرة ثانية.";
    }finally{
      busy=false;
      controls.forEach(control=>control.disabled=false);
    }
  }

  recoveryForm.addEventListener("submit",event=>{
    event.preventDefault();
    finishRecovery(false);
  });
  $("skipPurchaseRecovery").addEventListener("click",()=>finishRecovery(true));
  $("openPurchaseRecovery").addEventListener("click",()=>{
    if(!currentProfile)return;
    recoveryStatus.textContent="";
    showAccount(currentProfile,true);
  });

  async function request(action,data,busyText){
    if(busy) return;
    busy=true;
    buttons.forEach(button=>button.disabled=true);
    status.textContent=busyText;
    let focus;
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),18000);
    try{
      const response=await fetch("/api/baynana-email",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({action,...data,checkPurchaseRecovery:zamn,includeProfileEmail:!zamn}),signal:controller.signal
      });
      const result=await response.json();
      if(!response.ok || !result.ok){
        status.textContent=errors[result.error]||"تعذّر إكمال الطلب. حاول مرة ثانية.";
        if(result.error==="name") focus=name;
        if(result.error==="code") focus=code;
        if(result.error==="reset_expired"){
          const previousEmail=pending.email;
          selectMode("reset",false);
          resetEmail.value=previousEmail;
          status.textContent=errors.reset_expired;
          focus=resetEmail;
        }
        return;
      }
      if(["register","resend","reset-send","reset-resend"].includes(action)){
        const recovering=mode==="reset";
        pending={email:data.email,challenge:result.challenge};
        $("baynanaVerificationTitle").textContent=recovering?"أدخل رمز استعادة كلمة المرور":"فعّل حسابك";
        $("baynanaVerificationMessage").textContent=recovering?"إذا كان البريد مرتبطًا بحساب، سيصلك رمز التحقق على":"أرسلنا رمز التحقق إلى";
        $("baynanaVerificationEmail").textContent=pending.email;
        verification.querySelector('[type="submit"]').textContent=recovering?"تحقق من الرمز":"تحقق وادخل اللعبة";
        credentials.hidden=resetEmailForm.hidden=true;
        verification.hidden=false;
        password.value=confirmation.value=code.value="";
        toggles.forEach(toggle=>showPassword(toggle,false));
        status.textContent=action==="resend"?"تم إرسال رمز تحقق جديد.":action==="reset-resend"?"تم طلب رمز تحقق جديد.":"";
        focus=code;
        return;
      }
      if(action==="reset-verify"){
        resetToken=result.resetToken;
        verification.hidden=true;
        resetPasswordForm.hidden=false;
        status.textContent=code.value="";
        focus=newPassword;
        return;
      }
      if(action==="reset-password"){
        email.value=pending.email;
        selectMode("login",false);
        status.textContent=zamn?"تم حفظ كلمة المرور الجديدة. سجّل دخولك بها.":"تم حفظ كلمة المرور الجديدة. ادخل بها إلى اللعبة.";
        focus=password;
        return;
      }
      password.value=confirmation.value=code.value="";
      showAccount(result,zamn&&action==="verify"&&!checkoutReturn&&result.recoveryStatus==="available");
    }catch{
      status.textContent=controller.signal.aborted
        ?"استغرق الطلب وقتًا طويلًا. حاول مرة ثانية."
        :"تعذّر الاتصال بالخادم. حاول مرة ثانية.";
    }finally{
      clearTimeout(timeout);
      busy=false;
      buttons.forEach(button=>button.disabled=false);
      focus?.focus();
    }
  }

  register.addEventListener("click",()=>selectMode("register"));
  login.addEventListener("click",()=>selectMode("login"));
  forgotPassword.addEventListener("click",()=>selectMode("reset"));
  resetEmailForm.addEventListener("submit",event=>{
    event.preventDefault();
    request("reset-send",{email:resetEmail.value.trim()},"جارٍ طلب رمز التحقق…");
  });
  resetPasswordForm.addEventListener("submit",event=>{
    event.preventDefault();
    if(newPassword.value!==confirmNewPassword.value){
      status.textContent=errors.password_mismatch;
      confirmNewPassword.focus();
      return;
    }
    request("reset-password",{email:pending.email,resetToken,password:newPassword.value,passwordConfirmation:confirmNewPassword.value},"جارٍ حفظ كلمة المرور…");
  });
  credentials.addEventListener("submit",event=>{
    event.preventDefault();
    const data={email:email.value.trim(),password:password.value};
    if(mode==="register"){
      data.name=name.value.trim();
      if(!data.name){
        status.textContent=errors.name;
        name.focus();
        return;
      }
      if(password.value!==confirmation.value){
        status.textContent=errors.password_mismatch;
        confirmation.focus();
        return;
      }
      data.passwordConfirmation=confirmation.value;
      if (zamn && welcomeConsent?.checked) data.welcomeConsent=true;
    }
    request(mode,data,mode==="register"?"جارٍ إرسال الرمز…":"جارٍ تسجيل الدخول…");
  });
  verification.addEventListener("submit",event=>{
    event.preventDefault();
    const entered=normalizeDigits(code.value);
    if(entered.length!==6){
      status.textContent="أدخل رمز التحقق المكوّن من ٦ أرقام.";
      code.focus();
      return;
    }
    request(mode==="reset"?"reset-verify":"verify",{...pending,code:entered},"جارٍ التحقق…");
  });
  $("baynanaResendCode").addEventListener("click",()=>request(mode==="reset"?"reset-resend":"resend",pending,"جارٍ طلب رمز جديد…"));
  selectMode("login",false);
  stage.querySelectorAll('button[type="submit"]').forEach(button=>button.disabled=false);
  window.ZamnDashboard.onLogout(signedOut);
  $("accountSessionRetry").addEventListener("click",restoreSession);
  $("accountSessionLogin").addEventListener("click",()=>{
    showLogin();
    selectMode("login");
  });
  window.addEventListener("pagehide",event=>{
    if(event.persisted&&stage.hidden){
      revision++;
      showSessionPanel();
    }
  });
  window.addEventListener("pageshow",event=>{
    if(event.persisted&&stage.hidden) restoreSession();
  });
  window.addEventListener("storage",event=>{
    if(event.key==="baynanaEmailAccount"&&(!dashboard.hidden||!recovery.hidden)) restoreSession();
  });
  restoreSession();
})();
