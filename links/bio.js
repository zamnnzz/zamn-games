(()=>{
  const url='https://zamn.games/';
  const status=document.getElementById('shareStatus');
  let timer;
  document.getElementById('shareZamn').onclick=async()=>{
    if(navigator.share){
      try{await navigator.share({url});return}
      catch(error){if(error.name==='AbortError')return}
    }
    try{
      await navigator.clipboard.writeText(url);
      status.textContent='تم نسخ رابط زامن';
      clearTimeout(timer);
      timer=setTimeout(()=>status.textContent='',2200);
    }catch{window.prompt('انسخ رابط زامن',url)}
  };
})();
(()=>{
  const box=document.getElementById('bioGames');
  box.addEventListener('keydown',e=>{
    if(e.target!==box||!['ArrowRight','ArrowLeft'].includes(e.key)||!box.firstElementChild)return;
    e.preventDefault();
    box.scrollBy({left:(e.key==='ArrowLeft'?-1:1)*(box.firstElementChild.offsetWidth+10)});
  });
  let drag=null,suppress=false;
  box.addEventListener('pointerdown',e=>{
    suppress=false;
    if(e.pointerType!=='mouse'||e.button!==0)return;
    drag={x:e.clientX,offset:box.scrollLeft,id:e.pointerId};
  });
  window.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const delta=e.clientX-drag.x;
    if(!suppress&&Math.abs(delta)<5)return;
    if(!suppress){box.setPointerCapture(e.pointerId);box.classList.add('dragging');suppress=true}
    box.scrollLeft=drag.offset-delta;
  });
  function release(){
    drag=null;box.classList.remove('dragging');
    setTimeout(()=>{suppress=false},0);
  }
  window.addEventListener('pointerup',release);
  window.addEventListener('pointercancel',release);
  window.addEventListener('blur',release);
  box.addEventListener('click',e=>{if(suppress){e.preventDefault();e.stopPropagation()}},true);
  const last=box.querySelector('.all-tile');
  fetch('/api/support?action=bio-games',{cache:'no-store'}).then(r=>r.json()).then(({catalog,order})=>{
    const count=catalog.length.toLocaleString('ar-SA');
    document.querySelector('.all-games span').textContent='('+count+')';
    last.querySelector('small').textContent=count+' لعبة';
    const current=new Map([...box.querySelectorAll('a:not(.all-tile)')].map(a=>[a.dataset.go,a]));
    if([...current.keys()].join(',')===order.join(','))return;
    const cards=order.map(id=>{
      if(current.has(id))return current.get(id);
      const game=catalog.find(g=>g.id===id);
      const a=document.createElement('a'),img=document.createElement('img');
      a.href=game.path;a.dataset.go=id;img.fetchPriority='low';img.decoding='async';
      img.src=game.image;img.alt='';
      a.append(img,game.name);return a;
    });
    box.replaceChildren(...cards,last);
    box.scrollLeft=0;
  }).catch(()=>{});
  const source=new URLSearchParams(location.search).get('s');
  if(!['tiktok','twitter','instagram'].includes(source))return;
  const send=event=>fetch('/api/support',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action:'social-event',source,event}),keepalive:true}).then(r=>r.ok,()=>false);
  let started=false;
  function visit(){
    if(started||document.visibilityState!=='visible')return;
    started=true;
    const key='zamn-'+source+'-last', now=Date.now();
    try {
      const last=Number(localStorage.getItem(key));
      if(now>=last && now-last<1800000)return;
      localStorage.setItem(key,String(now));
    } catch {}
    send('visit').then(ok=>{
      if(!ok)try{if(localStorage.getItem(key)===String(now))localStorage.removeItem(key)}catch{}
    });
  }
  document.addEventListener('visibilitychange',visit);
  visit();
  document.addEventListener('click',e=>{const a=e.target.closest('[data-go]');if(a)send(a.dataset.go)});
})();
