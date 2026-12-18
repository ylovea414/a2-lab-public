import * as THREE from 'three';
export class Atmosphere {
 constructor(camera){this.camera=camera;this.canvas=document.querySelector('#atmosphere');this.ctx=this.canvas.getContext('2d');this.snow=0;this.last=performance.now();this.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 this.stars=Array.from({length:155},(_,i)=>({p:new THREE.Vector3(Math.sin(i*17.1)*9000,Math.cos(i*7.3)*6500,-4000-(i%13)*620),r:.35+(i%4)*.17,phase:i*.73}));
 this.resize=()=>{this.dpr=Math.min(devicePixelRatio,1.5);this.canvas.width=innerWidth*this.dpr;this.canvas.height=innerHeight*this.dpr;};this.resize();window.addEventListener('resize',this.resize);}
 update(now,secret){if(!this.ctx)return;const dt=Math.min(.05,(now-this.last)/1000);this.last=now;this.snow=THREE.MathUtils.damp(this.snow,secret?1:0,2,dt);const ctx=this.ctx;ctx.setTransform(this.dpr,0,0,this.dpr,0,0);ctx.clearRect(0,0,innerWidth,innerHeight);this.camera.updateMatrixWorld();
 for(const s of this.stars){const p=s.p.clone().project(this.camera);if(p.z>1||p.z< -1)continue;const x=(p.x+1)*innerWidth/2,y=(1-p.y)*innerHeight/2;const pulse=this.reduced?.5:(.5+.5*Math.sin(now*.00024+s.phase))**8;ctx.fillStyle=`rgba(${s.phase%2>1?'244,169,208':'216,199,255'},${.10+pulse*.19})`;ctx.beginPath();ctx.arc(x,y,s.r,0,Math.PI*2);ctx.fill();}
 if(this.snow>.002){for(let i=0;i<65;i++){const depth=.35+(i%7)*.1;const x=((((Math.sin(i*78.233)*43758.5453)%1+1)*innerWidth+Math.sin(now*.00012+i)*23)%innerWidth+innerWidth)%innerWidth;const y=(((Math.sin(i*23.17)*17391.7)%1+1)*innerHeight+(this.reduced?0:now*.012*depth))%innerHeight;ctx.fillStyle=`rgba(248,243,255,${this.snow*depth*.42})`;ctx.beginPath();ctx.arc(x,y,depth*1.3,0,Math.PI*2);ctx.fill();}}
 }
 dispose(){window.removeEventListener('resize',this.resize);}
}
