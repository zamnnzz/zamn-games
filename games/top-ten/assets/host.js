import { initializeApp } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-app.js";
import { getDatabase, ref, onValue, update, runTransaction } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-database.js";
import { firebaseConfig } from "./firebase-config.js";
import { completedQuestions, requestProgress } from "./account-progress.js?v=top-ten-account-progress";
import { drawFreshQuestion, getRemainingQuestionCount, getAccountQuestionLabel } from "./question-bank.js?v=top-ten-account-progress";
const app=initializeApp(firebaseConfig),db=getDatabase(app),$=id=>document.getElementById(id);
const hostLink=new URLSearchParams(location.hash.slice(1));
const session=hostLink.get("session");
const grant=hostLink.get("progress");
let accountProgress=null;
let completing=null;
let changingRound=false;
let choosingCategory=false;

function accountRequest(action, fields={}){
 if(!grant)throw new Error("افتح رابط المقدم من شاشة العرض عشان تحفظ تقدم الحساب.");
 return requestProgress(action,{...fields,game:session,grant});
}

async function refreshProgress(){
 accountProgress=(await accountRequest("read")).progress;
}

function showProgressError(error){
 $("progressNotice").textContent=error?.message||"تعذّر حفظ أسئلة توب تن. جرّب مرة ثانية.";
}
let gameRef=null,state=null;
function applyTheme(theme){
  const t=theme||"night";
  document.body.dataset.theme=t;
}
const hostCategoryList=[
"سيارات","السعودية","كرة قدم","جغرافيا","أديان وإسلاميات","أفلام ومسلسلات",
"أكل وطبخ","تقنية","ألعاب فيديو","مشاهير سعوديين","ثقافة عامة","حيوانات"
];

if(!session){$("badSession").classList.remove("hidden")}else{
 gameRef=ref(db,`top10/sessions/${session}`);
 onValue(gameRef,async snap=>{
  const g=snap.val();
  if(!g){$("badSession").classList.remove("hidden");return}
  const previousStatus=state?.status;
  state=g;applyTheme(g.theme);$("connectionBadge").textContent=`متصل — ${session}`;$("connectionBadge").classList.add("ok");
  if(!g.hostConnected)await update(gameRef,{hostConnected:true,hostConnectedAt:Date.now()});
  if(g.accountProgress&&(!accountProgress||(g.status==="redraft"&&previousStatus!=="redraft"))){
    try{await refreshProgress()}catch(error){showProgressError(error)}
  }
  if(state!==g)return;
  render(g);
  if(roundFinished(g)) saveCompletedRound(g).catch(showProgressError);
 });
}
function renderHostRedraft(g){
 const picks=g.picks||[];
 const turn=g.pickTurn||1;
 const who=turn===1?g.team1:g.team2;
 const used=picks.map(p=>p.category);
 const history=g.accountProgress?completedQuestions(accountProgress):g.usedQuestions;

 $("hostRedraftTurn").textContent=`الدور على ${who}`;
 $("hostRedraftProgress").textContent=`اختيار ${picks.length+1} من ${g.roundCount}`;

 $("hostRedraftCategories").innerHTML=hostCategoryList.map(cat=>`
   <button class="host-redraft-category ${used.includes(cat)?"used":""}" data-cat="${cat}" ${used.includes(cat)?"disabled":""}>
     <small class="category-question-count">${getAccountQuestionLabel(cat,history)}</small>
     <b>${cat}</b>
   </button>
 `).join("");

 document.querySelectorAll(".host-redraft-category:not(:disabled)").forEach(btn=>{
   btn.onclick=async()=>{
     if(!state||state.status!=="redraft"||choosingCategory)return;
     choosingCategory=true;
     btn.disabled=true;
     const category=btn.dataset.cat;
     try{
       if(state.accountProgress&&!accountProgress)await refreshProgress();
       const played=state.accountProgress?completedQuestions(accountProgress):state.usedQuestions;
       if(!getRemainingQuestionCount(category,played)){
         if(state.accountProgress){
           const result=await accountRequest("reset",{category,cycle:accountProgress[category].cycle});
           accountProgress[category]=result.progress;
         }else{
           await update(gameRef,{["usedQuestions/"+category]:null});
         }
       }
       await addCategoryPick(category);
       $("progressNotice").textContent="";
     }catch(error){
       btn.disabled=false;
       showProgressError(error);
     }finally{choosingCategory=false}
   };
 });
}
async function addCategoryPick(category){
 if(!state||state.status!=="redraft")return;
 const currentPicks=state.picks||[];
 if(currentPicks.some(p=>p.category===category))return;

 const owner=state.pickTurn||1;
 const nextPicks=[...currentPicks,{category,owner}];

 if(nextPicks.length>=state.roundCount){
   await update(gameRef,{
     picks:nextPicks,
     pickTurn:owner,
     status:"pairing",
     score1:0,score2:0,
     hints1:0,hints2:0,
     streak1:0,streak2:0,
     wrong1:0,wrong2:0,
     locked1:false,locked2:false,
     roundClosed:false,
     winner:null,
     updatedAt:Date.now()
   });
 }else{
   await update(gameRef,{
     picks:nextPicks,
     pickTurn:owner===1?2:1,
     updatedAt:Date.now()
   });
 }
}

