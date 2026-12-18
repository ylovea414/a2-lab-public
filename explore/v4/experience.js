import * as THREE from 'three';
import TWEEN from 'three/addons/libs/tween.module.js';
import { Genesis } from './genesis.js';
import { Atmosphere } from './atmosphere.js';
import { Sound } from './sound.js';
import { makeMorph,morphNames } from './morphs.js';
export class Experience {
 constructor({objects,bases,camera,controls,effects,portfolio,targets,transform,lock,isBusy}){
  Object.assign(this,{objects,bases,camera,controls,effects,portfolio,targets,transform,lock,isBusy});this.mode='genesis';this.saved=null;this.restoreMotion=null;this.secret=false;
  this.state=portfolio.state;this.sound=new Sound();this.atmosphere=new Atmosphere(camera);
  this.bar=document.querySelector('#morph-bar');this.caption=document.querySelector('#secret-caption');
  this.returnButton=document.querySelector('#morph-return');this.returnButton.onclick=()=>this.exit();
  this.genesis=new Genesis({bases,targets:targets.table,transform,sound:this.sound,state:this.state,done:skip=>{if(skip){TWEEN.removeAll();bases.forEach((b,i)=>{b.position.copy(targets.table[i].position);b.rotation.copy(targets.table[i].rotation);});}this.mode='normal';lock(0);}});
  if(this.genesis.active)lock(2800);
  // Slot 118 is an original public easter egg.
  const ornament=objects[117].element;ornament.classList.add('secret-element');ornament.querySelector('.symbol').textContent='✧';ornament.tabIndex=0;ornament.setAttribute('role','button');ornament.setAttribute('aria-label','一颗微光');ornament.title='一颗微光';
  const canDiscover = () => this.mode === 'normal' && !this.isBusy() &&
    !portfolio.isOpen() && !document.querySelector('dialog[open]') &&
    !document.body.matches('.playground-active, .cemetery-active, .time-active');
  let down=null;
  ornament.addEventListener('pointerdown',e=>{if(!canDiscover())return;e.stopPropagation();down={x:e.clientX,y:e.clientY};controls.enabled=false;ornament.setPointerCapture(e.pointerId);});
  ornament.addEventListener('pointerup',e=>{if(!down)return;controls.enabled=true;const moved=Math.hypot(e.clientX-down.x,e.clientY-down.y);down=null;if(moved<8&&canDiscover())this.enter(2,true);});
  ornament.addEventListener('pointercancel',()=>{down=null;if(this.mode==='normal')controls.enabled=true;});
  window.addEventListener('blur',()=>{down=null;});
  ornament.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&canDiscover()){e.preventDefault();e.stopPropagation();this.enter(2,true);}});
  window.addEventListener('keydown',e=>{if(e.key==='Escape'&&(this.mode==='morph'||this.mode==='secret'))this.exit();});
  const held=effects.setHeld.bind(effects);effects.setHeld=value=>{if(value!==effects.held)this.sound.play(value?'dissolve':'gather');held(value);};
 }
 enter(index,secret=false){
  if(this.mode!=='normal'||this.isBusy())return;
  this.saved={bases:this.bases.map(b=>b.clone()),position:this.camera.position.clone(),quaternion:this.camera.quaternion.clone(),up:this.camera.up.clone(),target:this.controls.target.clone(),zoom:this.camera.zoom};
  this.portfolio.suspendForMorph();this.effects.reset();this.state.morphSelected=index;this.mode=secret?'secret':'morph';this.secret=secret;this.state.secretStart=secret?performance.now():null;
  const poses=makeMorph(index),q=this.camera.quaternion.clone(),center=this.controls.target.clone();
  // Orient the sculpture toward the current observer without resetting the camera.
  // Frame every form at the current distance; original layout coordinates stay untouched.
  const distance=this.camera.position.distanceTo(center),ratio=Math.min(1,innerWidth/innerHeight);
  const fit=Math.min(distance*.00017,distance*.00022*ratio);
  poses.forEach(p=>{p.position.multiplyScalar(fit);p.position.y+=145;p.position.applyQuaternion(q).add(center);p.quaternion.premultiply(q);p.scale.multiplyScalar(fit);});
  this.transform(poses,900);this.lock(1800);this.sound.play('gather');this.controls.enabled=true;
  document.body.classList.add('morph-mode');this.bar.hidden=false;this.caption.hidden=!secret;
  document.querySelector('#morph-label').textContent=secret?'The First Creation':morphNames[index];this.returnButton.focus({preventScroll:true});
 }
 exit(){if(!this.saved||this.mode==='returning')return;this.mode='returning';this.effects.reset();this.secret=false;this.state.secretStart=null;this.state.morphSelected=-1;this.controls.enabled=false;
  this.transform(this.saved.bases,900);this.lock(1800);this.sound.play('gather');
  this.restoreMotion={start:performance.now(),position:this.camera.position.clone(),quaternion:this.camera.quaternion.clone(),up:this.camera.up.clone(),target:this.controls.target.clone()};
  this.bar.hidden=true;this.caption.hidden=true;this.bar.querySelector('#morph-case')?.replaceChildren();
 }
 update(now){
  this.genesis.update(now);this.atmosphere.update(now,this.secret);
  if(this.restoreMotion){const a=this.restoreMotion,s=this.saved,u=Math.min(1,(now-a.start)/1800),t=u*u*(3-2*u);
   this.camera.position.lerpVectors(a.position,s.position,t);this.camera.quaternion.slerpQuaternions(a.quaternion,s.quaternion,t);this.camera.up.lerpVectors(a.up,s.up,t);this.controls.target.lerpVectors(a.target,s.target,t);
   if(u===1){this.bases.forEach((b,i)=>{b.position.copy(s.bases[i].position);b.rotation.copy(s.bases[i].rotation);b.scale.copy(s.bases[i].scale);});this.camera.zoom=s.zoom;this.camera.updateProjectionMatrix();
    // Clear only residual momentum from morph exploration, using pinned r187 controls.
    this.controls._lastAngle=0;this.controls._movePrev.copy(this.controls._moveCurr);this.controls._zoomStart.copy(this.controls._zoomEnd);this.controls._panStart.copy(this.controls._panEnd);
    this.restoreMotion=null;this.saved=null;this.mode='normal';this.controls.enabled=true;document.body.classList.remove('morph-mode');document.activeElement?.blur();
   }
  }
 }
 inspect(){return {mode:this.mode,genesis:this.genesis.active,secret:this.secret,snow:this.atmosphere.snow,sound:this.sound.inspect()};}
}
