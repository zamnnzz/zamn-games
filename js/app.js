// Start fresh visits and reloads at the top, preserving anchors and Back navigation.
if(!location.hash && performance.getEntriesByType('navigation')[0]?.type==='reload' && 'scrollRestoration' in history){
  const previousRestoration=history.scrollRestoration;
  history.scrollRestoration='manual';
  window.scrollTo({top:0,behavior:'instant'});
  window.addEventListener('pageshow',()=>setTimeout(()=>{history.scrollRestoration=previousRestoration},0),{once:true});
}
const ZAMN_HOME_SEO = {"title":"ألعاب زامن | ألعاب جماعية للجمعات بدون تحميل","desc":"ألعاب جماعية عربية للعائلة والأصدقاء: حروف وألوف، فاميلي فيود، تحدي الصور وألعاب التخمين والخداع. اختر لعبة تناسب جمعتكم والعب من المتصفح بدون تحميل.","url":"https://zamn.games/","image":"https://zamn.games/images/share/zamn.webp","schema":{"@context":"https://schema.org","@graph":[{"@type":"WebSite","@id":"https://zamn.games/#website","name":"العاب زامن","alternateName":["ZAMN","زامن"],"url":"https://zamn.games/","inLanguage":"ar-SA"},{"@type":"Organization","@id":"https://zamn.games/#organization","name":"العاب زامن","alternateName":"ZAMN","url":"https://zamn.games/","logo":{"@type":"ImageObject","url":"https://zamn.games/favicon.png"}},{"@type":"WebPage","@id":"https://zamn.games/#webpage","url":"https://zamn.games/","name":"ألعاب زامن | ألعاب جماعية للجمعات بدون تحميل","description":"ألعاب جماعية عربية للعائلة والأصدقاء: حروف وألوف، فاميلي فيود، تحدي الصور وألعاب التخمين والخداع. اختر لعبة تناسب جمعتكم والعب من المتصفح بدون تحميل.","isPartOf":{"@id":"https://zamn.games/#website"},"about":{"@id":"https://zamn.games/#organization"},"inLanguage":"ar-SA","primaryImageOfPage":{"@type":"ImageObject","url":"https://zamn.games/images/share/zamn.webp","width":1200,"height":630,"caption":"ألعاب زامن"}},{"@type":"ItemList","name":"العاب زامن الجماعية","itemListElement":[{"@type":"ListItem","position":1,"name":"لعبة حروف","url":"https://zamn.games/hrof"},{"@type":"ListItem","position":2,"name":"تحدي الصور","url":"https://zamn.games/thdi"},{"@type":"ListItem","position":3,"name":"فوازير","url":"https://zamn.games/fwzr"},{"@type":"ListItem","position":4,"name":"خمن الرابط","url":"https://zamn.games/link"},{"@type":"ListItem","position":5,"name":"فاميلي فيود","url":"https://zamn.games/family"},{"@type":"ListItem","position":6,"name":"مين الأطرش في الزفة","url":"https://zamn.games/atrsh"},{"@type":"ListItem","position":7,"name":"لعبة توب تن","url":"https://zamn.games/top10"},{"@type":"ListItem","position":8,"name":"لعبة من أنا؟","url":"https://zamn.games/mnana"},{"@type":"ListItem","position":9,"name":"لعبة الجواب المجهول","url":"https://zamn.games/aljawab"},{"@type":"ListItem","position":10,"name":"خمن الشخصية","url":"https://zamn.games/guess-person"},{"@type":"ListItem","position":11,"name":"من سيربح المليون","url":"https://zamn.games/million"}]},{"@type":"FAQPage","@id":"https://zamn.games/#faq","mainEntity":[{"@type":"Question","name":"كيف أبدأ ألعب الالعاب؟","acceptedAnswer":{"@type":"Answer","text":"كل ما عليك هو فتح رابط الموقع من أي جهاز، سواء كان جوالًا أو جهازًا لوحيًا أو كمبيوتر، ثم تبدأ اللعب مباشرة دون الحاجة إلى تحميل أي تطبيق."}},{"@type":"Question","name":"هل الالعاب مجانية؟","acceptedAnswer":{"@type":"Answer","text":"يمكنك تجربة بعض الالعاب مجانًا لمدة محدودة، وبعد انتهاء الفترة التجريبية يمكنك شراء اللعبة أو الباقة المناسبة من متجرنا."}},{"@type":"Question","name":"كم عدد اللاعبين المطلوب؟","acceptedAnswer":{"@type":"Answer","text":"معظم العابنا تحتاج إلى لاعبين على الأقل، بينما تتطلب بعض الالعاب عددًا أكبر، وكلما زاد عدد المشاركين أصبحت اللعبة أكثر حماسًا ومتعة."}},{"@type":"Question","name":"هل أستطيع عرض اللعبة على التلفزيون؟","acceptedAnswer":{"@type":"Answer","text":"نعم، يمكنك تشغيل اللعبة على التلفزيون أو أي شاشة كبيرة، بينما يستخدم كل لاعب هاتفه للمشاركة حسب طريقة اللعبة."}},{"@type":"Question","name":"ما الفرق بين شراء لعبة واحدة وشراء الباقة؟","acceptedAnswer":{"@type":"Answer","text":"عند شراء لعبة واحدة تحصل على اللعبة التي اخترتها فقط، أما الباقة فتضم عدة العاب بسعر أقل من شراء كل لعبة بشكل منفصل، مما يمنحك خيارات أكثر وتوفيرًا أكبر."}},{"@type":"Question","name":"هل أحتاج إلى اشتراك شهري؟","acceptedAnswer":{"@type":"Answer","text":"لا، يتم الدفع مرة واحدة فقط عند شراء اللعبة، وبعدها تبقى متاحة في حسابك دون أي رسوم أو اشتراكات شهرية."}},{"@type":"Question","name":"إذا غيرت جوالي، هل أفقد مشترياتي؟","acceptedAnswer":{"@type":"Answer","text":"ادخل بنفس البريد اللي سجّلت به في زامن، وتلقى ألعابك مباشرة في «مشترياتي»."}},{"@type":"Question","name":"كيف يمكنني التواصل مع الدعم الفني؟","acceptedAnswer":{"@type":"Answer","text":"يمكنك التواصل مع فريق الدعم بسهولة عبر زر واتساب الموجود أسفل الصفحة، وسنساعدك في أي استفسار أو مشكلة تواجهك."}},{"@type":"Question","name":"هل لديكم لعبة حروف مع عزيز؟","acceptedAnswer":{"@type":"Answer","text":"لدينا لعبة حروف وألوف تعمل مباشرة من المتصفح دون الحاجة إلى تحميل أي تطبيق، ويمكن تشغيلها على التلفزيون واستخدامها في الجلسات والتحديات الجماعية. اللعبة مستقلة وليست إصدارًا رسميًا من برنامج حروف مع عزيز، ولا توجد أي علاقة أو شراكة بيننا وبين البرنامج أو مقدمه."}}]}]}};

