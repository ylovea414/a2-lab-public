import {fetchReleases} from '../release-feed.js';
import { registerVenue } from './venues.js';

const room = document.getElementById('lens');
const galleryPhoto = document.getElementById('lens-view');
const viewport = document.getElementById('buncam-viewport');
const status = document.getElementById('buncam-status');
const retry = document.getElementById('buncam-retry');
const power = room.querySelector('[data-buncam-part="Power"]');
const display = room.querySelector('[data-buncam-part="Display"]');
const shutter = room.querySelector('[data-buncam-part="Shutter"]');
const mode = room.querySelector('[data-buncam-part="Mode"]');
const zoom = document.getElementById('buncam-zoom');
const get = id => document.getElementById('buncam-'+id);
const shots = [];
let published = [], frame, index = 0, playing = false, replayVersion = 0, collectionRequest;
let scene, loading;
function refreshReplay() {
  const request = ++replayVersion;
  const photos = [...shots, ...published];
  index = Math.max(0,Math.min(index,photos.length-1));
  const item = photos[index];
  get('prev').disabled = index === 0;
  get('next').disabled = index >= photos.length-1;
  get('feedback').textContent = item ? `${index+1} / ${photos.length} · ${item.title}` : '暂无照片';
  frame = item?.frame;
  scene?.playback(frame || emptyReplay, Number(get('magnify').value));
  if (!item?.image) return;
  const image = new Image();
  image.onload = () => {
    if (request !== replayVersion || !playing || !room.open) return;
    frame = image;
    scene?.playback(frame,Number(get('magnify').value));
  };
  image.onerror = () => { if (request === replayVersion) get('feedback').textContent = '公开照片暂时不可用'; };
  image.src = item.image;
}
const emptyReplay = document.createElement('canvas');
emptyReplay.width=512; emptyReplay.height=256;
const emptyContext=emptyReplay.getContext('2d');
emptyContext.fillStyle='#221930'; emptyContext.fillRect(0,0,512,256);
emptyContext.font='20px system-ui';emptyContext.fillStyle='#e8d5ee';emptyContext.fillText('BunCam · Playback',32,135);
async function refreshPublished() {
  collectionRequest?.abort();
  const controller = new AbortController();
  collectionRequest = controller;
  const rows = await fetchReleases('lens',{signal:controller.signal}).catch(()=>[]);
  if (controller.signal.aborted || !room.open) return;
  published = rows.filter(row=>row.image);
  if (playing) refreshReplay();
}
function capture(photo) {
  shots.unshift({title:'虚拟照片',frame:photo});
  if (shots.length>24) shots.pop();
  get('feedback').textContent = `已拍摄 · 本次会话 ${shots.length} 张`;
}
function toggleReplay() {
  if (viewport.dataset.power !== 'on') return;
  playing = !playing;
  get('replay').setAttribute('aria-pressed',String(playing));
  get('library').hidden=!playing;
  if (playing) {index=0; refreshReplay(); void refreshPublished();}
  else {replayVersion++; scene?.playback(undefined,1);get('feedback').textContent='虚拟取景场景';}
}
const visible = () => room.open && galleryPhoto.hidden;

async function loadCamera() {
  if (scene || loading || !visible()) return;
  loading = true;
  status.textContent = '正在载入 BunCam 01…';
  retry.hidden = true;
  try {
    const {createBunCam} = await import('./buncam-model.js');
    scene = await createBunCam(viewport, state => {
      power.setAttribute('aria-pressed', String(state.on));
      display.textContent = state.folded ? '展开翻转屏' : '收起翻转屏';
      mode.textContent = `模式盘 · ${['A','P','M'][state.mode]}`;
      shutter.dataset.pressed = String(state.pressed);
      zoom.value = state.zoom;
      zoom.disabled = !state.on || playing;
      shutter.disabled = !state.on || state.boot || playing;
      get('focus').disabled = shutter.disabled;
      get('replay').disabled = !state.on || state.boot;
      if (state.focused) get('feedback').textContent='已对焦 · 按下快门拍摄';
      viewport.dataset.focus=state.focused?'locked':'idle';
      viewport.dataset.screen = state.folded ? 'folded' : 'raised';
      viewport.dataset.power = state.on ? 'on' : 'off';
    },capture);
    scene.setActive(visible());
    scene.view('front', true);
    status.textContent = '';
    viewport.dataset.ready = 'true';
  } catch (error) {
    console.warn('BunCam model unavailable:', error);
    status.textContent = '三维预览暂时不可用。仍可浏览摄影档案。';
    retry.hidden = false;
  } finally {
    loading = false;
  }
}
function syncVisibility() {
  scene?.setActive(visible());
  if (visible()) void loadCamera();
}
room.addEventListener('toggle', syncVisibility);
new MutationObserver(syncVisibility).observe(galleryPhoto, {attributes:true, attributeFilter:['hidden']});
retry.onclick = loadCamera;
get('focus').onclick=()=>scene?.focus();
get('replay').onclick=toggleReplay;
get('prev').onclick=()=>{index--;refreshReplay();};
get('next').onclick=()=>{index++;refreshReplay();};
get('magnify').oninput=()=>scene?.playback(frame||emptyReplay,Number(get('magnify').value));
for (const key of ['exposure','sound']) get(key).oninput=()=>scene?.settings(Number(get('exposure').value),get('sound').checked);
zoom.oninput = () => scene?.setZoom(Number(zoom.value));
for (const button of room.querySelectorAll('[data-buncam-part]')) {
  button.onclick = () => scene?.actions[button.dataset.buncamPart]();
}
for (const button of room.querySelectorAll('[data-buncam-view]')) {
  button.onclick = () => {
    if (!scene) return;
    scene.view(button.dataset.buncamView);
    for (const peer of room.querySelectorAll('[data-buncam-view]')) peer.setAttribute('aria-pressed', String(peer === button));
  };
}
registerVenue('lens', {
  dialog: room,
  trigger: document.getElementById('lens-toggle'),
  close: document.getElementById('lens-close'),
  opened() { room.dispatchEvent(new Event('a2-venue-open')); syncVisibility(); if(playing) void refreshPublished(); },
  closed() {
    collectionRequest?.abort();
    replayVersion++;
    syncVisibility();
  },
});

room.addEventListener('a2-venue-reset-view', () => room.querySelector('[data-buncam-view="front"]').click());

room.addEventListener('a2-owner-collection-refresh', () => {
  room.dispatchEvent(new Event('a2-venue-open')); if(playing)void refreshPublished();
});
