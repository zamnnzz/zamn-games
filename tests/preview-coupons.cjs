const fs=require('fs'),cp=require('child_process'),http=require('http'),root=process.cwd(),load=p=>require(root+'/'+p);
const {issue,redeem,used}=load('api/_lib/gifts'),{CODES}=load('api/_lib/activation-catalog');
const files=new Set(cp.execFileSync('git',['ls-files','-z'],{maxBuffer:20000000}).toString().split('\0').concat(['checkout/cart.css','checkout/cart.js','orders/orders.js','orders/style.css','orders/index.html']));
files.add('js/admin-coupons.js');
files.add('js/store-coupons.js');
files.add('checkout/offers.css');
const coupons=load('api/_lib/coupons');
const src=fs.readFileSync('tests/gifts.cjs','utf8');
const db=Function(src.slice(src.indexOf('function mockDb'),src.indexOf('// Exercise'))+'return mockDb()')();
const port=Number(process.env.ZAMN_PREVIEW_PORT||8784);
const orders=[],catalog={},products={},games=new Set();
(async()=>{
 const {checkoutProduct}=await import(root+'/api/_lib/zamn-checkout.mjs');
 for(const slug of Object.keys(load('api/_lib/zamn-stream-catalog.json'))){
  const item=products[slug]=checkoutProduct(slug);
  catalog[slug]={...item,contents:item.games,games:item.games.length>1?item.games.length:undefined,provider:'stream'};
 }
 await coupons.manage(db,{operation:'create',code:'ZAMN20',value:20,type:'percent',days:3,minimum:1100,cap:1000,perUser:1,globalLimit:50,visible:true},()=>{});
 http.createServer(async(req,res)=>{
 try{
 const url=new URL(req.url,'http://127.0.0.1:8784'),p=url.pathname==="/cart"?"index.html":decodeURIComponent(url.pathname.slice(1)).replace(/(^|\/)$/,'$1index.html');
 const json=(v,status=200)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(v))};
 if(p.startsWith('api/')){
 let raw='';for await(const b of req)raw+=b;
 const body=JSON.parse(raw||'{}'),product=body.product||url.searchParams.get('product'),item=checkoutProduct(product);
 if(body.action==='store-coupons')return json(await coupons.list(db,true));
 if(body.action==='coupon-preview'&&item){
   const result=await coupons.preview(db,'preview',item,body.code);
   return json(result,result.net?200:422);
 }
 if(body.action==='admin-coupons'&&p==='api/game-access'){
   if(req.headers.origin!=='http://127.0.0.1:'+port||req.headers.host!=='127.0.0.1:'+port)return json({},403);
   return await load('api/_lib/coupons').manage(db,body,(status,data)=>json(data,status));
 }
 const cart=load('api/_lib/cart');
 if(p==='api/zamn-stream' && (url.searchParams.has('cart')||url.searchParams.has('basket'))){
   const basket=url.searchParams.get('basket');
   const selection=url.searchParams.has('cart')?url.searchParams.get('cart').split(','):checkoutProduct(basket)?.games;
   const q=cart.cartQuote(selection,await cart.firstPurchase(db,'preview'));
   return q?json({...cart.summary(q),firstPurchase:await cart.firstPurchase(db,'preview')}):json({},422);
 }
 if(body.action==='cart-status'){
   const owned=body.product&&item?cart.conflicts(item.slug,item.games,[...games]):[...games];
   return json({ok:true,owned,firstPurchase:await cart.firstPurchase(db,'preview'),pending:[],pendingGifts:[]});
 }
 if(['bank-info','create'].includes(body.action)&&cart.isOffer(product)&&!await cart.firstPurchase(db,'preview'))return json({error:'price_changed'},409);
 if(['bank-info','create'].includes(body.action)&&item&&!body.gift&&cart.conflicts(item.slug,item.games,[...games]).length)return json({error:'already_owned'},409);
 if(body.action==='session')return json({ok:true,account:'email:preview',name:'حساب تجريبي'});
 if(item&&['bank-info','bank-submit','create'].includes(body.action)){
   const c=coupons.request(body,item);
   if(c===false)return json({error:'coupon_unavailable'},409);
   if(c){
     const key=body.action==='create'?'S_'+body.orderId:'B_preview';
     if(!await coupons.change(db,'preview',c,key,'hold'))return json({error:'coupon_unavailable'},409);
     if(body.action==='create')await coupons.settle(db,{account:'preview',coupon:c,halalas:c.net},key);
     if(body.action==='bank-submit'&&!await coupons.change(db,'preview',c,key,'receipt','demo'))return json({},409);
     item.halalas=c.net;
   }
 }
 if(body.action==='bank-submit'&&item){
   const ref=String(orders.length+1);
   orders.unshift({ref,games:item.games,title:item.name,date:Date.now(),halalas:item.halalas,gift:!!body.gift,status:'pending',method:'bank'});
   return json({ok:true,ref,status:'pending'});
 }
 if(body.action==='bank-info'&&item)return json({bank:{product,hold:'B_preview',halalas:item.halalas,token:'demo',name:'معاينة فقط',account:'000000',iban:'SA-DEMO'}});
 if(body.action==='activate'){
  const r=await redeem(db,'preview',String(body.code));
  if(r!=='ok')return json({error:r},409);
  for(const g in CODES)if(db.data.baynanaEmailPlayers.preview.games[CODES[g]])games.add(g);
 }
 if(['activate','orders','library'].includes(body.action)){
  const history=await Promise.all(orders.map(async o=>o.giftCode&&await used(db,o.giftCode)?{...o,giftUsed:true,giftCode:null}:o));
  return json({ok:true,games:[...games],orders:history});
 }
 if(req.method==='GET'&&p==='api/zamn-stream')return json({catalog,products:Object.keys(products)});
 if(req.method==='GET'&&p==='api/zamn-tabby')return json({product});
 if(body.action==='create'&&item){
  const o={ref:String(orders.length+1),games:item.games,title:item.name,date:Date.now(),halalas:item.halalas,gift:body.gift===true,status:'completed',method:p==='api/zamn-stream'?'stream':url.searchParams.has('tamara')?'tamara':'tabby'};
  if(o.gift){const updates={};o.giftCode=await issue(db,updates,'S',o.ref,'preview',item.games);await db.ref().update(updates)}else item.games.forEach(g=>games.add(g));
  await cart.redeemOffer(db,'preview',product,'preview:'+o.ref);
  orders.unshift(o);
  return json({state:'paid',product,gift:o.gift,games:o.gift?[]:item.games});
 }
 return json({},404);
 }
 if(p==='offer/index.html'){
   res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
   return res.end('<!doctype html><html lang="ar" dir="rtl"><meta name="viewport" content="width=device-width,initial-scale=1"><title>عرض زامن</title><link rel="stylesheet" href="/css/tajawal-local.css"><link rel="stylesheet" href="/checkout/offers.css"><body style="background:#f6f1ff;margin:12vh auto;padding:18px"><div id="storeCoupons"></div><script src="/js/store-coupons.js"></script></body></html>');
 }
 if(!files.has(p)||p.includes('..')||p.startsWith('.')||!p.match(/\.(html|css|js|svg|png|webp|jpg|jpeg|woff2?|ico|avif)$/))return json({},404);
 let b=fs.existsSync(p)?fs.readFileSync(p):cp.execFileSync('git',['show','HEAD:'+p],{maxBuffer:20000000});
 if(p==='admin/index.html')b=b.toString().replace(/<script defer src="\/js\/(?!admin-coupons|admin-layout).*?<\/script>/g,'').replace('id="adminWorkspace" hidden','id="adminWorkspace"').replace('id="adminGate"','id="adminGate" hidden').replace('لوحة الإدارة</h1>','إدارة تجريبية مؤقتة</h1>');
 if(p.endsWith('.html'))b=b.toString().replace(/<body[^>]*>/,'$&<div style="text-align:center;background:#ffedb5;color:#431f65;font:600 14px system-ui;padding:5px">معاينة محلية · الدفع تجريبي بدون خصم</div>');
 const ext=p.split('.').pop();
 res.writeHead(200,{'Content-Type':({js:'text/javascript',html:'text/html; charset=utf-8',css:'text/css',svg:'image/svg+xml',woff2:'font/woff2'})[ext]||'image/'+ext});res.end(b)
 }catch(e){console.error(e.message);res.writeHead(500);res.end()}
 }).listen(port,'127.0.0.1',()=>console.log('preview ready'));
})();
