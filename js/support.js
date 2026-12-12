(() => {
  'use strict';
  const adminPage = document.body.hasAttribute('data-zamn-admin');
  function loadWelcomePresence(){
    try{
      if(Number(localStorage.getItem('zamnWelcomeUntil'))>Date.now()){
        import('/js/zamn-welcome-presence.js?v=1').catch(()=>{});
      }
    }catch{}
  }
  loadWelcomePresence();
  window.addEventListener('storage',event=>{if(event.key==='zamnWelcomeUntil')loadWelcomePresence()});
  const $ = id => document.getElementById(id);
  const normalize = value => {
    let n=String(value||'').replace(/[٠-٩]/g,d=>'0123456789'['٠١٢٣٤٥٦٧٨٩'.indexOf(d)]).replace(/[۰-۹]/g,d=>'0123456789'['۰۱۲۳۴۵۶۷۸۹'.indexOf(d)]).replace(/\D/g,'');
    if(n.startsWith('00'))n=n.slice(2);if(/^05\d{8}$/.test(n))n='966'+n.slice(1);if(/^5\d{8}$/.test(n))n='966'+n;return n;
  };
  let authenticated=false,lastFocus=null,pollTimer=null,cursor=null,loading=false,sending=false,activeStatus='new',olderLoaded=false,inboxRevision=0;
  const inboxMessages=new Map();
  const relativeFormatter=new Intl.RelativeTimeFormat('ar',{numeric:'always'});
  const errors={message_processing:'رسالتك قيد الحفظ. انتظر قليلًا ثم حاول مجددًا.',invalid_fields:'تأكد من اسمك واكتب رسالة من 5 إلى 2000 حرف.',invalid_contact_phone:'أدخل رقم واتساب صحيحًا للتواصل معك.',rate_limited:'انتظر نصف دقيقة قبل إرسال رسالة أخرى.',support_not_configured:'الدعم داخل الموقع غير متاح حاليًا. تواصل معنا عبر واتساب.',service_unavailable:'تعذر الاتصال بالدعم الآن. حاول لاحقًا أو استخدم واتساب.',unauthorized:'سجّل دخولك بحساب إدارة زامن.'};
  async function api(method='GET',body=null,query=''){
    const response=await fetch('/api/support'+query,{method,credentials:'same-origin',cache:'no-store',headers:body?{'Content-Type':'application/json'}:{},...(body?{body:JSON.stringify(body)}:{})});
    let data;try{data=await response.json()}catch{throw Error('تعذر إرسال الرسالة الآن. اضغط «تواصل مع الدعم عبر واتساب» بالأسفل.')}
    if(!response.ok){const error=Error(errors[data.error]||'تعذر تنفيذ الطلب، حاول مجددًا.');error.code=data.error;throw error}return data;
  }
  function notice(id,message,error=false){$(id).textContent=message;$(id).dataset.error=String(error)}
  function openInbox(){
    if(authenticated)return;
    authenticated=true;
    $('adminGate').hidden=true;
    $('adminWorkspace').hidden=false;
    $('supportInbox').hidden=false;
    window.dispatchEvent(new CustomEvent('zamn-admin-session',{detail:{active:true}}));
    refreshInbox();
    clearInterval(pollTimer);
    pollTimer=setInterval(()=>{if(!document.hidden)refreshInbox()},30000);
  }
  function closeInbox(message){
    authenticated=false;
    inboxRevision++;
    clearInterval(pollTimer);
    inboxMessages.clear();
    cursor=null;
    olderLoaded=false;
    activeStatus='new';
    $('supportMessageList').replaceChildren();
    $('adminWorkspace').hidden=true;
    $('adminGate').hidden=false;
    $('adminGateMessage').textContent=message;
    window.dispatchEvent(new CustomEvent('zamn-admin-session',{detail:{active:false}}));
  }
  async function authenticateOwner(){
    if(!adminPage)return false;
    if(authenticated)return true;
    try{
      await api('GET',null,'?action=session');
      openInbox();
      return true;
    }catch(error){
      closeInbox(error.message);
      return false;
    }
  }
  function element(tag,text,className){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(className)e.className=className;return e}
  function relativeTime(timestamp,now=Date.now()){
    const time=Number(timestamp);if(!Number.isFinite(time)||time<=0)return 'وقت غير متاح';
    const seconds=Math.max(0,Math.floor((now-time)/1000));
    if(seconds<60)return 'الآن';
    const units=[['year',31536000],['month',2592000],['day',86400],['hour',3600],['minute',60]];
    const [unit,size]=units.find(([,size])=>seconds>=size);
    return relativeFormatter.format(-Math.floor(seconds/size),unit);
  }
  function groupedMessages(){
    const groups=[],recent=new Map();
    [...inboxMessages.values()].sort((a,b)=>Number(b.createdAt)-Number(a.createdAt)).forEach(message=>{
      const key=message.unavailable?message.id:JSON.stringify([normalize(message.phone),String(message.message||'').normalize('NFC').replace(/\s+/g,' ')]);
      const group=recent.get(key);
      if(group&&Number(group.createdAt)-Number(message.createdAt)<=120000){group.ids.push(message.id);if(message.status!=='done')group.status='new';}
      else{const entry={...message,status:message.status==='done'?'done':'new',ids:[message.id]};groups.push(entry);recent.set(key,entry);}
    });
    return groups;
  }
  function renderInbox(){
    const groups=groupedMessages(),visible=groups.filter(message=>message.status===activeStatus);
    const newCount=groups.filter(m=>m.status==='new').length;$('supportNewCount').textContent=String(newCount);$('supportNewTab').setAttribute('aria-label','رسائل جديدة: '+newCount);
    const doneCount=groups.filter(m=>m.status==='done').length;$('supportDoneCount').textContent=String(doneCount);$('supportDoneTab').setAttribute('aria-label','تم التعامل معها: '+doneCount);
    for(const [id,status]of [['supportNewTab','new'],['supportDoneTab','done']]){$(id).setAttribute('aria-selected',String(activeStatus===status));$(id).tabIndex=activeStatus===status?0:-1;}
    $('supportMessageList').setAttribute('aria-labelledby',activeStatus==='new'?'supportNewTab':'supportDoneTab');
    $('supportMessageList').replaceChildren();
    if(visible.length)visible.forEach(message=>$('supportMessageList').append(ticket(message)));
    else $('supportMessageList').append(element('p',activeStatus==='new'?'ما فيه رسائل جديدة حاليًا.':'الرسائل اللي تنهيها بتظهر هنا.','support-empty'));
    $('supportOlder').hidden=!cursor;
  }
  function ticket(message){
    const card=element('article',undefined,'support-ticket');card.dataset.status=message.status;card.dataset.messageId=message.id;
    if(message.unavailable){card.append(element('p',message.message));return card}
    const top=element('div',undefined,'support-ticket-top');top.append(element('strong',message.name));const date=element('time',relativeTime(message.createdAt));date.dataset.createdAt=String(message.createdAt);if(Number.isFinite(Number(message.createdAt)))date.dateTime=new Date(Number(message.createdAt)).toISOString();top.append(date);card.append(top);
    card.append(element('span','+'+message.phone,'support-phone'),element('small','رقم التواصل مع صاحب الرسالة'),element('p',message.message));
    if(message.page)card.append(element('small','أرسل من: '+message.page));
    const emailStatus=message.notification?.status;
    const emailLabels={accepted:'تم إرسال تنبيه البريد',failed:'تعذّر إرسال تنبيه البريد',not_configured:'تنبيه البريد غير مفعّل',pending:'تنبيه البريد قيد الإرسال'};
    if(emailLabels[emailStatus]){const emailNote=element('small',emailLabels[emailStatus],'support-email-status');emailNote.dataset.emailStatus=emailStatus;card.append(emailNote);}

    const actions=element('div',undefined,'support-ticket-actions');const wa=element('a','رد عبر واتساب','support-action support-whatsapp');wa.href='https://wa.me/'+message.phone+'?text='+encodeURIComponent('أهلًا '+message.name+'، معك دعم ألعاب زامن بخصوص رسالتك: '+message.message.slice(0,180));wa.target='_blank';wa.rel='noopener noreferrer';actions.append(wa);
    const done=element('button',message.status==='done'?'إعادة للرسائل الجديدة':'تم التعامل معها','support-action support-secondary');done.type='button';done.onclick=async()=>{done.disabled=true;try{const status=message.status==='done'?'new':'done';for(let i=0;i<message.ids.length;i+=100)await api('PATCH',{ids:message.ids.slice(i,i+100),status});inboxRevision++;message.ids.forEach(id=>{const old=inboxMessages.get(id);if(old)inboxMessages.set(id,{...old,status});});renderInbox();}catch(e){notice('supportInboxNotice',e.message,true)}finally{done.disabled=false}};actions.append(done);
    if(['failed','not_configured','pending'].includes(emailStatus)){const retry=element('button','إعادة إرسال تنبيه البريد','support-action support-secondary');retry.type='button';retry.onclick=async()=>{retry.disabled=true;try{const result=await api('PATCH',{action:'retry-notification',id:message.id});const old=inboxMessages.get(message.id);if(old)inboxMessages.set(message.id,{...old,notification:result.notification});inboxRevision++;renderInbox();}catch(error){notice('supportInboxNotice',error.message,true)}finally{retry.disabled=false}};actions.append(retry);}
    card.append(actions);return card;
  }
  async function refreshInbox(older=false){
    if(loading||!authenticated)return;loading=true;const revision=inboxRevision;
    try{
      const data=await api('GET',null,older&&cursor?'?before='+encodeURIComponent(cursor):'');
      if(revision!==inboxRevision)return;
      data.messages.forEach(message=>{if(message&&typeof message.id==='string')inboxMessages.set(message.id,message);});
      if(older)olderLoaded=true;if(older||!olderLoaded)cursor=data.nextCursor;
      renderInbox();
      notice('supportInboxNotice','الرسائل تتحدث تلقائيًا. الرد عبر واتساب، والرسائل المنتهية في القسم الثاني.'+(cursor?' تقدر تعرض رسائل أقدم بالأسفل.':''));
    }catch(error){
      if(error.code==='unauthorized') closeInbox(error.message);
      else notice('supportInboxNotice',error.message,true);
    }finally{loading=false}
  }
  function init(){
    if($('supportInbox'))return;
    if(!adminPage)return;
    const inbox=document.createElement('section');inbox.className='support-inbox';inbox.id='supportInbox';inbox.hidden=true;inbox.setAttribute('aria-labelledby','supportInboxTitle');inbox.innerHTML=`<div class="support-inbox-head"><h2 id="supportInboxTitle">رسائل العملاء</h2><div class="support-inbox-actions"><button class="support-action support-secondary" id="supportRefresh" type="button">تحديث الرسائل</button><button class="support-action support-secondary" id="supportAdminLogout" type="button">خروج الإدارة</button></div></div><p class="support-live" id="supportInboxNotice" role="status" aria-live="polite"></p><div class="support-tabs" role="tablist" aria-label="أقسام رسائل الدعم"><button type="button" role="tab" id="supportNewTab" aria-controls="supportMessageList" aria-selected="true"><span class="support-tab-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/></svg></span><span class="support-tab-copy"><strong>رسائل جديدة</strong><small>بانتظار المتابعة</small></span><span class="support-tab-count" id="supportNewCount">0</span></button><button type="button" role="tab" id="supportDoneTab" aria-controls="supportMessageList" aria-selected="false" tabindex="-1"><span class="support-tab-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="17" rx="3"/><path d="m8 12 3 3 5-6M8 2v4m8-4v4"/></svg></span><span class="support-tab-copy"><strong>تم التعامل معها</strong><small>رسائل مكتملة</small></span><span class="support-tab-count" id="supportDoneCount">0</span></button></div><div class="support-list" id="supportMessageList" role="tabpanel" aria-labelledby="supportNewTab"></div><button class="support-action support-secondary" id="supportOlder" type="button" hidden>رسائل أقدم</button>`;
    if(adminPage) {
      inbox.querySelector('h2').tabIndex=-1;
      ($('adminSupportPane') || $('adminWorkspace')).append(inbox);
    }
    window.ZamnSupport={authenticateOwner,request:api};
    for(const [id,status]of [['supportNewTab','new'],['supportDoneTab','done']])$(id).onclick=()=>{activeStatus=status;renderInbox();};
    document.querySelector('.support-tabs').onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();activeStatus=(e.key==='ArrowLeft'||e.key==='End')?'done':'new';renderInbox();$(activeStatus==='new'?'supportNewTab':'supportDoneTab').focus();};
    setInterval(()=>{if(!document.hidden&&!$('supportInbox').hidden)document.querySelectorAll('#supportInbox time[data-created-at]').forEach(el=>el.textContent=relativeTime(el.dataset.createdAt));},60000);
    $('supportRefresh').onclick=()=>refreshInbox();$('supportOlder').onclick=()=>refreshInbox(true);
    $('supportAdminLogout').hidden=true;
    $('adminLogout').addEventListener('click',async()=>{
      try{
        const response=await fetch('/api/baynana-email',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'logout'})});
        if(!response.ok)throw Error('تعذّر تسجيل الخروج.');
        for(const key of ['baynanaEmailAccount','baynanaEmailPlayerName','playerPhone','zamnPlayerProfile']) localStorage.removeItem(key);
        location.replace('/baynana/account/?section=zamn');
      }catch(error){notice($('adminLogoutNotice')?'adminLogoutNotice':'supportInboxNotice',error.message,true);}
    });
    $('adminGateRetry').addEventListener('click',authenticateOwner);
    authenticateOwner();

  }
  // Admin sections listen for the first session event from this deferred script.
  if(document.readyState==='loading'||(adminPage&&document.currentScript?.defer&&document.readyState==='interactive')){
    document.addEventListener('DOMContentLoaded',init,{once:true});
  }else init();
})();
