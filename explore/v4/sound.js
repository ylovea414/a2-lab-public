// All tones are synthesized locally. No AudioContext exists before explicit opt-in.
export class Sound {
 constructor(){this.enabled=false;this.context=null;this.last=-Infinity;this.count=0;this.button=document.querySelector('#sound-toggle');this.button.onclick=async()=>{
  if(this.enabled){this.enabled=false;this.master.gain.cancelScheduledValues(this.context.currentTime);this.master.gain.setTargetAtTime(0,this.context.currentTime,.015);this.button.textContent='声音：关';this.button.setAttribute('aria-pressed','false');return;}
  try{const Audio=window.AudioContext||window.webkitAudioContext;if(!this.context){this.context=new Audio();this.master=this.context.createGain();this.master.gain.value=0;this.master.connect(this.context.destination);}await this.context.resume();this.enabled=true;this.master.gain.setTargetAtTime(.14,this.context.currentTime,.05);this.button.textContent='声音：开';this.button.setAttribute('aria-pressed','true');this.play('light');}catch{this.button.textContent='声音暂不可用';}
 };document.addEventListener('visibilitychange',()=>{if(this.context){if(document.hidden)this.context.suspend();else if(this.enabled)this.context.resume().catch(()=>{});}});}
 play(kind,index=0){if(!this.enabled||this.context?.state!=='running')return;const now=this.context.currentTime;if(now-this.last<.065)return;this.last=now;this.count++;
 const roots={light:523.25,gather:261.63,dissolve:392,layout:329.63};const root=roots[kind]||329.63;
 const intervals=kind==='gather'?[1,1.5,2]:kind==='dissolve'?[1,.75]:[1,2.005];
 intervals.forEach((ratio,k)=>{const osc=this.context.createOscillator(),gain=this.context.createGain(),start=now+k*.055,duration=kind==='gather'?.65:.4;
  osc.type='sine';const pitch=root*ratio*Math.pow(2,(index%8)*2/12);osc.frequency.setValueAtTime(pitch,start);osc.frequency.exponentialRampToValueAtTime(pitch*(kind==='dissolve'?.86:1.004),start+duration);
  gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(.18/(k+1),start+.018);gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
  osc.connect(gain);gain.connect(this.master);osc.start(start);osc.stop(start+duration+.02);osc.onended=()=>{osc.disconnect();gain.disconnect();};
 });}
 inspect(){return {enabled:this.enabled,context:this.context?.state||'not-created',events:this.count};}
}
