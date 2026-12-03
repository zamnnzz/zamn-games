(()=>{'use strict';const $=id=>document.getElementById(id),ar=n=>new Intl.NumberFormat('ar-SA').format(n);let session,turn=0,scores=[],used=new Set(),aidUsed=[],active=null,stage='question',timer=null,seconds=0,paused=false,questionAids=new Map();const aidNames=['إجابتين','دبلها','كلّم المطنوخ','بلوك','تحايل'];const el=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls||'';if(text!==undefined)n.textContent=text;return n};
const legacyRoundKey = 'baynana-round-v1';
const totalQuestions = 36;
let roundId;
let roundHistoryKey;
let viewingHistory = false;

const roundStorage = window.BaynanaRoundStorage;
const historyKey = roundStorage.key;
let lastRoundUpdate = 0;

function readHistory(key) {
  return roundStorage.read(key).map(round => ({
    ...round,
    session: {
      ...round.session,
      categories: round.session.categories.map(group => group.map(window.normalizeBaynanaCategoryName))
    }
  }));
}

let awaitingDraw = false;
let drawing = false;

function saveRound() {
  if (!roundId || viewingHistory) return;
  lastRoundUpdate = Math.max(Date.now(), lastRoundUpdate + 1);
  roundStorage.save(roundHistoryKey, {
    id: roundId, updatedAt: lastRoundUpdate, session, turn, awaitingDraw, scores: [...scores], used: [...used],
    aidUsed: aidUsed.map(set => [...set]), questionAids: Array.from(questionAids, ([key, effect]) => [key, { ...effect }])
  });
}

function restoreRound(round, key) {
  roundId = round.id;
  roundHistoryKey = key;
  lastRoundUpdate = round.updatedAt;
  session = round.session;
  turn = round.turn;
  awaitingDraw = round.awaitingDraw === true;
  scores = round.scores;
  used = new Set(round.used);
  aidUsed = (round.aidUsed ?? session.teams.map(() => [])).map(entries => new Set(entries));
  questionAids = new Map(round.questionAids ?? []);
}

const categoryCovers = new Map(
  [...document.querySelectorAll('#setupCategories .setup-category')].map(button => [
    button.querySelector('strong').textContent,
    {
      illustration: button.querySelector('.setup-category-art > :is(img, svg)'),
      tone: button.style.getPropertyValue('--category-tone')
    }
  ])
);

let historyCardEvents;

function renderHistory(message) {
  historyCardEvents?.abort();
  historyCardEvents = new AbortController();
  const root = $('previousGamesList');
  root.replaceChildren();
  const key = historyKey();
  const rounds = readHistory(key);


  if (!rounds.length) {
    root.append(el('p', '', message || (roundStorage.emailAccount(key)
      ? 'ما عندك ألعاب سابقة في حسابك.' : 'ما عندك ألعاب سابقة على هذا المتصفح.')));
    return;
  }
  for (const round of rounds) {
    const complete = round.used.length >= totalQuestions;
    const card = el('article', 'previous-game');
    const faces = el('div', 'previous-game-faces');
    const front = el('div', 'previous-game-front');
    const covers = el('div', 'previous-game-covers');
    covers.setAttribute('aria-hidden', 'true');
    for (const name of round.session.categories.flat()) {
      const tile = el('div', 'previous-game-tile');
      const art = categoryCovers.get(name)?.illustration;
      if (art) tile.append(art.cloneNode(true));
      else tile.textContent = name;
      covers.append(tile);
    }
    const copy = el('div', 'previous-game-copy');
    const date = new Intl.DateTimeFormat('ar-SA', {
      dateStyle: 'medium', calendar: 'gregory'
    }).format(round.updatedAt);
    const flip = el('button', 'previous-game-toggle', 'خيارات اللعبة');
    flip.type = 'button';
    flip.onclick = () => {
      card.classList.add('is-flipped');
      action.focus();
    };
    copy.append(
      el('h2', '', round.session.name),
      el('p', '', date),
      el('span', 'previous-game-status', complete ? 'مكتملة' : 'غير مكتملة'),
      flip
    );
    front.append(covers, copy);

    const back = el('div', 'previous-game-back');
    const action = el('button', 'previous-game-action', complete ? 'عرض النتيجة' : 'استمر');
    action.type = 'button';
    const note = el('p', 'previous-game-note', ar(round.used.length) + ' من ٣٦ سؤال');
    note.setAttribute('role', 'status');
    action.onclick = async () => {
      if (key !== historyKey()) { renderHistory(); return; }
      const current = readHistory(key).find(entry => entry.id === round.id);
      if (!current) { renderHistory(); return; }
      viewingHistory = current.used.length >= totalQuestions;
      if (!viewingHistory) {
        action.disabled = true;
        const loaded = await window.loadBaynanaRound(async () => {
          const played = new Set(current.used);
          if (!current.session.questionIds) {
            const phone = localStorage.getItem('baynanaEmailAccount');
            const previousIds = phone ? await window.BaynanaAvailability.usedQuestions(phone) : undefined;
            window.assignBaynanaRound(current.session, previousIds);
          } else {
            current.session.questionIds = window.BaynanaQuestions.replaceMissing(
              current.session.categories.flat(), current.session.questionIds, played
            );
          }
          return { questionIds: current.session.questionIds, played };
        });
        action.disabled = false;
        if (!loaded) {
          note.textContent = 'تعذّر تجهيز الأسئلة المتبقية. حاول مرة أخرى.';
          return;
        }
        if (key !== historyKey()) {
          window.BaynanaQuestions.releaseMedia();
          renderHistory();
          return;
        }
      }
      restoreRound(current, key);
      renderRound();
      window.scrollTo({ top: 0, behavior: 'instant' });
    };
    card.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      card.classList.remove('is-flipped');
      flip.focus();
    });
    document.addEventListener('pointerdown', event => {
      if (!card.contains(event.target)) card.classList.remove('is-flipped');
    }, { signal: historyCardEvents.signal });
    card.addEventListener('pointerleave', event => {
      if (event.pointerType === 'mouse') card.classList.remove('is-flipped');
    });
    back.append(el('h2', '', round.session.name), el('p', '', round.session.teams.join(' ضد ')), note, action);
    faces.append(front, back);
    card.append(faces);
    root.append(card);
  }
}

