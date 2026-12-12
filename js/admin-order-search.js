(() => {
  const form=document.getElementById('orderSearchForm');
  const output=document.getElementById('orderMatches');
  let generation=0;
  window.addEventListener('zamn-admin-session',()=>{
    generation++;
    form.reset();
    output.replaceChildren();
  });
  form.onsubmit=async event=>{
    event.preventDefault();
    const version=++generation;
    const ref=form.elements.reference.value.trim();
    output.textContent='جارٍ البحث…';
    try{
      const data=await window.ZamnSupport.request('GET',null,'?action=order-lookup&ref='+encodeURIComponent(ref));
      if(version!==generation)return;
      output.textContent=data.invalid?'انسخ رقم الطلب كاملًا من بطاقة الطلب.':!data.orders.length?'ما لقينا طلب بهذا الرقم.':data.orders.length>1?'تطابق أكثر من طلب. تأكد من البريد قبل المتابعة.':'';
      for(const order of data.orders){
        const card=document.createElement('article');
        card.className='admin-panel';
        const price=Number.isInteger(order.halalas)?(order.halalas/100).toFixed(2)+' ر.س':'';
        for(const text of [order.title+' · '+order.status,'رقم الطلب '+order.ref,order.email,order.method+' · '+price,
          order.date?new Date(order.date).toLocaleString('ar-SA-u-ca-gregory',{timeZone:'Asia/Riyadh'}):'',order.reason]){
          if(!text)continue;
          const line=document.createElement('p');
          line.textContent=text;
          card.append(line);
        }
        output.append(card);
      }
    }catch{
      if(version===generation)output.textContent='تعذّر البحث الآن. أعد المحاولة.';
    }
  };
})();
