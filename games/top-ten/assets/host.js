import { initializeApp } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-app.js";
import { getDatabase, ref, onValue, update } from "https://www.gstatic.com/firebasejs/12.16.0/firebase-database.js";
import { firebaseConfig } from "./firebase-config.js";
import { drawCategoryQuestion, getRemainingQuestionLabel } from "./question-bank.js?v=20261205-count-badge";
const app=initializeApp(firebaseConfig),db=getDatabase(app),$=id=>document.getElementById(id);
const session=new URLSearchParams(location.hash.slice(1)).get("session");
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
  state=g;applyTheme(g.theme);$("connectionBadge").textContent=`متصل — ${session}`;$("connectionBadge").classList.add("ok");
  if(!g.hostConnected)await update(gameRef,{hostConnected:true,hostConnectedAt:Date.now()});
  render(g);
 });
}
function renderHostRedraft(g){
 const picks=g.picks||[];
 const turn=g.pickTurn||1;
 const who=turn===1?g.team1:g.team2;
 const used=picks.map(p=>p.category);

 $("hostRedraftTurn").textContent=`الدور على ${who}`;
 $("hostRedraftProgress").textContent=`اختيار ${picks.length+1} من ${g.roundCount}`;

 $("hostRedraftCategories").innerHTML=hostCategoryList.map(cat=>`
   <button class="host-redraft-category ${used.includes(cat)?"used":""}" data-cat="${cat}" ${used.includes(cat)?"disabled":""}>
     <small class="category-question-count">${getRemainingQuestionLabel(cat, g.usedQuestions)}</small>
     <b>${cat}</b>
   </button>
 `).join("");

 document.querySelectorAll(".host-redraft-category:not(:disabled)").forEach(btn=>{
   btn.onclick=async()=>{
     if(!state||state.status!=="redraft")return;
     const currentPicks=state.picks||[];
     if(currentPicks.some(p=>p.category===btn.dataset.cat))return;

     const owner=state.pickTurn||1;
     const nextPicks=[...currentPicks,{category:btn.dataset.cat,owner}];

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
   };
 });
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
$("startGameBtn").onclick=async()=>{await startRound({...state,currentRoundIndex:0,score1:0,score2:0})};
async function startRound(g){
 const pick=g.picks[g.currentRoundIndex];
 const usedQuestions={...(g.usedQuestions||{})};
 const rd=drawCategoryQuestion(pick.category,usedQuestions);
 usedQuestions[pick.category]=rd.history;

 await update(gameRef,{status:"game",currentRoundIndex:g.currentRoundIndex,currentCategory:pick.category,currentOwner:pick.owner,currentQuestion:rd.question,usedQuestions,currentHint:"",activeHint:null,activeHints:[],hintUseCount:0,currentAnswers:rd.answers.map(([text,points],i)=>({text,points,index:i,revealed:false,claimedBy:null})),score1:g.score1||0,score2:g.score2||0,hints1:0,hints2:0,streak1:0,streak2:0,wrong1:0,wrong2:0,locked1:false,locked2:false,roundClosed:false,answerTurn:pick.owner,revealEvent:null,wrongEvent:null,hintEarnedEvent:null,hintUsedEvent:null,updatedAt:Date.now()});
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
 $("nextRoundBtn").classList.toggle("hidden",!(allOpened||noTeamCanAnswer));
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

$("nextRoundBtn").onclick=async()=>{
 const next=state.currentRoundIndex+1;
 if(next>=state.roundCount){const w=state.score1>state.score2?state.team1:state.score2>state.score1?state.team2:"تعادل";await update(gameRef,{status:"finished",winner:w,updatedAt:Date.now()});return}
 await startRound({...state,currentRoundIndex:next});
};
