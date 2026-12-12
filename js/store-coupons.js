(()=>{
 const host=document.getElementById('storeCoupons');
 if(!host)return;
 const money=v=>Number((v/100).toFixed(2))+' ر.س';
 let clock;
 function render({rows,now}){
   clearInterval(clock);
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
     ticks.push(()=>{
       if(!row.expiresAt){find('.z-time').textContent='عرض خاص';return}
       const left=Math.ceil((row.expiresAt-now-Date.now()+start)/1000);
       if(left<=0){ticket.remove();return}
       const h=Math.floor(left/3600),m=Math.floor(left/60)%60;
       find('.z-time').textContent='ينتهي خلال '+(h>=24?Math.floor(h/24)+' يوم و ':'')+(h?' '+h%24+' س و ':'')+(m||h?m+' د':left+' ث');
     });
     host.append(ticket);
   }
   const tick=()=>ticks.forEach(f=>f());
   tick();clock=setInterval(tick,1000);
 }
 let last='';
 async function load(){
   if(document.hidden)return;
   try{
     const r=await fetch('/api/game-access',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'store-coupons'}),cache:'no-store',signal:AbortSignal.timeout(6000)});
     if(!r.ok)throw Error();
     const data=await r.json(),key=JSON.stringify(data.rows);
     if(key!==last){render(data);last=key}
   }catch{host.replaceChildren();last='';clearInterval(clock)}
 }
 load();document.addEventListener('visibilitychange',load);setInterval(load,60000);
})();