function render(g){
 ["readyHost","controlHost","finishHost","badSession"].forEach(id=>$(id).classList.add("hidden"));
 $("hostRedraftPicker").classList.add("hidden");
 if(g.status==="pairing"){
  $("readyHost").classList.remove("hidden");
  $("startGameBtn").classList.remove("hidden");
  $("readyTitle").textContent=`${g.team1} ضد ${g.team2}`;
  const p1=(g.picks||[]).filter(p=>p.owner===1),p2=(g.picks||[]).filter(p=>p.owner===2);
  $("readyPicks").innerHTML=`<div><b>${g.team1}</b><div>${chips(p1)}</div></div><div><b>${g.team2}</b><div>${chips(p2)}</div></div>`;
 }else if(g.status==="redraft"){
  $("readyHost").classList.remove("hidden");
  $("startGameBtn").classList.add("hidden");
  $("hostRedraftPicker").classList.remove("hidden");
  $("readyTitle").textContent="اختر فئات الجولة الجديدة";
  $("readyPicks").innerHTML="";
  renderHostRedraft(g);
 }else if(g.status==="game"){
  $("controlHost").classList.remove("hidden");renderControl(g);
 }else if(g.status==="finished"){
  $("finishHost").classList.remove("hidden");
  const draw=g.winner==="تعادل";
  $("hostWinner").textContent=draw?"تعادل!":`${g.winner} فاز!`;
  $("hostWinnerSubtitle").textContent=draw?"مباراة قوية وانتهت بالتعادل":"مبروك للفريق الفائز!";
  $("hostFinalTeam1Name").textContent=g.team1;
  $("hostFinalTeam2Name").textContent=g.team2;
  $("hostFinalTeam1Score").textContent=g.score1||0;
  $("hostFinalTeam2Score").textContent=g.score2||0;
  $("hostFinalScore").textContent=`${g.team1} ${g.score1||0} — ${g.score2||0} ${g.team2}`;
  $("hostFinalTeam1Card").classList.toggle("winner",!draw&&g.winner===g.team1);
  $("hostFinalTeam2Card").classList.toggle("winner",!draw&&g.winner===g.team2);
  $("finishHost").classList.toggle("is-draw",draw);
 }
}
function chips(a){return a.length?a.map(x=>`<span>${x.category}</span>`).join(""):"—"}
$("startGameBtn").onclick=()=>changeRound(async()=>{
 if(state?.status!=="pairing")return;
 await startRound({...state,currentRoundIndex:0,score1:0,score2:0});
});

