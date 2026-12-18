import * as THREE from 'three';
const pose=(x,y,z=0,scale=.8)=>{const o=new THREE.Object3D();o.position.set(x,y,z);o.scale.setScalar(scale);return o;};
export function makeMorph(index){
 const points=[];
 if(index===2){
  const widths=[1,3,5,7,5,7,9,11,9,11,13,13,15];
  widths.forEach((n,row)=>{for(let k=0;k<n;k++)points.push(pose((k-(n-1)/2)*145,(7-row)*175,Math.cos(k*.8)*32,.78));});
  for(let r=0;r<3;r++)for(let c=-1;c<=1;c++)points.push(pose(c*145,(-6-r)*175,0,.78));
 }else if(index===0){
  for(const side of [-1,1])for(let r=0;r<10;r++)for(let c=0;c<6;c++){
   if(r===9&&c===5)continue;
   const u=(c+.55)*225;const o=pose(side*u,(4.5-r)*155+Math.sin(c/5*Math.PI)*60+c/5*180,-u*.38,.82);o.rotation.y=side*.36;points.push(o);
  }
 }else if(index===1){
  const vertices=[];for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1])vertices.push(new THREE.Vector3(x*850,y*850,z*850));
  vertices.forEach(v=>points.push(pose(...v.toArray(),.63)));
  let edge=0;for(let a=0;a<8;a++)for(let b=a+1;b<8;b++)if(vertices[a].distanceTo(vertices[b])===1700){const n=edge++<2?10:9;for(let k=1;k<=n;k++){const v=vertices[a].clone().lerp(vertices[b],k/(n+1));points.push(pose(...v.toArray(),.63));}}
  const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(.48,.65,.04));points.forEach(o=>{o.position.applyQuaternion(q);});
 }else throw new Error('Morph not yet curated');
 if(points.length!==118)throw new Error(`Expected 118 elements, got ${points.length}`);
 // Put the selected work in a visible, distinctive part of its own form.
 if(index===2)[points[0],points[2]]=[points[2],points[0]];
 return points;
}
export const morphNames=['展开的书本','三维立方体线框','圣诞树'];
