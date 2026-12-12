const catalog = require('./zamn-stream-catalog.json');
const {BUNDLES} = require('./activation-catalog');
const bundles = new Map(Object.values(BUNDLES).map(b => ['bundle-'+b.id,b.games]));

async function customerOrders(db,uid) {
  const player = db.ref('baynanaEmailPlayers/'+uid);
  const sources = ['Stream','Tabby','Tamara'];
  const results = await Promise.all([
    ...sources.map(source=>player.child('zamn'+source+'Purchases').get()),
    require('./customer-bank-orders').customerBankOrders(db,uid)
  ]);
  const orders = [];
  results.forEach((snapshot,index)=>{
    const bank = index === sources.length;
    for (const [id,record] of Object.entries((bank?snapshot:snapshot.val()) || {})) {
      if (!record || (bank && record.uid !== uid)) continue;
      const product = record.product;
      const item = Object.hasOwn(catalog,product) ? catalog[product] : require('./cart').cartProduct(product,true);
      const status = !bank || record.status === 'approved' ? 'completed' :
        record.status === 'rejected' ? 'rejected' : 'pending';
      orders.push({
        id,type:bank?'B':['S','T','M'][index], method:bank?'bank':sources[index].toLowerCase(),
        title:record.title || item?.name || 'طلب زامن',
        halalas:Number.isSafeInteger(record.halalas)?record.halalas:null,
        date:(bank?record.createdAt:record.activatedAt)||null,
        reviewedAt:bank ? record.reviewedAt || null : null,
        reason:status==='rejected' ? record.reason || '' : '',
        games:bank ? record.games || [] : item?.games || bundles.get(product) || [product],
        ...(record.gift||record.giftCode?{gift:true,giftCode:record.giftCode||null}:{}),
        status
      });
    }
  });
  const history=[];
  for(const {type,id,...order} of orders.sort((a,b)=>a.date-b.date)){
    const ref=await require('./order-numbers').numberFor(db,type,id,uid);
    if(order.giftCode && await require('./gifts').used(db,order.giftCode)){
      order.giftUsed=true;
      delete order.giftCode;
    }
    history.push({...order,ref});
  }
  return history.reverse();
}
module.exports={customerOrders};
