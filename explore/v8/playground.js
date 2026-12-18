import * as THREE from 'three';

import {released} from '../content.js';
export const experiments = released('experiments').slice(0,5).map(item=>({...item,status:'published'}));

export function setupPlayground({ objects, projectCount, getLayout, canToggle, move }) {
  const toggle = document.querySelector('#playground-toggle');
  const hint = document.querySelector('#playground-hint');
  let active = false;
  let savedLayout;
  const cells = experiments.map((project, i) => {
    const el = objects[projectCount + i].element;
    return { el, project, symbol: el.querySelector('.symbol').textContent };
  });
  const works = objects.slice(0, projectCount).map(object => object.element);
  const secret = objects.at(-1).element;
  function setActive(value) {
    active = value;
    document.body.classList.toggle('playground-active', value);
    toggle.setAttribute('aria-pressed', String(value));
    toggle.textContent = value ? '退出 Playground' : 'Playground';
    hint.hidden = !value;
    hint.textContent = experiments.length ? '点击实验元素查看详情 · Esc 返回作品空间' : '暂无已发布实验 · Esc 返回作品空间';
    for (const { el, project, symbol } of cells) {
      el.classList.toggle('project', value);
      el.classList.toggle('auxiliary', !value);
      el.classList.toggle('experiment', value);
      el.querySelector('.symbol').textContent = value ? project.symbol : symbol;
      el.querySelector('.details').textContent = value ? project.name : '';
      if (value) {
        el.tabIndex = 0;
        el.setAttribute('role', 'button');
        el.setAttribute('aria-label', project.name);
      } else {
        for (const attr of ['tabindex', 'role', 'aria-label']) el.removeAttribute(attr);
      }
    }
    for (const el of [...works, secret]) if (el.hasAttribute('role')) el.tabIndex = value ? -1 : 0;
    for (const button of document.querySelectorAll('.layouts button,#index-toggle,#time-toggle')) {
      button.disabled = value;
    }
  }

  function enter() {
    if (active || !canToggle()) return;
    savedLayout = getLayout();
    setActive(true);
    // The collection is framed by two orbiting bands of auxiliary elements.
    const poses = objects.map((_, index) => {
      const pose = new THREE.Object3D();
      const featured = index - projectCount;
      if (featured >= 0 && featured < experiments.length) {
        const offset = featured - 2;
        pose.position.set(offset * 285, 150 - offset ** 2 * 75, -850 - Math.abs(offset) * 135);
        pose.rotation.y = -offset * .12;
        pose.scale.setScalar(1.45);
      } else {
        const angle = index * 2.399963;
        const inner = index % 2;
        pose.position.set(Math.cos(angle) * (inner ? 940 : 1290),
          Math.sin(angle) * (inner ? 525 : 760), -1450 - index % 11 * 55);
        pose.rotation.y = Math.sin(angle) * .28;
        pose.scale.setScalar(.6);
      }
      return pose;
    });
    move(poses);
  }

  function leave() {
    if (!active || !canToggle()) return;
    setActive(false);
    move(null, savedLayout);
    toggle.focus({ preventScroll: true });
  }

  toggle.onclick = () => active ? leave() : enter();
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.target.closest('dialog')) leave();
  }, true);
  return { get active() { return active; }, enter };
}
