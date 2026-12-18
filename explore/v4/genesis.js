import * as THREE from 'three';
// Owns base transforms only until layout tweening starts; never competes with effects.
export class Genesis {
 constructor({bases,targets,transform,done,sound,state}){
  Object.assign(this,{bases,targets,transform,done,sound,state});this.start=performance.now();this.active=true;this.flying=false;this.lit=-1;
  this.origins=bases.map((b,i)=>{b.position.set(Math.cos(i*2.4)*(1700+i%7*180),Math.sin(i*1.7)*(1200+i%5*170),-900+Math.sin(i)*1700);b.rotation.set(Math.sin(i)*.7,Math.cos(i)*.8,Math.sin(i*.8)*.5);return b.position.clone();});
  document.body.classList.add('genesis');
  this.skip=e=>{if(!this.active||e.target.closest('#sound-toggle'))return;e.preventDefault();e.stopImmediatePropagation();this.finish(true);};
  window.addEventListener('pointerdown',this.skip,true);window.addEventListener('keydown',this.skip,true);
  document.querySelector('#genesis-skip').onclick=()=>this.finish(true);
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)this.finish(true);
 }
 update(now){if(!this.active)return;const elapsed=now-this.start;
  this.state.birth=elapsed;
  if(elapsed<380){this.bases.forEach((b,i)=>{b.position.copy(this.origins[i]);b.position.y+=Math.sin(elapsed*.001+i)*22;b.rotation.y+=.0007;});}
  else if(!this.flying){this.flying=true;this.transform(this.targets,850);this.sound.play('gather');}
  const light=Math.min(7,Math.floor((elapsed-1700)/125));if(light>=0&&light!==this.lit){this.lit=light;this.sound.play('light',light);}
  if(elapsed>2100)document.body.classList.add('controls-ready');
  if(elapsed>=2800)this.finish(false);
 }
 finish(skip){if(!this.active)return;this.active=false;if(skip)this.done(true);else this.done(false);this.state.birth=null;
  document.body.classList.remove('genesis');document.body.classList.add('controls-ready');document.querySelector('#genesis-skip').hidden=true;
  window.removeEventListener('pointerdown',this.skip,true);window.removeEventListener('keydown',this.skip,true);
 }
}