function canUseAid(name, team) {
  return active && !$('liveQuestionView').hidden && stage === 'question' &&
    team === turn && !aidUsed[team].has(name);
}

function renderQuestionPoints() {
  const effect = questionAids.get(active.key);
  $('livePoints').textContent = ar(active.points * (effect?.doubleTeam === turn ? 2 : 1)) + ' نقطة';
}

function questionNotice() {
  const effect = active && questionAids.get(active.key);
  if (!effect || $('liveQuestionView').hidden) return '';
  const notes = [];
  if (effect.blockedTeam !== undefined) notes.push(session.teams[effect.blockedTeam] + ' ممنوع من الإجابة.');
  if (effect.secondChanceTeam === turn) notes.push('للفريق فرصتان للإجابة على هذا السؤال.');
  return notes.join(' ');
}

let switching=false;async function transitionTo(change){if(switching)return;switching=true;const layer=$('arenaTransition');layer.hidden=false;layer.classList.remove('is-writing');void layer.offsetWidth;layer.classList.add('is-writing');try{await new Promise(requestAnimationFrame);change();await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);}finally{layer.hidden=true;layer.classList.remove('is-writing');switching=false}}
function stopTimer(){clearInterval(timer);timer=null;$('liveTimer').hidden=true}function tick(){$('timerValue').textContent=ar(Math.floor(seconds/60)).padStart(2,'٠')+':'+ar(seconds%60).padStart(2,'٠')}function startTimer(n){stopTimer();seconds=n;paused=false;$('timerPause').textContent='Ⅱ';$('liveTimer').hidden=false;tick();timer=setInterval(()=>{if(!paused&&seconds>0){seconds--;tick()}if(seconds===0){clearInterval(timer);timer=null}},1000)}
function teamCard(t,editable){const card=el('section','live-team-score live-team-'+t);card.append(el('h2','',session.teams[t]));const row=el('div','live-score-controls');if(editable){const minus=el('button','','−');minus.setAttribute('aria-label','إنقاص نقاط '+session.teams[t]);minus.onclick=()=>{scores[t]-=100;renderScores()};row.append(minus)}row.append(el('b','',ar(scores[t])));if(editable){const plus=el('button','','+');plus.setAttribute('aria-label','زيادة نقاط '+session.teams[t]);plus.onclick=()=>{scores[t]+=100;renderScores()};row.append(plus)}card.append(row);return card}
function teamAids(t,onBoard=false){const root=el('div','live-team-aids'+(t===turn?' is-active-turn':''));root.setAttribute('aria-label','مساعدات '+session.teams[t]);session.aids.forEach(name=>{const i=aidNames.indexOf(name),usedAid=aidUsed[t].has(name),button=el('button','live-team-aid'+(usedAid?' is-used':''));button.type='button';button.title=usedAid?name+' — مستخدمة':t!==turn?'متاحة في دور '+session.teams[t]:name;button.setAttribute('aria-label',name+' — '+session.teams[t]+(usedAid?' — مستخدمة':''));button.disabled=onBoard||!canUseAid(name,t);button.setAttribute('aria-pressed',String(usedAid));const icon=el('span','');icon.innerHTML=window.BaynanaAidArtwork[i]||'';button.append(icon,el('small','',name));button.onclick=()=>{if(onBoard||t!==turn||aidUsed[t].has(name))return;openAid(name,i,t)};root.append(button)});return root}
function teamDock(t){const group=el('div','live-team-dock live-team-dock-'+t+(t===turn&&!awaitingDraw?' is-turn':''));const card=teamCard(t,true);card.querySelector('h2').append(teamAids(t,true));group.append(card);return group}
function nextTeam() {
  return (turn + 1) % session.teams.length;
}

const turnPicker = el('button', 'live-turn-picker');
turnPicker.type = 'button';
const pickerLogo = el('img');
pickerLogo.src = '/baynana/assets/baynana-wordmark-v2.webp';
pickerLogo.alt = '';
const pickerArrow = el('span', 'live-turn-picker-arrow');
pickerArrow.setAttribute('aria-hidden', 'true');
const pickerLabel = el('span', 'live-turn-picker-label');
pickerLabel.setAttribute('role', 'status');
const pickerGroup = el('div', 'live-turn-picker-group');
turnPicker.append(pickerLogo, pickerArrow);
pickerGroup.append(turnPicker, pickerLabel);
let arrowAngle = 0;

