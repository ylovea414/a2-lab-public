import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createCameraReset, resetOrbitMomentum } from '../v12-nav/view-reset.js';

export function createPreview(stage) {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  stage.append(renderer.domElement);
  const camera = new THREE.PerspectiveCamera(39, 1, .1, 3000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = 90;
  controls.maxDistance = 860;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#f4e3ff', '#61556f', 2.2));
  const key = new THREE.DirectionalLight('#fff3ff', 3.1);
  key.position.set(130, 220, 150);
  const rim = new THREE.DirectionalLight('#b6a0f8', 2);
  rim.position.set(-190, 90, -100);
  scene.add(key, rim);
  const presets = {
    clay: new THREE.MeshStandardMaterial({ color: '#caabe6', roughness: .66, side: THREE.DoubleSide }),
    silver: new THREE.MeshStandardMaterial({ color: '#cbd3df', roughness: .31, metalness: .32, side: THREE.DoubleSide }),
  };
  const savedMaterials = new Map();
  const reset = createCameraReset(camera, controls, () => resetOrbitMomentum(controls));
  let model, visible = false, frame = 0, dirty = true;
  const home = () => ({
    position: new THREE.Vector3(150, 175, 290).multiplyScalar(Math.max(1, .96 / camera.aspect)),
    target: new THREE.Vector3(0, 54, 0), up: new THREE.Vector3(0, 1, 0), zoom: 1,
  });

  function resize() {
    if (!stage.clientWidth || !stage.clientHeight) return;
    camera.aspect = stage.clientWidth / stage.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(stage.clientWidth, stage.clientHeight);
    dirty = true;
  }
  new ResizeObserver(resize).observe(stage);
  function loop(now) {
    if (!visible) return;
    const changed = reset.update(now) || controls.update();
    if (changed || dirty) renderer.render(scene, camera);
    dirty = false;
    frame = requestAnimationFrame(loop);
  }

  function resetView(animated) {
    if (animated) return reset.start(home());
    resetOrbitMomentum(controls);
    controls.target.copy(home().target);
    camera.position.copy(home().position);
    controls.update();
    dirty = true;
  }

  function detach() {
    if (model) scene.remove(model);
    // Restore originals before the caller disposes the model.
    savedMaterials.forEach((value, mesh) => { mesh.material = value; });
    savedMaterials.clear();
    model = undefined;
    dirty = true;
  }

  return {
    set(object, reframe = true) {
      detach();
      model = object;
      scene.add(object);
      model.traverse(mesh => { if (mesh.isMesh) savedMaterials.set(mesh, mesh.material); });
      if (reframe) resetView(false);
      dirty = true;
    },
    detach,
    material(style) {
      savedMaterials.forEach((value, mesh) => { mesh.material = presets[style] || value; });
      dirty = true;
    },
    show() { if (!visible) { visible = true; resize(); frame = requestAnimationFrame(loop); } },
    hide() { visible = false; reset.cancel(); cancelAnimationFrame(frame); },
    resetView: () => resetView(true),
    thumbnail() {
      const aspect = camera.aspect;
      const size = renderer.getSize(new THREE.Vector2());
      const ratio = renderer.getPixelRatio();
      const previous = camera.position.clone();
      renderer.setPixelRatio(1);
      renderer.setSize(272, 200, false);
      camera.aspect = 272 / 200;
      camera.position.copy(home().position);
      camera.lookAt(home().target);
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      const thumbnail = new Promise(resolve => renderer.domElement.toBlob(resolve, 'image/webp', .86));
      camera.aspect = aspect;
      camera.position.copy(previous);
      camera.lookAt(controls.target);
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(ratio);
      renderer.setSize(size.x, size.y, false);
      dirty = true;
      return thumbnail;
    },
  };
}