const ZAMN_RELATED_GAMES = {"horof-bell":["fawazeer","family-feud","top-ten"],"photos-1":["guess-link","top-ten","family-feud"],"family-feud":["fawazeer","horof-bell","alatrash","top-ten"],"fawazeer":["horof-bell","family-feud","guess-link","top-ten"],"guess-link":["photos-1","fawazeer","family-feud","top-ten"],"alatrash":["family-feud","fawazeer","horof-bell","top-ten"],"top-ten":["guess-link","alatrash","family-feud"],"mn-ana":["top-ten","fawazeer","family-feud"],"aljawab-almajhool":["alatrash","top-ten","fawazeer"],"guess-person":["mn-ana","guess-link","family-feud"],"million":["horof-bell","top-ten","mn-ana"],"zoom":["photos-1","guess-link","guess-person"]};

function renderSeoRelated(game){
  const gamesBox=document.getElementById("seoRelatedGames");
  const articleBox=document.getElementById("horofBellArticleBox");
  if(!gamesBox || !game)return;

  gamesBox.innerHTML="";

  (ZAMN_RELATED_GAMES[game.slug]||[]).slice(0,3).forEach(slug=>{
    const g=(window.ZAMN_GAMES||[]).find(x=>x.slug===slug);
    if(!g)return;
    const a=document.createElement("a");
    a.className="seo-related-card";
    a.href=gamePath(g);
    a.innerHTML=`<img src="${g.squareImage || g.image}" alt="" loading="lazy" decoding="async"><span>${g.name}</span>`;
    gamesBox.appendChild(a);
  });

  if(articleBox){
    articleBox.hidden = game.slug !== "horof-bell";
  }
}