function angleToTeam(team) {
  const target = $('liveBoardFooter').querySelector('.live-team-dock-' + team);
  if (!target) return arrowAngle;
  const from = turnPicker.getBoundingClientRect();
  const to = target.getBoundingClientRect();
  return Math.atan2(to.y + to.height / 2 - from.y - from.height / 2,
    to.x + to.width / 2 - from.x - from.width / 2) * 180 / Math.PI;
}

function pointToTeam(duration = 480) {
  if (!session || awaitingDraw || drawing || $('liveBoardView').hidden || $('gamePreview').hidden) return;
  const previousAngle = arrowAngle;
  const difference = angleToTeam(turn) - previousAngle;
  arrowAngle += ((difference % 360 + 540) % 360) - 180;
  pickerArrow.style.transform = 'rotate(' + arrowAngle + 'deg)';
  if (Math.abs(arrowAngle - previousAngle) > 1 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    pickerArrow.animate([
      { transform: 'rotate(' + previousAngle + 'deg)' },
      { transform: 'rotate(' + arrowAngle + 'deg)' }
    ], { duration, easing: 'ease-out' });
  }
}

turnPicker.onclick = async () => {
  if (!awaitingDraw || drawing || switching) return;
  drawing = true;
  const firstTeam = Math.floor(Math.random() * session.teams.length);
  turnPicker.disabled = true;
  pickerLabel.textContent = 'جاري اختيار الفريق';
  pickerArrow.hidden = false;
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const destination = angleToTeam(firstTeam);
    const distance = ((destination - arrowAngle) % 360 + 360) % 360;
    const end = arrowAngle + 1080 + distance;
    await pickerArrow.animate([
      { transform: 'rotate(' + arrowAngle + 'deg)' },
      { transform: 'rotate(' + end + 'deg)' }
    ], { duration: 1500, easing: 'cubic-bezier(.15,.65,.25,1)' }).finished;
    arrowAngle = end;
    pickerArrow.style.transform = 'rotate(' + end + 'deg)';
  }
  turn = firstTeam;
  awaitingDraw = false;
  drawing = false;
  renderBoard();
  renderScores();
};

window.addEventListener('resize', () => pointToTeam());

function renderScores(turnDuration) {
  saveRound();
  $('liveTurn').disabled = Boolean(active) || awaitingDraw;
  $('liveTurn').textContent = awaitingDraw ? 'بانتظار القرعة' : 'دور الفريق: ' + session.teams[turn] + ' ↻';
  const footer = $('liveBoardFooter');
  const docks = session.teams.map((_, index) => teamDock(index));
  turnPicker.disabled = !awaitingDraw || drawing;
  turnPicker.setAttribute('aria-label', awaitingDraw ? 'اختيار الفريق الذي يبدأ' : 'دور ' + session.teams[turn]);
  pickerLabel.textContent = awaitingDraw ? 'اضغط للقرعة' : 'الدور: ' + session.teams[turn];
  pickerArrow.hidden = awaitingDraw && !drawing;
  docks.splice(session.teams.length === 2 ? 1 : 0, 0, pickerGroup);
  footer.classList.toggle('many-teams', session.teams.length > 2);
  footer.classList.toggle('turn-pair', session.teams.length === 2);
  footer.classList.toggle('turn-quartet', session.teams.length === 4);
  footer.style.setProperty('--team-count', session.teams.length);
  footer.replaceChildren(...docks);
  pointToTeam(turnDuration);
  const side = $('liveSidebar');
  side.replaceChildren();
  session.teams.forEach((_, index) => side.append(teamCard(index, false), teamAids(index)));
  const notice = el('p', 'live-aid-notice', questionNotice());
  notice.id = 'liveAidNotice';
  side.append(notice);
}
function renderBoard() {
  const grid = $('liveBoard');
  const categories = session.categories.flat();
  grid.replaceChildren();
  categories.forEach((name, categoryIndex) => {
    const card = el('article', 'live-category');
    const art = el('div', 'live-category-art');
    const cover = categoryCovers.get(name);
    if (cover?.illustration) {
      art.style.setProperty('--cover-tone', cover.tone);
      const illustration = cover.illustration.cloneNode(true);
      if (illustration instanceof HTMLImageElement) {
        illustration.loading = 'eager';
        illustration.addEventListener('error', () => {
          illustration.remove();
          art.classList.add('category-without-art');
        }, { once: true });
      }
      art.append(illustration);
    } else {
      art.classList.add('category-without-art');
    }
    art.append(el('h2', '', name));

    const points = el('div', 'live-point-grid');
    [200, 200, 400, 400, 600, 600].forEach((value, questionIndex) => {
      const key = categoryIndex + '-' + questionIndex;
      const button = el('button', 'live-point live-point-' + value, ar(value));
      const questionId = session.questionIds?.[categoryIndex * 6 + questionIndex];
      const record = window.BaynanaQuestions.get(questionId);
      const previous = session.cycleRepeats || [];
      const repeats = previous.includes(questionId);
      const waiting = repeats && session.questionIds.slice(categoryIndex * 6, categoryIndex * 6 + 6)
        .some((id, slot) => id && !previous.includes(id) && !used.has(categoryIndex + '-' + slot));
      button.disabled = awaitingDraw || used.has(key) || !record || waiting;
      if (waiting) button.title = 'خلّص الأسئلة الجديدة في الفئة أول';
      if (!record && !used.has(key)) button.title = 'لا يوجد سؤال متاح بهذا المستوى';
      button.setAttribute('aria-label', name + ' — ' + value + ' نقطة — سؤال ' + (questionIndex + 1));
      button.onclick = () => transitionTo(() => openQuestion({ name, points: value, key, questionId, record }));
      points.append(button);
    });
    card.append(art, points);
    grid.append(card);
  });
}
function openQuestion(q){active=q;stage='question';stopTimer();$('liveExit').textContent='خروج من السؤال';$('liveBoardView').hidden=true;$('liveQuestionView').hidden=false;$('liveBackBoard').hidden=false;$('liveCategory').textContent=q.name;renderQuestionPoints();renderContent();renderScores();if(q.record.categoryId!=='auction'&&q.record.durationSeconds)startTimer(q.record.durationSeconds);window.scrollTo({top:0,behavior:'instant'})}
const imageZoom = el('dialog', 'bank-image-zoom');
imageZoom.setAttribute('aria-label', 'صورة السؤال المكبرة');
const zoomClose = el('button', 'result-button', 'إغلاق الصورة');
zoomClose.type = 'button';
zoomClose.onclick = () => imageZoom.close();
imageZoom.addEventListener('click', event => {
  if (event.target === imageZoom) imageZoom.close();
});
imageZoom.addEventListener('close', () => imageZoom.querySelector(':scope > :is(.bank-image, .bank-answer-players)')?.remove());
imageZoom.append(zoomClose);
document.body.append(imageZoom);

