(()=>{'use strict';const $=id=>document.getElementById(id),tones=['#efab78','#b992de','#f4dfb8','#bd9bdc','#eda674','#dbc3ed'],symbols=['؟','✦','!','؟','✧','!'];
function open(){window.openCategorySetup()} ['openPreview','openPreviewGuide','openPreviewScreen'].forEach(id=>$(id).onclick=open);document.querySelectorAll('[data-close]').forEach(n=>n.onclick=()=>$(n.dataset.close).close());})();

(()=>{const rail=document.querySelector('.category-peek-window');if(!rail)return;let drag=null;let railTouched=false;
const centerRail=()=>{
 if(railTouched)return;
 const overflow=rail.scrollWidth-rail.clientWidth;
 const middle=rail.querySelectorAll('.category-peek-card')[3];
 if (!middle) return;
 const cardBounds=middle.getBoundingClientRect(), railBounds=rail.getBoundingClientRect();
 rail.scrollLeft=Math.max(0,Math.min(overflow,rail.scrollLeft+cardBounds.left+cardBounds.width/2-railBounds.left-railBounds.width/2));
};
requestAnimationFrame(centerRail);
window.addEventListener('load',centerRail,{once:true});
new ResizeObserver(centerRail).observe(rail);
rail.addEventListener('pointerdown',()=>{railTouched=true},{passive:true});
rail.addEventListener('wheel',()=>{railTouched=true},{passive:true});
rail.addEventListener('keydown',()=>{railTouched=true});
rail.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse'||e.button!==0||e.target.closest('.category-info-button'))return;e.preventDefault();drag={x:e.clientX,left:rail.scrollLeft};rail.setPointerCapture(e.pointerId);rail.classList.add('is-dragging')});rail.addEventListener('pointermove',e=>{if(drag){rail.scrollLeft=drag.left-(e.clientX-drag.x);e.preventDefault()}});rail.addEventListener('dragstart',e=>e.preventDefault());rail.querySelectorAll('img').forEach(img=>img.draggable=false);const stop=()=>{drag=null;rail.classList.remove('is-dragging')};rail.addEventListener('pointerup',stop);rail.addEventListener('pointercancel',stop);rail.addEventListener('lostpointercapture',stop);rail.addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();rail.scrollBy({left:e.key==='ArrowRight'?220:-220,behavior:'smooth'})}})})();


(()=>{'use strict';const $=id=>document.getElementById(id),ar=n=>new Intl.NumberFormat('ar-SA').format(n);const categories=[
  {
    "id": 24,
    "preview": "auction-cover-v1",
    "name": "المزاد",
    "tone": "#fff0d3",
    "art": "<img src=\"assets/categories/auction-cover-v1.webp\" width=\"720\" height=\"900\" alt=\"المزاد\">"
  },
  {
    "id": 25,
    "preview": "currencies-cover-v3",
    "name": "عملات",
    "tone": "#fff0d3",
    "art": "<img src=\"assets/categories/currencies-cover-v3.webp\" width=\"720\" height=\"900\" alt=\"عملات\">"
  },
  {
    "id": 7,
    "preview": "football-portrait",
    "name": "كرة القدم",
    "tone": "#f1d2b0",
    "art": "<img src=\"assets/categories/football-portrait.webp?v=61f80e556b65\" width=\"650\" height=\"850\" alt=\"كرة القدم\">"
  },
  {
    "id": 10,
    "preview": "logo-cover-v3",
    "name": "وش اللوغو",
    "tone": "#d9c7e8",
    "art": "<img src=\"assets/categories/logo-cover-v3.webp\" width=\"640\" height=\"800\" alt=\"وش اللوغو\">"
  },
  {
    "id": 11,
    "preview": "character-cover-v5",
    "name": "اسم الشخصية",
    "tone": "#f1d2b0",
    "art": "<img src=\"assets/categories/character-cover-v5.webp\" width=\"640\" height=\"800\" alt=\"اسم الشخصية\">"
  },
  {
    "id": 12,
    "preview": "picture-cover",
    "name": "تحدي الصور",
    "tone": "#e9dcb5",
    "art": "<img src=\"assets/categories/picture-cover.webp\" width=\"640\" height=\"800\" alt=\"تحدي الصور\">"
  },
  {
    "id": 13,
    "preview": "baloot-cover-v2",
    "name": "بلوت",
    "tone": "#f1d2b0",
    "art": "<img src=\"assets/categories/baloot-cover-v2.webp\" width=\"640\" height=\"800\" alt=\"بلوت\">"
  },
  {
    "id": 14,
    "preview": "ramadan-cover",
    "name": "بوسترات رمضان",
    "tone": "#d9c7e8",
    "art": "<img src=\"assets/categories/ramadan-cover.webp\" width=\"640\" height=\"800\" alt=\"بوسترات رمضان\">"
  },
  {
    "id": 15,
    "name": "أعلام",
    "tone": "#e9dcb5",
    "art": "<img src=\"assets/categories/flags-cover.webp\" width=\"640\" height=\"800\" alt=\"أعلام\">"
  },
  {
    "id": 16,
    "name": "شعارات كروية",
    "tone": "#d9c7e8",
    "art": "<img src=\"assets/categories/football-crests.webp?v=3d1a6a776dae\" width=\"640\" height=\"800\" alt=\"شعارات كروية\">"
  },
  {
    "id": 17,
    "name": "جوازات سفر",
    "tone": "#d9c7e8",
    "art": "<img src=\"assets/categories/passports-final.webp?v=b462131a6a7c\" width=\"640\" height=\"800\" alt=\"جوازات سفر\">"
  },
  {
    "id": 18,
    "name": "وش الخطأ؟",
    "tone": "#fff0d3",
    "art": "<img src=\"assets/categories/spot-the-error-final.webp?v=2c8fa6175050\" width=\"640\" height=\"800\" alt=\"وش الخطأ؟\">"
  },
  {
    "id": 19,
    "name": "أتحداك تعرف اللون",
    "tone": "#fff0ce",
    "art": "<img src=\"assets/categories/guess-the-color-final.webp?v=a8a7dcdd0bea\" width=\"640\" height=\"800\" alt=\"أتحداك تعرف اللون\">"
  },
  {
    "id": 20,
    "name": "شخصيات سياسية",
    "tone": "#fff0d3",
    "art": "<img src=\"assets/categories/political-figures-fictional.webp?v=bd91dd543405\" width=\"640\" height=\"800\" alt=\"شخصيات سياسية\">"
  },
  {
    "id": 21,
    "name": "فوازير رمضان",
    "tone": "#fff0d3",
    "art": "<img src=\"assets/categories/ramadan-riddles-v2.webp?v=53cc6ea335f4\" width=\"640\" height=\"800\" alt=\"فوازير رمضان\">"
  },
  {
    "id": 22,
    "name": "لون العلم",
    "tone": "#fff0d3",
    "art": "<img src=\"assets/categories/flag-color-redrawn.webp\" width=\"640\" height=\"800\" alt=\"لون العلم\">"
  },
  {
    "id": 23,
    "name": "صوت المشهور",
    "tone": "#fff0d3",
    "art": "<img src=\"assets/categories/celebrity-voice-redrawn.webp\" width=\"640\" height=\"800\" alt=\"صوت المشهور\">"
  },
  {
    "id": 26,
    "name": "لاعبين بلاعب",
    "tone": "#fff0d3",
    "art": "<img src=\"assets/categories/players-cover-v1.webp\" width=\"720\" height=\"900\" alt=\"لاعبين بلاعب\">"
  },
  {"id": 27, "name": "بوستر لعبة", "tone": "#fff0d3", "art": "<img src=\"assets/categories/game-poster-approved.webp\" width=\"640\" height=\"800\" alt=\"بوستر لعبة\">"},
  {"id": 28, "name": "رقم اللاعب", "tone": "#fff0d3", "art": "<img src=\"assets/categories/player-number-kits.webp\" width=\"640\" height=\"800\" alt=\"رقم اللاعب\">"},
  {"id": 29, "name": "زووم", "tone": "#fff0d3", "art": "<img src=\"assets/categories/zoom-wordmark-balanced.webp\" width=\"640\" height=\"800\" alt=\"زووم\">"},
  {"id": 30, "name": "أتحداك تعرف المشهور من عينه", "tone": "#fff0d3", "art": "<img src=\"assets/categories/celebrity-eyes-site-colors.webp\" width=\"640\" height=\"800\" alt=\"أتحداك تعرف المشهور من عينه\">"},
  {"id": 31, "name": "من سجل الهدف؟", "tone": "#fff0d3", "art": "<img src=\"assets/categories/goal-scorer-ronaldo.webp\" width=\"640\" height=\"800\" alt=\"من سجل الهدف؟\">"}
];
const aids=[['إجابتين','بعد السؤال','فرصتان للإجابة بدل إجابة واحدة.','✌'],['دبلها','قبل كشف الإجابة','ضاعف نقاط السؤال.','×٢'],['كلّم المطنوخ','بعد السؤال','دقيقة كاملة للاتصال وطلب المساعدة.','☎'],['بلوك','قبل كشف الإجابة','امنع الخصم من إجابة سؤال تختاره.','✋'],['تحايل','بعد السؤال','١٥ ثانية للبحث عن الإجابة من أي مكان.','☝']];let picks=[[],[]],selectedAids=new Set();
const categoryAliases = { 'العملات': 'عملات', 'مكس لاعبين': 'لاعبين بلاعب' };
window.normalizeBaynanaCategoryName = name => categoryAliases[name] || name;
const categoryDescriptions = {
  'من سجل الهدف؟': ['لقطة قديمة… لكن الهدف ما ينسى! ⚽📼 شوف الفيديو بالأبيض والأسود، ركّز في تفاصيل اللقطة وحاول تعرف مين اللاعب اللي سجّل الهدف.'],
  'أتحداك تعرف المشهور من عينه': ['شوفوا عيون المشهور وخمّنوا مين هو.'],
  'المزاد': ['زايدوا على عدد الإجابات اللي تقدرون تقولونها قبل انتهاء الوقت.'],
  'عملات': ['جاوبوا عن عملات الدول.'],
  'كرة القدم': ['أسئلة عن اللاعبين والأندية والمنتخبات.'],
  'وش اللوغو': ['اختاروا الشعار الصحيح من الخيارات.'],
  'اسم الشخصية': ['خمّنوا اسم الشخصية اللي في الصورة.'],
  'تحدي الصور': ['شوفوا الصورة وخمّنوا وش فيها.'],
  'بلوت': ['أسئلة عن أوراق البلوت وقواعده.'],
  'بوسترات رمضان': ['خمّنوا اسم العمل الرمضاني من بوستره.'],
  'أعلام': ['خمّنوا الدولة من علمها.'],
  'شعارات كروية': ['خمّنوا النادي من شعاره.'],
  'جوازات سفر': ['خمّنوا الدولة من جواز سفرها.'],
  'وش الخطأ؟': ['اختاروا المعلومة الغلط من بين ثلاث معلومات.'],
  'أتحداك تعرف اللون': ['قولوا وش اللون الأصلي في المكان المحدد.'],
  'شخصيات سياسية': ['خمّنوا اسم الشخصية السياسية من صورتها.'],
  'فوازير رمضان': ['حلّوا الفوازير وجاوبوا على الألغاز.'],
  'لون العلم': ['خمّنوا اللون الأصلي للجزء المحدد من العلم.'],
  'صوت المشهور': ['اسمعوا المقطع وخمّنوا مين المشهور.'],
  'لاعبين بلاعب': ['خمّنوا اللاعبين اللي وجوههم مدموجة في صورة واحدة.'],
  'بوستر لعبة': ['خمّنوا اسم اللعبة من غلافها.'],
  'رقم اللاعب': ['وش رقم القميص اللي لابسه اللاعب في الصورة؟'],
  'زووم': ['خمّنوا وش في الصورة من الجزء المكبّر.']
};

const categoryInfoDialog = $('categoryInfoDialog');
categoryInfoDialog.addEventListener('click', event => {
  if (event.target !== categoryInfoDialog) return;
  const bounds = categoryInfoDialog.getBoundingClientRect();
  const outside = event.clientX < bounds.left || event.clientX > bounds.right ||
    event.clientY < bounds.top || event.clientY > bounds.bottom;
  if (outside) categoryInfoDialog.close();
});

function categoryInfoButton(name) {
  const info = document.createElement('button');
  info.type = 'button';
  info.className = 'category-info-button';
  info.textContent = '!';
  info.setAttribute('aria-label', 'عن فئة ' + name);
  info.setAttribute('aria-haspopup', 'dialog');
  info.addEventListener('click', () => {
    $('categoryInfoTitle').textContent = name;
    const lines = categoryDescriptions[name].map(line => {
      const paragraph = document.createElement('p');
      paragraph.textContent = line;
      return paragraph;
    });
    $('categoryInfoCopy').replaceChildren(...lines);
    categoryInfoDialog.showModal();
  });
  return info;
}

function renderLandingCover(container, category, width, alt) {
  if (!category.preview) {
    container.innerHTML = lazyCategoryArt(category.art);
    return;
  }
  const image = document.createElement('img');
  image.width = width;
  image.height = width * 5 / 4;
  image.loading = 'lazy';
  image.decoding = 'async';
  image.alt = alt;
  image.draggable = false;
  image.src = '/images/site/challenge-categories/' + category.preview + '-' + width + '.webp';
  container.append(image);
}

const phoneCategories = document.querySelector('.hero-mobile-categories');
if (phoneCategories) {
  for (const category of categories.slice(0, 6)) {
    const tile = document.createElement('div');
    tile.className = 'hero-mobile-category';
    const cover = document.createElement('div');
    renderLandingCover(cover, category, 160, '');
    const title = document.createElement('span');
    title.textContent = category.name;
    tile.append(cover, title);
    phoneCategories.append(tile);
  }
}

const categoryTrack = document.querySelector('.category-peek-track');
categoryTrack.replaceChildren();
for (const category of categories.slice(0, 8)) {
  const card = document.createElement('article');
  card.className = 'category-peek-card';
  card.style.setProperty('--card-tone', category.tone);
  const art = document.createElement('div');
  art.className = 'category-peek-art';
  renderLandingCover(art, category, 400, category.name);
  art.classList.toggle('category-without-art', !category.art);
  const copy = document.createElement('div');
  copy.className = 'category-peek-copy';
  const title = document.createElement('h3');
  title.textContent = category.name;
  copy.append(title);
  card.append(art, copy);
  if (categoryDescriptions[category.name]) card.append(categoryInfoButton(category.name));
  categoryTrack.append(card);
}

function lazyCategoryArt(art) {
  return art.replace('<img ', '<img loading="lazy" decoding="async" ');
}

let questionBankLoaded = false;
function render(){const total=picks[0].length+picks[1].length,team=picks[0].length<3?0:1,done=total===6,query=$('categorySearch').value.trim();$('selectionStatus').textContent=done?'اكتملت الفئات الست. جهّزوا الأسماء ووسائل المساعدة.':team===0?'دور الفريق الأول — فريق اليمين يختار ٣ فئات.':'دور الفريق الثاني — اختاروا ٣ فئات مختلفة.';document.querySelector('.team-pick-one').classList.toggle('is-turn',!done&&team===0);document.querySelector('.team-pick-two').classList.toggle('is-turn',!done&&team===1);
for(let t=0;t<2;t++){ $(t?'pickCountTwo':'pickCountOne').textContent=ar(picks[t].length)+' / ٣';const box=$(t?'picksTwo':'picksOne');box.replaceChildren();for(let i=0;i<3;i++){const chip=document.createElement('span');if(picks[t][i]!==undefined){const c=categories.find(category=>category.id===picks[t][i]);chip.innerHTML=c.art;if(!c.art){chip.textContent=c.name;chip.classList.add('category-pick-text')}chip.style.background=c.tone;chip.title=c.name;chip.setAttribute('aria-label',c.name)}else{chip.textContent='+';chip.setAttribute('aria-label','مكان فئة فارغ')}box.append(chip)}box.onclick=()=>{if(picks.flat().length===6)openNames()}}
const grid=$('setupCategories');grid.replaceChildren();for(const c of categories){if(query&&!c.name.includes(query))continue;const owner=picks[0].includes(c.id)?0:picks[1].includes(c.id)?1:-1;const button=document.createElement('button');button.type='button';button.className='setup-category'+(owner>=0?' selected team-'+owner:'');button.style.setProperty('--category-tone',c.tone);button.setAttribute('aria-pressed',String(owner>=0));button.setAttribute('aria-label',c.name+(owner>=0?' — اختارها الفريق '+(owner===0?'الأول':'الثاني'):''));const unavailable = questionBankLoaded && !window.BaynanaQuestions.canPlay(c.name);
button.disabled = unavailable || (done && owner < 0);
if (unavailable) button.title = 'تحتاج الفئة سؤالين على الأقل في كل مستوى';const art=document.createElement('div');art.className='setup-category-art'+(c.art?'':' category-without-art');art.innerHTML=lazyCategoryArt(c.art);const label=document.createElement('strong');label.textContent=c.name;button.append(art,label);
if (unavailable) {
  const status = document.createElement('small');
  status.className = 'category-bank-status';
  status.textContent = 'الأسئلة غير مكتملة';
  button.append(status);
}if(owner>=0){const badge=document.createElement('span');badge.className='picked-badge';badge.textContent=owner===0?'الفريق الأول ✓':'الفريق الثاني ✓';button.append(badge)}button.onclick=()=>{const previous=picks.findIndex(ids=>ids.includes(c.id));if(previous>=0){picks[previous]=picks[previous].filter(id=>id!==c.id);render();return}if(picks.flat().length>=6)return;const t=picks[0].length<3?0:1;picks[t].push(c.id);render();if(picks.flat().length===6)openNames()};const card = document.createElement('div');
card.className = 'setup-category-frame';
card.append(button);
if (categoryDescriptions[c.name]) card.append(categoryInfoButton(c.name));
grid.append(card);
}grid.classList.toggle('selection-complete',done);$('noCategoryResults').hidden=grid.children.length>0;}
function openNames(){const chips=$('chosenCategoryChips');chips.replaceChildren();for(const id of picks.flat()){const chip=document.createElement('span');chip.textContent=categories.find(category=>category.id===id).name;chips.append(chip)}if(!$('sessionSetupDialog').open)$('sessionSetupDialog').showModal()}
const aidArtwork = [
  // إجابتين: two overlapping answer bubbles.
  `<path fill="#bb97e1" d="M25 8h27a7 7 0 0 1 7 7v13a7 7 0 0 1-7 7h-4l-9 7v-7H25a7 7 0 0 1-7-7V15a7 7 0 0 1 7-7Z"/>
   <path fill="#fff2db" d="M12 24h27a7 7 0 0 1 7 7v13a7 7 0 0 1-7 7H27l-10 7v-7h-5a7 7 0 0 1-7-7V31a7 7 0 0 1 7-7Z"/>
   <path d="M28 17h18M16 37h18M16 43h10"/>`,
  // دبلها: two score tokens marked ×2.
  `<circle cx="39" cy="25" r="20" fill="#b78cde"/>
   <circle cx="25" cy="37" r="21" fill="#f8b581"/>
   <circle cx="25" cy="37" r="16" stroke="#874534" stroke-width="2.5"/>
   <path stroke-width="3.1" d="m12 34 8 8m0-8-8 8m13-9q2-3 5-3 4 0 4 4 0 2-4 5l-5 4h10"/>`,
  // كلّم المطنوخ: a handset and two ringing lines.
  `<path fill="#f8b581" d="m7 14 6-6a4 4 0 0 1 6 0l9 9a4 4 0 0 1 0 6l-5 5a29 29 0 0 0 13 13l5-5a4 4 0 0 1 6 0l9 9a4 4 0 0 1 0 6l-6 6c-4 4-12 1-18-2A67 67 0 0 1 9 32c-3-6-6-14-2-18Z"/>
   <path stroke="#663b8a" stroke-width="4" d="M37 7c11 2 18 9 20 20M35 17c6 1 11 6 12 12"/>`,
  // بلوك: a shield with a clear stop symbol.
  `<path fill="#bb97e1" d="M32 5c7 6 14 8 23 10v17c0 12-10 22-23 27C19 54 9 44 9 32V15c9-2 16-4 23-10Z"/>
   <circle cx="32" cy="32" r="13" fill="#fff2db"/>
   <path stroke-width="4.5" d="M26 32h12"/>`,
  // تحايل: a magnifier with a spark for quick searching.
  `<path fill="#bb97e1" d="m37 44 7-7 14 14a5 5 0 0 1-7 7Z"/>
   <circle cx="25" cy="25" r="20" fill="#fff2db"/>
   <path fill="#f8b581" d="M25 13c2 7 5 10 12 12-7 2-10 5-12 12-2-7-5-10-12-12 7-2 10-5 12-12Z"/>`,
].map(shape => `<svg viewBox="0 0 64 64" fill="none" stroke="#341b44" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${shape}</svg>`);
window.BaynanaAidArtwork=aidArtwork;
function describeAid(index) {
  const [name, , description] = aids[index];
  const hint = $('setupAidHint');
  hint.querySelector('strong').textContent = name + ':';
  hint.querySelector('span').textContent = description;
}

function renderAids() {
  const root = $('setupAids');
  if (!root.children.length) {
    aids.forEach(([name, , description], index) => {
      const label = document.createElement('label');
      label.className = 'setup-aid';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.setAttribute('aria-label', name);
      input.setAttribute('aria-description', description);
      const icon = document.createElement('b');
      icon.innerHTML = aidArtwork[index];
      input.onfocus = label.onpointerenter = () => describeAid(index);
      input.onchange = () => {
        if (input.checked) selectedAids.add(index);
        else selectedAids.delete(index);
        describeAid(index);
        renderAids();
        if (selectedAids.size === 3) $('sessionSetupError').textContent = '';
      };
      label.append(input, icon);
      root.append(label);
    });
    describeAid(0);
  }
  [...root.querySelectorAll('input')].forEach((input, index) => {
    input.checked = selectedAids.has(index);
    input.disabled = selectedAids.size === 3 && !input.checked;
  });
  $('aidCount').textContent = '، المحدد ' + ar(selectedAids.size) + ' من ٣';
}

const teamInputs = $('sessionTeamInputs');
const addTeam = $('addSessionTeam');
const removeTeam = $('removeSessionTeam');
const choices = $('teamRemovalChoices');
const optionalNames = ['الفريق الثالث', 'الفريق الرابع'];

function updateTeamControls() {
  const extras = [...teamInputs.querySelectorAll('.optional-team')];
  extras.forEach((input, index) => {
    const name = optionalNames[index];
    input.setAttribute('aria-label', name);
    input.placeholder = 'اسم ' + name;
  });
  addTeam.hidden = extras.length === optionalNames.length;
  removeTeam.hidden = !extras.length;
  choices.hidden = true;
  choices.replaceChildren();
  if (extras.length > 1) {
    removeTeam.setAttribute('aria-expanded', 'false');
    removeTeam.setAttribute('aria-controls', choices.id);
  } else {
    removeTeam.removeAttribute('aria-expanded');
    removeTeam.removeAttribute('aria-controls');
  }
  $('sessionSetupError').textContent = '';
}

addTeam.onclick = () => {
  if (teamInputs.children.length >= 4) return;
  const input = document.createElement('input');
  input.className = 'optional-team';
  input.maxLength = 20;
  input.required = true;
  teamInputs.append(input);
  updateTeamControls();
  input.focus();
};

function deleteTeam(input) {
  input.remove();
  updateTeamControls();
  addTeam.focus();
}

removeTeam.onclick = () => {
  const extras = [...teamInputs.querySelectorAll('.optional-team')];
  if (extras.length === 1) {
    deleteTeam(extras[0]);
    return;
  }
  if (!choices.hidden) {
    choices.hidden = true;
    removeTeam.setAttribute('aria-expanded', 'false');
    return;
  }
  choices.replaceChildren();
  extras.forEach((input, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'حذف ' + (input.value.trim() || optionalNames[index]);
    button.setAttribute('aria-label', 'حذف ' + optionalNames[index] + (input.value.trim() ? '، ' + input.value.trim() : ''));
    button.onclick = () => deleteTeam(input);
    choices.append(button);
  });
  choices.hidden = false;
  removeTeam.setAttribute('aria-expanded', 'true');
  choices.firstElementChild.focus();
};

window.showBaynanaHistory = show => {
  $('selectionStatus').hidden = show;
  $('setupPageTitle').textContent = show ? 'ألعابي السابقة' : 'اختاروا ساحة التحدّي.';
  $('newGamePanel').hidden = show;
  $('previousGamesPanel').hidden = !show;
  $('newGameTab').setAttribute('aria-pressed', String(!show));
  $('previousGamesTab').setAttribute('aria-pressed', String(show));
  if (show) window.renderBaynanaHistory();
};
$('newGameTab').onclick = () => window.showBaynanaHistory(false);
$('previousGamesTab').onclick = () => window.showBaynanaHistory(true);
window.addEventListener('storage', event => {
  if (!$('previousGamesPanel').hidden &&
      (['playerPhone','baynanaEmailAccount'].includes(event.key) || event.key?.startsWith('baynana-history-v1:'))) {
    window.renderBaynanaHistory();
  }
});

function resetCategoryDraft() {
  picks[0] = [];
  picks[1] = [];
  selectedAids.clear();
  $('categorySearch').value = '';
  $('sessionSetupForm').reset();
  teamInputs.querySelectorAll('.optional-team').forEach(row => row.remove());
  updateTeamControls();
  describeAid(0);
  $('sessionSetupError').textContent = '';
  renderAids();
}

$('categoryLoading').addEventListener('cancel', event => event.preventDefault());

window.loadBaynanaRound = async prepare => {
  const panel = $('categoryLoading');
  if (panel.open) return false;
  const outline = panel.querySelector('.category-logo-outline');
  const status = panel.querySelector('[role="status"]');
  status.textContent = 'جارٍ تحميل الأسئلة…';
  outline.src = outline.dataset.src;
  panel.showModal();
  const logoDuration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 850;
  try {
    const minimum = new Promise(resolve => setTimeout(resolve, logoDuration));
    if (!await window.BaynanaQuestions.load()) return false;
    const { questionIds, played } = await prepare();
    await window.BaynanaQuestions.preloadMedia(questionIds, played, (done, total) => {
      status.textContent = total ? 'جارٍ تجهيز الصور والمقاطع… ' + ar(done) + ' / ' + ar(total) : 'جارٍ تجهيز الجولة…';
    });
    await minimum;
    return true;
  } catch {
    return false;
  } finally {
    panel.close();
    outline.removeAttribute('src');
  }
};

async function loadCategoryIndex() {
  if (await window.BaynanaQuestions.loadIndex() && !questionBankLoaded) {
    questionBankLoaded = true;
    render();
  }
}

window.openCategorySetup=({ fresh = false } = {})=>{
window.showBaynanaHistory(false);
if (!questionBankLoaded) loadCategoryIndex();
if (fresh) resetCategoryDraft();
$('landing').hidden=true;$('gamePreview').hidden=true;$('categorySetup').hidden=false;render();if(picks.flat().length===6)openNames();window.scrollTo({top:0,behavior:'instant'})};$('leaveSetup').onclick=()=>{$('categorySetup').hidden=true;$('landing').hidden=false;window.scrollTo({top:0,behavior:'instant'})};$('categorySearch').oninput=render;
$('sessionSetupForm').onsubmit = async event => {
  event.preventDefault();
  const name = $('sessionGameName').value.trim();
  const inputs = [...teamInputs.querySelectorAll('input')];
  const teams = inputs.map(input => input.value.trim());
  const invalid = teams.findIndex((value, index) => !value || teams.indexOf(value) !== index);
  const error = $('sessionSetupError');
  if (!name || invalid >= 0) {
    error.textContent = !name ? 'اكتب اسم اللعبة.' : 'اكتب اسمًا مختلفًا لكل فريق.';
    (!name ? $('sessionGameName') : inputs[invalid]).focus();
    return;
  }
  if (selectedAids.size !== 3) {
    error.textContent = 'اختاروا ٣ وسائل مساعدة لبدء التحدّي.';
    $('setupAids').querySelector('input:not(:checked)').focus();
    return;
  }
  const start = $('sessionSetupForm').querySelector('.session-start');
  if (start.disabled) return;
  const draft = picks.map(ids => [...ids]);
  const aidsForRound = [...selectedAids].map(i => aids[i][0]);
  const selectedCategories = draft.map(ids => ids.map(id => categories.find(category => category.id === id).name));
  error.textContent = '';
  start.disabled = true;
  const phone = localStorage.getItem('baynanaEmailAccount');
  const session = { name, teams, categories: selectedCategories, aids: aidsForRound };
  const loaded = await window.loadBaynanaRound(async () => {
    const previousIds = phone ? await window.BaynanaAvailability.usedQuestions(phone) : undefined;
    window.assignBaynanaRound(session, previousIds);
    return { questionIds: session.questionIds, played: new Set() };
  });
  start.disabled = false;
  if (!$('sessionSetupDialog').open || phone !== localStorage.getItem('baynanaEmailAccount')) {
    if (loaded) window.BaynanaQuestions.releaseMedia();
    return;
  }
  if (!loaded) {
    error.textContent = 'تعذّر تجهيز الجولة أو تحميل وسائطها. حاول مرة ثانية.';
    return;
  }
  window.BaynanaSession = session;
  $('sessionSetupDialog').close();
  resetCategoryDraft();
  $('categorySetup').hidden = true;
  $('gamePreview').hidden = false;
  window.startBaynanaBoard(session);
  window.scrollTo({ top: 0, behavior: 'instant' });
};
renderAids();render();
})();

(()=>{const list=document.getElementById('aidShowcaseList');if(!list)return;const data=[{name:'إجابتين',when:'بعد السؤال',desc:'فرصتان للإجابة بدل إجابة واحدة.',tips:['عندما تكونون محتارين بين إجابتين.','عندما تحتاجون فرصة ثانية لحسم السؤال.']},{name:'دبلها',when:'قبل كشف الإجابة',desc:'ضاعف نقاط السؤال لفريقك.',tips:['عند اختيار فئة تثقون بمعرفتكم فيها.','عندما تحتاجون لتعويض فارق النقاط.']},{name:'كلّم المطنوخ',when:'بعد السؤال',desc:'دقيقة كاملة للاتصال بصديق وطلب المساعدة.',tips:['عندما يكون السؤال خارج معرفة الفريق.','إذا تعرفون شخصًا متمكنًا من موضوع السؤال.']},{name:'بلوك',when:'قبل كشف الإجابة',desc:'امنع الخصم من الإجابة على سؤال تختاره.',tips:['عند اختيار سؤال يتقنه الفريق المنافس.','عندما تحتاجون لحماية فرصة جمع النقاط.']},{name:'تحايل',when:'بعد السؤال',desc:'١٥ ثانية للبحث عن الإجابة من أي مكان.',tips:['عندما تحتاجون معلومة محددة بسرعة.','جهّزوا طريقة البحث قبل بدء الثواني.']}];function select(i){const item=data[i];document.getElementById('aidShowcaseName').textContent=item.name;document.getElementById('aidShowcaseIcon').innerHTML=window.BaynanaAidArtwork[i];const tips=document.getElementById('aidShowcaseTips');tips.replaceChildren(...item.tips.map(text=>{const li=document.createElement('li');li.textContent=text;return li}));[...list.children].forEach((button,j)=>button.setAttribute('aria-pressed',String(i===j)))}data.forEach((item,i)=>{const button=document.createElement('button');button.type='button';button.className='aid-showcase-option';button.setAttribute('aria-pressed','false');const icon=document.createElement('span');icon.className='aid-option-icon';icon.innerHTML=window.BaynanaAidArtwork[i];const body=document.createElement('span');body.className='aid-option-body';const top=document.createElement('span');top.className='aid-option-top';const name=document.createElement('strong');name.textContent=item.name;const badge=document.createElement('small');badge.textContent=item.when;top.append(name,badge);const desc=document.createElement('span');desc.className='aid-option-description';desc.textContent=item.desc;body.append(top,desc);button.append(icon,body);button.onclick=()=>select(i);button.addEventListener('pointerenter',()=>{if(matchMedia('(hover:hover)').matches)select(i)});button.addEventListener('focus',()=>select(i));list.append(button)});select(0)})();
(()=>{const rail=document.querySelector('.category-peek-window');if(!rail)return;const cards=[...rail.querySelectorAll('.category-peek-card')];let frame=0;function update(){frame=0;const bounds=rail.getBoundingClientRect(),center=bounds.left+bounds.width/2;for(const card of cards){const rect=card.getBoundingClientRect();const distance=Math.abs(rect.left+rect.width/2-center);const weight=Math.max(0,1-distance/(card.offsetWidth*1.15));card.style.setProperty('--card-scale',(1+.28*weight).toFixed(4));card.style.setProperty('--card-layer',String(Math.round(weight*100)));}}function schedule(){if(!frame)frame=requestAnimationFrame(update)}rail.addEventListener('scroll',schedule,{passive:true});new ResizeObserver(schedule).observe(rail);window.addEventListener('load',schedule,{once:true});schedule()})();
(()=>{const rail=document.querySelector('.category-peek-window');if(!rail)return;rail.addEventListener('pointerup',e=>{if(e.pointerType!=='mouse'||e.button!==0)return;requestAnimationFrame(()=>{const r=rail.getBoundingClientRect(),center=r.left+r.width/2;let nearest=null,delta=Infinity;for(const card of rail.querySelectorAll('.category-peek-card')){const c=card.getBoundingClientRect(),d=c.left+c.width/2-center;if(Math.abs(d)<Math.abs(delta)){nearest=card;delta=d}}if(nearest){const max=rail.scrollWidth-rail.clientWidth,edge=nearest.offsetWidth*.6;const target=rail.scrollLeft<=edge?0:rail.scrollLeft>=max-edge?max:rail.scrollLeft+delta;rail.scrollTo({left:target,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'})}})})})();
