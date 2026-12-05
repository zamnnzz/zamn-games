const $ = (selector) => document.querySelector(selector);
// Each contestant plays a complete journey through the fifteen prize steps.
const questionBank = window.MILLION_QUESTIONS || [];
const accountProgress = window.createZamnQuestionProgress({
  action: 'million-progress',
  prefix: 'zamn-million-pending:'
});
const progressBank = questionBank.map(({ id }) => ({ q: id }));
const remainingLabels = document.querySelectorAll('[data-million-remaining]');
const replayButton = $('#millionReplay');
const numberFormat = new Intl.NumberFormat('ar-SA-u-nu-arab');
let accountQuestions = null;
let loadingProgress;

function renderRemaining() {
  const remaining = accountQuestions?.size ?? window.MillionQuestionHistory.remaining(questionBank);
  replayButton.hidden = remaining !== 0;
  const label = 'المتبقي ' + numberFormat.format(remaining) + ' من ' +
    numberFormat.format(questionBank.length) + ' سؤال';
  for (const element of remainingLabels) {
    if (element.textContent !== label) element.textContent = label;
  }
}

function refreshProgress() {
  if (loadingProgress) return loadingProgress;
  loadingProgress = accountProgress.remaining(progressBank).then(indices => {
    accountQuestions = accountProgress.owner() ? new Set(indices.map(i => questionBank[i].id)) : null;
    renderRemaining();
  }).finally(() => { loadingProgress = null; });
  return loadingProgress;
}

function selectAccountQuestion(bank, available, used, target, preferred) {
  const candidates = bank.filter(question => available.has(question.id) && !used.has(question.id));
  const planned = candidates.find(question => question.id === preferred?.id);
  if (planned || !candidates.length) return planned;
  const distance = Math.min(...candidates.map(question => Math.abs(question.level - target)));
  const closest = candidates.filter(question => Math.abs(question.level - target) === distance);
  return closest[Math.floor(Math.random() * closest.length)];
}

function recordResolvedQuestion(question) {
  if (!accountQuestions) {
    window.MillionQuestionHistory.record(questionBank, question.id);
  } else if (accountQuestions.delete(question.id)) {
    accountProgress.markAnswerOpened(question.id);
  }
  renderRemaining();
}