const ZAMN_BRAND_ICON = "/favicon-64.png";
function setPageIcon(iconUrl){
  const href=new URL(iconUrl||ZAMN_BRAND_ICON,location.origin).href;
  const matches=[...document.querySelectorAll('link[rel="icon"],link[rel="shortcut icon"]')];
  const link=matches.shift()||document.createElement("link");
  matches.forEach(duplicate=>duplicate.remove());
  link.rel="icon";
  if(link.href!==href){
    link.removeAttribute("type");
    link.removeAttribute("sizes");
    link.href=href;
  }
  if(!link.isConnected) document.head.appendChild(link);
}
function syncRouteIcon(){
  const game=gameByPath(location.pathname);
  setPageIcon(game ? game.squareImage||game.icon||game.image : ZAMN_BRAND_ICON);
}


const GAMES = window.ZAMN_GAMES || [];
const bySlug = slug => GAMES.find(g => g.slug === slug);
const gamePath = game => game?.path || `/game/${game.slug}`;
const gameByPath = pathname => {
  const normalized=(pathname||"/").replace(/\/$/,"") || "/";
  if(normalized==='/khmn')return bySlug('guess-person');
  const legacy=normalized.match(/^\/game\/([^/]+)$/);
  if(legacy)return bySlug(legacy[1])||null;
  return GAMES.find(g=>gamePath(g).replace(/\/$/,"")===normalized) || null;
};
const homeTitle = ZAMN_HOME_SEO.title;
const pageDescription = document.getElementById("pageDescription");
const canonicalLink = document.getElementById("canonicalLink");
const gameView = document.getElementById("gameView");

document.querySelector("button#browseBtn")?.addEventListener("click",()=>{
  document.getElementById("games-list")?.scrollIntoView({behavior:"smooth"});
});
const faqButtons=document.querySelectorAll(".faq-question");
faqButtons.forEach(btn=>btn.addEventListener("click",()=>{
  const item=btn.closest(".faq-item"), ans=item.querySelector(".faq-answer"), icon=item.querySelector(".faq-icon");
  const open=ans.classList.contains("open");
  document.querySelectorAll(".faq-answer.open").forEach(x=>x.classList.remove("open"));
  document.querySelectorAll(".faq-icon.open").forEach(x=>x.classList.remove("open"));
  faqButtons.forEach(button=>{
    const panel=document.getElementById(button.getAttribute("aria-controls"));
    if(!panel) return;
    const expanded=button===btn&&!open;
    button.setAttribute("aria-expanded",String(expanded));
    panel.setAttribute("aria-hidden",String(!expanded));
  });
  if(!open){ans.classList.add("open");icon.classList.add("open")}
}));

function setText(id, value){
  const el=document.getElementById(id);
  if(el) el.textContent=value || "";
}
function setStructuredData(data){
  const scripts=[...document.querySelectorAll('script#page-schema,script#mnAnaStructuredData,script#aljawabStructuredData')];
  const script=scripts.shift()||document.createElement("script");
  scripts.forEach(duplicate=>duplicate.remove());
  script.id="page-schema";
  script.type="application/ld+json";
  if(!script.isConnected) document.head.appendChild(script);
  script.textContent=JSON.stringify(data);
}
let gameProfiles;
let gameProfilesRequest;
function loadGameProfiles(){
  if(!gameProfilesRequest){
    gameProfilesRequest=fetch('/data/store-game-profiles.v1.json?v=20261206-faq-copy').then(response=>{
      if(!response.ok) throw new Error('Game profiles unavailable');
      return response.json();
    }).then(profiles=>{gameProfiles=profiles;})
      .catch(()=>{gameProfilesRequest=undefined;});
  }
  return gameProfilesRequest;
}