function questionImage(content, record, answer = false, grouped = false) {
  const media = record.image;
  const logoChoices = Number.isInteger(media?.logoCorrect);
  const source = answer && !logoChoices ? media?.originalDataUrl : media?.dataUrl || media?.src;
  if (!source) return;
  const frame = el('div', 'bank-image');
  if (['game-poster', 'player-number', 'image-zoom'].includes(record.categoryId)) frame.classList.add('bank-game-poster');
  if (logoChoices) frame.classList.add('bank-logo-choices');
  const picture = el('img');
  const original = window.BaynanaQuestions.imageUrl(source);
  const tile = el('div', 'bank-image-tile');
  const preview = grouped ? frame : imageZoomTrigger(frame);
  const notice = el('span', 'bank-media-error');
  const retry = el('button', 'result-button result-secondary', 'إعادة تحميل الصورة');
  notice.setAttribute('role', 'status');
  retry.type = 'button';
  notice.hidden = retry.hidden = true;
  picture.addEventListener('error', () => {
    preview.hidden = true;
    notice.hidden = retry.hidden = false;
    notice.textContent = 'تعذّر عرض الصورة';
  });
  picture.addEventListener('load', () => {
    preview.hidden = false;
    notice.hidden = retry.hidden = true;
    notice.textContent = '';
  });
  retry.onclick = () => {
    retry.hidden = true;
    notice.textContent = 'جارٍ تحميل الصورة…';
    const fresh = new URL(original);
    if (fresh.protocol === 'http:' || fresh.protocol === 'https:') {
      fresh.searchParams.set('_image_retry', Date.now());
    }
    picture.src = fresh.href;
  };
  picture.decoding = 'async';
  picture.alt = record.name || (logoChoices ? 'خيارات الشعارات: أ، ب، ج' : answer ? 'صورة الإجابة' : 'صورة السؤال');
  frame.append(picture);
  if (media.sprite) {
    const { columns, rows, slot, width, height } = media.sprite;
    frame.classList.add('bank-sprite');
    frame.style.aspectRatio = (width / columns) + ' / ' + (height / rows);
    picture.style.width = columns * 100 + '%';
    picture.style.height = rows * 100 + '%';
    picture.style.left = -(slot % columns) * 100 + '%';
    picture.style.top = -Math.floor(slot / columns) * 100 + '%';
  }
  if (!answer) {
    for (const region of media.nameMasks || []) {
      const mask = el('span', 'bank-image-mask');
      Object.assign(mask.style, {
        left: region.x * 100 + '%', top: region.y * 100 + '%',
        width: region.w * 100 + '%', height: region.h * 100 + '%',
        backgroundColor: region.color
      });
      if (region.shape === 'ellipse') mask.style.borderRadius = '50%';
      if (region.shape === 'ring') {
        const radius = region.innerRadius || 65;
        mask.style.maskImage = 'radial-gradient(ellipse closest-side, transparent ' +
          radius + '%, #000 ' + (radius + 2) + '%, #000 99%, transparent 100%)';
      }
      if (region.half === 'top') mask.style.clipPath = 'inset(0 0 50% 0)';
      frame.append(mask);
    }
    if (record.target?.arrow) {
      const { start, shaftEnd, head } = record.target.arrow;
      const ns = 'http://www.w3.org/2000/svg';
      const arrow = document.createElementNS(ns, 'svg');
      arrow.setAttribute('viewBox', '0 0 600 440');
      arrow.setAttribute('aria-hidden', 'true');
      const line = document.createElementNS(ns, 'line');
      for (const [key, value] of Object.entries({
        x1: start[0], y1: start[1], x2: shaftEnd[0], y2: shaftEnd[1],
        stroke: '#ed4c20', 'stroke-width': 7
      })) line.setAttribute(key, value);
      const tip = document.createElementNS(ns, 'polygon');
      tip.setAttribute('points', head.map(point => point.join(',')).join(' '));
      tip.setAttribute('fill', '#ed4c20');
      tip.setAttribute('stroke', 'white');
      tip.setAttribute('stroke-width', '3');
      arrow.append(line, tip);
      frame.append(arrow);
    }
  }
  tile.append(preview, notice, retry);
  if (record.name) tile.append(el('span', '', record.name));
  content.append(tile);
  picture.src = original;
}

