import * as THREE from 'three';

// Layout tweens only write bases. This compositor is the sole writer of rendered transforms.
export class SpatialEffects {
 constructor(objects,bases,camera){
  Object.assign(this,{objects,bases,camera});this.held=false;this.energy=0;this.pointer=null;this.waves=[];this.field=-1;this.fieldPower=0;this.last=performance.now();this.release=0;
  this.layers=objects.map((_,i)=>({offset:new THREE.Vector3(),tilt:new THREE.Vector3(),seed:i*2.39996,amount:0,hover:0}));
  this.v=new THREE.Vector3();this.q=new THREE.Quaternion();this.euler=new THREE.Euler();
 }
 reset(){this.held=false;this.energy=0;this.waves=[];this.field=-1;this.pointer=null;this.layers.forEach(l=>{l.amount=0;});}
 setHeld(value){if(this.held&&!value)this.release=performance.now();this.held=value;}
 ripple(x,y){this.waves.push({x,y,time:performance.now()});this.waves=this.waves.slice(-5);}
 inspect(){return {energy:this.energy,held:this.held,field:this.field,fieldPower:this.fieldPower,waves:this.waves.length,maxOffset:Math.max(...this.layers.map(l=>l.offset.length()))};}
 update(now,state={}){
  const dt=Math.min(.04,(now-this.last)/1000);this.last=now;
  const damp=1-Math.exp(-8*dt), t=now/1000, blocked=state.open;
  this.energy=THREE.MathUtils.clamp(this.energy+(this.held&&!blocked?dt*.32:-dt*.55),0,1);
  this.fieldPower=THREE.MathUtils.damp(this.fieldPower,this.field>=0&&!blocked?1:0,5,dt);
  this.camera.updateMatrixWorld();
  this.waves=this.waves.filter(w=>now-w.time<1900);
  const fieldBase=this.bases[this.field]?.position;
  this.objects.forEach((o,i)=>{
   const b=this.bases[i], l=this.layers[i], seed=l.seed;
   // Stable identities, bounded orbiting displacement, staggered damped return.
   const delay=!this.held&&now-this.release<(i%7)*35;
   l.amount=THREE.MathUtils.damp(l.amount,blocked?0:this.energy,delay?1:4+(i%5)*.25,dt);
   const a=l.amount, speed=.35+(i%5)*.11;
   const offset=new THREE.Vector3(Math.cos(seed+t*speed)*a*(400+i%9*65),Math.sin(seed*.7+t*speed)*a*(350+i%7*65),Math.sin(seed+t*.4)*a*600);
   const tilt=new THREE.Vector3(Math.sin(seed+t*.4)*a*.9,Math.cos(seed+t*.3)*a,Math.sin(seed)*a*.6);
   const screen=b.position.clone().project(this.camera), x=(screen.x+1)*innerWidth/2,y=(1-screen.y)*innerHeight/2;
   if(this.pointer&&!blocked&&!this.held){
    const dx=x-this.pointer.x,dy=y-this.pointer.y,dist=Math.hypot(dx,dy),weight=Math.exp(-dist*dist/6500);
    const local=new THREE.Vector3(dx/Math.max(dist,1)*weight*20,-dy/Math.max(dist,1)*weight*20,weight*28).applyQuaternion(this.camera.quaternion);
    offset.add(local);tilt.x+=weight*dy*.001;tilt.y+=weight*dx*.001;
   }
   for(const wave of this.waves){
    const age=(now-wave.time)/1000,dist=Math.hypot(x-wave.x,y-wave.y),front=age*680;
    const pulse=Math.exp(-(((dist-front)/85)**2))*Math.exp(-age*1.5);
    offset.add(new THREE.Vector3(0,0,pulse*125).applyQuaternion(this.camera.quaternion));tilt.x+=pulse*.16;tilt.y+=pulse*.12*Math.sin(seed);
   }
   if(fieldBase&&i!==this.field){const delta=b.position.clone().sub(fieldBase);const distance=delta.length();offset.add(delta.normalize().multiplyScalar(this.fieldPower*240*Math.exp(-distance/650)));}
   l.offset.lerp(offset,damp);l.tilt.lerp(tilt,damp);
   l.hover=THREE.MathUtils.damp(l.hover,state.hover===i&&!blocked?1:0,10,dt);
   o.position.copy(b.position).add(l.offset);o.rotation.copy(b.rotation);o.rotateX(l.tilt.x);o.rotateY(l.tilt.y);o.rotateZ(l.tilt.z);
   o.position.add(new THREE.Vector3(0,0,l.hover*18).applyQuaternion(this.camera.quaternion));o.scale.copy(b.scale).multiplyScalar(1+l.hover*.045);
   const focus=state.focus||0;
   if(i===state.selected&&focus>0){
    // Bring the work toward the viewer, rather than driving the camera through the field.
    const xOffset=innerWidth>700?-220:0;
    const destination=new THREE.Vector3(xOffset,innerWidth>700?0:170,-950).applyQuaternion(this.camera.quaternion).add(this.camera.position);
    o.position.lerp(destination,focus);o.quaternion.slerp(this.camera.quaternion,focus);o.scale.lerp(new THREE.Vector3(1.25,1.25,1.25),focus);
   }
   // Prevent an effect from pushing a panel through the near camera plane.
   this.v.copy(o.position).applyMatrix4(this.camera.matrixWorldInverse);
   if(b.position.clone().applyMatrix4(this.camera.matrixWorldInverse).z < -240 && this.v.z > -240){this.v.z=-240;o.position.copy(this.v.applyMatrix4(this.camera.matrixWorld));}
   o.element.style.opacity=i===state.selected?'1':String(1-focus*.82);
   let light=1+l.hover*.25;
   if(state.birth!=null&&i<8)light*=THREE.MathUtils.smoothstep(state.birth,1700+i*125,1950+i*125)*.8+.2;
   if(state.morphSelected===i)light*=1.6;
   if(state.secretStart!=null)light*=1+THREE.MathUtils.smoothstep(now-state.secretStart,400+(i%17)*70,1500+(i%17)*70)*(.12+.18*Math.sin(i+t*.6)**2);
   o.element.style.filter=`brightness(${light})`;
   o.element.style.pointerEvents=blocked?'none':'auto';
  });
 }
}