function setSEO(game,p={}){
  const productDesign=window.ZAMN_PRODUCT_DESIGNS?.[game.slug];
  const url=`https://zamn.games${gamePath(game)}`;
  document.title=p.title||game.seoTitle||`${game.name} | العاب زامن`;
  if(pageDescription) pageDescription.setAttribute("content",p.desc||game.seoDescription||game.description||"");
  if(canonicalLink) canonicalLink.setAttribute("href",url);
  document.querySelectorAll('link[rel="alternate"][hreflang]').forEach(link=>link.href=url);

  const setMeta=(selector,attr,value)=>{
    let el=document.querySelector(selector);
    if(!el){
      el=document.createElement("meta");
      if(selector.includes('property=')) el.setAttribute("property",selector.match(/property="([^"]+)"/)[1]);
      else el.setAttribute("name",selector.match(/name="([^"]+)"/)[1]);
      document.head.appendChild(el);
    }
    el.setAttribute(attr,value);
  };
  setMeta('meta[property="og:title"]',"content",p.title||game.name);
  setMeta('meta[property="og:description"]',"content",p.desc||game.description||"");
  setMeta('meta[property="og:url"]',"content",url);
  const imageUrl=new URL(game.shareImage||game.image, window.location.origin).href;
  setMeta('meta[property="og:image"]',"content",imageUrl);
  setMeta('meta[property="og:image:width"]',"content","1200");
  setMeta('meta[property="og:image:height"]',"content","630");
  setMeta('meta[property="og:image:type"]',"content","image/webp");
  setMeta('meta[property="og:image:alt"]',"content",`غلاف ${game.name} من العاب زامن`);
  setMeta('meta[name="twitter:card"]',"content","summary_large_image");
  setMeta('meta[name="twitter:title"]',"content",p.title||game.name);
  setMeta('meta[name="twitter:description"]',"content",p.desc||game.description||"");
  setMeta('meta[name="twitter:image"]',"content",imageUrl);
  setMeta('meta[name="twitter:image:alt"]',"content",`غلاف ${game.name} من العاب زامن`);

  setText("detailTitle",productDesign ? game.name : p.h1||game.name);
  if(p.schema) setStructuredData(p.schema);
  setText("gameSeoExampleTitle",p.exampleTitle||"");
  setText("gameSeoExampleText",p.example||"");
  const example=document.querySelector(".zamn-product-example");
  if(example) example.hidden=!p.example;
  const guideLink=document.getElementById("gameSeoGuideLink");
  if(guideLink){
    guideLink.hidden=Boolean((productDesign || game.slug==="zoom")&&!p.guide);
    guideLink.href=p.guide||"/blog";
    guideLink.textContent=productDesign ? "الشرح خطوة بخطوة" : `شرح ${game.name} خطوة بخطوة`;
  }
  setText("gameSeoHeading",`عن ${game.name}`);
  setText("gameSeoLead",p.lead||game.description||"");
  setText("gameSeoHowTitle",`كيف تلعب ${game.name}؟`);
  setText("gameSeoHowText",p.how||"ابدأ اللعبة من المتصفح واتبع التعليمات الظاهرة على الشاشة.");
  const playDetails=document.querySelector(".zamn-product-play-details");
  if(playDetails) playDetails.hidden=!p.how;
  const kw=document.getElementById("gameSeoKeywords");
  if(kw){kw.innerHTML="";(p.keywords||[]).forEach(x=>{const s=document.createElement("span");s.textContent=x;kw.appendChild(s);});}
  const fqTitle=document.getElementById("gameSeoFaqTitle");
  if(fqTitle) fqTitle.textContent=`الأسئلة الشائعة حول ${game.name}`;
  const fq=document.getElementById("gameSeoFaq");
  if(fq){
    fq.innerHTML="";
    (p.faq||productDesign?.faq||[]).forEach(([q,a])=>{
      const details=document.createElement("details"); details.className="game-seo-faq-item";
      const summary=document.createElement("summary"); summary.className="game-seo-faq-question";
      const text=document.createElement("span"); text.className="game-seo-faq-question-text"; text.textContent=q;
      const icon=document.createElement("span"); icon.className="game-seo-faq-icon"; icon.setAttribute("aria-hidden","true");
      const answer=document.createElement("div"); answer.className="game-seo-faq-answer";
      const para=document.createElement("p"); para.textContent=a;
      summary.append(text,icon); answer.appendChild(para); details.append(summary,answer); fq.appendChild(details);
    });
  }
}
function resetSEO(){
  document.title=ZAMN_HOME_SEO.title;
  if(pageDescription) pageDescription.setAttribute("content",ZAMN_HOME_SEO.desc);
  if(canonicalLink) canonicalLink.setAttribute("href",ZAMN_HOME_SEO.url);
  document.querySelectorAll('link[rel="alternate"][hreflang]').forEach(link=>link.href=ZAMN_HOME_SEO.url);
  const values={"og:title":ZAMN_HOME_SEO.title,"twitter:title":ZAMN_HOME_SEO.title,"og:description":ZAMN_HOME_SEO.desc,"twitter:description":ZAMN_HOME_SEO.desc,"og:url":ZAMN_HOME_SEO.url,"og:image":ZAMN_HOME_SEO.image,"twitter:image":ZAMN_HOME_SEO.image,"og:image:alt":"ألعاب زامن","twitter:image:alt":"ألعاب زامن"};
  for(const [key,value] of Object.entries(values)){
    let el=document.querySelector(`meta[property="${key}"],meta[name="${key}"]`);
    if(!el){el=document.createElement("meta");el.setAttribute(key.startsWith("og:")?"property":"name",key);document.head.appendChild(el);}
    el.setAttribute("content",value);
  }
  setStructuredData(ZAMN_HOME_SEO.schema);
}

