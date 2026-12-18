import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createDeviceStage } from './device-stage.js';
import { playVenueSound } from './venues.js';

// Three.js uses +Z toward the lens. Close by swinging the panel toward the rear.
export const foldedScreenAngle = -Math.PI;
const names = ['Shell','DisplayHinge','Display','Screen','Lens','LensRing','Shutter','Mode','Power'];
const views = {
  front:[[5.8,4.7,9.3],[-.10,1.94,0]],
  side:[[10,3.55,1.15],[0,1.93,0]],
  back:[[-5.5,4.4,-9.4],[0,1.80,0]],
  top:[[.15,9.4,3.25],[0,1.65,0]],
};
function leatherTexture() {
  const data = new Uint8Array(64 * 64 * 4);
  let seed = 6127;
  for (let i = 0; i < data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    data[i] = data[i+1] = data[i+2] = (seed >>> 26) + 102;
    data[i+3] = 255;
  }
  const texture = new THREE.DataTexture(data, 64, 64);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(6, 5);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipMapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function drawFinder(canvas, {on, zoom, folded, focused, exposure = 0, clean = false, flash, boot, playback, replayZoom = 1}) {
  const ctx = canvas.getContext('2d');
  const {width:w, height:h} = canvas;
  ctx.save();
  if (folded) { ctx.translate(w,h); ctx.rotate(Math.PI); }
  ctx.fillStyle = '#11101c';
  ctx.fillRect(0, 0, w, h);
  if (on && boot) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 30px system-ui';
    ctx.fillStyle = '#ecd3f7';
    ctx.fillText('🐾  BunCam 01', w/2, h/2);
  } else if (on && playback) {
    const scale = Math.min(w/playback.width, h/playback.height) * replayZoom;
    const dw = playback.width*scale, dh = playback.height*scale;
    ctx.drawImage(playback, (w-dw)/2, (h-dh)/2, dw, dh);
  } else if (on) {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#323660');
    grad.addColorStop(1, '#e1a4b6');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w * .54, h * .53);
    ctx.scale(zoom, zoom);
    ctx.translate(-w * .54, -h * .53);
    ctx.fillStyle = '#ffdfb8';
    ctx.beginPath();
    ctx.arc(w * .70, h * .33, h * .112, 0, Math.PI * 2);
    ctx.fill();
    const ridges = [['#75678e', .57, .085, 1], ['#4b416d', .67, .106, 2.2], ['#282441', .83, .065, 3.4]];
    for (const [color, baseline, height, offset] of ridges) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-w, h*2);
      for (let x = -w; x <= w*2; x += 7) {
        const u = x / w;
        ctx.lineTo(x, h * (baseline + height * Math.sin(8*u+offset) + height*.65*Math.cos(14*u+offset)));
      }
      ctx.lineTo(w*2, h*2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    if (exposure) {
      ctx.fillStyle = exposure > 0 ? `rgba(255,237,228,${exposure*.20})` : `rgba(10,5,20,${-exposure*.35})`;
      ctx.fillRect(0,0,w,h);
    }
    if (!clean) {
      ctx.strokeStyle = focused ? '#8ff5c3' : '#f6e6efcc';
      ctx.lineWidth = 2;
      ctx.strokeRect(w*.455, h*.395, w*.09, h*.21);
      ctx.font = '12px system-ui';
      ctx.fillStyle = '#ffeff6';
      ctx.fillText(`SIM · ${zoom.toFixed(1)}×`, 15, 22);
    }
    if (flash) { ctx.fillStyle='#fff1faeb'; ctx.fillRect(0,0,w,h); }
  }
  ctx.restore();
}

