import { setupModels } from './models.js';
import { setupCollection } from '../v12/collection.js';
import { createSimulator } from './simulation.js';
import { DEFAULT_COLORS } from '../v12-combo/ams.js';
import { LAYERS } from '../v12-combo/printer.js';

const $ = id => document.getElementById(id);
const dialog = $('maker');
let simulator;
let view = 'printer';
let failed = false;
let staged;
const placeOnBed = async (root, record) => {
  showPrinter();
  if (!simulator) throw new Error('当前浏览器无法初始化打印平台。');
  const { size, layers } = simulator.stageModel(root, record);
  staged = { title: record.title, info: `视觉模拟 · ${layers} 个实际网格截面 · ${[size.x, size.y, size.z].map(v => v.toFixed(0)).join(' × ')} mm` };
  $('combo-job').querySelector('[value="library"]')?.remove();
  $('combo-job').add(new Option(`收藏 · ${record.title}`, 'library'));
  $('combo-job').value = 'library';
  $('combo-job').onchange();
  setView('printer');
  $('maker-start').focus();
};
placeOnBed.canPlace = () => !locked && !failed;
const models = setupModels($, placeOnBed);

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
  const mode = $('combo-job').value;
  const dual = mode === 'dual';
  simulator?.showModel(mode);
  $('combo-second').hidden = $('combo-second-label').hidden = !dual;
  $('combo-model-title').textContent = mode === 'library' ? staged.title : dual ? '双色条纹笔筒' : '螺旋纹小花器';
  $('combo-job-note').textContent = mode === 'library' ? staged.info : '演示模型 · 模拟路径与层高';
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

function report({ state, done, layer, totalLayers = LAYERS, slot, swapping }) {
  const label = {
    idle: '待开始', printing: '模拟打印中', switching: 'AMS lite 换料中', paused: '已暂停', complete: '打印完成 · 已呈件',
  }[state];
  if ($('maker-state').textContent !== label) $('maker-state').textContent = label;
  $('maker-percent').textContent = `${Math.floor(done * 100)}%`;
  $('maker-progress').value = done;
  $('maker-layer').textContent = `${layer} / ${totalLayers} 层`;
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

function setView(next) {
  view = next;
  const printing = view === 'printer';
  $('maker-printer').hidden = !printing;
  $('maker-collection').hidden = view !== 'collection';
  $('maker-models').hidden = view !== 'models';
  $('maker-models-tab').setAttribute('aria-pressed', String(view === 'models'));
  $('maker-printer-tab').setAttribute('aria-pressed', String(printing));
  $('maker-collection-tab').setAttribute('aria-pressed', String(view === 'collection'));
  if (printing && dialog.open) showPrinter();
  else simulator?.hide();
  if (view === 'models' && dialog.open) void models.show();
  else models.hide();
}

$('maker-toggle').addEventListener('keydown', event => {
  if (event.code === 'Space') event.stopPropagation();
});
$('maker-toggle').onclick = () => {
  if (document.querySelector('dialog[open]') || !$('detail').hidden) return;
  dialog.showModal();
  setView(view);
};
$('maker-close').onclick = () => dialog.close();
dialog.addEventListener('close', () => { simulator?.hide(); models.hide(); });
dialog.addEventListener('keydown', event => event.stopPropagation());
$('maker-printer-tab').onclick = () => setView('printer');
$('maker-models-tab').onclick = () => setView('models');
$('maker-collection-tab').onclick = () => setView('collection');
$('maker-start').onclick = () => simulator?.start({
  mode: $('combo-job').value, first: Number($('combo-first').value), second: Number($('combo-second').value),
});
$('maker-pause').onclick = () => simulator?.pause();
$('maker-cancel').onclick = () => simulator?.cancel();
$('maker-reset').onclick = () => simulator?.resetView(true);
dialog.addEventListener('a2-reset-view', () => {
  if (view === 'printer') simulator?.resetView(true);
  if (view === 'models') models.resetView();
});

void setupCollection($);