async function changeRound(work){
 if(changingRound)return;
 changingRound=true;
 $("progressNotice").textContent="";
 try{await work()}catch(error){showProgressError(error)}
 finally{changingRound=false}
}

async function startRound(g){
 const pick=g.picks[g.currentRoundIndex];
 const category=pick.category;
 if(g.accountProgress)await refreshProgress();
 let history=g.accountProgress?completedQuestions(accountProgress):g.usedQuestions;
 let cycle=g.accountProgress?accountProgress[category].cycle:0;
 let guestReset=false;
 if(!getRemainingQuestionCount(category,history)){
   if(!confirm(`تم نفاد الأسئلة في فئة ${category}. اضغط موافق لإعادة الأسئلة.`))return;
   if(g.accountProgress){
     const {progress}=await accountRequest("reset",{category,cycle});
     accountProgress[category]=progress;
     history=completedQuestions(accountProgress);
     cycle=progress.cycle;
   }else{
     history={...history,[category]:[]};
     guestReset=true;
   }
 }
 const rd=drawFreshQuestion(category,history);
 if(!rd)throw new Error("تم نفاد الأسئلة. جرّب إعادة الفئة مرة ثانية.");

 await update(gameRef,{status:"game",currentRoundIndex:g.currentRoundIndex,currentCategory:category,currentOwner:pick.owner,currentQuestion:rd.question,questionCycle:cycle,questionSaved:false,roundKey:crypto.randomUUID(),...(guestReset?{["usedQuestions/"+category]:null}:{}),currentHint:"",activeHint:null,activeHints:[],hintUseCount:0,currentAnswers:rd.answers.map(([text,points],i)=>({text,points,index:i,revealed:false,claimedBy:null})),score1:g.score1||0,score2:g.score2||0,hints1:0,hints2:0,streak1:0,streak2:0,wrong1:0,wrong2:0,locked1:false,locked2:false,roundClosed:false,answerTurn:pick.owner,revealEvent:null,wrongEvent:null,hintEarnedEvent:null,hintUsedEvent:null,updatedAt:Date.now()});
}

function roundFinished(g){
 return g?.status==="game"&&((g.locked1&&g.locked2)||
   (g.currentAnswers?.length===10&&g.currentAnswers.every(answer=>answer.revealed)));
}

async function saveCompletedRound(g){
 if(g.questionSaved||!roundFinished(g))return;
 if(completing)return completing;
 completing=(async()=>{
   const category=g.currentCategory;
   if(g.accountProgress){
     const result=await accountRequest("complete",{category,question:g.currentQuestion,cycle:g.questionCycle??0});
     accountProgress={...accountProgress,[category]:result.progress};
   }
   await runTransaction(gameRef,current=>{
     if(!current||current.status!=="game"||current.roundKey!==g.roundKey||
       current.currentRoundIndex!==g.currentRoundIndex||current.currentQuestion!==g.currentQuestion||
       current.questionSaved)return;
     if(!g.accountProgress){
       const played=current.usedQuestions?.[category]||[];
       current.usedQuestions={...current.usedQuestions,[category]:[...new Set([...played,g.currentQuestion])]};
     }
     return {...current,questionSaved:true};
   });
   $("progressNotice").textContent="";
 })();
 try{await completing}finally{completing=null}
}

let localActionLockUntil=0;
let actionUnlockTimer=null;

function actionLockRemaining(g){
 const eventTime=Math.max(
   Number(g?.revealEvent?.id)||0,
   Number(g?.wrongEvent?.id)||0,
   localActionLockUntil-5000
 );
 return Math.max(0,eventTime+5000-Date.now(),localActionLockUntil-Date.now());
}

function beginActionLock(){
 localActionLockUntil=Date.now()+5000;
 clearTimeout(actionUnlockTimer);
 actionUnlockTimer=setTimeout(()=>{
   localActionLockUntil=0;
   if(state?.status==="game")renderControl(state);
 },5050);
}

