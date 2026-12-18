import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createDeviceStage } from './device-stage.js';
import { playVenueSound } from './venues.js';
import {createMiniOS} from './mini-os.js';

const views = {
  front:[[5.7,4.4,9.5], [0,1.81, .78]],
  side:[[10,3.9,1.05], [0,1.68,.57]],
  back:[[4.75,4.55,-9.3], [0,1.88, .51]],
  top:[[.08,10.2,3.9], [0,1.14,.88]],
  focus:[[0,2.47,6.04], [0,2.32,1.09]],
};
const trimColor = '#ad86bf';
function badge(text, width = 256, height = 32) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.font = 'bold 20px monospace';
  ctx.fillStyle = '#543a65';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text,width/2,height/2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
function material(color, roughness = .47, metalness = 0) {
  return new THREE.MeshStandardMaterial({color,roughness,metalness});
}

export function createMiniComputer(host, onChange, announce) {
  const device = new THREE.Group();
  const body = new THREE.Group();
  body.name = 'Enclosure';
  device.add(body);
  const caseCream = material('#d9c7a8', .44, .06);
  const creamFront = material('#ebd8bb', .50, .04);
  const warmSeam = material('#937c79', .54);
  const cocoa = material('#312735', .54);
  const lavender = material(trimColor, .39, .14);
  const paleLavender = material('#d6b1df', .43, .11);
  const pink = material('#d3a2b3', .48);
  const darkLavender = material('#524158', .51);
  const nickel = material('#a9a3ae', .28, .56);
  const lampMaterial = material('#573754', .33);
  lampMaterial.emissive.set('#f7aee2');
  const keycap = new RoundedBoxGeometry(.34,.15,.235,2,.045);
  function mesh(where, name, geometry, appearance, x,y,z) {
    const object = new THREE.Mesh(geometry, appearance);
    object.name = name;
    object.position.set(x,y,z);
    where.add(object);
    return object;
  }
  function box(where, name, appearance, x,y,z,width,height,depth,radius = .06) {
    return mesh(where,name,new RoundedBoxGeometry(width,height,depth,2,radius),appearance,x,y,z);
  }
  box(body,'Rear enclosure',caseCream,0,1.89,-.43,4.22,3.55,2.42,.22);
  box(body,'Case gasket',warmSeam,0,1.91,.64,4.23,3.51,.15,.10);
  box(body,'Front casing',creamFront,0,1.93,.91,4.25,3.56,.52,.21);
  box(body,'Plinth',caseCream,0,.25,-.10,4.28,.39,3.01,.14);
  box(body,'Lavender base seam',lavender,0,.16,0,4.18,.11,2.82,.05);
  for (const x of [-1.51,1.51]) {
    box(body,'Rubber foot',cocoa,x,.061,.66,.55,.12,.55,.05);
    box(body,'Rubber foot',cocoa,x,.061,-.86,.55,.12,.55,.05);
  }

  box(body,'Recessed CRT surround',warmSeam,0,2.32,1.151,3.63,2.43,.22,.20);
  box(body,'CRT lavender trim',lavender,0,2.33,1.242,3.50,2.31,.22,.18);
  box(body,'Graphite inner gasket',cocoa,0,2.33,1.34,3.26,2.09,.15,.135);
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 432;
  const desktop = new THREE.CanvasTexture(canvas);
  desktop.colorSpace = THREE.SRGBColorSpace;
  desktop.anisotropy = 4;
  const displayGeometry = new THREE.PlaneGeometry(3.04,1.88,32,24);
  const vertices = displayGeometry.getAttribute('position');
  for (let i = 0; i < vertices.count; i++) {
    const u = vertices.getX(i)/1.52, v = vertices.getY(i)/.94;
    const corner = Math.abs(u*v);
    vertices.setXYZ(i, vertices.getX(i)*(1-.04*corner**6), vertices.getY(i)*(1-.06*corner**6),
      .10*(1-.62*u*u-.62*v*v));
  }
  displayGeometry.computeVertexNormals();
  const display = mesh(device,'Screen',displayGeometry,new THREE.MeshBasicMaterial({map:desktop,toneMapped:false}),0,2.33,1.42);

  box(body,'Service slot frame',lavender,.55,.61,1.176,1.43,.15,.09,.05);
  box(body,'Service slot',cocoa,.53,.62,1.218,1.03,.037,.03,.012);
  box(body,'Eject tab',paleLavender,1.18,.62,1.225,.16,.094,.065,.03);
  box(body,'Nameplate',paleLavender,-1.28,.65,1.177,1.19,.36,.075,.07);
  mesh(body,'Nameplate print',new THREE.PlaneGeometry(1.12,.18),
    new THREE.MeshBasicMaterial({map:badge('A² LAB'),transparent:true,depthWrite:false}),-1.28,.65,1.221);

  const power = new THREE.Group();
  power.name = 'Power';
  power.position.set(1.63,.67,1.235);
  device.add(power);
  const radial = new THREE.CylinderGeometry(.16,.16,.105,48,1);
  const switchCap = mesh(power,'Push switch',radial,lavender,0,0,0);
  switchCap.rotation.x = Math.PI/2;
  const indicator = mesh(body,'Status indicator',new THREE.SphereGeometry(.042,16,10),lampMaterial,1.63,.39,1.223);
  indicator.scale.z = .45;
  for (const side of [-1,1]) {
    box(body,'Side vent well',warmSeam,side*2.081,1.68,-.53,.065,1.11,1.11,.045);
    for (let i = 0; i < 7; i++) box(body,'Side cooling vent',cocoa,side*2.117,1.27 + i*.127,-.54,.052,.056,.87,.018);
    box(body,'Side grip insert',warmSeam,side*2.08,2.66,-.53,.072,.28,.84,.052);
    box(body,'Side grip lip',caseCream,side*2.12,2.72,-.53,.10,.10,.74,.04);
  }
  box(body,'Rear service panel',darkLavender,0,.92,-1.65,2.5,.70,.08,.055);
  for (const x of [-.78,-.22,.35,.86]) {
    box(body,'Rear socket',cocoa,x,.92,-1.696,.32,.227,.045,.025);
    box(body,'Socket contact',nickel,x,.94,-1.721,.17,.045,.025,.01);
  }
  for (let i = 0; i < 12; i++) box(body,'Rear vent',warmSeam,-1.55 + i*.28,2.75,-1.66,.14,.72,.04,.025);
  mesh(body,'Rear serial print',new THREE.PlaneGeometry(1.85,.25),
    new THREE.MeshBasicMaterial({map:badge('A² / M–01'),transparent:true,depthWrite:false}),0,2.06,-1.664).rotation.y = Math.PI;

  const keyboard = new THREE.Group();
  keyboard.name = 'Keyboard';
  keyboard.position.set(0,.18,2.23);
  device.add(keyboard);
  box(keyboard,'Keyboard top tray',creamFront,0,.014,0,4.14,.25,1.57,.12);
  box(keyboard,'Keyboard bottom',lavender,0,-.076,0,4.10,.096,1.52,.04);
  box(keyboard,'Key recess',warmSeam,0,.128,-.02,3.86,.085,1.28,.059);
  const keySpecs = [];
  const regular = material('#ccb9c8', .54);
  const regularAlt = material('#b7a4be', .48);
  const rows = [[10,0], [10,.06], [9,.16], [8,.24]];
  for (let r = 0; r < rows.length; r++) {
    const [length, left] = rows[r];
    for (let c = 0; c < length; c++) keySpecs.push({x:-1.72+left+c*.365,z:-.48 + r*.247,width:1,mat:(c===0||c===length-1)?regularAlt:regular});
  }
  keySpecs.push({x:-1.43,z:.56,width:1.2,mat:pink}, {x:-.31,z:.56,width:4.8,mat:paleLavender},
    {x:.98,z:.56,width:1.1,mat:regularAlt},{x:1.397,z:.56,width:1.1,mat:regularAlt});
  const keys = [];
  for (const [index, spec] of keySpecs.entries()) {
    const key = mesh(keyboard,'Key',keycap,spec.mat,spec.x,.21,spec.z);
    key.scale.x = spec.width;
    key.userData.key = index;
    keys.push(key);
  }

  let on = true, focused = false, pressed, keyRelease = 0;
  const stage = createDeviceStage(host,device,{
    views,
    exposure:1.04,
    step(dt,reduced) {
      const target = on ? -.018 : 0;
      power.position.z = reduced ? 1.235 + target : THREE.MathUtils.damp(power.position.z,1.235+target,17,dt);
      if (Math.abs(power.position.z-1.235-target)<.001) power.position.z = 1.235+target;
      if (pressed !== undefined && performance.now() >= keyRelease) pressed = undefined;
      let moving = power.position.z !== 1.235+target;
      for (let i = 0; i < keys.length; i++) {
        const key = keys[i], y = i === pressed ? .167 : .21;
        key.position.y = reduced || Math.abs(key.position.y-y)<.001 ? y :
          THREE.MathUtils.damp(key.position.y,y,23,dt);
        moving ||= key.position.y !== y;
      }
      return moving || pressed !== undefined;
    },
    onPart(hit) {
      if (focused) return;
      const {object} = hit;
      if (object.parent === power) switchPower();
      if (Number.isInteger(object.userData.key)) pressKey(object.userData.key);
    },
  });
  const os = createMiniOS(canvas, () => {desktop.needsUpdate=true;stage.invalidate();}, announce);
  let screenPointer;
  function screenPoint(event) {
    const hit=stage.pick(event.clientX,event.clientY);
    return hit?.object===display ? {x:hit.uv.x*canvas.width,y:(1-hit.uv.y)*canvas.height} : undefined;
  }
  for(const [event,kind] of [['pointerdown','down'],['pointermove','move'],['pointerup','up'],['pointercancel','cancel'],['pointerleave','move']]){
    stage.canvas.addEventListener(event,e=>{
      if(!focused||!e.isPrimary)return;
      const p=event==='pointerleave'?undefined:screenPoint(e);
      if(kind==='down'&&p){screenPointer=e.pointerId;stage.canvas.setPointerCapture(e.pointerId);}
      if(kind==='up'||kind==='cancel')screenPointer=undefined;
      os.point(kind,p);
    });
  }
  stage.canvas.addEventListener('wheel',event=>{
    if(!focused)return;
    const point=screenPoint(event);
    if(point){event.preventDefault();os.wheel(point,event.deltaY);}
  },{passive:false});
  function focus(value){
    focused=value;
    if(!value&&screenPointer!==undefined&&stage.canvas.hasPointerCapture(screenPointer))stage.canvas.releasePointerCapture(screenPointer);
    if(!value)screenPointer=undefined;
    stage.orbit.enabled=!value;
    stage.canvas.style.cursor=value?'none':'';
    os.focus(value);
    if(value)stage.view('focus',true);
    onChange({on,focused});
  }
  function sync() {
    lampMaterial.emissiveIntensity = on ? 2.15 : 0;
    stage.invalidate();
    onChange({on,focused});
  }
  function switchPower() { playVenueSound('light'); on = !on; if(!on)focus(false);os.power(on);sync(); }
  function pressKey(index) {
    playVenueSound('layout');
    pressed = index;
    keyRelease = performance.now()+155;
    stage.invalidate();
  }
  mesh(body,'Speaker accent',new THREE.SphereGeometry(.032,10,6),pink,-.42,.52,1.21);
  indicator.visible = true;
  sync();
  return {...stage, switchPower, focus, openApp:os.open,
    setActive(value){stage.setActive(value);os.setActive(value);if(!value)focus(false);},
  };
}
