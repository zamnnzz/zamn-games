(()=>{const params=new URLSearchParams(location.search),isGame=location.pathname.startsWith('/baynana'),context=isGame||params.get('section')==='baynana';if(!context)return;if(params.get('embeddedAccount')==='1')document.addEventListener('click',e=>{if(e.target.closest('[data-close-modal=accountModal]'))parent.postMessage({type:'zamn-close-account'},location.origin)});window.addEventListener('message',e=>{if(e.origin===location.origin&&e.source===document.getElementById('baynanaAccountFrame')?.contentWindow&&['zamn-close-account','zamn-email-login'].includes(e.data?.type)){document.getElementById('baynanaAccountFrame')?.remove();document.querySelector('.baynana-account-close')?.remove();if(e.data.type==='zamn-email-login'){location.replace('/baynana/')}}});document.documentElement.classList.add('challenge-context');if(params.get('embeddedAccount')==='1')document.documentElement.classList.add('challenge-auth');function init(){document.title='بيننا تحدّي';let icon=document.querySelector('link[rel="icon"]');if(!icon){icon=document.createElement('link');icon.rel='icon';document.head.append(icon)}icon.href='/baynana/assets/baynana-tab-geometric.png?v=2';icon.type='image/png';icon.setAttribute('sizes','64x64');document.querySelectorAll('.zamn-header-brand').forEach(brand=>{brand.setAttribute('aria-label','بيننا تحدّي');brand.innerHTML='<span class="baynana-header-logo" role="img" aria-label="بيننا تحدّي"><img src="/baynana/assets/baynana-wordmark-v2.webp" alt="" style="width:100%;height:100%;object-fit:contain"></span>'});document.querySelectorAll('.zamn-header-brand,.challenge-footer-brand>a:first-child').forEach(a=>{const brand=document.createElement('span');brand.className=a.className+' zamn-brand-static';brand.innerHTML=a.innerHTML;a.replaceWith(brand)});if(!isGame){const nav=document.querySelector('.zamn-section-nav');nav?.querySelectorAll('a').forEach(a=>{const active=a.getAttribute('href')==='/baynana/';a.classList.toggle('is-active',active);active?a.setAttribute('aria-current','true'):a.removeAttribute('aria-current')})}document.querySelectorAll('a[href]').forEach(a=>{const u=new URL(a.href,location.href);if(u.origin!==location.origin)return;if(['/about/','/contact/','/terms/','/privacy/','/blog/'].some(path=>u.pathname===path||u.pathname===path.slice(0,-1))){u.searchParams.set('section','baynana');a.href=u.href}if(a.classList.contains('legal-home'))a.href='/baynana/';if((a.classList.contains('zamn-header-login')||a.classList.contains('unified-header-login'))){a.href='/baynana/?account=1';if(isGame)setupAccountLink(a)}});if(isGame){
 const accountWanted=params.get('account')==='1';
 restoreEmailSession().then((signedIn)=>{
  if(signedIn===false&&accountWanted)openAccount();
 });
}
}
function setupAccountLink(link){
 const dialog=document.getElementById('baynanaProfileDialog');
 if(!dialog)return;
 const signedIn=()=>Boolean(localStorage.getItem('baynanaEmailAccount'));
 if(signedIn()){
  link.textContent='حسابي';
  link.href='#baynanaProfileDialog';
  link.setAttribute('aria-haspopup','dialog');
 }
 link.addEventListener('click',event=>{
  event.preventDefault();
  if(!signedIn()){
   openAccount();
   return;
  }
  dialog.querySelector('[data-profile-name]').textContent=localStorage.getItem('baynanaEmailPlayerName')||'';
  dialog.showModal();
  loadAccountProfile(dialog);
 });
 const logout=dialog.querySelector('[data-profile-logout]');
 logout.addEventListener('click',async()=>{
  const status=dialog.querySelector('.baynana-profile-logout + [role="status"]');
  logout.disabled=true;
  status.textContent='';
  try{
   const response=await fetch('/api/baynana-email',{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'logout'})
   });
   if(!response.ok)throw Error('logout_failed');
   localStorage.removeItem('baynanaEmailAccount');
   localStorage.removeItem('baynanaEmailPlayerName');
   location.replace('/baynana/');
  }catch{
   status.textContent='تعذّر تسجيل الخروج. حاول مرة أخرى.';
   logout.disabled=false;
  }
 });
}
async function loadAccountProfile(dialog){
 const email=dialog.querySelector('[data-profile-email]');
 const library=dialog.querySelector('[data-profile-games]');
 const status=dialog.querySelector('[data-profile-library-status]');
 email.textContent='';
 library.replaceChildren();
 library.hidden=true;
 status.textContent='جارٍ تحميل الحساب…';
 try{
  const response=await fetch('/api/baynana-email',{
   method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'profile'})
  });
  if(!response.ok)throw Error('profile_unavailable');
  const profile=await response.json();
  dialog.querySelector('[data-profile-name]').textContent=profile.name;
  email.textContent=profile.email||'سجّل الدخول مرة أخرى لتأكيد بريدك';
  email.dir=profile.email?'ltr':'rtl';
  if(!Array.isArray(profile.games)){
   status.textContent='المشتريات غير متاحة لهذا الحساب حاليًا.';
   return;
  }
  const owned=new Set(profile.games);
  for(const game of window.ZAMN_GAMES||[]){
   if(!owned.has(game.slug))continue;
   const item=document.createElement('li');
   item.textContent=game.name;
   library.append(item);
  }
  library.hidden=!library.childElementCount;
  status.textContent=library.hidden?'ما فيه مشتريات مرتبطة بهذا البريد حتى الآن.':'';
 }catch{
  status.textContent='تعذّر تحميل معلومات الحساب. حاول مرة ثانية.';
 }
}
async function restoreEmailSession(){
 try{
  const response=await fetch('/api/baynana-email',{
   method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'session'})
  });
  if(!response.ok)throw Error('session_unavailable');
  const session=await response.json();
  const previous=localStorage.getItem('baynanaEmailAccount');
  if(session.account){
   localStorage.setItem('baynanaEmailAccount',session.account);
   localStorage.setItem('baynanaEmailPlayerName',session.name);
  }else{
   localStorage.removeItem('baynanaEmailAccount');
   localStorage.removeItem('baynanaEmailPlayerName');
  }
  if(previous!==session.account){
   if(session.account||previous)location.reload();
   return null;
  }
  return Boolean(session.account);
 }catch{
  return Boolean(localStorage.getItem('baynanaEmailAccount'));
 }
}
function openAccount(){if(document.getElementById('baynanaAccountFrame'))return;const frame=document.createElement('iframe');frame.id='baynanaAccountFrame';frame.className='baynana-account-frame';frame.title='تسجيل الدخول إلى زامن';frame.src='/?login=email&section=baynana&embeddedAccount=1&v=192-otp-session';document.body.append(frame)}if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();})();