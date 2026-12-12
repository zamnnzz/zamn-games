(()=>{
  const form=document.querySelector('#couponEditor'),fields=form.elements;
  const list=document.querySelector('#couponList'),notice=document.querySelector('#couponStatus');
  const errors={missing:'الكوبون غير موجود.',full:'نفد عدد الاستخدامات.',conflict:'تعذّر حفظ التغيير. حدّث القائمة وحاول مجددًا.',code:'استخدم من ٣ إلى ٢٤ خانة من الحروف العربية أو الإنجليزية والأرقام. يُسمح بـ - و _ بعد أول خانة، بدون مسافات. نتجاهل التشكيل والتطويل.',amount:'راجع قيمة الخصم.',date:'أدخل عدد أيام صحيحًا.',limits:'حد العميل يتجاوز الحد الإجمالي.',duplicate:'هذا الرمز مستخدم. اختر رمزًا آخر.',expired:'انتهت صلاحية الكوبون.',forbidden:'سجّل دخولك بحساب الإدارة.'};
  const cents=n=>Math.round(Number(n)*100);
  function read(){
    const type=fields.kind.value;
    return {code:fields.code.value,type,value:type==='fixed'?cents(fields.amount.value):Number(fields.amount.value),minimum:cents(fields.minimum.value),cap:cents(fields.cap.value),
      days:Number(fields.days.value),perUser:Number(fields.perUser.value),globalLimit:Number(fields.globalLimit.value),visible:fields.visible.checked};
  }
  function setType(){
    const percent=fields.kind.value==='percent';
    Object.assign(fields.amount,{min:percent?'1':'0.01',max:percent?'99':'1000',step:percent?'1':'0.01'});
  }
  fields.kind.onchange=setType;
  setType();
  let clock;
  let version=0;
  async function request(operation,data={}){
    const response=await fetch('/api/game-access',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'admin-coupons',operation,...data})});
    const result=await response.json();
    if(!response.ok)throw new Error(result.error);
    return result;
  }
  function render({rows,now}){
    clearInterval(clock);
    const start=Date.now(),ticks=[];
    list.replaceChildren();
    if(!rows.length)list.textContent='ما عندك كوبونات حتى الآن.';
    for(const row of rows){
      const card=document.createElement('article'),code=document.createElement('bdi'),info=document.createElement('span'),button=document.createElement('button');
      code.textContent=row.code;
      const visible=document.createElement('button');
      visible.className=button.className='admin-button';
      if(row.active)button.classList.add('stop');
      visible.textContent=!row.active&&!row.visible?'إظهار عند التفعيل':row.visible?'إخفاء من المتجر':'إظهار في المتجر';
      visible.onclick=()=>run('visibility',{code:row.code,visible:!row.visible});
      button.textContent=row.active?'إيقاف فوري':'تفعيل';
      button.onclick=()=>run('toggle',{code:row.code,active:!row.active});
      card.append(code,info,visible,button);
      const tick=()=>{
        const left=Math.max(0,Math.ceil((row.expiresAt-now-Date.now()+start)/1000));
        const expired=row.expiresAt&&left===0,full=row.globalLimit&&row.used>=row.globalLimit;
        const time=[Math.floor(left/3600)%24,Math.floor(left/60)%60,left%60].map(n=>String(n).padStart(2,'0')).join(':');
        const state=expired?'منتهي':full?'نفد':row.active?'نشط':'متوقف';
        info.textContent=[row.type==='percent'?row.value+'٪':row.value/100+' ر.س',state,
          row.visible?(row.active&&!expired&&!full?'ظاهر في المتجر':'مخفي حتى التفعيل'):'مخفي عن المتجر',
          row.minimum?'من '+row.minimum/100+' ر.س':'',row.cap?'بحد أقصى '+row.cap/100+' ر.س':'',
          'الاستخدام '+(row.used||0)+' من '+(row.globalLimit||'غير محدود'),'لكل عميل '+(row.perUser||'غير محدود'),
          !expired&&row.expiresAt?'باقي '+Math.floor(left/86400)+' يوم '+time:''].filter(Boolean).join(' · ');
        button.hidden=visible.hidden=!!(expired||full);
      };
      tick();ticks.push(tick);
      list.append(card);
    }
    clock=setInterval(()=>ticks.forEach(fn=>fn()),1000);
  }
  async function run(operation,data){
    const current=++version;
    form.querySelector('button').disabled=true;
    list.querySelectorAll('button').forEach(b=>b.disabled=true);
    notice.textContent='جارٍ التحديث…';
    let saved=false;
    try{
      if(operation!=='list'){await request(operation,data);saved=true}
      if(current!==version)return;
      if(operation==='create'){form.reset();setType()}
      const result=await request('list');
      if(current!==version)return;
      render(result);
      notice.textContent=saved?'تم الحفظ':'';
    }catch(e){
      if(current===version)notice.textContent=saved?'تم الحفظ. حدّث الصفحة لعرض القائمة.':errors[e.message]||'تعذّر الاتصال. حدّث الصفحة وتحقق من القائمة.';
    }finally{
      if(current===version){
        form.querySelector('button').disabled=false;
        list.querySelectorAll('button').forEach(b=>b.disabled=false);
      }
    }
  }
  form.onsubmit=e=>{e.preventDefault();run('create',read())};
  function refresh(){if(!document.querySelector('#adminWorkspace').hidden&&!document.querySelector('#coupons').hidden)run('list')}
  window.addEventListener('zamn-admin-view',refresh);
  window.addEventListener('zamn-admin-session',()=>{version++;clearInterval(clock);list.replaceChildren();form.reset();setType();notice.textContent='';refresh()});
})();
