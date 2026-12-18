import * as THREE from 'three';
import { CSS3DObject, CSS3DRenderer } from 'three/addons/renderers/CSS3DRenderer.js';

export function createPhotoSpace(stage, select) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 1, 6000);
  camera.position.z = 1180;
  const renderer = new CSS3DRenderer();
  stage.append(renderer.domElement);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const objects = new Map();
  let frame = 0;

  function resize() {
    const { width, height } = stage.getBoundingClientRect();
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.position.z = Math.max(1180, 980 / camera.aspect);
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
    renderer.render(scene, camera);
  }

  function animate() {
    frame = 0;
    let moving = false;
    for (const item of objects.values()) {
      const { object, position, rotation, opacity } = item;
      const settle = reduceMotion.matches || (
        object.position.distanceToSquared(position) < .025 &&
        Math.abs(object.rotation.y - rotation) < .002 &&
        Math.abs(item.alpha - opacity) < .006);
      if (settle) {
        object.position.copy(position);
        object.rotation.y = rotation;
        item.alpha = opacity;
      } else {
        moving = true;
        object.position.lerp(position, .16);
        object.rotation.y += (rotation - object.rotation.y) * .16;
        item.alpha += (opacity - item.alpha) * .16;
      }
      object.element.style.opacity = String(item.alpha);
    }
    renderer.render(scene, camera);
    if (moving) frame = requestAnimationFrame(animate);
  }

  function update(photos, current, mode, drag = 0) {
    const visible = photos.slice(Math.max(0, current - 8), current + 9);
    const ids = new Set(visible.map(photo => photo.id));
    for (const [id, item] of objects) {
      if (ids.has(id)) continue;
      scene.remove(item.object);

      objects.delete(id);
    }
    visible.forEach(photo => {
      const index = photos.indexOf(photo);
      const relative = index - current;
      if (!objects.has(photo.id)) {
        const button = document.createElement('button');
        button.className = 'lens-tile';
        button.type = 'button';
        const image = document.createElement('img');
        const url = photo.thumbnail;
        image.src = url;
        image.draggable = false;
        image.alt = '';
        button.append(image);
        button.onclick = () => select(photo.id);
        const object = new CSS3DObject(button);
        scene.add(object);
        objects.set(photo.id, { object, url, position: new THREE.Vector3(), rotation: 0, alpha: 0 });
      }
      const item = objects.get(photo.id);
      const { object, position } = item;
      if (item.url !== photo.thumbnail) {
        item.url = photo.thumbnail;
        object.element.querySelector('img').src = item.url;
      }
      object.element.setAttribute('aria-label', photo.title || '未命名照片');
      object.element.tabIndex = relative === 0 ? 0 : -1;
      let opacity;
      if (mode === 'gallery') {
        const start = Math.floor(current / 9) * 9;
        const slot = index - start;
        const count = Math.min(9, photos.length - start);
        const columns = Math.min(3, count);
        const rowCount = Math.ceil(count / columns);
        const row = Math.floor(slot / columns);
        const rowWidth = Math.min(columns, count - row * columns);
        position.set((slot % columns - (rowWidth - 1) / 2) * 284 + drag * .35,
          ((rowCount - 1) / 2 - row) * 204, -160);
        item.rotation = 0;
        opacity = slot >= 0 && slot < count ? 1 : 0;
      } else if (mode === 'orbit') {
        const angle = (relative - drag / 116) * .57;
        position.set(Math.sin(angle) * 535, Math.sin(angle * 2) * 64,
          (Math.cos(angle) - 1) * 510);
        item.rotation = -angle * .47;
        opacity = Math.abs(angle) < 3.12 ? .33 + .67 * (1 + Math.cos(angle)) / 2 : 0;
      } else {
        const delta = relative - drag / 138;
        position.set(delta * 275, 0, -Math.abs(delta) * 85);
        item.rotation = Math.max(-.32, Math.min(.32, -delta * .12));
        opacity = Math.max(0, 1 - Math.abs(delta) * .19);
      }
      item.opacity = opacity;
      object.element.style.visibility = opacity > 0 ? 'visible' : 'hidden';
      object.element.style.pointerEvents = opacity > .12 ? 'auto' : 'none';
    });
    if (!frame) frame = requestAnimationFrame(animate);
  }

  new ResizeObserver(resize).observe(stage);
  return { update, resize };
}
