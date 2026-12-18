
import { createSimulator } from './simulation.js';
import { DEFAULT_COLORS } from './ams.js';
import { LAYERS } from './printer.js';

const $ = id => document.getElementById(id);
const dialog = $('maker');
let simulator;

let failed = false;

const slotInputs = DEFAULT_COLORS.map((color, slot) => {
  const label = document.createElement('label');
  label.textContent = `槽 ${slot + 1}`;
  const input = document.createElement('input');
  input.type = 'color';
  input.value = color;
  input.setAttribute('aria-label', `槽位 ${slot + 1} 颜色`);
  input.addEventListener('input', () => simulator?.color(slot, input.value));
  label.append(input);
  $('combo-slots').append(label);
  for (const id of ['combo-first', 'combo-second']) $(id).add(new Option(`槽 ${slot + 1}`, slot));
  return input;
});
$('combo-second').value = 1;
let reportedSlot;
let locked = false;

function keepDistinct(changed) {
  if ($('combo-first').value !== $('combo-second').value) return;
  const other = changed === 'combo-first' ? $('combo-second') : $('combo-first');
  other.value = (Number($(changed).value) + 1) % slotInputs.length;
}
for (const id of ['combo-first', 'combo-second']) $(id).onchange = () => keepDistinct(id);

$('combo-job').onchange = () => {
  const dual = $('combo-job').value === 'dual';
  $('combo-second').hidden = $('combo-second-label').hidden = !dual;
  $('combo-model-title').textContent = dual ? '双色条纹笔筒' : '螺旋纹小花器';
};

function selectSlot(slot) {
  const input = slotInputs[slot];
  if (input.disabled) return;
  slotInputs.forEach(item => item.parentElement.classList.toggle('combo-selected', item === input));
  input.focus({ preventScroll: true });
  try {
    if (typeof input.showPicker === 'function') input.showPicker();
    else input.click();
  } catch {
    // Some embedded browsers require a direct click on the native color field.
  }
}

function report({ state, done, layer, slot, swapping }) {
  const label = {
    idle: '待开始', printing: '模拟打印中', switching: 'AMS lite 换料中', paused: '已暂停', complete: '打印完成 · 已呈件',
  }[state];
  if ($('maker-state').textContent !== label) $('maker-state').textContent = label;
  $('maker-percent').textContent = `${Math.floor(done * 100)}%`;
  $('maker-progress').value = done;
  $('maker-layer').textContent = `${layer} / ${LAYERS} 层`;
  const current = swapping
    ? `换料 · 槽 ${swapping.from + 1} → 槽 ${swapping.to + 1} · ${swapping.phase}`
    : state === 'complete' ? '打印完成 · AMS lite 空闲' : slot === null ? '当前耗材：—' : `当前耗材：槽 ${slot + 1}`;
  if ($('combo-current').textContent !== current) $('combo-current').textContent = current;
  const activeSlot = state === 'complete' ? null : slot;
  if (reportedSlot !== activeSlot) {
    slotInputs.forEach((input, index) => input.parentElement.toggleAttribute('data-feeding', index === activeSlot));
    reportedSlot = activeSlot;
  }
  locked = ['printing', 'switching', 'paused'].includes(state);
  $('maker-start').disabled = locked;
  $('maker-start').textContent = state === 'complete' ? '再打印一次' : '开始打印';
  $('maker-pause').disabled = !locked;
  $('maker-pause').textContent = state === 'paused' ? '继续打印' : '暂停';
  $('maker-cancel').disabled = state === 'idle';
  for (const input of [...slotInputs, $('combo-job'), $('combo-first'), $('combo-second')]) input.disabled = locked;
}

function showPrinter() {
  if (failed) return;
  try {
    if (!simulator) {
      simulator = createSimulator($('maker-stage'), report, selectSlot);
      slotInputs.forEach((input, slot) => simulator.color(slot, input.value));
      simulator.show();
      simulator.resetView();
    } else simulator.show();
  } catch (error) {
    console.warn('Maker Studio renderer unavailable', error);
    failed = true;
    $('maker-render-status').textContent = '当前浏览器无法初始化 3D 视图。';
    for (const id of ['maker-start', 'maker-pause', 'maker-cancel', 'maker-reset', 'combo-job', 'combo-first', 'combo-second']) $(id).disabled = true;
  }
}

$('maker-toggle').addEventListener('keydown', event => {
  if (event.code === 'Space') event.stopPropagation();
});
$('maker-toggle').onclick = () => {
  if (document.querySelector('dialog[open]') || !$('detail').hidden) return;
  dialog.showModal();
  showPrinter();
};
$('maker-close').onclick = () => dialog.close();
dialog.addEventListener('close', () => simulator?.hide());
dialog.addEventListener('keydown', event => event.stopPropagation());


$('maker-start').onclick = () => simulator?.start({
  mode: $('combo-job').value, first: Number($('combo-first').value), second: Number($('combo-second').value),
});
$('maker-pause').onclick = () => simulator?.pause();
$('maker-cancel').onclick = () => simulator?.cancel();
$('maker-reset').onclick = () => simulator?.resetView();

dialog.addEventListener('a2-reset-view', () => simulator?.resetView());
