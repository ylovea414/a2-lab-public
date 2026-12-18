import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export function createDeviceStage(host, model, {views, onPart, step, exposure = 1.13, floor = .02}) {
  const renderer = new THREE.WebGLRenderer({alpha:true, antialias:true, powerPreference:'low-power'});
  const coarse = matchMedia('(pointer: coarse)').matches;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, coarse ? 1.25 : 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = exposure;
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  host.prepend(canvas);

  const scene = new THREE.Scene();
  scene.add(model);
  const environment = new RoomEnvironment();
  const generator = new THREE.PMREMGenerator(renderer);
  const reflection = generator.fromScene(environment, .08);
  scene.environment = reflection.texture;
  scene.environmentIntensity = .68;
  generator.dispose();
  environment.dispose();
  const key = new THREE.DirectionalLight('#fff3e9', 2.05);
  key.position.set(-4, 6, 4);
  const rim = new THREE.DirectionalLight('#ead1ff', 1.45);
  rim.position.set(3, 4.2, -4);
  scene.add(key, rim, new THREE.HemisphereLight('#f2e8ff', '#605370', .63));

  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 7.3), new THREE.ShaderMaterial({
    transparent:true, depthWrite:false,
    vertexShader:`varying vec2 uvShadow;
      void main() { uvShadow = 2.0 * uv - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader:`varying vec2 uvShadow;
      void main() { vec2 p = max(abs(uvShadow) - vec2(.28, .19), 0.0);
        float shade = pow(1.0 - smoothstep(.05, .48, length(p)), 2.2);
        gl_FragColor = vec4(.073, .045, .10, .44 * shade);
        #include <colorspace_fragment>
      }`,
  }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = floor;
  scene.add(shadow);

  const camera = new THREE.PerspectiveCamera(34, 1, .1, 100);
  const orbit = new OrbitControls(camera, canvas);
  orbit.enablePan = false;
  orbit.enableDamping = !motion.matches;
  orbit.dampingFactor = .16;
  orbit.rotateSpeed = .72;
  orbit.minDistance = 4.1;
  orbit.maxDistance = 24;
  orbit.maxPolarAngle = Math.PI * .49;
  let request = 0;
  let last;
  let active = false;
  let lost = false;
  let selected;
  let transition;
  let press;
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  function invalidate() {
    if (active && !lost && !document.hidden && !request) request = requestAnimationFrame(draw);
  }
  function draw(now) {
    request = 0;
    const delta = last === undefined ? 0 : Math.min(.06, (now - last) / 1000);
    last = now;
    if (transition) {
      const t = THREE.MathUtils.smoothstep(now - transition.start, 0, 420);
      const { from, to, toTarget, fromTarget } = transition;
      const direction = Math.atan2(Math.sin(to.theta - from.theta), Math.cos(to.theta - from.theta));
      const point = new THREE.Spherical(
        THREE.MathUtils.lerp(from.radius, to.radius, t),
        THREE.MathUtils.lerp(from.phi, to.phi, t), from.theta + direction * t);
      orbit.target.lerpVectors(fromTarget, toTarget, t);
      camera.position.setFromSpherical(point).add(orbit.target);
      if (t >= 1) transition = undefined;
    }
    const moving = step?.(delta, motion.matches);
    orbit.update();
    renderer.render(scene, camera);
    if (moving || transition) invalidate();
    if (!request) last = undefined;
  }
  function view(name, immediate = false) {
    if (!views[name]) return;
    selected = name;
    const [position, target] = views[name].map(v => new THREE.Vector3(...v));
    if (camera.aspect < 1.25) position.sub(target).multiplyScalar(1.25 / camera.aspect).add(target);
    if (immediate || motion.matches) {
      transition = undefined;
      camera.position.copy(position);
      orbit.target.copy(target);
      orbit.update();
    } else {
      transition = {
        from:new THREE.Spherical().setFromVector3(camera.position.clone().sub(orbit.target)),
        to:new THREE.Spherical().setFromVector3(position.sub(target)),
        fromTarget:orbit.target.clone(), toTarget:target, start:performance.now(),
      };
    }
    invalidate();
  }
  function pick(clientX, clientY) {
    const bounds = canvas.getBoundingClientRect();
    pointer.set(2 * (clientX - bounds.left) / bounds.width - 1, 1 - 2 * (clientY - bounds.top) / bounds.height);
    ray.setFromCamera(pointer, camera);
    return ray.intersectObject(model, true).find(hit => {
      for (let o = hit.object; o; o = o.parent) if (!o.visible) return false;
      return true;
    });
  }
  function resize() {
    const width = host.clientWidth, height = host.clientHeight;
    if (!active || !width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    if (selected) view(selected, true);
    invalidate();
  }
  function setActive(value) {
    active = value;
    if (value) resize();
    else {
      cancelAnimationFrame(request);
      request = 0;
      last = undefined;
      press = undefined;
    }
  }
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  orbit.addEventListener('change', invalidate);
  orbit.addEventListener('start', () => { transition = undefined; selected = undefined; });
  canvas.addEventListener('pointerdown', event => {
    if (event.isPrimary && event.button === 0) press = { id:event.pointerId, x:event.clientX, y:event.clientY };
  }, true);
  canvas.addEventListener('pointerup', event => {
    if (!press || event.pointerId !== press.id) return;
    if (Math.hypot(event.clientX - press.x, event.clientY - press.y) <= 6) {
      const hit = pick(event.clientX, event.clientY);
      if (hit) onPart?.(hit, event);
    }
    press = undefined;
  });
  canvas.addEventListener('pointercancel', () => { press = undefined; });
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    lost = true;
    host.dataset.renderer = 'lost';
  });
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false;
    delete host.dataset.renderer;
    invalidate();
  });
  document.addEventListener('visibilitychange', invalidate);
  motion.addEventListener('change', () => { orbit.enableDamping = !motion.matches; invalidate(); });

  return { setActive, view, invalidate, pick, canvas, orbit };
}