function renderShots(game){
  const grid=document.getElementById("retroShotsGrid");
  const section=grid?.closest(".screenshots-panel");
  if(!grid)return;
  grid.innerHTML="";
  const shots=(game.screenshots||[]).filter(Boolean);
  if(!shots.length){
    if(section) section.hidden=true;
    return;
  }
  if(section) section.hidden=false;
  shots.forEach((src,index)=>{
    const btn=document.createElement("button");
    btn.className="retro-shot";
    btn.type="button";
    btn.setAttribute("aria-label",`تكبير لقطة ${index+1} من داخل ${game.name}`);
    const img=document.createElement("img");
    img.alt=`لقطة ${index+1} من واجهة ${game.name} من الداخل، وليست غلاف اللعبة`;
    img.loading="lazy";
    img.decoding="async";
    img.referrerPolicy="no-referrer";
    img.addEventListener("error",()=>{
      if(btn.parentNode!==grid)return;
      btn.remove();
      if(section&&!grid.childElementCount)section.hidden=true;
    },{once:true});
    btn.append(img);
    img.src=src;
    btn.addEventListener("click",()=>openLightbox(src, game.name));
    grid.appendChild(btn);
  });
}
function renderReviews(game){
  const grid=document.getElementById("retroReviewsGrid");
  const section=grid?.closest(".reviews-panel");
  if(!grid)return;
  grid.innerHTML="";
  const reviews=(game.reviews||[]).filter(r=>r && r.name && [...(r.stars||"")].filter(x=>x==="⭐"||x==="★").length>=4);
  if(!reviews.length){
    if(section) section.hidden=true;
    return;
  }
  if(section) section.hidden=false;
  reviews.forEach(r=>{
    const article=document.createElement("article");
    const safeComment=(r.comment||"").trim();
    article.innerHTML=`<div class="review-head"><strong></strong><span></span></div>${safeComment?`<p></p>`:""}`;
    article.querySelector("strong").textContent=r.name;
    article.querySelector('span').innerHTML='<span class="z-icon z-icon-star" aria-hidden="true"></span>'.repeat(Math.min(5,[...(r.stars||'12345')].length));
    if(safeComment) article.querySelector("p").textContent=safeComment;
    grid.appendChild(article);
  });
  if(document.body.classList.contains("family-design") && window.setupFamilyReviews) window.setupFamilyReviews(grid, reviews);
}
function renderOtherGames(game){
  const grid=document.getElementById("otherGamesGrid");
  if(!grid || grid.closest(".other-games-section")?.hidden)return;
  grid.innerHTML="";
  GAMES.filter(g=>g.slug!==game.slug).forEach(g=>{
    const a=document.createElement("a");
    a.className="other-game-card";
    a.href=gamePath(g);
    a.dataset.slug=g.slug;
    a.innerHTML=`<div class="other-game-image"><img src="${g.squareImage || g.image}" width="512" height="512" alt="${g.name}" loading="lazy" decoding="async"></div><h3></h3>`;
    a.querySelector("h3").textContent=g.name;
    grid.appendChild(a);
  });
}
const productPageStyle = document.getElementById("productPageStyle");
let productAssetsRequest;
let gameNavigation = 0;

const productModules = [
  '/js/product-design.js?v=20261206-mn-access',
  '/js/family-reviews.js?v=20261203-product-sections'
];