function imageZoomTrigger(media) {
  const zoom = el('button', 'bank-image-trigger');
  zoom.type = 'button';
  zoom.append(media, el('span', 'bank-image-zoom-label', 'اضغط للتكبير'));
  zoom.onclick = () => {
    const images = media.querySelectorAll('img');
    if (![...images].some(picture => picture.complete && picture.naturalWidth)) return;
    const enlarged = media.cloneNode(true);
    enlarged.querySelectorAll('img').forEach((picture, index) => {
      picture.src = images[index].currentSrc || images[index].src;
    });
    imageZoom.prepend(enlarged);
    imageZoom.showModal();
    zoomClose.focus();
  };
  return zoom;
}

function questionVideo(content, media, label) {
  const player = el('div', 'bank-video-player');
  const video = el('video');
  const original = new URL(media.src, new URL('/baynana/', location.origin)).href;
  const cached = window.BaynanaQuestions.mediaUrl(media.src);
  const retry = el('button', 'result-button result-secondary', 'إعادة تحميل المقطع');
  retry.type = 'button';
  retry.hidden = true;
  retry.onclick = () => {
    retry.hidden = true;
    video.src = original;
    video.load();
  };
  video.addEventListener('error', () => {
    if (video.src !== original) {
      retry.click();
    } else {
      retry.hidden = false;
    }
  });
  video.src = cached;
  video.controls = true;
  video.playsInline = true;
  video.preload = 'metadata';
  video.setAttribute('aria-label', label);

  const expand = el('button', 'result-button result-secondary', 'تكبير المقطع');
  expand.type = 'button';
  expand.onclick = () => {
    const dialog = el('dialog', 'bank-image-zoom bank-video-zoom');
    dialog.setAttribute('aria-label', label);
    const close = el('button', 'result-button', 'إغلاق التكبير');
    close.type = 'button';
    close.onclick = () => dialog.close();
    dialog.addEventListener('close', () => {
      player.prepend(video, retry);
      dialog.remove();
    }, { once: true });
    document.body.append(dialog);
    dialog.append(video, retry, close);
    dialog.showModal();
    close.focus();
  };
  player.append(video, retry, expand);
  content.append(player);
}

function createVoicePlayer({ src: source, fallbackSrc }) {
  const player = el('div', 'voice-player');
  const audio = el('audio');
  const original = new URL(source, new URL('/baynana/', location.origin)).href;
  audio.src = window.BaynanaQuestions.mediaUrl(source);
  audio.preload = 'metadata';

  const toggle = el('button', 'voice-player-toggle', '▶');
  toggle.type = 'button';
  const seek = el('input', 'voice-player-seek');
  seek.type = 'range';
  seek.min = '0';
  seek.step = '0.1';
  seek.max = '1';
  seek.value = '0';
  seek.disabled = true;
  seek.setAttribute('aria-label', 'موضع المقطع');
  const time = el('span', 'voice-player-time');
  time.dir = 'ltr';
  const message = el('span', 'voice-player-message');
  message.setAttribute('role', 'status');

  const format = seconds => {
    const value = Math.floor(seconds || 0);
    return Math.floor(value / 60) + ':' + String(value % 60).padStart(2, '0');
  };
  function update() {
    const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
    const playing = !audio.paused && !audio.ended;
    toggle.textContent = playing ? 'Ⅱ' : '▶';
    toggle.setAttribute('aria-label', playing ? 'إيقاف مؤقت' : 'تشغيل المقطع');
    seek.max = String(duration || 1);
    seek.disabled = !duration;
    seek.value = String(audio.currentTime);
    time.textContent = format(audio.currentTime) + ' / ' + format(duration);
  }
  toggle.onclick = async () => {
    if (!audio.paused) {
      audio.pause();
      return;
    }
    try {
      message.textContent = '';
      await audio.play();
    } catch {
      message.textContent = 'تعذّر تشغيل المقطع. جرّب مرة ثانية.';
    }
  };
  seek.oninput = () => { audio.currentTime = Number(seek.value); };
  for (const event of ['loadedmetadata', 'timeupdate', 'play', 'pause', 'ended']) {
    audio.addEventListener(event, update);
  }
  audio.addEventListener('error', () => {
    const fallback = fallbackSrc && new URL(fallbackSrc, new URL('/baynana/', location.origin)).href;
    if (audio.src !== original && audio.src !== fallback) {
      audio.src = original;
    } else if (fallback && audio.src !== fallback) {
      audio.src = fallback;
    } else {
      message.textContent = 'المقطع غير متاح.';
    }
  });
  update();
  player.append(audio, toggle, seek, time, message);
  return player;
}

