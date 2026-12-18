import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { DEFAULT_COLORS } from './ams.js';
import { BED_TOP, LAYERS, createPrinter } from './printer.js';

const SEGMENTS = 80;
const HEIGHT = 1.85;
const SPEED = 124;
const TOTAL = LAYERS * SEGMENTS;
const VERTICES_PER_SEGMENT = 18;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

function loopPoint(layer, point, dual, inset = 0) {
  const angle = point / SEGMENTS * Math.PI * 2;
  const t = layer / (LAYERS - 1);
  const r = dual
    ? 38 + t * 2.5 + Math.cos(angle * 12) * 1.7 - inset
    : 31 + Math.sin(t * Math.PI) * 16 + t * 4 + Math.cos(angle * 8 - t * 4.1) * 3 - inset;
  return [Math.cos(angle) * r, Math.sin(angle) * r];
}

function createVessel(materials, job) {
  const dual = job.mode === "dual";
  const positions = [];
  const surface = (a, b, c, d) => positions.push(...a, ...b, ...d, ...b, ...c, ...d);
  for (let layer = 0; layer < LAYERS; layer++) {
    const top = BED_TOP + (layer + 1) * HEIGHT;
    const bottom = top - HEIGHT;
    for (let edge = 0; edge < SEGMENTS; edge++) {
      const [ax, az] = loopPoint(layer, edge, dual);
      const [bx, bz] = loopPoint(layer, edge + 1, dual);
      const [ix, iz] = loopPoint(layer, edge, dual, 2.7);
      const [jx, jz] = loopPoint(layer, edge + 1, dual, 2.7);
      surface([bx, bottom, bz], [ax, bottom, az], [ax, top, az], [bx, top, bz]);
      surface([ix, bottom, iz], [jx, bottom, jz], [jx, top, jz], [ix, top, iz]);
      surface([bx, top, bz], [ax, top, az], [ix, top, iz], [jx, top, jz]);
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  shape.computeVertexNormals();
  shape.setDrawRange(0, 0);
  const band = dual ? LAYERS / 3 : LAYERS;
  for (let layer = 0; layer < LAYERS; layer += band) {
    const vertices = SEGMENTS * VERTICES_PER_SEGMENT;
    shape.addGroup(layer * vertices, band * vertices, layer === band ? job.second : job.first);
  }
  const mesh = new THREE.Mesh(shape, materials);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(dual ? 37 : 31, dual ? 37 : 31, HEIGHT, 48), materials[job.first]);
  foot.position.y = BED_TOP + HEIGHT / 2;
  foot.visible = false;
  return { mesh, foot };
}

export function createSimulator(stage, report, selectSlot) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(1.55, devicePixelRatio));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.26;
  renderer.domElement.setAttribute('aria-label', '虚拟 A1 三维视图');
  stage.append(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 10, 5500);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = 530;
  controls.maxDistance = 2450;
  controls.maxPolarAngle = Math.PI * .49;
  scene.add(new THREE.HemisphereLight('#f2e9ff', '#48405a', 2.25));
  const key = new THREE.DirectionalLight('#fff4ff', 3.05);
  key.position.set(300, 750, 510);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -340, right: 340, top: 390, bottom: -330, near: 40, far: 1500 });
  key.shadow.normalBias = 1.4;
  key.target.position.set(0, 140, 0);
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight('#baafff', 1.7);
  rim.position.set(-480, 360, -420);
  scene.add(rim);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600), new THREE.ShadowMaterial({ opacity: .25 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const printer = createPrinter();
  scene.add(printer.root);
  const printMaterials = DEFAULT_COLORS.map(color => new THREE.MeshStandardMaterial({ color, roughness: .46 }));
  let job = { mode: 'single', first: 0, second: 1 };
  let { mesh, foot } = createVessel(printMaterials, job);
  printer.bed.add(mesh, foot);
  const halo = new THREE.Mesh(new THREE.RingGeometry(55, 57, 72), new THREE.MeshBasicMaterial({
    color: '#deb2ff', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false,
  }));
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = BED_TOP + .8;
  halo.visible = false;
  printer.bed.add(halo);

  let state = 'idle';
  let step = 0;
  let finishedAt = 0;
  let running = false;
  let frame = 0;
  let last = 0;
  let reportKey = '';
  let dirty = true;
  let currentSlot = null;
  let change;
  let resumeState = 'printing';
  let boundaryIndex = 0;
  const changeAt = [TOTAL / 3, TOTAL * 2 / 3];
  const switchSeconds = 1.9;
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let down;
  renderer.domElement.addEventListener('pointerdown', event => {
    if (event.isPrimary && event.button === 0) down = { x: event.clientX, y: event.clientY };
  });
  renderer.domElement.addEventListener('pointercancel', () => { down = null; });
  renderer.domElement.addEventListener('pointerup', event => {
    const start = down;
    down = null;
    if (!start || Math.hypot(start.x - event.clientX, start.y - event.clientY) > 6) return;
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2);
    ray.setFromCamera(pointer, camera);
    const slot = printer.ams.slotFor(ray);
    if (slot !== null) selectSlot(slot);
  });

  function resetView() {
    const fit = Math.max(1, 1.46 / Math.max(camera.aspect, .6));
    controls.enableDamping = false;
    controls.update();
    controls.target.set(166, 220, -25);
    camera.position.set(166 + 460 * fit, 470 + (fit - 1) * 270, 1120 * fit);
    controls.update();
    controls.enableDamping = true;
    dirty = true;
  }
  function resize() {
    if (!running || !stage.clientWidth || !stage.clientHeight) return;
    camera.aspect = stage.clientWidth / stage.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(stage.clientWidth, stage.clientHeight, false);
    dirty = true;
  }
  const observer = new ResizeObserver(resize);
  observer.observe(stage);
  resetView();

  function sample() {
    const pos = Math.min(TOTAL - .001, step);
    const layer = Math.floor(pos / SEGMENTS);
    const point = pos % SEGMENTS;
    const [x, z] = loopPoint(layer, point, job.mode === "dual");
    mesh.geometry.setDrawRange(0, Math.min(TOTAL, Math.floor(step)) * VERTICES_PER_SEGMENT);
    foot.visible = step >= SEGMENTS;
    // Three.js Z is physical bed Y. Opposite travel brings the material point under the nozzle.
    printer.axes(x, (layer + 1) * HEIGHT, -z);

  }

  function publish() {
    const done = Math.min(1, step / TOTAL);
    const layer = state === 'idle' ? 0 : Math.min(LAYERS, Math.floor(step / SEGMENTS) + 1);
    const phase = change?.phase ?? '';
    const swapping = change ? { from: change.from, to: change.to, phase } : null;
    const key = `${state}:${Math.floor(done * 100)}:${layer}:${currentSlot}:${phase}`;
    if (key !== reportKey) {
      reportKey = key;
      report({ state, done, layer, slot: currentSlot, swapping });
    }
  }

  function tick(now) {
    if (!running) return;
    const dt = last ? Math.min((now - last) / 1000, .18) : 0;
    last = now;
    const animated = state === 'printing' || state === 'switching' ||
      state === 'complete' && now - finishedAt < 1500;
    if (state === 'printing') {
      const next = Math.min(TOTAL, step + dt * SPEED);
      const limit = job.mode === 'dual' ? changeAt[boundaryIndex] : undefined;
      if (limit !== undefined && next >= limit) {
        step = limit;
        const layer = Math.floor(step / SEGMENTS);
        const [x, z] = loopPoint(layer - 1, SEGMENTS, true);
        change = { from: currentSlot, to: boundaryIndex === 0 ? job.second : job.first,
          elapsed: 0, phase: '退料', layer, x, z };
        boundaryIndex++;
        mesh.geometry.setDrawRange(0, step * VERTICES_PER_SEGMENT);
        state = 'switching';
      } else {
        step = next;
        printer.ams.spools[currentSlot].rotation.z -= dt * .66;
        sample();
        if (step === TOTAL) {
          state = 'complete';
          finishedAt = now;
          printer.ams.signal(null);
        }
      }
    }
    if (state === 'switching') {
      change.elapsed += dt;
      const t = Math.min(change.elapsed / switchSeconds, 1);
      const { from, to, layer, x, z } = change;
      const progress = THREE.MathUtils.smoothstep(t, 0, .24);
      const back = THREE.MathUtils.smoothstep(t, .76, 1);
      const phase = t < .37 ? '退料' : t < .72 ? '进料' : '归位';
      change.phase = phase;
      const [nextX, nextZ] = loopPoint(layer, 0, true);
      const withdrawal = THREE.MathUtils.lerp(x, -151, progress);
      const bed = THREE.MathUtils.lerp(-z, 12, progress);
      const lift = 11 * Math.sin(Math.PI * t);
      printer.axes(THREE.MathUtils.lerp(withdrawal, nextX, back), layer * HEIGHT + lift + HEIGHT * back,
        THREE.MathUtils.lerp(bed, -nextZ, back));
      const feeding = phase !== '退料';
      const slot = feeding ? to : from;
      printer.ams.spools[slot].rotation.z += dt * (feeding ? -2 : 1.8);
      if (currentSlot !== slot) { currentSlot = slot; printer.ams.signal(slot); }
      if (t === 1) { state = 'printing'; change = null; }
    }
    if (state === 'complete') {
      const t = reduceMotion.matches ? 1 : Math.min((now - finishedAt) / 650, 1);
      const smooth = t * t * (3 - 2 * t);
      const [x, z] = loopPoint(LAYERS - 1, SEGMENTS, job.mode === "dual");
      printer.axes(THREE.MathUtils.lerp(x, -95, smooth), LAYERS * HEIGHT + 48 * smooth,
        THREE.MathUtils.lerp(-z, 67, smooth));
      const pulse = reduceMotion.matches ? 1 : Math.min(1, (now - finishedAt) / 1350);
      if (halo.visible && pulse === 1) dirty = true;
      halo.visible = pulse < 1;
      halo.scale.setScalar(.83 + pulse * .8);
      halo.material.opacity = Math.sin(pulse * Math.PI) * .72;
    }
    const adjusted = controls.update();
    if (dirty || adjusted || animated) renderer.render(scene, camera);
    dirty = false;
    publish();
    frame = requestAnimationFrame(tick);
  }

  function clear() {
    state = 'idle';
    dirty = true;
    step = 0;
    mesh.geometry.setDrawRange(0, 0);
    foot.visible = halo.visible = false;
    currentSlot = null;
    change = null;
    boundaryIndex = 0;
    printer.ams.signal(null);
    printer.ams.spools.forEach(spool => { spool.rotation.z = 0; });
    printer.axes(-54, 86, 0);
    publish();
  }
  return {
    show() {
      if (running) return;
      running = true;
      last = 0;
      resize();
      frame = requestAnimationFrame(tick);
    },
    hide() {
      running = false;
      cancelAnimationFrame(frame);
      if (state === 'printing' || state === 'switching') { resumeState = state; state = 'paused'; publish(); }
    },
    color(slot, value) {
      printer.ams.colors[slot].color.set(value);
      printer.ams.tubes[slot].tube.material.emissive.set(value);
      printer.ams.signal(currentSlot === null || state === 'complete' ? null : currentSlot);
      dirty = true;
    },
    resetView,
    start(settings) {
      if (!['idle', 'complete'].includes(state)) return;
      clear();
      job = settings;
      printer.ams.colors.forEach((material, i) => printMaterials[i].color.copy(material.color));
      printer.bed.remove(mesh, foot);
      mesh.geometry.dispose();
      foot.geometry.dispose();
      ({ mesh, foot } = createVessel(printMaterials, job));
      printer.bed.add(mesh, foot);
      currentSlot = job.first;
      printer.ams.signal(currentSlot);
      state = 'printing';
      sample();
      publish();
    },
    pause() {
      if (state === 'printing' || state === 'switching') { resumeState = state; state = 'paused'; }
      else if (state === 'paused') state = resumeState;
      publish();
    },
    cancel: clear,
  };
}