// Warm only the storefront assets on intent. Leave execution to navigation.
if (productPageStyle && !navigator.connection?.saveData && !/2g/.test(navigator.connection?.effectiveType || '')) {
  let timer;
  function warmProduct() {
    clearTimeout(timer);
    for (const event of ['pointerover','pointerdown','focusin','pointerout']) {
      document.removeEventListener(event, onIntent);
    }
    if (productAssetsRequest) return;
    const css = productPageStyle.content.firstElementChild;
    for (const href of [css.href, ...productModules]) {
      const link = document.createElement('link');
      link.rel = href === css.href ? 'preload' : 'modulepreload';
      if (link.rel === 'preload') link.as = 'style';
      link.href = href;
      document.head.append(link);
    }
  }
  function onIntent(e) {
    const card = e.target.closest?.('a.game-card[data-game-slug],a.weekly-link[data-game-slug]');
    if (!card || card.contains(e.relatedTarget)) return;
    clearTimeout(timer);
    if (e.type === 'pointerout') return;
    if (e.type === 'pointerover') {
      if (e.pointerType === 'mouse') timer = setTimeout(warmProduct, 130);
    } else warmProduct();
  }
  for (const event of ['pointerover','pointerdown','focusin','pointerout']) {
    document.addEventListener(event, onIntent);
  }
}

function loadProductAssets() {
  if (!productAssetsRequest) {
    const style = productPageStyle.content.firstElementChild.cloneNode();
    const stylesheetReady = new Promise((resolve, reject) => {
      style.onload = resolve;
      style.onerror = reject;
      productPageStyle.before(style);
    });
    productAssetsRequest = Promise.all([
      stylesheetReady,
      ...productModules.map(url => import(url))
    ]).catch(error => {
      style.remove();
      productAssetsRequest = null;
      throw error;
    });
  }
  return productAssetsRequest;
}

// Warm only static assets. Never prefetch orders, account data or payment links.
function warmCheckoutAssets(){
  if (navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType || '') ||
      document.querySelector('link[data-zamn-warm]')) return;
  for(const href of ['https://stream-embed.streampay.sa','https://streampay.sa',
      '/checkout/checkout.js?v=checkout-embed-16','/checkout/stream-embed.js?v=11',
      '/checkout/checkout.css?v=checkout-58','/checkout/stream-embed.css?v=10',
      '/checkout/order-review.css?v=pay-14','/checkout/order-review.js?v=pay-60',
      '/checkout/payment-start.js?v=embed-2','/checkout/purchase-feedback.js?v=1']){
    const link=document.createElement('link');
    link.dataset.zamnWarm='1';
    link.rel=href.startsWith('/')?'prefetch':'preconnect';
    link.href=href;
    document.head.append(link);
  }
}
document.addEventListener('zamn:cart-open',warmCheckoutAssets);
function openGame(game, push = true) {
  if (!game || !gameView) return;
  warmCheckoutAssets();
  const navigation = ++gameNavigation;
  if (!productPageStyle) {
    renderGame(game, push);
    return;
  }
  loadProductAssets().then(() => {
    if (navigation === gameNavigation) renderGame(game, push);
  }, () => {
    if (navigation !== gameNavigation) return;
    if (push) location.assign(gamePath(game));
    else renderGame(game, false);
  });
}