function renderContent() {
  const content = $('liveQuestionContent');
  content.querySelectorAll('audio, video').forEach(media => media.pause());
  const timerDisplay = $('liveTimer');
  if (content.contains(timerDisplay)) $('liveReveal').before(timerDisplay);
  content.replaceChildren();
  const question = active.record;
  content.dataset.category = question.categoryId;
  content.dataset.stage = stage;
  $('reportQuestion').dataset.questionId = question.id;
  $('reportQuestion').hidden = stage === 'judge';
  $('liveReveal').hidden = stage !== 'question';
  $('liveReveal').textContent = question.answer ? 'كشف الإجابة' : 'إنهاء التحدي';
  $('liveJudge').hidden = stage !== 'answer';
  $('liveReturnQuestion').hidden = stage !== 'answer';
  if (stage === 'question') {
    content.append(el('h2', 'bank-question-text', question.prompt));
    if (question.categoryId === 'auction' && question.durationSeconds > 0) {
      const start = el('button', 'result-button', 'ابدأ المؤقت');
      start.type = 'button';
      start.onclick = () => {
        start.hidden = true;
        startTimer(question.durationSeconds);
        $('timerPause').focus();
      };
      content.append(start, timerDisplay);
    }

    if (question.categoryId === 'image-zoom' && question.image?.zoomStages?.length) {
      const stage = el('div', 'zoom-question-stages');
      const controls = el('button', 'result-button result-secondary', 'وسّع الصورة');
      controls.type = 'button';
      let step = 0;
      const paint = () => {
        stage.replaceChildren();
        questionImage(stage, { ...question, image: { src: question.image.zoomStages[step] } });
        controls.disabled = step >= question.image.zoomStages.length - 1;
      };
      controls.onclick = () => { step++; paint(); };
      paint();
      content.append(stage, controls);
    } else {
      questionImage(content, question);
    }
    if (question.video?.src) questionVideo(content, question.video, 'مقطع السؤال');
    if (question.categoryId === 'celebrity-voice' && question.audio?.src) {
      content.append(createVoicePlayer(question.audio));
    } else if (question.audio?.src) {
      const audio = el('audio', 'bank-question-audio');
      audio.src = window.BaynanaQuestions.mediaUrl(question.audio.src);
      audio.controls = true;
      audio.preload = 'none';
      audio.setAttribute('aria-label', 'تشغيل مقطع السؤال');
      content.append(audio);
    }
  } else if (stage === 'answer') {
    const title = el('h2', 'live-answer-title bank-question-text', question.answer || 'مين فاز بالمزاد؟');
    if (question.categoryId === 'game-poster' && question.answerArabic) {
      const arabic = el('span', '', question.answerArabic);
      arabic.lang = 'ar';
      arabic.dir = 'rtl';
      const english = el('span', '', question.answer);
      english.lang = 'en';
      english.dir = 'ltr';
      title.replaceChildren(arabic, el('br'), english);
    }
    content.append(title);
    questionImage(content, question, true);
    if (question.answerVideo?.src) questionVideo(content, question.answerVideo, 'مقطع الإجابة');
    if (question.explanation) content.append(el('p', 'bank-answer-note', question.explanation));
    if (question.players?.length) {
      const players = el('div', 'bank-answer-players');
      question.players.forEach(player => questionImage(players, player, false, true));
      const zoom = imageZoomTrigger(players);
      zoom.classList.add('bank-answer-players-trigger');
      content.append(zoom);
    }
  } else {
    content.append(el('h2', '', 'مين جاوب؟'));
    const choices = el('div', 'live-judge-choices');
    session.teams.forEach((team, index) => {
      const button = el('button', 'live-primary live-choice-' + index, team);
      button.disabled = questionAids.get(active.key)?.blockedTeam === index;
      button.onclick = () => finishQuestion(index);
      choices.append(button);
    });
    const none = el('button', 'live-none', 'ولا أحد');
    none.onclick = () => finishQuestion(-1);
    choices.append(none);
    content.append(choices);
  }
}
async function finishQuestion(winner) {
  if (!active || stage !== 'judge' || switching) return;
  const effect = questionAids.get(active.key);
  if (winner >= 0 && effect?.blockedTeam === winner) return;
  if (active.questionId) {
    switching = true;
    try {
      const phone = roundHistoryKey.slice('baynana-history-v1:'.length);
      await window.BaynanaAvailability.consume(phone === 'guest' ? '' : phone, active.questionId, roundId, active.key);
    } catch {
      const notice = document.getElementById('liveAidNotice');
      if (notice) notice.textContent = 'تعذّر حفظ السؤال. حاول مرة أخرى.';
      return;
    } finally {
      switching = false;
    }
  }
  if (winner >= 0) scores[winner] += active.points * (effect?.doubleTeam === winner ? 2 : 1);
  used.add(active.key);
  questionAids.delete(active.key);
  turn = nextTeam();
  showBoard();
  renderBoard();
  renderScores();
  if (used.size >= totalQuestions) endGame();
}

