import { Vector3 } from 'three';

const MAX_PARTICLES = 36;
const LIGHT_RADIUS = 180;
const MAX_HIGHLIGHTS = 6;
const SAMPLE_INTERVAL = 50;

export function elementLight(container, objects, canExplore, canHighlight) {
  const canvas = document.createElement('canvas');
  canvas.className = 'element-stardust';
  canvas.setAttribute('aria-hidden', 'true');
  container.append(canvas);
  const context = canvas.getContext('2d');
  const motion = matchMedia('(pointer: fine) and (prefers-reduced-motion: no-preference)');
  const halo = document.createElement('canvas');
  halo.width = halo.height = 64;
  const glow = halo.getContext('2d');
  const gradient = glow.createRadialGradient(32, 32, 5, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255, 190, 240, .24)');
  gradient.addColorStop(.65, 'rgba(225, 154, 250, .15)');
  gradient.addColorStop(1, 'rgba(225, 154, 250, 0)');
  glow.fillStyle = gradient;
  glow.fillRect(0, 0, 64, 64);
  let highlights = [];
  let sampledAt = -Infinity;
  let painted = false;
  const position = new Vector3();
  const particles = [];
  let pointer, press;
  let width = 0, height = 0, ratio = 1;

  function reset() {
    pointer = press = undefined;
    particles.length = 0;
    if (context) context.clearRect(0, 0, width, height);
    highlights = [];
    sampledAt = -Infinity;
    painted = false;
  }

  function eligible(event) {
    return motion.matches && !document.hidden && event.pointerType === 'mouse' && canExplore();
  }

  function spawn(x, y, spread, count, released, burst = false) {
    if (!context) return;
    const now = performance.now();
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * 2 * Math.PI;
      const speed = spread * (.3 + Math.random() * .7);
      particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        now, life: 230 + Math.random() * (burst ? 280 : 190),
        size: (released ? 1.05 : .7) + Math.random() * .85, released });
    }
    if (particles.length > MAX_PARTICLES) particles.splice(0, particles.length - MAX_PARTICLES);
  }

  container.addEventListener('pointermove', event => {
    if (!eligible(event)) return;
    const { clientX: x, clientY: y } = event;
    const now = performance.now();
    const tile = event.target.closest('.element');
    const released = tile && canHighlight(Number(tile.dataset.index));
    const last = pointer?.emit ?? { x, y, now };
    pointer = { x, y, tile, emit: last };
    const distance = Math.hypot(x - last.x, y - last.y);
    if (distance < 7 || now - last.now < 25 || event.buttons) return;
    const speed = distance / Math.max(25, now - last.now);
    spawn(x, y, Math.min(76, 15 + speed * 30), released ? 3 : 1, released);
    pointer.emit = { x, y, now };
  }, { passive: true });

  container.addEventListener('pointerdown', event => {
    if (event.button === 0 && eligible(event)) press = { x: event.clientX, y: event.clientY, now: performance.now() };
  }, true);
  container.addEventListener('pointerup', event => {
    if (press && event.button === 0 && eligible(event) && performance.now() - press.now < 340 &&
      Math.hypot(event.clientX - press.x, event.clientY - press.y) < 8) {
      const tile = event.target.closest('.element');
      const released = tile && canHighlight(Number(tile.dataset.index));
      spawn(event.clientX, event.clientY, 125, released ? 12 : 7, released, true);
    }
    press = undefined;
  }, true);
  function leave() { pointer = press = undefined; }
  container.addEventListener('pointerleave', leave);
  container.addEventListener('pointercancel', leave);
  window.addEventListener('blur', reset);
  document.addEventListener('visibilitychange', reset);
  motion.addEventListener('change', reset);

  function sample(now, camera) {
    if (!pointer) {
      highlights = [];
      sampledAt = -Infinity;
      return;
    }
    if (now - sampledAt < SAMPLE_INTERVAL) return;
    sampledAt = now;
    const radiusSquared = LIGHT_RADIUS ** 2;
    const nearby = [];
    for (let i = 0; i < objects.length; i++) {
      const object = objects[i];
      position.copy(object.position).project(camera);
      if (position.z < -1 || position.z > 1) continue;
      const x = (position.x + 1) * innerWidth / 2;
      const y = (1 - position.y) * innerHeight / 2;
      const distanceSquared = (x - pointer.x) ** 2 + (y - pointer.y) ** 2;
      if (distanceSquared >= radiusSquared) continue;
      nearby.push({i, x, y, distanceSquared, direct:pointer.tile === object.element});
    }
    nearby.sort((a, b) => Number(b.direct) - Number(a.direct) || a.distanceSquared - b.distanceSquared);
    highlights = nearby.slice(0, MAX_HIGHLIGHTS).map(item => {
      const strength = (1 - Math.sqrt(item.distanceSquared) / LIGHT_RADIUS) ** 2;
      const available = canHighlight(item.i);
      return {...item, alpha:available ? Math.max(item.direct ? .85 : 0, strength) : strength * .35};
    });
  }

  return function update(now, camera) {
    if (!context || !motion.matches || document.hidden) return;
    if (!canExplore()) pointer = undefined;
    sample(now, camera);
    if (!highlights.length && !particles.length && !painted) return;
    const nextRatio = Math.min(devicePixelRatio || 1, 1.5);
    if (width !== innerWidth || height !== innerHeight || ratio !== nextRatio) {
      width = innerWidth;
      height = innerHeight;
      ratio = nextRatio;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    }
    context.clearRect(0, 0, width, height);
    for (const {x, y, alpha} of highlights) {
      context.globalAlpha = alpha;
      context.drawImage(halo, x - 37, y - 37, 74, 74);
    }
    painted = Boolean(highlights.length || particles.length);
    for (let i = particles.length - 1; i >= 0; i--) {
      const particle = particles[i];
      const age = now - particle.now;
      if (age >= particle.life) {
        particles.splice(i, 1);
        continue;
      }
      const t = Math.max(0, age) / 1000;
      context.globalAlpha = (1 - Math.max(0, age) / particle.life) ** 2 * (particle.released ? .88 : .61);
      context.fillStyle = particle.released ? '#ffd5ee' : '#d8bcff';
      context.beginPath();
      context.arc(particle.x + particle.vx * t, particle.y + particle.vy * t - t * 6, particle.size, 0, 2 * Math.PI);
      context.fill();
    }
  };
}
