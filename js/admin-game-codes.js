(()=>{
  'use strict';
  const panel=document.getElementById('gameCodes');
  const form=panel.querySelector('form'), select=form.elements.game;
  const list=panel.querySelector('#gameCodeRows'), notice=panel.querySelector('#gameCodeStatus');
  const more=panel.querySelector('#codeMore'), refresh=panel.querySelector('#codeRefresh');
  const date=new Intl.DateTimeFormat('ar-SA-u-ca-gregory',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Riyadh'});
  let version=0, next=null, names=new Map(), busy=false;
  function make(tag,text){
    const el=document.createElement(tag);
    el.textContent=text;
    return el;
  }
  function card(row){
    const box=document.createElement('article');
    const head=document.createElement('div');
    const state=make('span',row.usedAt?'مستخدم':row.pending?'قيد التفعيل':'متاح');
    state.className=row.usedAt||row.pending?'taken':'available';
    head.append(make('strong',names.get(row.game)||row.game),state);
    const line=document.createElement('div');
    const code=make('code',row.code);
    code.dir='ltr';
    line.append(code);
    if(!row.usedAt&&!row.pending){
      const copy=make('button','نسخ');
      copy.type='button';
      copy.onclick=async()=>{
        try{await navigator.clipboard.writeText(row.code);copy.textContent='تم النسخ';setTimeout(()=>copy.textContent='نسخ',1800)}
        catch{
          if(!code.isConnected)return;
          const range=document.createRange();range.selectNodeContents(code);
          window.getSelection().removeAllRanges();window.getSelection().addRange(range);
          notice.textContent='حدّدنا الكود لك، انسخه يدويًا.';
        }
      };
      line.append(copy);
    }
    box.append(head,line,make('small','أُنشئ '+date.format(row.createdAt)));
    if(row.usedAt){
      const by=make('p','فعّله ');
      by.append(make('bdi',row.email||'بريد غير متوفر'),make('small',' · '+date.format(row.usedAt)));
      box.append(by);
    }
    return box;
  }
  function lock(value){
    busy=value;
    form.elements.codeLength.disabled=select.disabled=more.disabled=refresh.disabled=value;
    form.querySelector('button').disabled=value||!select.value;
  }
  async function run(operation,before=null){
    if(busy)return;
    const current=++version, create=operation==='create';
    lock(true);
    notice.textContent=create?'جارٍ توليد الكود…':'جارٍ التحميل…';
    try{
      const res=await fetch('/api/game-access',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:'admin-game-codes',operation,game:select.value,length:form.elements.codeLength.valueAsNumber,before})});
      if(!res.ok)throw Error(String(res.status));
      const data=await res.json();
      if(version!==current)return;
      if(create){
        if(!list.querySelector('article'))list.replaceChildren();
        list.prepend(card(data.row));
        notice.textContent='تم توليد كود '+names.get(data.row.game)+'، انسخه من أول السجل.';
        select.value='';
      }else{
        if(!before){
          const selected=select.value;
          names=new Map(data.games.map(g=>[g.slug,g.name]));
          select.replaceChildren(new Option('اختر اللعبة',''),...data.games.map(g=>new Option(g.name,g.slug)));
          select.value=names.has(selected)?selected:'';
          list.replaceChildren();
        }
        list.append(...data.rows.map(card));
        if(!list.childElementCount)list.append(make('p','ما ولّدت أي كود حتى الآن.'));
        next=data.next;more.hidden=!next;
        notice.textContent='';
      }
    }catch(error){
      if(version===current)notice.textContent=error.message==='403'?'سجّل الدخول بحساب الإدارة.':create?'تعذّر تأكيد الإنشاء. حدّث السجل قبل المحاولة مجددًا.':'تعذّر تحميل الأكواد. اضغط تحديث.';
    }finally{if(version===current)lock(false)}
  }
  select.onchange=()=>lock(busy);
  form.onsubmit=e=>{e.preventDefault();if(select.value)run('create')};
  more.onclick=()=>run('list',next);
  refresh.onclick=()=>run('list');
  function open(){if(!panel.hidden&&!document.getElementById('adminWorkspace').hidden)run('list')}
  window.addEventListener('zamn-admin-view',open);
  window.addEventListener('zamn-admin-session',()=>{
    version++;form.reset();list.replaceChildren();select.replaceChildren(new Option('اختر اللعبة',''));
    more.hidden=true;next=null;notice.textContent='';lock(false);open();
  });
})();