function showBoard() {
  $('liveQuestionContent').querySelectorAll('audio, video').forEach(media => media.pause());
  active = null;
  $('liveTurn').disabled = false;
  stopTimer();
  $('liveExit').textContent = 'خروج';
  $('liveQuestionView').hidden = true;
  $('liveBoardView').hidden = false;
  $('liveBackBoard').hidden = true;
}

function endGame() {
  if (drawing) return;
  $('liveQuestionContent').querySelectorAll('audio, video').forEach(media => media.pause());
  saveRound();
  stopTimer();
  $('liveBoardView').hidden = true;
  $('liveQuestionView').hidden = true;
  $('liveBackBoard').hidden = true;
  const root = $('liveResults');
  const topScore = Math.max(...scores);
  const leaders = session.teams.filter((_, index) => scores[index] === topScore);
  const tied = leaders.length > 1;

  const header = el('header', 'result-header');
  const leave = el('button', 'result-button result-secondary', 'خروج');
  leave.onclick = exit;
  const brand = document.querySelector('.live-session .arena-brand').cloneNode(true);
  brand.classList.add('result-brand');
  header.append(brand, leave);

  const content = el('div', 'result-content');
  const trophy = el('div', 'result-trophy');
  trophy.setAttribute('aria-hidden', 'true');
  const trophyImage = el('img');
  trophyImage.src = 'assets/results-trophy-branded.webp';
  trophyImage.alt = '';
  trophy.append(trophyImage);
  const title = el('h2', '', 'انتهت اللعبة!');
  title.tabIndex = -1;
  let headline = 'الفائز: ' + leaders[0];
  if (tied) headline = session.teams.length === 2 ? 'تعادل الفريقان' : 'تعادل في الصدارة: ' + leaders.join(' و');
  const outcome = el('p', 'result-outcome', headline);
  const cards = el('div', 'result-cards');
  session.teams.forEach((name, index) => {
    const inLead = scores[index] === topScore;
    const status = inLead ? (tied ? 'تعادل' : 'كفووو!') : 'جبت العيد';
    const card = el('article', 'result-card' + (inLead ? ' result-winner' : ''));
    card.append(el('span', 'result-status', status), el('h3', '', name),
      el('strong', 'result-score', ar(scores[index]) + ' نقطة'));
    cards.append(card);
  });

  const actions = el('div', 'result-actions');
  const replay = el('button', 'result-button', 'العب مرة ثانية');
  const fresh = el('button', 'result-button result-secondary', 'لعبة جديدة');
  fresh.onclick = () => {
    document.body.classList.remove('baynana-playing');
    window.openCategorySetup({ fresh: true });
  };
  if (used.size < totalQuestions) {
    replay.textContent = 'إكمال اللعب';
    replay.onclick = renderRound;
    actions.append(replay);
  }
  actions.append(fresh);
  content.append(title, outcome, cards, actions);
  root.replaceChildren(trophy, header, content);
  root.hidden = false;
  window.scrollTo({ top: 0, behavior: 'instant' });
  title.focus({ preventScroll: true });
}
function exit(){stopTimer();$('liveQuestionContent').replaceChildren();window.BaynanaQuestions.releaseMedia();if(viewingHistory){document.body.classList.remove('baynana-playing');window.openCategorySetup({fresh:true});window.showBaynanaHistory(true);return;}$('gamePreview').hidden=true;$('landing').hidden=false;document.body.classList.remove('baynana-playing');window.scrollTo({top:0,behavior:'instant'})}

let pendingAid=null,pendingAidTeam=null;const aidDescriptions={'إجابتين':'لديكم فرصتان للإجابة على السؤال بدل فرصة واحدة.','دبلها':'ضاعف نقاط هذا السؤال لفريقك.','كلّم المطنوخ':'لديك ٦٠ ثانية للاتصال بصديق ومساعدتك في الإجابة.','بلوك':'امنع الفريق المنافس من الإجابة على هذا السؤال.','تحايل':'لديك ١٥ ثانية للبحث عن الإجابة من أي مكان.'};
function openAid(name,index,team=turn){if(!canUseAid(name,team))return;pendingAid=name;pendingAidTeam=team;$('liveAidIcon').innerHTML=window.BaynanaAidArtwork[index]||'';$('liveAidTitle').textContent=name;$('liveAidDescription').textContent=aidDescriptions[name];const timed=name==='كلّم المطنوخ'||name==='تحايل';$('aidCountdown').hidden=!timed;$('aidCountdownValue').textContent=ar(name==='كلّم المطنوخ'?60:15);$('liveAidInstruction').textContent=timed?'اضغط ابدأ لما تكونون جاهزين':'تُستخدم هذه المساعدة مرة واحدة لفريقك';$('beginLiveAid').textContent=timed?'ابدأ':'استخدم المساعدة';const field = $('blockOpponentField');
  field.hidden = name !== 'بلوك' || session.teams.length === 2;
  if (!field.hidden) {
    const opponents = $('blockOpponent');
    opponents.replaceChildren();
    session.teams.forEach((name, index) => {
      if (index !== team) opponents.add(new Option(name, String(index)));
    });
    opponents.value = String(nextTeam());
  }
  $('liveAidDialog').showModal()
}
$('closeLiveAid').onclick = () => $('liveAidDialog').close();
$('beginLiveAid').onclick = () => {
  const name = pendingAid;
  if (!name || !canUseAid(name, pendingAidTeam)) return;
  $('liveAidDialog').close();
  pendingAid = null;
  const effect = questionAids.get(active.key) || {};
  if (name === 'دبلها') effect.doubleTeam = turn;
  if (name === 'بلوك') effect.blockedTeam = session.teams.length === 2 ? nextTeam() : Number($('blockOpponent').value);
  if (name === 'إجابتين') effect.secondChanceTeam = turn;
  questionAids.set(active.key, effect);
  aidUsed[turn].add(name);
  renderQuestionPoints();
  renderScores();
  if (name === 'كلّم المطنوخ') startTimer(60);
  if (name === 'تحايل') startTimer(15);
};
function leaveQuestion() {
  if (!active || switching) return;
  turn = nextTeam();
  showBoard();
  renderScores(850);
}

