// Both checkout and order history need the same customer-scoped metadata.
// Receipt files live separately and are never fetched here.
async function customerBankOrders(db,uid){
  if(!uid||typeof uid!=='string')throw Error('Missing account');
  const root=db.ref('zamnBankV1/orders');
  const owned=Object.create(null);
  function collect(snapshot){
    const rows=Object.entries(snapshot.val()||{});
    for(const [key,record] of rows)if(record?.uid===uid)owned[key]=record;
    return rows.length;
  }
  try{
    collect(await root.orderByChild('uid').equalTo(uid).get());
  }catch(error){
    // Some Realtime Database deployments lack the uid index. Page by the
    // built-in key index and retain only this customer's orders on the server.
    console.warn('Bank order query fallback',error?.code||'query_failed');
    let cursor;
    for(;;){
      const query=root.orderByKey();
      const page=await (cursor?query.startAfter(cursor):query).limitToFirst(200).get();
      if(collect(page)<200)break;
      let last;
      page.forEach(child=>{last=child.key});
      if(!last||cursor===last)throw Error('Invalid bank order cursor');
      cursor=last;
    }
  }
  return owned;
}
module.exports={customerBankOrders};
