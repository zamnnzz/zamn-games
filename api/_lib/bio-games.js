const catalog=[
 ['guess','خمن المشهور','خمن المشهور من عينه أو صوته','guess-person','guess-person.webp'],
 ['zoom','زوم','خمّن الصورة قبل ما تتّضح','zoom','zoom.jpg'],
 ['letters','حروف وألوف','وصّل حروفك قبل الفريق الثاني','hrof','horof-bell-v2.webp'],
 ['family','فاميلي فيود','خمّن أكثر الإجابات شيوعًا','family','family-feud.webp'],
 ['million','من سيربح المليون','اختبر معلوماتك سؤال ورا سؤال','million','million.webp'],
 ['fawazeer','فوازير','فريقين وجرس وتحدّي سرعة','fwzr','fawazeer.webp'],
 ['photos','تحدي الصور','حلّ اللغز من الصورة','thdi','photos-1.webp'],
 ['link','خمن الرابط','وش يجمع الصور الأربع؟','link','guess-link-v2.webp'],
 ['mnana','من أنا؟','اسأل وخمّن من أنت','mnana','mn-ana-v2.webp'],
 ['unknown','الجواب المجهول','اكتب جواب يقنع الباقين','aljawab','aljawab-almajhool.webp'],
 ['atrsh','الأطرش','اقرأ الشفايف وخمّن الكلام','atrsh','alatrash-v3.webp'],
 ['top','توب تن','كم إجابة تعرف من العشرة؟','top10','top-ten-v2.webp']
].map(([id,name,description,path,image])=>({id,name,description,path:'/'+path,image:'/images/square/'+image}));
const ids=catalog.map(g=>g.id);
const valid=order=>Array.isArray(order)&&order.length<=ids.length&&new Set(order).size===order.length&&order.every(id=>ids.includes(id));
const key='zamnBioSettings/tiktok';
async function read(db){
 const stored=(await db.ref(key).get()).val();
 const order=stored?.empty===true?[]:valid(stored?.order)?stored.order:ids.slice();
 return {ok:true,catalog,order};
}
async function save(db,order){
 if(!valid(order))return false;
 await db.ref(key).set(order.length?{order}:{empty:true});
 return true;
}
module.exports={ids,read,save};
