(()=>{
 const host=document.getElementById('storeCoupons');
 if(!host)return;
 const money=v=>Number((v/100).toFixed(2))+' ر.س';
 let clock,refreshTimer,inFlight,refreshAt=0,last='',tick=()=>{};
 const visible=()=>!document.hidden&&!document.body.classList.contains('game-mode')&&!document.getElementById('gameCart')?.open;
 function render({rows,now}){
   clearTimeout(clock);
   const start=Date.now();
   const ticks=[];
   host.replaceChildren();
   for(const row of rows){
     const ticket=document.createElement('article');
     ticket.className='z-ticket';
     ticket.innerHTML=`
     <svg class="z-art" aria-hidden="true" viewBox="0 0 180 142" fill="none">
       <circle cx="88" cy="73" r="62" fill="#b391ff" opacity=".18"/>
       <path d="M12 30h20M22 20v20M146 107h22m-11-11v22" stroke="#fff0aa" stroke-width="5" stroke-linecap="round"/>
       <g transform="rotate(-14 90 70)" stroke="#2c124e" stroke-width="5" stroke-linejoin="round">
        <rect x="29" y="36" width="124" height="81" rx="17" fill="#ef8c27"/>
        <path d="M46 28H136Q153 28 153 45V55A13 13 0 0 0 153 81V91Q153 108 136 108H46Q29 108 29 91V81A13 13 0 0 0 29 55V45Q29 28 46 28Z" fill="#ffde71"/>
        <path d="M124 34v69" stroke-dasharray="6 6" stroke-width="3"/>
        <path d="M61 88L98 49" stroke-width="9" stroke-linecap="round"/>
        <circle cx="64" cy="54" r="9" fill="white"/><circle cx="96" cy="83" r="9" fill="white"/>
       </g><path d="M142 9l5 13 13 5-13 5-5 13-5-13-13-5 13-5Z" fill="white"/>
     </svg>
     <div class="z-offer"><div class="z-time"></div><h2></h2><div class="z-rule"></div></div>
     <div class="z-stub"><button type="button"><bdi dir="auto"></bdi><span>نسخ الكود</span></button></div>`;
     const find=s=>ticket.querySelector(s);
     find('h2').textContent='خصم '+(row.type==='percent'?row.value+'٪':money(row.value))+' على ألعاب زامن';
     find('.z-rule').textContent=[row.minimum?'للطلبات من '+money(row.minimum):'',row.cap?'بحد أقصى '+money(row.cap):'',row.perUser===1?'مرة لكل عميل':row.perUser?row.perUser+' مرات لكل عميل':''].filter(Boolean).join('  •  ')||'أدخل الكود عند الدفع';
     find('bdi').textContent=row.code;
     find('button').onclick=async()=>{
       try{await navigator.clipboard.writeText(row.code);find('span').textContent='تم النسخ ✓'}
       catch{const range=document.createRange();range.selectNodeContents(find('bdi'));const sel=getSelection();sel.removeAllRanges();sel.addRange(range);find('span').textContent='انسخ النص المحدد'}
     };
     const time=find('.z-time');
     if(!row.expiresAt)time.textContent='عرض خاص';
     else ticks.push(()=>{
       if(!ticket.isConnected)return Infinity;
       const ms=row.expiresAt-now-(Date.now()-start);
       if(ms<=0){ticket.remove();return Infinity}
       const left=Math.ceil(ms/1000);
       const h=Math.floor(left/3600),m=Math.floor(left/60)%60;
       const label='ينتهي خلال '+(h>=24?Math.floor(h/24)+' يوم و ':'')+(h?' '+h%24+' س و ':'')+(m||h?m+' د':left+' ث');
       if(time.textContent!==label)time.textContent=label;
       return left>=60?ms-(Math.floor(left/60)*60-1)*1000:ms-(left-1)*1000;
     });
     host.append(ticket);
   }
   tick=()=>{
     clearTimeout(clock);
     if(!visible()||!ticks.length)return;
     const next=Math.min(...ticks.map(f=>f()));
     if(Number.isFinite(next))clock=setTimeout(tick,Math.max(20,next));
   };
   tick();
 }
 async function load(){
   clearTimeout(refreshTimer);
   if(!visible()||inFlight)return;
   inFlight=true;
   try{
     const r=await fetch('/api/game-access',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'store-coupons'}),cache:'no-store',signal:AbortSignal.timeout(6000)});
     if(!r.ok)throw Error();
     const data=await r.json(),key=JSON.stringify(data.rows);
     if(key!==last){render(data);last=key}
   }catch{host.replaceChildren();last='';clearTimeout(clock);tick=()=>{}}
   finally{
     inFlight=false;
     refreshAt=Date.now()+60000;
     if(visible())refreshTimer=setTimeout(load,60000);
   }
 }
 function resume(){
   clearTimeout(refreshTimer);
   clearTimeout(clock);
   if(!visible())return;
   tick();
   const wait=refreshAt-Date.now();
   if(wait>0)refreshTimer=setTimeout(load,wait);
   else load();
 }
 document.addEventListener('visibilitychange',()=>{refreshAt=0;resume()});
 window.addEventListener('zamn-page-view',resume);
 document.addEventListener('close',e=>{if(e.target.id==='gameCart')resume()},true);
 window.addEventListener('pageshow',e=>{if(e.persisted)resume()});
 load();
})();
