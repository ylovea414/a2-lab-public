import * as THREE from 'three';

import {released} from '../content.js';
export const candidates = released('cemetery').slice(0,9).map((entry,i)=>({...entry,name:entry.title,symbol:'C'+(i+1)}));

function node(tag, text) {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}

export function setupCemetery({ objects, offset, getLayout, canToggle, move, openDetail }) {
  const toggle = document.querySelector('#cemetery-toggle');
  const hud = document.querySelector('#cemetery-hud');
  const dialog = document.querySelector('#cemetery-dialog');
  const body = document.querySelector('#cemetery-dialog-content');
  const status = document.querySelector('#cemetery-message');
  const records = new Map(candidates.map(project=>[project.id,{classification:project.classification,restart:project.restart}]));
  let active = false;
  let savedLayout;

  function update() {
    const resurrected = [...records.values()].filter(record => record.restart).length;
    document.querySelector('#cemetery-stats').textContent = `归档 ${records.size} · 待重启 ${resurrected}`;
    status.textContent = (records.size ? '点击墓碑查看档案 · Esc 返回' : '暂无已发布归档');
    objects.forEach(({ element }, i) => {
      const project = candidates[i - offset];
      const record = project && records.get(project.id);
      const tomb = active && !!record;
      element.classList.toggle('cemetery-tomb', tomb);
      element.classList.toggle('cemetery-restart', tomb && record.restart);
      if (project) {
        element.classList.toggle('project', tomb);
        element.classList.toggle('auxiliary', !tomb);
        element.querySelector('.symbol').textContent = tomb ? project.symbol : ['✳','·','＋','◇','∗','○','⋮','✧'][i % 8];
        element.querySelector('.details').textContent = tomb ? project.name : '';
        if (tomb) {
          element.tabIndex = 0;
          element.setAttribute('role', 'button');
          element.setAttribute('aria-label', project.name);
        } else {
          for (const attr of ['tabindex', 'role', 'aria-label']) element.removeAttribute(attr);
        }
      } else if (i < offset || i === objects.length - 1) {
        if (element.hasAttribute('role')) element.tabIndex = active ? -1 : 0;
      }
    });
  }

  function enter() {
    savedLayout = getLayout();
    active = true;
    refreshMode();
    move(objects.map((_, i) => {
      const pose = new THREE.Object3D();
      const featured = i - offset;
      if (candidates[featured]) {
        pose.position.set((featured - (candidates.length - 1) / 2) * 390, 75, -900);
        pose.scale.setScalar(1.53);
      } else {
        const side = i % 2 ? 1 : -1;
        const step = Math.floor(i / 2);
        const row = Math.floor(step / 10);
        const depth = step % 10;
        pose.position.set(side * (420 + row * 158 + depth * 19), -400 + depth * 77, -950 - depth * 125);
        pose.rotation.y = -side * .18;
        pose.scale.setScalar(.5);
      }
      return pose;
    }));
  }

  function refreshMode() {
    document.body.classList.toggle('cemetery-active', active);
    toggle.setAttribute('aria-pressed', String(active));
    toggle.textContent = active ? '退出 Cemetery' : 'Cemetery';
    hud.hidden = !active;
    for (const button of document.querySelectorAll('.layouts button,#index-toggle,#time-toggle,#playground-toggle')) button.disabled = active;
    update();
  }

  function leave() {
    if (!active || !canToggle() || dialog.open) return;
    active = false;
    refreshMode();
    move(null, savedLayout);
    toggle.focus({ preventScroll: true });
  }

  function restartList() {
    document.querySelector('#cemetery-dialog-title').textContent = '复活候选清单';
    const items = candidates.filter(project => records.get(project.id)?.restart);
    body.replaceChildren();
    if (!items.length) body.append(node('p', '暂无待重启项目。'));
    items.forEach(project => {
      const button = node('button', `${project.name} · 待重启 ↗`);
      button.onclick = () => {
        dialog.close();
        openDetail(offset + candidates.indexOf(project));
      };
      body.append(button);
    });
  }

  toggle.onclick = () => {
    if (!canToggle()) return;
    if (active) leave();
    else enter();
  };
  document.querySelector('#cemetery-restarts').onclick = () => { restartList(); dialog.showModal(); };
  document.querySelector('#cemetery-close').onclick = () => dialog.close();
  dialog.addEventListener('keydown', event => event.stopPropagation());
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.target.closest('dialog')) leave();
  }, true);

  return {
    get active() { return active; },
    canOpen: index => !!records.get(candidates[index - offset]?.id),
    renderDetail(container, index) {
      const project = candidates[index - offset];
      const record = project && records.get(project.id);
      if (!record) return false;
      const title = node('h1', project.name);
      title.id = 'detail-title';
      const list = document.createElement('dl');
      list.className = 'cemetery-fields';
      for (const [label, value] of [
        ['诞生日期', project.born], ['最后活跃日期', project.lastActive], ['最初的创作愿望', project.origin],
        ['已完成的功能', project.completed], ['归档状态', record.classification],
        ['搁置原因', project.reason], ['可继承的技术与素材', project.legacy], ['墓志铭', project.epitaph],
      ]) list.append(node('dt', label), node('dd', value || '未知'));
      const action = node('button', '');
      const detailStatus = node('p', '');
      detailStatus.setAttribute('aria-live', 'polite');
      const renderStatus = () => {
        action.disabled = record.restart;
        action.textContent = record.restart ? '已加入复活候选' : 'Resurrection · 复活';
        detailStatus.textContent = record.restart ? '待重启 · 已加入本次浏览的复活清单。' : '';
      };
      action.onclick = () => {
        record.restart = true;
        update();
        renderStatus();
      };
      renderStatus();
      container.replaceChildren(node('small', 'Project Cemetery'), title, list, action, detailStatus);
      return true;
    },
  };
}