function scheduleActionUnlock(g){
 const remaining=actionLockRemaining(g);
 clearTimeout(actionUnlockTimer);
 if(remaining>0){
   actionUnlockTimer=setTimeout(()=>{
     if(state?.status==="game")renderControl(state);
   },remaining+60);
 }
 return remaining>0;
}

function renderControl(g){
 $("hostRoundLabel").textContent=`الجولة ${g.currentRoundIndex+1} من ${g.roundCount}`;$("hostCategory").textContent=g.currentCategory;$("hostQuestion").textContent=g.currentQuestion;
 $("hostName1").textContent=g.team1;$("hostName2").textContent=g.team2;$("hostScore1").textContent=g.score1||0;$("hostScore2").textContent=g.score2||0;$("hostTurnName").textContent=g.roundClosed?"انتهت المحاولات":(g.answerTurn===1?g.team1:g.team2);
 $("hostWrong1").textContent=`${g.wrong1||0}/3`;
 $("hostWrong2").textContent=`${g.wrong2||0}/3`;
 $("hostTeamCard1").classList.toggle("locked-team",!!g.locked1);
 $("hostTeamCard2").classList.toggle("locked-team",!!g.locked2);

 $("controlHost").dataset.turn=String(g.answerTurn||1);
 $("hintTeam1Name").textContent=g.team1;$("hintTeam2Name").textContent=g.team2;
 $("hintCount1").textContent="0";$("hintCount2").textContent="0";
 $("useHint1").disabled=true;
 $("useHint2").disabled=true;
 $("hostAnswers").innerHTML=(g.currentAnswers||[]).map((a,i)=>{
   const ownerClass=a.claimedBy===1?"claimed-team1":a.claimedBy===2?"claimed-team2":a.revealed?"claimed-none":"";
   return `<button class="host-answer ${a.revealed?"used":""} ${ownerClass}" data-i="${i}"><span class="n">${i+1}</span><b>${a.text}</b><span class="p">${a.points}</span></button>`;
 }).join("");
 const interactionLocked=scheduleActionUnlock(g);
 document.querySelectorAll(".host-answer:not(.used)").forEach(b=>{
   b.disabled=interactionLocked;
   b.onclick=()=>reveal(+b.dataset.i);
 });
 const allOpened=(g.currentAnswers||[]).every(a=>a.revealed);
 const noTeamCanAnswer=!!g.locked1&&!!g.locked2;
 $("nextRoundBtn").classList.toggle("hidden",!roundFinished(g));
 $("wrongBtn").disabled=interactionLocked||allOpened||(g.answerTurn===1?!!g.locked1:!!g.locked2)||noTeamCanAnswer;
}
function nextAvailableTurn(current,g){
 const other=current===1?2:1;
 const otherLocked=other===1?g.locked1:g.locked2;
 const currentLocked=current===1?g.locked1:g.locked2;
 if(!otherLocked)return other;
 if(!currentLocked)return current;
 return current;
}

