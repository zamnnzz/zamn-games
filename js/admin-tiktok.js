(()=>{
  const $=id=>document.getElementById(id), panel=$('tiktokLinks');
  const labels={games:'كل الألعاب',zoom:'زوم',fawazeer:'فوازير',letters:'حروف وألوف',million:'من سيربح المليون',packages:'الباقات',contact:'التواصل السابق',home:'الرئيسية السابقة',offer:'٣ ألعاب بسعر لعبتين',whatsapp:'واتساب'};
  const names={tiktok:'تيك توك',twitter:'تويتر',instagram:'إنستقرام'};
  const choices=[...$('socialChoices').querySelectorAll('button')];
  let selected='',url='',stats={},resetting=false;
  function show(source){
    selected=source;
    $('socialChoices').hidden=!!source;
    $('socialDetail').hidden=!source;
    $('ttEditor').hidden=!!source;
    url=source?'https://zamn.games/links/?s='+source:'';
    $('ttURL').value=url;
    $('socialName').textContent=source?names[source]:'';
    for(const id of ['ttMessage','ttResetNotice','ttLastReset','ttCards','ttRows'])$(id).replaceChildren();
    if(source&&stats[source])draw(stats[source]);
    if(source)$('socialName').focus();
  }
  for(const button of choices)button.onclick=()=>show(button.dataset.platform);
  $('socialBack').onclick=()=>{
    const previous=selected;show('');
    choices.find(b=>b.dataset.platform===previous)?.focus();
    refresh();
  };
  let active=false,revision=0;
  const format=n=>Number(n||0).toLocaleString('ar-SA');
  const cell=(tag,value)=>{const node=document.createElement(tag);node.textContent=value;return node};
  function draw({daily,total,resetAt}){
    $('ttLastReset').textContent=resetAt?'آخر تصفير '+new Date(resetAt).toLocaleString('ar-SA-u-ca-gregory',{timeZone:'Asia/Riyadh'}):'';
    const sum=o=>Object.keys(labels).reduce((s,k)=>s+(o[k]||0),0);
    const cards=[['زيارات اليوم',daily.visit],['كل الزيارات',total.visit],['ضغطات اليوم',sum(daily)],['كل الضغطات',sum(total)]];
    $('ttCards').replaceChildren(...cards.map(([title,value])=>{
      const box=document.createElement('div');box.append(cell('span',title),cell('strong',format(value)));return box;
    }));
    $('ttRows').replaceChildren(...Object.entries(labels).filter(([k])=>!['contact','home'].includes(k)||total[k]).sort(([a],[b])=>(total[b]||0)-(total[a]||0)).map(([key,label])=>{
      const tr=document.createElement('tr');tr.append(cell('td',label),cell('td',format(daily[key])),cell('td',format(total[key])));return tr;
    }));
  }
  let catalog=[],order=[],saved='',busy=false,session=0;
  function edit(){
    $('ttList').replaceChildren(...order.map((id,i)=>{
      const g=catalog.find(item=>item.id===id),row=cell('div',''),pic=document.createElement('img');
      pic.src=g.image;pic.alt='';row.append(pic,cell('strong',g.name));
      for(const [name,delta,label] of [['↑',-1,'رفع'],['↓',1,'خفض'],['إزالة',0,'إزالة']]){
        const b=cell('button',name);b.type='button';b.setAttribute('aria-label',label+' '+g.name);
        b.disabled=busy||i+delta<0||i+delta>=order.length;
        b.onclick=()=>{
          order.splice(i,1);if(delta)order.splice(i+delta,0,id);
          $('ttFeedback').textContent='';edit();
        };
        row.append(b);
      }
      return row;
    }));
    const available=catalog.filter(g=>!order.includes(g.id));
    $('ttGame').replaceChildren(...available.map(g=>new Option(g.name,g.id)));
    $('ttGame').disabled=$('ttAdd').disabled=busy||!available.length;
    $('ttSave').disabled=busy||!catalog.length||saved===JSON.stringify(order);
  }
  async function loadGames(){
    if(!active||panel.hidden||catalog.length||busy)return;
    const token=session;busy=true;
    try{
      const result=await window.ZamnSupport.request('GET',null,'?action=bio-games');
      if(token!==session)return;
      catalog=result.catalog;order=result.order;saved=JSON.stringify(order);
      for(const g of catalog)labels[g.id]=g.name;
    }catch{if(token===session)$('ttFeedback').textContent='تعذّر تحميل الألعاب، اضغط تحديث الأرقام.'}
    finally{if(token===session){busy=false;edit()}}
  }
  $('ttAdd').onclick=()=>{
    if(!active||busy||!$('ttGame').value)return;
    order.push($('ttGame').value);$('ttFeedback').textContent='';edit();
  };
  $('ttSave').onclick=async()=>{
    if(!active||busy||!catalog.length)return;
    const token=session;busy=true;edit();
    try{
      await window.ZamnSupport.request('POST',{action:'save-bio-games',order});
      if(token!==session)return;
      saved=JSON.stringify(order);$('ttFeedback').textContent='تم حفظ ألعاب البايو وترتيبها.';
    }catch{if(token===session)$('ttFeedback').textContent='تعذّر الحفظ. حاول مرة ثانية.'}
    finally{if(token===session){busy=false;edit()}}
  };
  async function refresh(){
    if(!active||panel.hidden||document.hidden)return;
    const id=++revision;await loadGames();if(id!==revision)return;
    $('ttStatus').textContent='جارٍ تحميل الأرقام…';
    try{
      const data=await window.ZamnSupport.request('GET',null,'?action=social-stats');
      if(id!==revision)return;
      stats=data.platforms;
      for(const button of choices)button.querySelector('strong').textContent=format(stats[button.dataset.platform].daily.visit);
      if(selected)draw(stats[selected]);
      $('ttStatus').textContent='آخر تحديث '+new Date().toLocaleTimeString('ar-SA',{timeZone:'Asia/Riyadh'});
    }catch{if(id===revision)$('ttStatus').textContent='تعذّر تحديث الأرقام. حاول مرة ثانية.'}
  }
  async function copy(){
    if(!active)return;
    try{await navigator.clipboard.writeText(url);$('ttMessage').textContent='تم نسخ الرابط'}
    catch{$('ttURL').select();$('ttMessage').textContent='الرابط محدد، انسخه يدويًا.'}
  }
  $('ttCopy').onclick=copy;
  $('ttShare').onclick=async()=>{
    if(!active)return;
    if(!navigator.share)return copy();
    try{await navigator.share({title:'ألعاب زامن',url})}catch(e){if(e.name!=='AbortError')await copy()}
  };
  $('ttRefresh').onclick=refresh;
  $('ttReset').onclick=async()=>{
    const button=$('ttReset'),notice=$('ttResetNotice');
    if(!active||!selected||resetting||!confirm('تصفير زيارات اليوم وإجمالي زيارات رابط '+names[selected]+'؟ ستبقى الضغطات وترتيب الألعاب كما هي. لا يمكن التراجع عن التصفير.'))return;
    const token=session;
    const source=selected;resetting=button.disabled=true;revision++;
    notice.textContent='جارٍ تصفير الزيارات…';
    try{
      const result=await window.ZamnSupport.request('POST',{action:'reset-social-visits',source,confirm:true});
      if(token!==session)return;
      if(!result.ok)throw Error();
      delete stats[source];
      choices.find(b=>b.dataset.platform===source).querySelector('strong').textContent='—';
      if(selected===source){
        notice.textContent='تم تصفير الزيارات. احتفظنا بجميع الضغطات.';
        $('ttCards').replaceChildren();
      }
      await refresh();
    }catch{if(token===session&&source===selected)notice.textContent='تعذّر تأكيد التصفير. حدّث الأرقام للتحقق.'}
    finally{if(token===session)resetting=button.disabled=false}
  };
  window.addEventListener('zamn-admin-session',e=>{
    active=e.detail?.active===true;revision++;session++;busy=false;catalog=[];order=[];saved='';edit();$('ttFeedback').textContent='';
    stats={};resetting=false;show('');for(const b of choices)b.querySelector('strong').textContent='—';
    $('ttReset').disabled=!active;$('ttResetNotice').textContent='';$('ttLastReset').textContent='';
    for(const id of ['ttCards','ttRows','ttMessage','ttStatus'])$(id).replaceChildren();
    refresh();
  });
  window.addEventListener('zamn-admin-view',()=>{show('');refresh()});
  document.addEventListener('visibilitychange',refresh);
  setInterval(refresh,30000);
})();