function renderGame(game, push) {
  window.ZAMN_CURRENT_GAME = game;
  setPageIcon(game.squareImage || game.icon || game.image);
  setText("detailTitle",game.name);
  setText("detailSubtitle", ({"horof-bell":"تحدي الخلية","horof":"تحدي الحروف","photos-1":"تقدر تجيب الحل بسرعة؟","photos-2":"تحدي الصور أبو عمر","photos-3":"تقدر تجيب الصورة؟","family-feud":"تحدي العائلة","fawazeer":"تحدي الأسئلة","guess-link":"تحدي الرابط","alatrash":"اتحداك تجيب الأطرش","top-ten":"تحدي الـ10 إجابات","mn-ana":"تحدي المعرفة","aljawab-almajhool":"مين صاحب الجواب؟"})[game.slug] || game.badge || game.category || "تحدي جماعي");
  const profile=gameProfiles?.[game.slug];
  setText("detailDesc",profile?.lead||game.description);
  setText("detailPlayers",game.players || "٢+ لاعبين");
  setText("detailCategory",game.category || game.badge || "لعبة جماعية");
  setText("detailStatus",game.status || "متاحة الآن");

  // تقييم صفحة اللعبة فقط — لا يغيّر تقييم بطاقات الصفحة الرئيسية.
  const PAGE_RATINGS = {
    "horof-bell":"5",
    "horof":"5",
    "photos-1":"4.7",
    "photos-2":"5",
    "photos-3":"5",
    "family-feud":"4.9",
    "fawazeer":"5"
  };
  const infoRow=document.querySelector("#gameView .retro-info-row");
  let detailRating=document.getElementById("detailRating");
  const pageRating=game.storeRating || "";
  if(infoRow){
    if(pageRating){
      if(!detailRating){
        detailRating=document.createElement("div");
        detailRating.id="detailRating";
        detailRating.className="retro-info-card retro-rating-card";
        infoRow.appendChild(detailRating);
      }
      detailRating.innerHTML='<span class="z-icon z-icon-star" aria-hidden="true"></span>'; detailRating.append(document.createTextNode(' '+pageRating));
      detailRating.setAttribute("aria-label",`تقييم اللعبة ${pageRating} من 5`);
      detailRating.hidden=false;
      infoRow.classList.add("has-rating");
    }else{
      if(detailRating) detailRating.remove();
      infoRow.classList.remove("has-rating");
    }
  }
  const play=document.getElementById("gamePlayBtn");
  const buy=document.getElementById("gameBuyBtn");
  const trial=document.getElementById("gameTrialBtn");
  if(play){play.href="#"; play.removeAttribute("target"); play.innerHTML='<span class="z-icon z-icon-play" aria-hidden="true"></span> العب الآن'}
  if(buy){
    const hasBuy=!!game.buyLink;
    buy.hidden=!hasBuy;
    if(hasBuy){
      buy.href='/checkout/?'+new URLSearchParams({product:game.slug});
      buy.removeAttribute('aria-haspopup');
      buy.removeAttribute('target');
      buy.innerHTML='<span class="z-icon z-icon-card" aria-hidden="true"></span>';
      buy.append(document.createTextNode(' اشتر الآن'+(game.price?' - '+game.price:'')));
    }
  }
  if(trial){trial.dataset.trialKey=game.trialKey||""}
  if(window.setupProductDesign) window.setupProductDesign(game);
  renderShots(game);
  renderReviews(game);
  renderOtherGames(game);
  renderSeoRelated(game);
  const aljawabSpaInfo=document.getElementById("aljawabSpaInfo");
  if(aljawabSpaInfo) aljawabSpaInfo.hidden = game.slug !== "aljawab-almajhool";

  // مميزات «من أنا؟» خاصة بهذه اللعبة فقط عند التنقل داخل صفحة اللعبة.
  const mnAnaFeaturesTitle=document.getElementById("mnAnaFeaturesTitle") || document.querySelector(".mnana-cartoon-features-title");
  const mnAnaFeatures=document.querySelector(".mnana-cartoon-features");
  const isMnAna=game.slug==="mn-ana";
  if(mnAnaFeaturesTitle) mnAnaFeaturesTitle.hidden=!isMnAna;
  if(mnAnaFeatures) mnAnaFeatures.hidden=!isMnAna;

  const horofBellFaq = document.getElementById("horofBellFaq");
  const horofBellHowTo = document.getElementById("horofBellHowTo");
  const horofBellHeroVisual = document.getElementById("horofBellHeroVisual");
  const isHorofBell = game.slug === "horof-bell";
  if(horofBellFaq) horofBellFaq.hidden = !isHorofBell;
  if(horofBellHowTo) horofBellHowTo.hidden = !isHorofBell;
  if(horofBellHeroVisual) horofBellHeroVisual.hidden = !isHorofBell;
  document.body.classList.toggle("horof-bell-mode", isHorofBell);

  setSEO(game,profile);
  if(!gameProfiles) loadGameProfiles().then(()=>{
    const profile=gameProfiles?.[game.slug];
    if(!profile || window.ZAMN_CURRENT_GAME!==game) return;
    setSEO(game,profile);
    setText("detailDesc",profile.lead||game.description);
  });
  document.body.classList.add("game-mode");
  gameView.hidden=false;
  const linkedSection=!push && document.getElementById(location.hash.slice(1));
  if(linkedSection && gameView.contains(linkedSection)) linkedSection.scrollIntoView({block:"start",behavior:"instant"});
  else window.scrollTo({top:0,behavior:"instant"});
  if(push) history.pushState({view:"game",slug:game.slug},"",gamePath(game));
  window.dispatchEvent(new Event("zamn-page-view"));
}
window.openGame = openGame;

