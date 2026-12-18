import { createPreview } from './model-preview.js';
import { disposeModel, fitModel, parseModel } from './model-geometry.js';
import {asset,released} from '../content.js';
const modelList=()=>released('models').map(model=>({...model,format:'stl',yaw:0,tilt:0,thumbnail:model.image,printId:released('prints').find(print=>print.modelId===model.id)?.id}));
const originalModel=id=>asset(modelList().find(item=>item.id===id).model);
const printList=()=>released('prints').map(item=>({...item,photos:[item.image]}));

export function setupModels($, placeOnBed) {
  const form = $('model-form');
  const status = $('model-status');
  let preview, records = [], prints = [], selected, sourceRoot, currentGroup;
  let thumbUrls = [], photoUrl, token = 0, busy = false;
  const say = text => { status.textContent = text; };

  function engine() {
    if (!preview) preview = createPreview($('model-stage'));
    return preview;
  }

  function clearPreview() {
    preview?.detach();
    disposeModel(currentGroup ?? sourceRoot);
    sourceRoot = currentGroup = undefined;
  }

  function updatePlacement(reset = false) {
    $('model-yaw').textContent = `${form.elements.yaw.value}°`;
    if (!sourceRoot) return;
    const { group } = fitModel(sourceRoot, { yaw: Number(form.elements.yaw.value), tilt: Number(form.elements.tilt.value) });
    currentGroup = group;
    preview.set(group, reset);
    preview.material($('model-material').value);
  }

  function showLink() {
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    photoUrl = undefined;
    const item = prints.find(print => print.id === form.elements.printId.value);
    $('model-linked').hidden = !item?.photos?.[0];
    if (!item?.photos?.[0]) { $('model-linked-image').removeAttribute('src'); return; }
    photoUrl = item.image;
    $('model-linked-image').src = photoUrl;
    $('model-linked-image').alt = item.title;
    $('model-linked-title').textContent = `${item.title} · ${item.kind} · 真实成品记录`;
  }

  async function refreshPrints() {
    try {
      prints = await printList();
      const picker = form.elements.printId;
      const value = picker.value || selected?.printId;
      picker.replaceChildren(new Option('未关联', ''), ...prints.map(print => new Option(print.title, print.id)));
      picker.value = prints.some(item => item.id === value) ? value : '';
      showLink();
    } catch {
      say('无法读取现有成品档案。');
    }
  }

  function strip() {
    thumbUrls.forEach(url => URL.revokeObjectURL(url));
    thumbUrls = [];
    $('model-empty').hidden = records.length > 0;
    $('model-workspace').hidden = records.length === 0;
    $('model-strip').replaceChildren(...records.map(record => {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-pressed', String(record.id === selected?.id));
      if (record.thumbnail) {
        const image = document.createElement('img');
        image.alt = '';
        image.src = record.thumbnail;
        thumbUrls.push(image.src);
        button.append(image);
      }
      button.append(record.title);
      button.onclick = () => { if (!busy) void select(record); };
      return button;
    }));
  }

  function populate(record) {
    selected = record;

    for (const input of form.querySelectorAll('[name]')) {input.value=record[input.name]??''; if(!['yaw','tilt','printId'].includes(input.name)){input.readOnly=true;if(input.tagName==='SELECT')input.disabled=true;}}
    showLink();
    strip();
  }

  async function select(record) {
    const request = ++token;
    populate(record);
    clearPreview();
    $('model-placement').disabled = true;
    try {
      const root = await parseModel(await originalModel(record.id), record.format);
      if (request !== token) { disposeModel(root); return; }
      engine().show();
      sourceRoot = root;
      updatePlacement(true);
    } catch (error) {
      if (request === token) say(error.message || '无法预览此模型。');
    } finally {
      if (request === token) $('model-placement').disabled = !sourceRoot;
    }
  }

  function fields() {
    const values = Object.fromEntries(new FormData(form));
    return { ...selected, ...values, title: values.title.trim() || selected.title,
      yaw: Number(values.yaw), tilt: Number(values.tilt), visibility: 'private' };
  }

  $('model-material').onchange = event => preview?.material(event.target.value);
  $('model-reset').onclick = () => preview?.resetView();
  form.onsubmit = event=>event.preventDefault();
  form.elements.yaw.oninput = () => updatePlacement();
  form.elements.tilt.onchange = () => updatePlacement();
  form.elements.printId.onchange = showLink;

  $('model-placement').onclick = async () => {
    if (!selected || busy) return;
    const record = fields();
    if (!placeOnBed.canPlace()) { say('请先完成或取消正在进行的打印。'); return; }
    busy = true;
    $('model-placement').disabled = true;
    say('正在适配打印平台并计算网格截面…');
    try {
      const root = await parseModel(await originalModel(record.id), record.format);
      await placeOnBed(root, record);
      say('');
    } catch (error) { say(error.message || '无法将模型放上平台。'); }
    finally { busy = false; $('model-placement').disabled = !sourceRoot; }
  };
  let initialized = false;
  return {
    async show() {
      preview?.show();
      await refreshPrints();
      if (initialized) return;
      try {
        records = (await modelList()).sort((a, b) => b.created - a.created);
        initialized = true;
        strip();
        if (records.length) await select(records[0]);
      } catch { say('无法读取本机模型库。'); }
    },
    hide() { preview?.hide(); },
    resetView() { preview?.resetView(); },
  };
}