function requestExit(){if(drawing)return;if(!$('liveQuestionView').hidden){leaveQuestion();return}$('leaveGameDialog').showModal()}
$('keepPlaying').onclick=()=>$('leaveGameDialog').close();$('confirmLeaveGame').onclick=()=>{$('leaveGameDialog').close();exit()};

function renderRound() {
  $('landing').hidden = true;
  $('categorySetup').hidden = true;
  $('gamePreview').hidden = false;
  document.body.classList.add('baynana-playing');
  $('liveSessionTitle').textContent = session.name;
  $('liveResults').hidden = true;
  showBoard();
  renderBoard();
  renderScores();
  if (used.size >= totalQuestions) endGame();
}

window.assignBaynanaRound = (draft, accountUsed) => {
  const previousIds = accountUsed || new Set();
  for (const round of accountUsed ? [] : readHistory(historyKey())) {
    for (const key of round.used) {
      const [categoryIndex, questionIndex] = key.split('-').map(Number);
      const id = round.session.questionIds?.[categoryIndex * 6 + questionIndex];
      if (id) previousIds.add(id);
    }
  }
  draft.questionIds = window.BaynanaQuestions.assign(draft.categories.flat(), previousIds);
  draft.cycleRepeats = accountUsed ? draft.questionIds.filter(id => previousIds.has(id)) : [];
};

window.startBaynanaBoard = newSession => {
  session = newSession;
  turn = 0;
  awaitingDraw = true;
  arrowAngle = 0;
  pickerArrow.style.transform = "";
  scores = session.teams.map(() => 0);
  used = new Set();
  aidUsed = session.teams.map(() => new Set());
  questionAids = new Map();
  roundId = crypto.randomUUID();
  lastRoundUpdate = 0;
  roundHistoryKey = historyKey();
  viewingHistory = false;
  renderRound();
  window.scrollTo({ top: 0, behavior: 'instant' });
};

$('liveTurn').onclick = () => {
  if (active || switching || awaitingDraw) return;
  turn = nextTeam();
  renderScores();
};
$('liveBackBoard').onclick = leaveQuestion;
$('liveReveal').onclick = () => { stopTimer(); stage = 'answer'; renderContent(); renderScores(); };
$('liveReturnQuestion').onclick = () => { stage = 'question'; renderContent(); renderScores(); };
$('liveJudge').onclick = () => { stage = 'judge'; renderContent(); };
$('liveExit').onclick = requestExit;
$('liveEnd').onclick = endGame;
$('timerPause').onclick = () => { paused = !paused; $('timerPause').textContent = paused ? '▶' : 'Ⅱ'; };
$('timerReset').onclick = () => { seconds = 0; tick(); stopTimer(); };

window.renderBaynanaHistory = async () => {
  const key = historyKey();
  const signedIn = roundStorage.emailAccount(key);
  renderHistory(signedIn ? 'جارٍ تحميل ألعابك…' : undefined);
  if (!signedIn) return;
  let message;
  try {
    await roundStorage.sync(key);
  } catch {
    message = 'تعذّر تحميل ألعاب الحساب. جرّب مرة ثانية.';
  }
  if (key === historyKey() && !$('previousGamesPanel').hidden) renderHistory(message);
};

try {
  const saved = JSON.parse(sessionStorage.getItem(legacyRoundKey));
  if (saved?.session?.teams?.length === 2) {
    const key = historyKey();
    const id = crypto.randomUUID();
    roundStorage.save(key, { ...saved, id, updatedAt: Date.now() });
    sessionStorage.removeItem(legacyRoundKey);
  }
} catch {
  // A legacy snapshot is optional.
}

function syncSavedRounds() {
  roundStorage.sync(historyKey()).catch(() => {
    // A later visit to the history screen will retry the sync.
  });
}
window.addEventListener('storage', event => {
  if (event.key === 'baynanaEmailAccount') syncSavedRounds();
});
window.addEventListener('online', syncSavedRounds);
syncSavedRounds();
if (new URLSearchParams(location.search).get('history') === '1') {
  window.openCategorySetup({ fresh: true });
  window.showBaynanaHistory(true);
}
})();