async function reveal(i){
 if(actionLockRemaining(state)>0)return;
 const a=[...(state.currentAnswers||[])];
 if(!a[i]||a[i].revealed)return;

 const team=state.answerTurn;
 if((team===1&&state.locked1)||(team===2&&state.locked2))return;

 a[i]={...a[i],revealed:true,claimedBy:team};
 const pts=a[i].points;

 const patch={
   currentAnswers:a,
   score1:(state.score1||0)+(team===1?pts:0),
   score2:(state.score2||0)+(team===2?pts:0),
   revealEvent:{id:Date.now(),text:a[i].text,points:pts},
   wrongEvent:null,
   activeHint:null,
   activeHints:[],
   hintUseCount:0,
   updatedAt:Date.now()
 };

 patch.streak1=0;
 patch.streak2=0;
 patch.hints1=0;
 patch.hints2=0;
 patch.hintEarnedEvent=null;
 patch.hintUsedEvent=null;

 const merged={...state,...patch};
 patch.answerTurn=nextAvailableTurn(team,merged);
 beginActionLock();
 renderControl(state);
 await update(gameRef,patch);
}
$("wrongBtn").onclick=async()=>{
 if(actionLockRemaining(state)>0)return;
 if((state.currentAnswers||[]).every(a=>a.revealed))return;
 const team=state.answerTurn;
 if((team===1&&state.locked1)||(team===2&&state.locked2))return;

 const patch={
   wrongEvent:{id:Date.now()},
   revealEvent:null,
   updatedAt:Date.now()
 };

 if(team===1){
   const wrong=Math.min(3,(state.wrong1||0)+1);
   patch.wrong1=wrong;
   patch.locked1=wrong>=3;
   patch.streak1=0;
 }else{
   const wrong=Math.min(3,(state.wrong2||0)+1);
   patch.wrong2=wrong;
   patch.locked2=wrong>=3;
   patch.streak2=0;
 }

 const merged={...state,...patch};

 if(merged.locked1&&merged.locked2){
   patch.currentAnswers=(state.currentAnswers||[]).map(a=>a.revealed?a:{...a,revealed:true,claimedBy:0});
   patch.activeHint=null;
   patch.activeHints=[];
   patch.hintUseCount=0;
   patch.autoRevealEvent={id:Date.now()};
   patch.roundClosed=true;
 }else{
   patch.answerTurn=nextAvailableTurn(team,merged);
 }

 beginActionLock();
 renderControl(state);
 await update(gameRef,patch);
};
let pendingHintTeam=null;

function buildAnswerClue(answer,index){
 const text=String(answer||"").trim();
 const first=text.charAt(0)||"؟";
 const len=text.replace(/\s/g,"").length;
 const words=text.split(/\s+/).filter(Boolean).length;
 if(words>1){
   return `الإجابة رقم ${index+1}: تتكون من ${words} كلمات، وأول حرف هو «${first}».`;
 }
 return `الإجابة رقم ${index+1}: تبدأ بحرف «${first}» وعدد حروفها ${len}.`;
}

function openHintAnswerPicker(team){
 return;
}

async function useHintOnAnswer(team,index){
 return;
}

async function useHint(team){
 openHintAnswerPicker(team);
}
$("useHint1").onclick=()=>useHint(1);
$("useHint2").onclick=()=>useHint(2);
$("closeHintAnswer").onclick=()=>$("hintAnswerModal").classList.add("hidden");
$("hintAnswerModal").addEventListener("click",e=>{
 if(e.target===$("hintAnswerModal"))$("hintAnswerModal").classList.add("hidden");
});
$("newGameBtn").onclick=async()=>{
 if(!state)return;
 await update(gameRef,{
   status:"redraft",
   picks:[],
   pickTurn:1,
   currentRoundIndex:0,
   score1:0,score2:0,
   hints1:0,hints2:0,
   streak1:0,streak2:0,
   wrong1:0,wrong2:0,
   locked1:false,locked2:false,
   roundClosed:false,
   activeHint:null,activeHints:[],
   revealEvent:null,wrongEvent:null,
   hintEarnedEvent:null,hintUsedEvent:null,
   winner:null,
   updatedAt:Date.now()
 });
};

$("nextRoundBtn").onclick=()=>changeRound(async()=>{
 const round=state;
 if(!roundFinished(round))return;
 await saveCompletedRound(round);
 const next=round.currentRoundIndex+1;
 if(next>=round.roundCount){
   const winner=round.score1>round.score2?round.team1:round.score2>round.score1?round.team2:"تعادل";
   await update(gameRef,{status:"finished",winner,updatedAt:Date.now()});
   return;
 }
 await startRound({...round,currentRoundIndex:next});
});
