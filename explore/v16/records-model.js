import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const outerGroove = .018;
const innerGroove = -.43;
const groovePosition = yaw => THREE.MathUtils.clamp((outerGroove - yaw) / (outerGroove - innerGroove), 0, 1);
const closedAngle = THREE.MathUtils.degToRad(72);
const viewpoints = {
  studio: [[6.9, 5.5, 8.7], [0, 1.66, -.02]],
  front: [[0, 3.15, 10.2], [0, 1.54, 0]],
  side: [[9.0, 3.1, 0], [0, 1.52, -.15]],
  back: [[.8, 3.7, -9.8], [0, 1.62, -.25]],
  top: [[0, 10.1, .08], [0, .64, 0]],
};
const initialState = {
  on: false, open: true, record: null, volume: .65, speed: 33, cue: 'parked', arm: .59,
};
const partNames = ['Chassis', 'Hinges', 'Lid', 'Platter', 'Record', 'Arm', 'Stylus', 'Power', 'Indicator', 'Volume', 'Speed'];
const modelUrl = new URL('./records-r01.glb', import.meta.url).href;

export async function createRecordsModel(host, onChange, onFailure) {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.13;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, .15, 100);
  const environment = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const reflection = pmrem.fromScene(environment, .03);
  scene.environment = reflection.texture;
  scene.environmentIntensity = .74;
  environment.dispose();
  pmrem.dispose();

  const key = new THREE.DirectionalLight('#fff0e6', 1.7);
  key.position.set(-4.6, 7, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 17 });
  key.shadow.normalBias = .028;
  key.shadow.bias = -.0003;
  scene.add(key);
  const rim = new THREE.DirectionalLight('#e2caff', 1.4);
  rim.position.set(4, 4, -3.7);
  scene.add(rim);
  const ambient = new THREE.HemisphereLight('#ece1ff', '#756581', .7);
  scene.add(ambient);
  // Analytic soft contact shadow under the chassis. Keep the real light's shadow
  // map for cast shadows between components, where its finite bounds are invisible.
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(8.7, 6.4), new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 vPosition;
      void main() {
        vPosition = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec2 vPosition;
      void main() {
        vec2 d = max(vec2(0.0), abs(vPosition) - vec2(0.41, 0.37));
        float shadow = pow(1.0 - smoothstep(0.05, 0.49, length(d)), 2.7);
        gl_FragColor = vec4(0.073, 0.043, 0.105, shadow * 0.45);
        #include <colorspace_fragment>
      }`,
  }));
  contact.rotation.x = -Math.PI / 2;
  contact.position.set(.12, -.089, -.15);
  contact.renderOrder = -1;
  scene.add(contact);

  let gltf;
  try {
    gltf = await new GLTFLoader().loadAsync(modelUrl);
  } catch (error) {
    reflection.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    throw error;
  }

  const model = gltf.scene;
  const parts = Object.fromEntries(partNames.map(name => [name, model.getObjectByName(name)]));
  if (partNames.some(name => !parts[name])) {
    reflection.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    throw new Error('Missing R–01 mechanical component');
  }
  const acrylic = new THREE.MeshPhysicalMaterial({
    color: '#baa1d3', transparent: true, opacity: .19, roughness: .13,
    metalness: .16, clearcoat: 1, clearcoatRoughness: .14, depthWrite: false,
    side: THREE.DoubleSide,
  });
  model.traverse(object => {
    if (!object.isMesh) return;
    const isAcrylic = object.material.name === 'R01 Acrylic';
    if (isAcrylic) object.material = acrylic;
    object.castShadow = !isAcrylic;
    object.receiveShadow = !isAcrylic;
  });
  const indicator = parts.Indicator.children[0].material.clone();
  indicator.emissive.set('#bc78ff');
  indicator.emissiveIntensity = 0;
  parts.Indicator.children[0].material = indicator;
  scene.add(model);

  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  host.prepend(canvas);
  const orbit = new OrbitControls(camera, canvas);
  orbit.enablePan = false;
  orbit.enableDamping = true;
  orbit.dampingFactor = .16;
  orbit.maxPolarAngle = Math.PI * .49;
  orbit.minPolarAngle = .006;
  orbit.minDistance = 4.2;
  orbit.maxDistance = 22;
  orbit.rotateSpeed = .67;

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const state = { ...initialState };
  const targets = { lid: 0, pitch: -.025, yaw: state.arm };
  let active = false;
  let frame = 0;
  let lastTime;
  let pendingCamera;
  let angle = 'studio';
  let shadowDirty = true;
  let drag;
  let recordRevision = 0;
  let contextLost = false;
  let transport;
  const basePowerHeight = parts.Power.position.y;
  const baseRecordHeight = parts.Record.position.y;
  const needle = new THREE.Group();
  parts.Arm.add(needle);
  for (const child of [...parts.Arm.children]) {
    if (child !== needle) needle.add(child);
  }
  model.updateMatrixWorld(true);
  needle.attach(parts.Stylus);
  parts.Arm.rotation.y = targets.yaw;
  needle.rotation.x = targets.pitch;
  parts.Record.visible = false;

  const coverMaterial = new THREE.MeshStandardMaterial({ color: '#b99ac9', roughness: .63, side: THREE.DoubleSide });
  const label = new THREE.Mesh(new THREE.RingGeometry(.038, .409, 64), coverMaterial);
  label.rotation.x = -Math.PI / 2;
  label.position.y = .014;
  label.visible = false;
  parts.Record.add(label);

  function requestDraw() {
    if (active && !document.hidden && !contextLost && !frame) frame = requestAnimationFrame(draw);
  }
  function resize() {
    if (!active || !host.clientWidth || !host.clientHeight) return;
    const { clientWidth: width, clientHeight: height } = host;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    requestDraw();
  }
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(host);
  orbit.addEventListener('change', requestDraw);
  function setView(name, immediate = false) {
    if (!viewpoints[name]) return;
    const [position, target] = viewpoints[name].map(coords => new THREE.Vector3(...coords));
    if (camera.aspect < 1.42) position.sub(target).multiplyScalar(Math.max(1, 1.42 / camera.aspect)).add(target);
    angle = name;
    if (immediate || reducedMotion.matches) {
      pendingCamera = undefined;
      camera.position.copy(position);
      orbit.target.copy(target);
      orbit.update();
    } else {
      const start = camera.position.clone().sub(orbit.target);
      const end = position.clone().sub(target);
      pendingCamera = {
        start: new THREE.Spherical().setFromVector3(start),
        end: new THREE.Spherical().setFromVector3(end),
        target, previousTarget: orbit.target.clone(), at: performance.now(),
      };
    }
    requestDraw();
  }

  function draw(now) {
    frame = 0;
    const elapsed = lastTime == null ? 0 : (now - lastTime) / 1000;
    const seconds = Math.min(.05, elapsed);
    lastTime = now;
    const before = pendingCamera;
    if (before) {
      const t = THREE.MathUtils.smoothstep(now - before.at, 0, 550);
      const delta = Math.atan2(Math.sin(before.end.theta - before.start.theta), Math.cos(before.end.theta - before.start.theta));
      const coords = new THREE.Spherical(
        THREE.MathUtils.lerp(before.start.radius, before.end.radius, t),
        THREE.MathUtils.lerp(before.start.phi, before.end.phi, t),
        before.start.theta + t * delta,
      );
      orbit.target.lerpVectors(before.previousTarget, before.target, t);
      camera.position.setFromSpherical(coords).add(orbit.target);
      if (t >= 1) pendingCamera = undefined;
    }
    const blend = (value, target) => reducedMotion.matches || Math.abs(value - target) < .001
      ? target : THREE.MathUtils.damp(value, target, 12, seconds);
    const previousLid = parts.Lid.rotation.x;
    const previousArm = parts.Arm.rotation.y;
    const previousPitch = needle.rotation.x;
    const followsTrack = state.cue === 'down' && transport?.id === state.record?.id && Boolean(transport);
    if (followsTrack) {
      const progress = transport.progress();
      if (progress !== null) targets.yaw = state.arm = THREE.MathUtils.lerp(outerGroove, innerGroove, progress);
    }
    parts.Lid.rotation.x = blend(previousLid, targets.lid);
    parts.Arm.rotation.y = blend(previousArm, targets.yaw);
    needle.rotation.x = blend(previousPitch, targets.pitch);
    parts.Record.position.y = blend(parts.Record.position.y, baseRecordHeight);
    // Reduced motion skips camera easing and handling animations. The motor is
    // a physical playback indicator, including when reduced motion is enabled.
    const rotating = state.on &&
      (!state.record || state.record.id === 'demo' || transport?.id === state.record.id && transport.playing);
    if (rotating) {
      parts.Platter.rotation.y = (parts.Platter.rotation.y + seconds * (state.speed * Math.PI * 2 / 60)) % (Math.PI * 2);
      parts.Record.rotation.y = parts.Platter.rotation.y;
    }
    host.dataset.motor = rotating ? 'running' : 'stopped';
    parts.Volume.rotation.y = THREE.MathUtils.degToRad(138 - state.volume * 276);
    parts.Speed.rotation.y = state.speed === 45 ? -.62 : .62;
    parts.Power.position.y = basePowerHeight - (state.on ? .014 : 0);
    parts.Power.rotation.z = state.on ? -.075 : .045;
    indicator.emissiveIntensity = state.on ? 2.2 : 0;

    orbit.update();
    const jointsMoving = parts.Lid.rotation.x !== targets.lid || parts.Arm.rotation.y !== targets.yaw ||
      needle.rotation.x !== targets.pitch || parts.Record.position.y !== baseRecordHeight;
    renderer.shadowMap.needsUpdate = shadowDirty || previousLid !== parts.Lid.rotation.x ||
      previousArm !== parts.Arm.rotation.y || previousPitch !== needle.rotation.x;
    shadowDirty = false;
    renderer.render(scene, camera);
    if (rotating || jointsMoving || pendingCamera) requestDraw();
    if (!frame) lastTime = undefined;
  }

  function changed(action) {
    requestDraw();
    onChange({ ...state, view: angle, progress: groovePosition(state.arm) }, action);
  }

  function setLid(open) {
    state.open = open;
    targets.lid = open ? 0 : closedAngle;
    if (!open && state.cue !== 'parked') park();
    else changed('lid');
  }
  function setPower(on) {
    state.on = on;
    shadowDirty = true;
    changed('power');
  }
  function setVolume(volume) {
    state.volume = THREE.MathUtils.clamp(volume, 0, 1);
    changed();
  }
  function setArm(yaw, action) {
    state.arm = THREE.MathUtils.clamp(yaw, innerGroove, .59);
    state.cue = 'raised';
    targets.pitch = -.12;
    targets.yaw = state.arm;
    changed(action);
  }
  function park(user = true) {
    state.arm = .59;
    state.cue = 'parked';
    targets.yaw = .59;
    targets.pitch = -.025;
    changed(user ? 'park' : undefined);
  }
  function cue() {
    if (!state.open) return;
    if (state.cue === 'down') return setArm(state.arm, 'arm-raise');
    if (state.cue === 'parked') return setArm(outerGroove, 'arm-move');
    if (!state.record || state.arm > .04) return;
    state.cue = 'down';
    targets.pitch = 0;
    changed('arm-drop');
  }
  function engage(progress) {
    state.on = true;
    state.cue = 'down';
    state.arm = targets.yaw = THREE.MathUtils.lerp(outerGroove, innerGroove, progress);
    targets.pitch = 0;
    shadowDirty = true;
    changed();
  }

  function setRecord(record) {
    if (record?.id === state.record?.id) {
      if (record?.image === state.record?.image && record?.version === state.record?.version) return;
    } else {
      park(false);
    }
    state.record = record;
    shadowDirty = true;
    const revision = ++recordRevision;
    coverMaterial.map?.dispose();
    coverMaterial.map = null;
    coverMaterial.color.set('#ba9bc9');
    coverMaterial.needsUpdate = true;
    label.visible = Boolean(record && record.id !== 'demo');
    parts.Record.visible = Boolean(record);
    if (record) {
      parts.Record.position.y = baseRecordHeight + (reducedMotion.matches ? 0 : .46);
      if (record.image) {
        new THREE.TextureLoader().load(record.image, texture => {
          if (revision !== recordRevision) return texture.dispose();
          texture.colorSpace = THREE.SRGBColorSpace;
          if (texture.image.width > texture.image.height) {
            texture.repeat.x = texture.image.height / texture.image.width;
            texture.offset.x = (1 - texture.repeat.x) / 2;
          } else {
            texture.repeat.y = texture.image.width / texture.image.height;
            texture.offset.y = (1 - texture.repeat.y) / 2;
          }
          coverMaterial.color.set('white');
          coverMaterial.map = texture;
          coverMaterial.needsUpdate = true;
          requestDraw();
        }, undefined, requestDraw);
      }
    }
    changed();
  }

  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -.89);
  const hit = new THREE.Vector3();
  const directParts = new Set(['Lid', 'Arm', 'Volume', 'Speed', 'Power', 'Platter', 'Record']);
  function rayAt(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1);
    ray.setFromCamera(pointer, camera);
  }
  function pick(event) {
    rayAt(event);
    for (const intersection of ray.intersectObject(model, true)) {
      let parent = intersection.object;
      while (parent && parent !== model) {
        if (!parent.visible) break;
        if (parent.parent === model || directParts.has(parent.name)) {
          // An opaque chassis hit blocks parts that are on the other side of the deck.
          return directParts.has(parent.name) ? parent.name : undefined;
        }
        parent = parent.parent;
      }
    }
  }
  function planeAngle(event) {
    rayAt(event);
    if (!ray.ray.intersectPlane(plane, hit)) return null;
    return Math.atan2(hit.x - parts.Arm.position.x, hit.z - parts.Arm.position.z);
  }
  canvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    const target = pick(event);
    if (!target || !state.open && target !== 'Lid') return;
    // Dragging the lid or record still orbits. A stationary click operates the part.
    const handle = target === 'Arm' || target === 'Volume';
    drag = { target, handle, id: event.pointerId, x: event.clientX, y: event.clientY,
      moved: false, arm: state.arm, volume: state.volume, angle: planeAngle(event),
      resume: state.on && state.cue === 'down' && Boolean(transport?.playing) };
    if (handle) {
      orbit.enabled = false;
      canvas.setPointerCapture(event.pointerId);
      event.stopImmediatePropagation();
    }
  }, true);
  canvas.addEventListener('pointermove', event => {
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    const firstMove = !drag.moved && Math.hypot(dx, dy) >= 6;
    if (firstMove) drag.moved = true;
    if (!drag.handle || !drag.moved) return;
    if (drag.target === 'Volume') setVolume(drag.volume + (dx - dy) / 145);
    else {
      const nextAngle = planeAngle(event);
      if (nextAngle !== null && drag.angle !== null) {
        const delta = nextAngle - drag.angle;
        setArm(drag.arm + Math.atan2(Math.sin(delta), Math.cos(delta)), firstMove ? 'arm-raise' : undefined);
      }
    }
  });
  function endDrag(event, operate) {
    if (!drag || drag.id !== event.pointerId) return;
    const { moved, target, resume } = drag;
    drag = undefined;
    orbit.enabled = true;
    if (moved && target === 'Arm' && state.cue === 'raised') {
      if (operate && resume && state.arm <= .04) cue();
      else if (operate) changed('arm-seek');
      return;
    }
    if (!operate || moved) return;
    if (target === 'Lid') setLid(!state.open);
    else if (target === 'Power') setPower(!state.on);
    else if (target === 'Arm') cue();
    else if (target === 'Speed') {
      state.speed = state.speed === 33 ? 45 : 33;
      changed();
    } else if (target === 'Platter' && !state.record) {
      host.dispatchEvent(new Event('r01-mount-request'));
    }
  }
  canvas.addEventListener('pointerup', event => endDrag(event, true));
  canvas.addEventListener('pointercancel', event => endDrag(event, false));
  canvas.addEventListener('lostpointercapture', event => endDrag(event, false));
  orbit.addEventListener('start', () => {
    pendingCamera = undefined;
    if (angle !== '') {
      angle = '';
      changed();
    }
  });
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    contextLost = true;
    onFailure(true);
  });
  canvas.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    shadowDirty = true;
    onFailure(false);
    requestDraw();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      cancelAnimationFrame(frame);
      frame = 0;
      lastTime = undefined;
    } else requestDraw();
  });
  reducedMotion.addEventListener('change', requestDraw);

  return {
    setActive(value) {
      active = value;
      if (active) resize();
      else {
        cancelAnimationFrame(frame);
        frame = 0;
        lastTime = undefined;
        drag = undefined;
        orbit.enabled = true;
      }
    },
    view(name, immediate) { setView(name, immediate); changed(); },
    setLid, setPower, setVolume, setRecord, cue, park, engage,
    setTransport(next) { transport = next; requestDraw(); },
  };
}
