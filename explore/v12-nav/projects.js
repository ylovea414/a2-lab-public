import * as THREE from 'three';
import { renderArchive, renderPreview } from '../v6/archive.js';
export function setupPortfolio({projects,objects,camera,controls,effects,isBusy,canOpen=()=>true,renderDetail,onMorph,onLight}){
 const panel=document.querySelector('#detail'), content=document.querySelector('#detail-content'), close=document.querySelector('#close-detail'), preview=document.querySelector('#preview');
 const state={open:false,selected:-1,focus:0,hover:-1};let saved=null,press=null,previous=performance.now(),returning=false;
 const restore=()=>{if(saved){camera.position.copy(saved.position);camera.quaternion.copy(saved.quaternion);camera.up.copy(saved.up);controls.target.copy(saved.target);camera.zoom=saved.zoom;camera.updateProjectionMatrix();}};
 function closeDetail(){if(!state.open)return;panel.querySelectorAll('video').forEach(v=>v.pause());state.open=false;returning=true;panel.hidden=true;document.body.classList.remove('detail-open');restore();}
 function openDetail(i){
  if(!canOpen(i)||isBusy()||state.open||returning||effects.energy>.025)return;
  saved={position:camera.position.clone(),quaternion:camera.quaternion.clone(),target:controls.target.clone(),up:camera.up.clone(),zoom:camera.zoom};
  controls.enabled=false;state.open=true;state.selected=i;state.hover=-1;effects.reset();preview.hidden=true;
  onLight?.(i);
  if (!renderDetail?.(content, i)) renderArchive(content, projects[i], () => onMorph(projects[i].morph.pose, i));
  panel.hidden=false;panel.scrollTop=0;document.body.classList.add('detail-open');close.focus({preventScroll:true});
 }
 close.onclick=closeDetail;
 objects.slice(0,projects.length).forEach((o,i)=>{
  const el=o.element;
  el.addEventListener('pointerenter',e=>{if(!canOpen(i)||state.open||isBusy()||effects.energy>.025)return;state.hover=i;renderPreview(preview, projects[i]);preview.hidden=false;movePreview(e);});
  el.addEventListener('pointerleave',()=>{state.hover=-1;preview.hidden=true;});
  el.addEventListener('pointerdown',e=>{if(e.button!==0||!canOpen(i))return;e.stopPropagation();if(!canOpen(i)||isBusy()||state.open||returning||effects.energy>.025)return;controls.enabled=false;press={i,x:e.clientX,y:e.clientY,time:performance.now(),moved:false};el.setPointerCapture(e.pointerId);press.timer=setTimeout(()=>{if(press&&!press.moved){effects.field=i;press.long=true;preview.hidden=true;}},350);});
  el.addEventListener('pointermove',e=>{if(press&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>8){press.moved=true;clearTimeout(press.timer);effects.field=-1;}});
  el.addEventListener('pointerup',e=>{if(!press)return;e.stopPropagation();const p=press;clearTimeout(p.timer);press=null;effects.field=-1;controls.enabled=true;if(!p.long&&!p.moved)openDetail(i);});
  el.addEventListener('pointercancel',cancelPress);
  el.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();openDetail(i);}});
 });
 function cancelPress(){if(press)clearTimeout(press.timer);press=null;effects.field=-1;if(!state.open&&!returning)controls.enabled=true;}
 function movePreview(e){preview.style.left=Math.max(8,Math.min(innerWidth-245,e.clientX+22))+'px';preview.style.top=Math.max(8,Math.min(innerHeight-205,e.clientY+18))+'px';}
 window.addEventListener('pointermove',e=>{if(e.target.closest('#detail,#menu,#cemetery-hud,#time-machine,#morph-bar,#brand-bar,dialog')){effects.pointer=null;return;}effects.pointer={x:e.clientX,y:e.clientY};if(!preview.hidden)movePreview(e);});
 document.addEventListener('pointerleave',()=>effects.pointer=null);
 window.addEventListener('dblclick',e=>{if(!state.open&&!isBusy()&&!e.target.closest('.project,#detail,#menu,#cemetery-hud,#time-machine,#brand-bar,#morph-bar,dialog'))effects.ripple(e.clientX,e.clientY);});
 window.addEventListener('keydown',e=>{
  if(e.key==='Escape'){closeDetail();cancelPress();effects.setHeld(false);}
  if(e.code==='Space'&&!e.target.closest('#detail,#brand-bar,dialog,#cemetery-hud,#cemetery-toggle,#time-machine,#time-toggle,#playground-toggle,#index-toggle,#morph-return,video,input,textarea,[contenteditable]')&&!state.open){e.preventDefault();if(!isBusy()&&!press){effects.setHeld(true);state.hover=-1;preview.hidden=true;}}
  if(state.open&&e.key==='Tab'){const items=[...panel.querySelectorAll('button,video,a,summary')];const idx=items.indexOf(document.activeElement);if(e.shiftKey&&idx<=0){e.preventDefault();items.at(-1).focus();}else if(!e.shiftKey&&idx===items.length-1){e.preventDefault();items[0].focus();}}
 });
 window.addEventListener('keyup',e=>{if(e.code==='Space')effects.setHeld(false);});
 window.addEventListener('blur',()=>{effects.setHeld(false);cancelPress();effects.pointer=null;});
 document.addEventListener('visibilitychange',()=>{if(document.hidden){effects.setHeld(false);cancelPress();}});
 function tick(now){const dt=Math.min(.04,(now-previous)/1000);previous=now;state.focus=THREE.MathUtils.damp(state.focus,state.open?1:0,5,dt);if(returning&&state.focus<.001){state.focus=0;returning=false;restore();objects[state.selected]?.element.focus({preventScroll:true});state.selected=-1;controls.enabled=true;saved=null;}requestAnimationFrame(tick);}requestAnimationFrame(tick);
 return {state,openDetail,updateSavedView(){
  if(saved) saved={position:camera.position.clone(),quaternion:camera.quaternion.clone(),up:camera.up.clone(),target:controls.target.clone(),zoom:camera.zoom};
 },isOpen:()=>state.open||returning,suspendForMorph(){cancelPress();panel.querySelectorAll('video').forEach(v=>v.pause());panel.hidden=true;preview.hidden=true;document.body.classList.remove('detail-open');state.open=false;state.focus=0;state.selected=-1;state.hover=-1;returning=false;saved=null;controls.enabled=true;}};
}