const shuffled = values => {
  const copy = [...values];
  for(let i=copy.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[copy[i],copy[j]]=[copy[j],copy[i]];}
  return copy;
};
const prizeSteps = [100,200,300,500,1000,2000,4000,8000,16000,32000,64000,125000,250000,500000,1000000];
document.querySelector('.money-ladder').innerHTML = prizeSteps.map((amount,index) => `<li class="${index === 0 ? 'active' : ''} ${[4,9,14].includes(index) ? 'milestone' : ''}"><b>${index+1}</b><span>${amount.toLocaleString('en-US')}</span></li>`).reverse().join('');
const ladderHeading = document.createElement('h2');
ladderHeading.className = 'ladder-heading';
ladderHeading.textContent = 'الطريق إلى المليون';
document.querySelector('.money-ladder').before(ladderHeading);
const els = {
  screens: document.querySelectorAll(".screen"),
  setup: $("#setupScreen"),
  turn: $("#turnScreen"),
  handoff: $("#handoffScreen"),
  complete: $("#completeScreen"),
  form: $("#playersForm"),
  count: $("#playerCount"),
  minus: $("#minusBtn"),
  plus: $("#plusBtn"),
  names: $("#playerNames"),
  progress: $("#namesProgress"),
  error: $("#formError"),
  queue: $("#playersQueue"),
  counter: $("#turnCounter"),
  currentName: $("#currentName"),
  readyName: $("#readyName"),
  finishName: $("#finishName"),
  turnMessage: $("#turnMessage"),
  readyState: $("#readyState"),
  playingState: $("#playingState"),
  answers: document.querySelectorAll(".official-answer"),
  answerStatus: $("#answerStatus"),
  confirmAnswer: $("#confirmAnswerBtn"),
  begin: $("#beginBtn"),
  finish: $("#finishBtn"),
  finishedName: $("#finishedName"),
  nextName: $("#nextName"),
  next: $("#nextBtn"),
  completed: $("#completedPlayers"),
  restart: $("#restartBtn"),
  fullscreen: $("#fullscreenBtn"),
  toast: $("#toast")
};
const state = { players: [], people: [], groupSize:1, current: 0, started: false, selectedAnswer: null, answered: false, mode: 'individual', contestants: [], usedQuestions:new Set(), question:null, correctIndex:null, turnOver:false, loadingQuestion:false, generation:0 };
const questionTitle = document.querySelector('.question-frame h3');
const questionMeta = document.querySelector('.question-frame small');
const quizActions = document.createElement('div');
quizActions.className = 'quiz-actions';
els.confirmAnswer.before(quizActions);
quizActions.append(els.confirmAnswer, els.finish);
const withdrawButton = document.createElement('button');
withdrawButton.type = 'button';
withdrawButton.className = 'withdraw-btn';
withdrawButton.textContent = 'انسحاب';
quizActions.append(withdrawButton);
withdrawButton.addEventListener('click', async () => {
  if(!state.started || state.answered) return;
  const generation=state.generation,current=state.current,prize=currentContestant().prize;
  const accepted=await GameUI.confirm({title:'تنسحب وتحتفظ برصيدك؟',message:'رصيدك '+prize.toLocaleString('en-US')+' ريال. عند الانسحاب ينتهي دورك.',confirmText:'انسحب برصيدي'});
  if(accepted&&state.started&&!state.answered&&generation===state.generation&&current===state.current&&prize===currentContestant().prize)endTurn();
});
const helpTypes = [
  {id:'half',title:'حذف إجابتين',icon:'50:50'},
  {id:'phone',title:'الاتصال بصديق',icon:'☎'},
  {id:'audience',title:'مساعدة الجمهور',icon:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="7" r="3"/><path d="M6 21v-3a6 6 0 0 1 12 0v3M4 5a3 3 0 0 0 0 6m16-6a3 3 0 0 1 0 6M2 20v-3a4 4 0 0 1 3-4m17 7v-3a4 4 0 0 0-3-4"/></svg>'}
];
const helpBar = document.querySelector('.lifelines');
helpBar.innerHTML = helpTypes.map(help => `<button type="button" class="lifeline-btn" data-help="${help.id}" title="${help.title}" aria-label="${help.title}"><span>${help.icon}</span></button>`).join('');
const prizeDisplay = document.createElement('div');
prizeDisplay.className = 'prize-display';
prizeDisplay.innerHTML = '<span>الرصيد</span><strong aria-live="polite">0</strong>';
helpBar.after(prizeDisplay);
const helpDialog = document.createElement('dialog');
helpDialog.className = 'help-dialog';
helpDialog.setAttribute('aria-labelledby','helpTitle');
helpDialog.innerHTML = '<div class="help-dialog-top"><h2 id="helpTitle"></h2><button type="button" class="close-help" aria-label="إغلاق المساعدة">×</button></div><div class="help-dialog-body"></div><button type="button" class="close-help gold-btn">العودة للسؤال</button>';
document.body.append(helpDialog);
let phoneTimer = null;
helpDialog.querySelectorAll('.close-help').forEach(button => button.addEventListener('click', () => helpDialog.close()));
helpDialog.addEventListener('close', () => { clearInterval(phoneTimer); phoneTimer = null; });
helpBar.addEventListener('click', event => {
  const button = event.target.closest('[data-help]');
  if(button) useLifeline(button.dataset.help);
});

function currentContestant() {
  return state.contestants[state.current];
}

function renderGameProgress() {
  const contestant = currentContestant();
  if(!contestant) return;
  prizeDisplay.querySelector('strong').textContent = contestant.prize.toLocaleString('en-US');
  const target = Math.min(contestant.level, prizeSteps.length - 1);
  document.querySelectorAll('.money-ladder li').forEach((row,index) => {
    const step = prizeSteps.length - 1 - index;
    row.classList.toggle('active', step === target);
    row.classList.toggle('earned', step < contestant.level);
    row.setAttribute('aria-current', step === target ? 'step' : 'false');
  });
  helpBar.querySelectorAll('button').forEach(button => {
    const used = contestant.used[button.dataset.help];
    button.disabled = !state.started || state.loadingQuestion || state.answered || used;
    button.classList.toggle('used', used);
    button.title = helpTypes.find(help => help.id === button.dataset.help).title + (used ? ' — استُخدمت' : ' — مرة واحدة');
    button.setAttribute('aria-label', button.title);
  });
}

function useLifeline(type) {
  const contestant = currentContestant();
  if(!state.started || state.loadingQuestion || state.answered || !contestant || contestant.used[type] || !helpTypes.some(help => help.id === type)) return;
  contestant.used[type] = true;
  if(type === 'half') {
    const wrong = shuffled([0,1,2,3].filter(index => index !== state.correctIndex && !contestant.removed.includes(index))).slice(0,2);
    contestant.removed = wrong;
    wrong.forEach(index => {
      const answer = els.answers[index];
      answer.disabled = true;
      answer.classList.add('eliminated');
      answer.classList.remove('selected');
      answer.setAttribute('aria-pressed','false');
    });
    if(wrong.includes(state.selectedAnswer)) {
      state.selectedAnswer = null;
      els.confirmAnswer.disabled = true;
    }
    els.answerStatus.textContent = 'حُذفت إجابتان. اختر من الإجابتين المتبقيتين.';
  } else {
    const body = helpDialog.querySelector('.help-dialog-body');
    helpDialog.querySelector('h2').textContent = helpTypes.find(help => help.id === type).title;
    if(type === 'phone') {
      body.innerHTML = '<p>اتصل بصديقك واستشره قبل انتهاء الوقت.</p><strong class="phone-countdown" aria-live="off">30</strong><p class="phone-message">ثانية للاستشارة</p>';
      const endsAt = Date.now() + 30000;
      phoneTimer = setInterval(() => {
        const remaining = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
        body.querySelector('.phone-countdown').textContent = remaining;
        if(remaining === 0) { clearInterval(phoneTimer); phoneTimer = null; body.querySelector('.phone-message').textContent = 'انتهى وقت الاستشارة'; }
      },250);
    } else {
      body.innerHTML = '<p>اطلبوا من الحاضرين التصويت على الإجابة. اضغطوا خيار كل مصوّت.</p><div class="audience-votes"></div><small>عدد الأصوات: <b class="vote-total">0</b></small>';
      const votes = [0,0,0,0];
      const letters = ['أ','ب','ج','د'];
      els.answers.forEach((answer,index) => {
        if(contestant.removed.includes(index)) return;
        const vote = document.createElement('button');
        vote.type = 'button';
        vote.className = 'audience-vote';
        const label = document.createElement('span');
        label.textContent = letters[index] + ': ' + answer.querySelector('span').textContent;
        const result = document.createElement('b');
        result.textContent = '0%';
        vote.append(label,result);
        vote.dataset.index = index;
        vote.addEventListener('click', () => {
          votes[index] += 1;
          const total = votes.reduce((sum,value) => sum + value,0);
          body.querySelector('.vote-total').textContent = total;
          body.querySelectorAll('.audience-vote').forEach(option => {
            const percent = Math.round(votes[Number(option.dataset.index)] / total * 100);
            option.querySelector('b').textContent = percent + '%';
            option.style.setProperty('--vote',percent + '%');
          });
        });
        body.querySelector('.audience-votes').append(vote);
      });
    }
    helpDialog.showModal();
  }
  renderGameProgress();
}
let toastTimer = null;
let namesPage = 0;
let namesPerPage = 4;
const namesPager = document.createElement('div');
namesPager.className = 'names-pager';
namesPager.innerHTML = '<button type="button" aria-label="الأسماء السابقة">السابق</button><span aria-live="polite"></span><button type="button" aria-label="الأسماء التالية">التالي</button>';
els.names.after(namesPager);
const pagerButtons = namesPager.querySelectorAll('button');
pagerButtons[0].addEventListener('click', () => { namesPage -= 1; renderNamesPage(); });
pagerButtons[1].addEventListener('click', () => { namesPage += 1; renderNamesPage(); });

document.querySelector('.setup-copy > .kicker').hidden = true;
document.querySelector('.setup-copy > h1').textContent = 'من يلعب؟';
document.querySelector('.setup-copy > .intro').hidden = true;
document.querySelector('.setup-copy > .note').hidden = true;
document.querySelector('.field-title').textContent = 'عدد اللاعبين';
document.querySelector('.hint').hidden = true;
document.querySelector('.names-head b').textContent = 'الأسماء';
document.querySelector('#playersForm button[type="submit"]').textContent = 'ابدأ اللعب';

function renderNamesPage() {
  const fields = Array.from(els.names.children);
  const pages = Math.max(1, Math.ceil(fields.length / namesPerPage));
  namesPage = Math.max(0, Math.min(namesPage, pages - 1));
  fields.forEach((field, index) => { field.hidden = Math.floor(index / namesPerPage) !== namesPage; });
  namesPager.hidden = pages === 1;
  namesPager.querySelector('span').textContent = `${namesPage + 1} / ${pages}`;
  pagerButtons[0].disabled = namesPage === 0;
  pagerButtons[1].disabled = namesPage === pages - 1;
}

function fitViewport() {
  const height = window.visualViewport?.height || window.innerHeight;
  document.documentElement.style.setProperty('--view-height', `${height}px`);
  const pageSize = height < 460 ? 1 : height < 680 || window.innerWidth < 650 ? 2 : 4;
  if (pageSize !== namesPerPage) {
    const focusedIndex = Array.from(els.names.querySelectorAll('input')).indexOf(document.activeElement);
    const firstIndex = focusedIndex >= 0 ? focusedIndex : namesPage * namesPerPage;
    namesPerPage = pageSize;
    namesPage = Math.floor(firstIndex / namesPerPage);
  }
  renderNamesPage();
  if(state.started && state.question) fitQuestionContent();
}
window.addEventListener('resize', fitViewport);
window.visualViewport?.addEventListener('resize', fitViewport);

// One shared header shows all contestants and highlights the active turn.
const contestantsHeader = document.createElement('header');
contestantsHeader.className = 'contestants-header';
contestantsHeader.setAttribute('aria-label', 'المتسابقون');
contestantsHeader.append(els.queue);
els.turn.prepend(contestantsHeader);
const modePicker = document.createElement('fieldset');
modePicker.className = 'mode-picker';
modePicker.innerHTML = '<legend>طريقة اللعب</legend><label><input type="radio" name="playMode" value="individual" checked><span>فردي</span></label><label><input type="radio" name="playMode" value="pairs"><span>دمج لاعبين</span></label><label><input type="radio" name="playMode" value="trios"><span>دمج ثلاثة</span></label><small class="grouping-hint" hidden>الأسماء بالترتيب: كل لاعبين أو ثلاثة يلعبون معًا.</small>';
els.form.prepend(modePicker);
modePicker.addEventListener('change', event => setPlayMode(event.target.value));

els.screens=document.querySelectorAll('.screen');
function setPlayMode(mode) {
  if (!['individual','pairs','trios'].includes(mode)) return;
  state.mode = mode;
  state.groupSize = mode === 'pairs' ? 2 : mode === 'trios' ? 3 : 1;
  document.documentElement.dataset.playMode = mode;
  modePicker.querySelector('.grouping-hint').hidden = state.groupSize === 1;
  els.form.querySelector('button[type="submit"]').textContent='التالي ←';
  document.querySelector('.next-call small').textContent = state.groupSize > 1 ? 'المجموعة التالية' : 'المتسابق التالي';
  els.next.textContent = state.groupSize > 1 ? 'ابدأ دور المجموعة التالية' : 'ابدأ دور المتسابق التالي';
  if(Number(els.count.value) < state.groupSize) els.count.value = String(state.groupSize);
  renderNames();
}
document.querySelector('.setup-copy > h1').textContent = 'من سيربح المليون؟';
document.querySelector('.setup-copy > .intro').hidden = false;
document.querySelector('.setup-copy > .intro').textContent = 'اختاروا عدد المتسابقين واكتبوا أسماءكم.';
document.querySelector('.field-title').textContent = 'عدد المتسابقين';
document.querySelector('.names-head b').textContent = 'أسماء المتسابقين';

function clampCount(value) {
  const number = Number.parseInt(value, 10);
  return Number.isNaN(number) ? 1 : Math.min(12, Math.max(1, number));
}

function showScreen(target) {
  els.screens.forEach((screen) => screen.classList.remove("active"));
  target.classList.add("active");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderNames() {
  els.count.value = String(Math.max(state.groupSize, clampCount(els.count.value)));
  const count = clampCount(els.count.value);
  if (els.names.querySelectorAll('input').length === count) {
    updateProgress();
    fitViewport();
    return;
  }
  const oldValues = Array.from(els.names.querySelectorAll("input")).map((input) => input.value);
  els.count.value = String(count);
  els.names.innerHTML = "";
  for (let index = 0; index < count; index += 1) {
    const label = document.createElement("label");
    label.className = "name-field";
    const badge = document.createElement("span");
    badge.textContent = String(index + 1);
    const input = document.createElement("input");
    input.type = "text";
    input.maxLength = 24;
    input.autocomplete = "off";
    input.placeholder = "اسم المتسابق " + (index + 1);
    input.setAttribute("aria-label", "اسم المتسابق " + (index + 1));
    input.value = oldValues[index] || "";
    input.addEventListener("input", updateProgress);
    label.append(badge, input);
    els.names.appendChild(label);
  }
  updateProgress();
  fitViewport();
}

function updateProgress() {
  const inputs = Array.from(els.names.querySelectorAll("input"));
  const complete = inputs.filter((input) => input.value.trim()).length;
  els.progress.textContent = complete + " من " + inputs.length;
  els.error.hidden = true;
}

function changeCount(amount) {
  els.count.value = String(clampCount(Number(els.count.value) + amount));
  renderNames();
}

async function submitPlayers(event) {
  event.preventDefault();
  const inputs = Array.from(els.names.querySelectorAll("input"));
  const names = inputs.map((input) => input.value.trim());
  const missing = names.findIndex((name) => !name);
  if (missing !== -1) {
    namesPage = Math.floor(missing / namesPerPage);
    renderNamesPage();
    els.error.textContent = "اكتب اسم المتسابق رقم " + (missing + 1) + " للمتابعة.";
    els.error.hidden = false;
    inputs[missing].focus();
    return;
  }
  const normalized = names.map((name) => name.toLocaleLowerCase("ar"));
  const duplicate = normalized.findIndex((name, index) => normalized.indexOf(name) !== index);
  if (duplicate !== -1) {
    namesPage = Math.floor(duplicate / namesPerPage);
    renderNamesPage();
    els.error.textContent = "استخدم اسمًا مختلفًا لكل متسابق حتى تكون الأدوار واضحة.";
    els.error.hidden = false;
    inputs[duplicate].focus();
    return;
  }
  const groups=[];for(let i=0;i<names.length;i+=state.groupSize)groups.push(names.slice(i,i+state.groupSize).map((_,j)=>i+j));
  const start = els.form.querySelector('button[type="submit"]');
  if (start.disabled || replayButton.disabled) return false;
  start.disabled = true;
  try {
    await refreshProgress();
    if ((accountQuestions?.size ?? window.MillionQuestionHistory.remaining(questionBank)) === 0) {
      els.error.textContent = 'خلصت كل أسئلة المليون في حسابك.';
      els.error.hidden = false;
      return false;
    }
    startContestants(names, groups);
    return true;
  } catch {
    els.error.textContent = 'تعذّر تحميل تقدّم الأسئلة. حاول مرة ثانية.';
    els.error.hidden = false;
    return false;
  } finally {
    start.disabled = false;
  }
}

function startContestants(names,groups) {
  state.people = names;
  state.generation+=1;
  state.loadingQuestion=false;
  if(questionBank.length < 15){els.error.textContent='تعذر تحميل الأسئلة. حدّث الصفحة وحاول مرة أخرى.';els.error.hidden=false;showScreen(els.setup);return;}
  state.usedQuestions = new Set();
  state.players = groups.map(members=>members.map(index=>names[index]).join(' + '));
  state.contestants = state.players.map(() => ({ level:0, prize:0, used:{ half:false, phone:false, audience:false }, removed:[] }));
  const pool = shuffled(accountQuestions ? questionBank.filter(question => accountQuestions.has(question.id)) : questionBank);
  state.contestants.forEach(contestant=>contestant.deck=[]);
  // Allocate all journeys together so later contestants receive the same difficulty range.
  for(let level=1;level<=15;level++) for(const contestant of shuffled(state.contestants)) {
    if (!pool.length) break;
    const distance=Math.min(...pool.map(q=>Math.abs(q.level-level)));
    const index=pool.findIndex(q=>Math.abs(q.level-level)===distance);
    contestant.deck.push(pool.splice(index,1)[0]);
  }
  state.contestants.forEach(contestant=>contestant.deck.sort((a,b)=>a.level-b.level));
  state.current = 0;
  state.started = false;
  state.turnOver = false;
  state.question = null;
  renderTurn();
  showScreen(els.turn);
  window.HostGame?.connect();
}

function renderQueue() {
  els.queue.innerHTML = "";
  state.players.forEach((name, index) => {
    const item = document.createElement("li");
    item.className = "queue-item";
    if (index < state.current) item.classList.add("done");
    if (index === state.current) item.classList.add("current");
    const number = document.createElement("span");
    number.className = "queue-num";
    number.textContent = index < state.current ? "✓" : String(index + 1);
    const text = document.createElement("b");
    text.textContent = name;
    text.title = name;
    item.append(number, text);
    els.queue.appendChild(item);
  });
}

function renderTurn() {
  const name = state.players[state.current];
  els.counter.textContent = (state.current + 1) + " / " + state.players.length;
  els.currentName.textContent = name;
  els.readyName.textContent = name;
  els.readyName.title = name;
  els.finishName.textContent = name;
  els.begin.textContent = 'ابدأ الدور';
  els.begin.setAttribute('aria-label', 'ابدأ دور ' + name);
  els.turnMessage.textContent = "تأكد أن " + name + " جاهز ثم ابدأ الدور.";
  els.readyState.hidden = false;
  els.playingState.hidden = true;
  state.started = false;
  resetQuiz();
  renderQueue();
  renderGameProgress();
}

function resetQuiz() {
  state.selectedAnswer = null;
  state.answered = false;
  els.answers.forEach((answer) => {
    answer.disabled = false;
    answer.classList.remove("selected", "correct", "wrong", "muted", "eliminated");
    answer.setAttribute('aria-pressed', 'false');
  });
  els.answerStatus.textContent = "اختر إجابة واحدة";
  els.answerStatus.className = "answer-status";
  els.confirmAnswer.disabled = true;
  els.confirmAnswer.hidden = false;
  els.finish.hidden = true;
  withdrawButton.hidden = false;
  currentContestant()?.removed.forEach(index => { els.answers[index].disabled = true; els.answers[index].classList.add('eliminated'); });
}

function beginTurn() {
  if (state.started) return;
  window.MillionAudio.prepare();
  state.started = true;
  els.readyState.hidden = true;
  els.playingState.hidden = false;
  loadQuestion();
  renderGameProgress();
  els.turnMessage.textContent = state.players[state.current] + " في مقعد المسابقة الآن.";
}

async function loadQuestion() {
  if(state.loadingQuestion || !state.started)return;
  state.loadingQuestion=true;
  const generation=state.generation;
  if(helpDialog.open) helpDialog.close();
  els.answers.forEach(button=>button.disabled=true);
  els.confirmAnswer.disabled=true;
  els.finish.disabled=true;
  withdrawButton.disabled=true;
  const show=()=>{
    if(!state.started || generation!==state.generation)return;
    const contestant=currentContestant();
    if (!accountQuestions) {
      if (!window.MillionQuestionHistory.remaining(questionBank)) {
        showToast('خلصت كل أسئلة المليون.');
        endTurn();
      } else {
        window.MillionQuestionHistory.show({bank:questionBank,used:state.usedQuestions,target:contestant.level+1,preferred:contestant.deck[contestant.level],render:renderQuestion});
      }
      renderRemaining();
      return;
    }
    const question = selectAccountQuestion(questionBank, accountQuestions, state.usedQuestions,
      contestant.level + 1, contestant.deck[contestant.level]);
    if (question) renderQuestion(question);
    else {
      showToast(accountQuestions.size ? 'انتهت الأسئلة المتاحة في هذه الجلسة.' : 'خلصت كل أسئلة المليون في حسابك.');
      endTurn();
    }
  };
  try {
    // Serialize selection across tabs sharing this browser's local history.
    if(navigator.locks?.request)await navigator.locks.request('zamn-million-question-history',show);
    else show();
  } finally {
    if(generation===state.generation){state.loadingQuestion=false;els.finish.disabled=false;withdrawButton.disabled=false;if(state.started)renderGameProgress();}
  }
}

function renderQuestion(question) {
  const contestant = currentContestant();
  const target = contestant.level + 1;
  state.usedQuestions.add(question.id);
  const order = shuffled([0,1,2,3]);
  state.question = {...question, options:order.map(i=>question.options[i])};
  state.correctIndex = order.indexOf(question.correctIndex);
  contestant.removed = [];
  state.turnOver = false;
  questionTitle.textContent = question.question;
  questionMeta.textContent = 'السؤال ' + target + ' / 15 · ' + question.category;
  els.answers.forEach((button,index) => button.querySelector('span').textContent=state.question.options[index]);
  els.playingState.classList.toggle('long-question',question.question.length>75);
  els.playingState.classList.toggle('long-answers',question.options.some(option=>option.length>22));
  resetQuiz();
  renderGameProgress();
  fitQuestionContent();

}

function fitQuestionContent() {
  questionTitle.style.fontSize='';
  els.answers.forEach(button=>button.style.fontSize='');
  const frame=questionTitle.closest('.question-frame');
  const fitsTitle=()=>{const r=questionTitle.getBoundingClientRect(),p=frame.getBoundingClientRect();return r.top>=p.top+3 && r.bottom<=p.bottom-3;};
  let size=parseFloat(getComputedStyle(questionTitle).fontSize);
  while(!fitsTitle() && size>13){size-=.5;questionTitle.style.fontSize=size+'px';}
  els.answers.forEach(button=>{
    const text=button.querySelector('span');let size=parseFloat(getComputedStyle(button).fontSize);
    const fits=()=>{const r=text.getBoundingClientRect(),p=button.getBoundingClientRect();return r.top>=p.top+3 && r.bottom<=p.bottom-3;};
    while(!fits() && size>12){size-=.5;button.style.fontSize=size+'px';}
  });
}

function selectAnswer(event) {
  if (!state.started || state.answered || state.loadingQuestion) return;
  const button = event.currentTarget;
  if(button.disabled || button.classList.contains('eliminated')) return;
  state.selectedAnswer = Number(button.dataset.answer);
  els.answers.forEach((answer) => { answer.classList.remove("selected"); answer.setAttribute('aria-pressed', 'false'); });
  button.classList.add("selected");
  button.setAttribute('aria-pressed', 'true');
  els.answerStatus.textContent = "هل هذه إجابتك النهائية؟";
  els.confirmAnswer.disabled = false;
}

function confirmAnswer() {
  if (!state.started || state.loadingQuestion || state.selectedAnswer === null || state.answered) return;
  window.MillionAudio.stop();
  state.answered = true;
  els.answers.forEach((answer) => { answer.disabled = true; });
  const selected = els.answers[state.selectedAnswer];
  const correct = els.answers[state.correctIndex];
  els.answers.forEach(answer => { if (answer !== selected && answer !== correct) answer.classList.add('muted'); });
  correct.classList.add("correct");
  recordResolvedQuestion(state.question);
  const contestant = currentContestant();
  const isCorrect = state.selectedAnswer === state.correctIndex;
  if(isCorrect) {
    contestant.level = Math.min(contestant.level + 1, prizeSteps.length);
    contestant.prize = prizeSteps[contestant.level - 1];
  } else {
    contestant.prize = contestant.level >= 10 ? prizeSteps[9] : contestant.level >= 5 ? prizeSteps[4] : 0;
  }
  state.turnOver = !isCorrect || contestant.level === prizeSteps.length;
  if (isCorrect) {
    els.answerStatus.textContent = contestant.level === 15 ? 'مبروك! ربحت المليون!' : 'إجابة صحيحة! رصيدك ' + contestant.prize.toLocaleString('en-US') + ' ريال';
    els.answerStatus.className = "answer-status correct";
    cue('correct');
  } else {
    selected.classList.remove("selected");
    selected.classList.add("wrong");
    cue('wrong');
    els.answerStatus.textContent = 'الإجابة الصحيحة: ' + state.question.options[state.correctIndex] + ' · رصيدك ' + contestant.prize.toLocaleString('en-US');
    els.answerStatus.className = "answer-status wrong";
  }
  els.confirmAnswer.hidden = true;
  els.finish.hidden = false;
  els.finish.textContent = state.turnOver ? 'إنهاء الدور' : 'السؤال التالي ←';
  withdrawButton.hidden = true;
  renderGameProgress();
}

function finishTurn() {
  if (!state.started || !state.answered) return;
  window.MillionAudio.prepare();
  if(!state.turnOver){loadQuestion();return;}
  endTurn();
}

function endTurn() {
  if(!state.started) return;
  window.MillionAudio.stop();
  if(helpDialog.open) helpDialog.close();
  const contestant=currentContestant();
  contestant.outcome=contestant.level===15?'winner':state.answered?'lost':'withdrawn';
  state.started = false;
  const name = state.players[state.current];
  if (state.current === state.players.length - 1) {
    renderComplete();
    showScreen(els.complete);
    return;
  }
  renderOutcome(els.handoff);
  els.finishedName.textContent = name;
  els.nextName.textContent = state.players[state.current + 1];
  showScreen(els.handoff);
}

function nextPlayer() {
  if(!els.handoff.classList.contains('active')) return;
  state.current += 1;
  renderTurn();
  showScreen(els.turn);
}

function renderOutcome(screen) {
  const c=currentContestant(),kind=c.outcome||'lost';
  screen.dataset.outcome=kind;
  screen.querySelector('.outcome-kicker').textContent=kind==='winner'?'ألف مبروك.. المليون لك!':kind==='withdrawn'?'انسحاب برصيدك':'انتهى دورك';
  screen.querySelector('.outcome-label').textContent=kind==='winner'?'ربحت الجائزة الكبرى':'رصيدك النهائي';
  screen.querySelector('.outcome-amount').textContent=c.prize.toLocaleString('en-US');
  screen.querySelector('.outcome-message').textContent=kind==='winner'?'خمسة عشر سؤالًا.. ووصلت للقمة.':kind==='withdrawn'?'اخترت الانسحاب واحتفظت بكل رصيدك.':c.prize>0?'انتهت المحاولة، ومبلغ الأمان محفوظ لك.':'شكرًا لمشاركتك.. حظ أوفر في التحدي القادم.';
}

function renderComplete() {
  renderOutcome(els.complete);
  document.querySelector('#finalName').textContent=state.players[state.current];
  els.complete.dataset.solo=String(state.players.length===1);
  document.querySelector('#completeScreen .intro').textContent = state.groupSize > 1 ? 'انتهت أدوار جميع المجموعات.' : 'انتهت أدوار جميع المتسابقين.';
  els.completed.innerHTML = "";
  state.players.forEach((name, index) => {
    const chip = document.createElement("span");
    const resultName = document.createElement('b');
    resultName.className = 'result-name';
    resultName.textContent = (index + 1) + '. ' + name;
    resultName.title = name;
    const prize = document.createElement('b');
    prize.className = 'result-prize';
    prize.textContent = state.contestants[index].prize.toLocaleString('en-US')+' ريال';
    chip.append(resultName, prize);
    els.completed.appendChild(chip);
  });
}

function restart() {
  window.HostGame?.disconnect();
  window.MillionAudio.stop();
  state.generation+=1;
  state.loadingQuestion=false;
  if(helpDialog.open) helpDialog.close();
  state.players = [];
  state.contestants = [];
  state.current = 0;
  state.started = false;
  state.question = null;
  state.usedQuestions = new Set();
  renderNames();
  showScreen(els.setup);
}

function cue(type) {
  window.MillionAudio.play(type);
}

function showToast(message) {
  window.clearTimeout(toastTimer);
  els.toast.textContent = message;
  els.toast.classList.add("show");
  toastTimer = window.setTimeout(() => els.toast.classList.remove("show"), 2200);
}

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch (_) {
    showToast("وضع ملء الشاشة غير متاح في هذا المتصفح.");
  }
}

els.count.addEventListener("change", renderNames);
els.count.addEventListener("input", renderNames);
els.minus.addEventListener("click", () => changeCount(-1));
els.plus.addEventListener("click", () => changeCount(1));
els.form.addEventListener("submit", submitPlayers);
els.begin.addEventListener("click", beginTurn);
els.answers.forEach((answer) => answer.addEventListener("click", selectAnswer));
els.confirmAnswer.addEventListener("click", confirmAnswer);
els.finish.addEventListener("click", finishTurn);
els.next.addEventListener("click", nextPlayer);
els.restart.addEventListener("click", restart);
els.fullscreen.addEventListener("click", toggleFullscreen);
document.querySelector(".brand").addEventListener("click", (event) => { event.preventDefault(); restart(); });
renderNames();
renderRemaining();
window.bindZamnQuestionReplay(replayButton, async () => {
  await loadingProgress;
  if (accountQuestions) {
    const indices = await accountProgress.reset(progressBank);
    accountQuestions = new Set(indices.map(i => questionBank[i].id));
  } else {
    window.MillionQuestionHistory.reset(questionBank);
  }
  renderRemaining();
  if (!replayButton.hidden) throw new Error('Still exhausted');
  els.error.hidden = true;
}, {
  set textContent(message) {
    els.error.textContent = message;
    els.error.hidden = !message;
  }
});
refreshProgress().catch(() => {});

if (new URLSearchParams(window.location.search).get("demo") === "1") {
  const demoInputs = Array.from(els.names.querySelectorAll("input"));
  demoInputs[0].value = "تركي";
  demoInputs[1].value = "سارة";
  submitPlayers({ preventDefault() {} }).then(started => { if (started) beginTurn(); });
}
