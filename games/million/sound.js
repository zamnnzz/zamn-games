// Short answer effects only: no recordings, background music or question cue.
window.MillionAudio=(()=>{
 let context=null,active=[],epoch=0;
 function prepare(){try{const Type=window.AudioContext||window.webkitAudioContext;if(!context)context=new Type();if(context.state==='suspended')context.resume().catch(()=>{});}catch(_){}return Promise.resolve();}
 function stop(){epoch++;active.forEach(n=>{try{n.stop()}catch(_){}});active=[];}
 function play(type){if(!['correct','wrong'].includes(type))return;stop();const ticket=epoch;prepare().then(()=>{if(ticket!==epoch||!context||document.hidden)return;const notes=type==='correct'?[[660,0,.11],[880,.11,.18]]:[[220,0,.15],[165,.14,.2]];notes.forEach(([frequency,offset,length])=>{const tone=context.createOscillator(),gain=context.createGain(),start=context.currentTime+offset;tone.type='sine';tone.frequency.value=frequency;gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(.18,start+.012);gain.gain.exponentialRampToValueAtTime(.001,start+length);tone.connect(gain).connect(context.destination);active.push(tone);tone.onended=()=>{tone.disconnect();gain.disconnect();active=active.filter(n=>n!==tone)};tone.start(start);tone.stop(start+length)});}).catch(()=>{});}
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});window.addEventListener('pagehide',stop);return {prepare,play,stop};
})();