export async function createBunCam(host, onChange, onCapture) {
  const url = new URL('./buncam.glb', import.meta.url).href;
  const {scene:model} = await new GLTFLoader().loadAsync(url);
  const parts = Object.fromEntries(names.map(name => [name, model.getObjectByName(name)]));
  if (names.some(name => !parts[name])) throw new Error('BunCam model is missing a mechanism');
  model.updateMatrixWorld(true);
  parts.Display.attach(parts.Screen);

  const finder = document.createElement('canvas');
  finder.width = 512;
  finder.height = 256;
  const finderTexture = new THREE.CanvasTexture(finder);
  finderTexture.colorSpace = THREE.SRGBColorSpace;
  finderTexture.flipY = false;
  const screen = new THREE.MeshBasicMaterial({ map:finderTexture, toneMapped:false });
  parts.Screen.traverse(o => { if (o.isMesh) o.material = screen; });
  const grain = leatherTexture();
  parts.Shell.traverse(o => {
    if (o.isMesh && o.material.name === 'Lavender pebble grain') {
      o.material.bumpMap = grain;
      o.material.bumpScale = .018;
      o.material.needsUpdate = true;
    }
  });
  const state = {on:true, folded:false, zoom:1, mode:0, pressed:false, exposure:0, sound:true};
  const rest = { lens:parts.Lens.position.z, ring:parts.LensRing.position.z, shutter:parts.Shutter.position.y,
    power:parts.Power.position.x };
  let releaseAt = 0, bootAt = 0;
  const stage = createDeviceStage(host, model, {
    views,
    step(dt, reduced) {
      if (state.boot && performance.now() >= bootAt) { state.boot = false; refresh(); }
      if (state.pressed && performance.now() >= releaseAt) {
        state.pressed = state.flash = state.focused = false;
        refresh();
      }
      const extension = state.on ? (state.zoom - 1) * .17 : -.12;
      const poses = [
        [parts.Display.rotation, 'x', state.folded ? foldedScreenAngle : 0],
        [parts.Lens.position, 'z', rest.lens + extension],
        [parts.LensRing.position, 'z', rest.ring + extension],
        [parts.LensRing.rotation, 'z', (state.zoom - 1)*1.3],
        [parts.Mode.rotation, 'y', state.mode * Math.PI / 3],
        [parts.Shutter.position, 'y', rest.shutter - (state.pressed ? .063 : state.focused ? .025 : 0)],
        [parts.Power.position, 'x', rest.power + (state.on ? .19 : 0)],
      ];
      let animating = state.pressed || state.boot;
      for (const [object, key, target] of poses) {
        const value = object[key];
        object[key] = reduced || Math.abs(value - target) <= .002 ? target : THREE.MathUtils.damp(value, target, 13, dt);
        if (object[key] !== target) animating = true;
      }
      return animating;
    },
    onPart(hit) {
      let parent = hit.object;
      while (parent && parent !== model) {
        if (actions[parent.name]) return actions[parent.name]();
        parent = parent.parent;
      }
    },
  });
  function refresh() {
    drawFinder(finder, state);
    finderTexture.needsUpdate = true;
    stage.invalidate();
    onChange({...state});
  }
  function setZoom(value) {
    if (!state.on) return;
    state.zoom = Number(THREE.MathUtils.clamp(value, 1, 3).toFixed(1));
    refresh();
  }
  const actions = {
    Display() { playVenueSound('layout'); state.folded = !state.folded; refresh(); },
    Power() {
      playVenueSound('light'); state.on = !state.on;
      state.boot = state.on;
      bootAt = performance.now()+550;
      state.focused = false;
      refresh();
    },
    Mode() { playVenueSound('layout'); state.mode = (state.mode + 1) % 3; refresh(); },
    Shutter() {
      if (!state.on || state.boot || state.playback || state.pressed) return;
      if (state.sound) playVenueSound('light');
      const photo = document.createElement('canvas');
      photo.width = 768; photo.height = 384;
      drawFinder(photo, {...state, folded:false, clean:true});
      state.focused = false;
      onCapture(photo);
      state.pressed = true;
      state.flash = !matchMedia('(prefers-reduced-motion: reduce)').matches;
      releaseAt = performance.now()+180;
      refresh();
    },
    LensRing() { setZoom(state.zoom >= 3 ? 1 : state.zoom + .5); },
  };
  function onShutter(event) {
    const hit = stage.pick(event.clientX,event.clientY);
    for (let part = hit?.object; part; part = part.parent) {
      if (part === parts.Shutter) { focus(); return; }
    }
  }
  stage.canvas.addEventListener('pointerdown',onShutter);
  stage.canvas.addEventListener('pointercancel',() => { state.focused = false; refresh(); });
  function focus() {
    if (!state.on || state.boot || state.playback) return;
    state.focused = true;
    refresh();
  }
  refresh();
  return {...stage, actions, setZoom, focus,
    settings(exposure,sound) {state.exposure=exposure; state.sound=sound; refresh();},
    playback(image,zoom) {state.playback=image; state.replayZoom=zoom;state.focused=false; refresh();},
  };
}