function closeGame(push=true, fragment=location.hash){
  gameNavigation++;
  if(!document.getElementById("homeMain")){
    window.location.href="/"+fragment;
    return;
  }
  window.ZAMN_CURRENT_GAME = null;
  setPageIcon(ZAMN_BRAND_ICON);
  document.body.classList.remove("game-mode","horof-bell-mode","family-design");
  const aljawabSpaInfo=document.getElementById("aljawabSpaInfo");
  if(aljawabSpaInfo) aljawabSpaInfo.hidden=true;
  const horofBellFaq = document.getElementById("horofBellFaq");
  const horofBellHowTo = document.getElementById("horofBellHowTo");
  const horofBellHeroVisual = document.getElementById("horofBellHeroVisual");
  if(horofBellFaq) horofBellFaq.hidden = true;
  if(horofBellHowTo) horofBellHowTo.hidden = true;
  if(horofBellHeroVisual) horofBellHeroVisual.hidden = true;
  if(gameView) gameView.hidden=true;
  resetSEO();
  if(push) history.pushState({view:"home"},"","/"+fragment);
  const destination=fragment && document.getElementById(fragment.slice(1));
  if(destination) destination.scrollIntoView({block:"start",behavior:"instant"});
  else window.scrollTo({top:0,behavior:"instant"});
  window.dispatchEvent(new Event("zamn-page-view"));
}
document.addEventListener("click",e=>{
  if(e.defaultPrevented || e.button!==0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const link=e.target.closest('a[href]');
  if(!link || link.hasAttribute("download") || (link.target && link.target!=="_self"))return;
  const href=link.getAttribute("href");
  if(!href || !href.startsWith("/"))return;
  if(href.startsWith('/checkout/'))return;
  const game=gameByPath(href.split("?")[0].split("#")[0]);
  if(!game)return;
  e.preventDefault();
  openGame(game,true);
});
document.getElementById("gameBackBtn")?.addEventListener("click",event=>{
  if(event.defaultPrevented || event.button!==0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  closeGame(true,gameView?.dataset.gameSlug?"#games-list":"");
});


const faqMoreBtn=document.getElementById("faqMoreBtn");
if(faqMoreBtn){
  faqMoreBtn.addEventListener("click",()=>{
    const extras=[...document.querySelectorAll("#faq .faq-extra")];
    const willShow=extras.some(el=>el.hidden);
    extras.forEach(el=>el.hidden=!willShow);
    faqMoreBtn.textContent=willShow ? "إظهار أقل" : "إظهار المزيد";
    faqMoreBtn.setAttribute("aria-expanded",willShow ? "true" : "false");
  });
}

window.addEventListener("popstate",()=>{
  const pathGame=gameByPath(location.pathname);
  if(pathGame && pathGame.slug===window.ZAMN_CURRENT_GAME?.slug) {
    gameNavigation++;
    return;
  }
  if(pathGame){ openGame(pathGame,false); return; }
  closeGame(false);
});
const initialGame=gameByPath(location.pathname);
if(initialGame){
  // A fresh document at /game/slug shows information, not an active player.
  // Only correct this document's address; playing still uses /game/slug.
  if(/^\/game\/[^/]+\/?$/.test(location.pathname)){
    history.replaceState({...(history.state||{}),view:"game",slug:initialGame.slug},"",gamePath(initialGame)+location.search+location.hash);
  }
  openGame(initialGame,false);
}else{
  setPageIcon(ZAMN_BRAND_ICON);
}

let lightbox;
function openLightbox(src,alt){
  if(!lightbox){
    lightbox=document.createElement("div");
    lightbox.className="zamn-lightbox";
    lightbox.innerHTML='<img alt="">';
    lightbox.addEventListener("click",()=>lightbox.classList.remove("open"));
    document.body.appendChild(lightbox);
  }
  const img=lightbox.querySelector("img");
  img.src=src; img.alt=alt||"صورة اللعبة";
  lightbox.classList.add("open");
}


document.addEventListener("DOMContentLoaded",syncRouteIcon);
window.addEventListener("pageshow",syncRouteIcon);

// Direct product landing pages share the store cart.
if(!document.querySelector('script[src^="/checkout/cart.js"]') && document.getElementById('gameBuyBtn')){
  const style=document.createElement('link');
  style.rel='stylesheet';
  style.href='/checkout/cart.css?v=42';
  document.head.append(style);
  window.zamnStoreReady=import('/checkout/cart.js?v=44').then(()=>window.zamnStoreOwnership,()=>null);
}
