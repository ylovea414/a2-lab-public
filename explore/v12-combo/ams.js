import * as THREE from 'three';

export const DEFAULT_COLORS = ['#c591ed', '#ec96b3', '#e7e4eb', '#82bbd7'];

export function createAMS(root, { place, block, rod, texture, material }) {
  const mount = new THREE.Group();
  mount.position.set(400, 0, -55);
  root.add(mount);
  const shell = material('#d8dde3', .43);
  const trim = material('#303743', .56);
  const hub = material('#e4bc5b', .43);
  const spools = [];
  const colors = [];
  const tubes = [];

  // Separate tabletop stand and a diagonal four-position cradle.
  block(mount, trim, [236, 10, 148], [0, 7, 0], 7);
  block(mount, shell, [235, 16, 146], [0, 17, 0], 9);
  const pedestal = block(mount, shell, [64, 163, 46], [0, 100, -12], 11);
  pedestal.rotation.z = -.12;
  block(mount, trim, [85, 124, 55], [1, 170, 0], 12);
  const body = block(mount, shell, [120, 142, 66], [0, 173, 7], 15);
  body.rotation.z = -.15;
  const nameplate = texture((ctx, c) => {
    ctx.fillStyle = '#d8dde3'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.font = 'bold 54px sans-serif'; ctx.fillStyle = '#242831'; ctx.fillText('AMS lite', 24, 80);
  });
  place(mount, new THREE.PlaneGeometry(65, 16), new THREE.MeshStandardMaterial({ map: nameplate }), 0, 175, 41.2);

  const positions = [[-76, 246, 24], [76, 260, -13], [-76, 100, -17], [76, 114, 26]];
  positions.forEach(([x, y, z], slot) => {
    const support = block(mount, shell, [90, 30, 31], [x / 2, y, z - 33], 7);
    support.rotation.z = (y > 170 ? 1 : -1) * Math.sign(x) * .32;
    rod(mount, trim, 13, 51, x, y, z - 18, 'z');
    const spool = new THREE.Group();
    spool.position.set(x, y, z);
    spool.userData.slot = slot;
    mount.add(spool);
    spools.push(spool);
    const color = material(DEFAULT_COLORS[slot], .49);
    colors.push(color);
    rod(spool, color, 49, 39, 0, 0, 0, 'z');
    for (const side of [-1, 1]) {
      place(spool, new THREE.RingGeometry(20, 61, 46), new THREE.MeshStandardMaterial({
        color: '#353b47', side: THREE.DoubleSide, roughness: .65,
      }), 0, 0, side * 21);
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * 2 * Math.PI;
        rod(spool, color, 3.7, 1.7, Math.cos(a) * 49, Math.sin(a) * 49, side * 22, 'z');
      }
    }
    rod(spool, hub, 17, 11, 0, 0, 26, 'z');
    rod(spool, trim, 7, 13, 0, 0, 29, 'z');
    const mark = texture((ctx, c) => {
      ctx.fillStyle = '#332c25'; ctx.fillRect(0, 0, c.width, c.height);
      ctx.fillStyle = '#fff1bd'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 76px sans-serif'; ctx.fillText(String(slot + 1), c.width / 2, c.height / 2);
    }, 96, 96);
    // Keep the slot number legible as the reel turns.
    const label = place(mount, new THREE.CircleGeometry(10.5, 32), new THREE.MeshBasicMaterial({ map: mark }), x, y, z + 37);
    label.userData.slot = slot;
    const port = [-34 + slot * 22, 229, 37];
    rod(mount, trim, 5, 13, ...port, 'z');
    const tube = place(root, new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({
      color: '#c7c7da', roughness: .4, transparent: true, opacity: .78, emissive: DEFAULT_COLORS[slot], emissiveIntensity: .035,
    }), 0, 0, 0);
    tube.castShadow = false;
    tubes.push({ tube, port: new THREE.Vector3(port[0] + 400, port[1], port[2] - 49), slot });
  });

  let lastX = Infinity, lastY = Infinity;
  function guide(x, y) {
    if (Math.abs(x - lastX) + Math.abs(y - lastY) < 2.4) return;
    lastX = x; lastY = y;
    for (const { tube, port, slot } of tubes) {
      const end = new THREE.Vector3(x + slot * 6 - 9, y, -24);
      const curve = new THREE.CubicBezierCurve3(port,
        new THREE.Vector3(405 + slot * 12, 488 + slot * 15, -28 + slot * 8),
        new THREE.Vector3(x + 58 + slot * 12, Math.max(y + 135, 390) + slot * 10, 8 + slot * 11),
        end);
      tube.geometry.dispose();
      tube.geometry = new THREE.TubeGeometry(curve, 24, 2.1, 6, false);
    }
  }
  function signal(selected) {
    tubes.forEach(({ tube, slot }) => {
      tube.material.emissiveIntensity = slot === selected ? .48 : .035;
    });
    colors.forEach((color, slot) => {
      color.emissive.copy(color.color);
      color.emissiveIntensity = slot === selected ? .17 : 0;
    });
  }
  function slotFor(ray) {
    for (const hit of ray.intersectObject(mount, true)) {
      for (let part = hit.object; part && part !== mount; part = part.parent) {
        if (Number.isInteger(part.userData.slot)) return part.userData.slot;
      }
      return null;
    }
    return null;
  }
  return { guide, signal, slotFor, spools, colors, tubes };
}
