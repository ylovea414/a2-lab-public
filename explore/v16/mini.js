import { registerVenue } from './venues.js';

const room = document.getElementById('mini-computer');
const viewport = document.getElementById('mini-viewport');
const status = document.getElementById('mini-status');
const retry = document.getElementById('mini-retry');
const power = document.getElementById('mini-power');
const views = [...room.querySelectorAll('[data-mini-view]')];
const focusButton=document.getElementById('mini-focus');
const apps=document.getElementById('mini-app');
const feedback=document.getElementById('mini-feedback');
let focused=false;
let scene, loading;

async function loadMini() {
  if (scene || loading || !room.open) return;
  loading = true;
  retry.hidden = true;
  status.textContent = '正在载入 Mini Computer…';
  try {
    const {createMiniComputer} = await import('./mini-model.js');
    scene = createMiniComputer(viewport, state => {
      power.setAttribute('aria-pressed', String(state.on));
      viewport.dataset.power = state.on ? 'on' : 'off';
      focused=state.focused;
      viewport.dataset.focused=String(focused);
      focusButton.setAttribute('aria-pressed',String(focused));
      focusButton.textContent=focused?'退出屏幕操作':'操作屏幕';
      apps.disabled=focusButton.disabled=!state.on;
      if(focused)feedback.textContent='双击打开应用 · 拖动窗口 · Esc 退出屏幕操作';
    },text=>{feedback.textContent=text;});
    scene.setActive(room.open);
    scene.view('front', true);
    status.textContent = '';
    viewport.dataset.ready = 'true';
  } catch (error) {
    console.warn('Mini Computer model unavailable:', error);
    status.textContent = '三维预览暂时不可用。';
    retry.hidden = false;
  } finally {
    loading = false;
  }
}
retry.onclick = loadMini;
power.onclick = () => scene?.switchPower();
for (const button of views) {
  button.onclick = () => {
    if (!scene) return;
    scene.focus(false);
    scene.view(button.dataset.miniView);
    for (const peer of views) peer.setAttribute('aria-pressed', String(peer === button));
  };
}
focusButton.onclick=()=>scene?.focus(!focused);
apps.onchange=()=>{if(apps.value){scene?.focus(true);scene?.openApp(apps.value);apps.value='';}};
room.addEventListener('cancel',event=>{if(focused){event.preventDefault();scene.focus(false);focusButton.focus();}});
room.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&focused){event.preventDefault();scene.focus(false);focusButton.focus();}
});
room.addEventListener('keydown', event => event.stopPropagation());
registerVenue('mini', {
  dialog: room,
  trigger: document.getElementById('mini-toggle'),
  close: document.getElementById('mini-close'),
  opened() { scene?.setActive(true); void loadMini(); },
  closed() { scene?.setActive(false); },
});

room.addEventListener('a2-venue-reset-view', () => room.querySelector('[data-mini-view="front"]').click());
