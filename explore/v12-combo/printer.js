import * as THREE from 'three';
import { createAMS } from './ams.js';

const material = (color, roughness = .48, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

function roundedBlock(w, h, depth, radius) {
  const x = w / 2 - radius, y = h / 2 - radius;
  const profile = new THREE.Shape();
  profile.moveTo(-x, -y); profile.lineTo(x, -y); profile.lineTo(x, y);
  profile.lineTo(-x, y); profile.closePath();
  const mesh = new THREE.ExtrudeGeometry(profile, {
    depth: depth - 2 * radius, bevelEnabled: true, bevelSize: radius, bevelThickness: radius,
    bevelSegments: 3, steps: 1, curveSegments: 3,
  });
  mesh.translate(0, 0, -depth / 2 + radius);
  return mesh;
}

function place(parent, geometry, mat, x, y, z) {
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

const block = (p, m, [w, h, d], [x, y, z], r = 2) =>
  place(p, roundedBlock(w, h, d, Math.min(w / 3, h / 3, d / 3, r)), m, x, y, z);
const rod = (p, m, r, length, x, y, z, direction = 'y', end = r) => {
  const mesh = place(p, new THREE.CylinderGeometry(r, end, length, 24), m, x, y, z);
  if (direction === 'x') mesh.rotation.z = Math.PI / 2;
  if (direction === 'z') mesh.rotation.x = Math.PI / 2;
  return mesh;
};

function texture(draw, width = 512, height = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  draw(canvas.getContext('2d'), canvas);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export const BED_TOP = 53;
export const LAYERS = 36;

export function createPrinter() {
  const root = new THREE.Group();
  const white = material('#e8edf0', .38);
  const silver = material('#9aa4b0', .4, .35);
  const dark = material('#2b303a');
  const black = material('#151820');
  const steel = material('#bfcad5', .27, .75);
  const lime = material('#8bcc9b', .45);

  // Millimetre-scale reference: 385 × 410 × 430 body, 256 × 256 build surface.
  block(root, dark, [340, 13, 398], [0, 11, -10], 8);
  block(root, white, [346, 29, 400], [0, 25, -10], 11);
  block(root, dark, [119, 8, 344], [0, 43, -3], 4);
  for (const x of [-148, 148]) for (const z of [-166, 151]) {
    block(root, black, [33, 9, 30], [x, 5, z], 4);
  }
  for (const x of [-33, 33]) rod(root, steel, 5, 321, x, 45, 0, 'z');
  for (let i = 0; i < 14; i++) block(root, silver, [3, 6, 31], [-144 + i * 8, 29, -211], .7);
  block(root, black, [31, 13, 6], [142, 29, -212], 2);
  block(root, dark, [18, 8, 16], [140, 28, 192], 1);

  for (const x of [-172, 172]) {
    block(root, white, [40, 31, 84], [x, 43, -111], 7);
    block(root, silver, [27, 340, 35], [x, 224, -119], 4);
    block(root, dark, [9, 310, 6], [x - Math.sign(x) * 5, 222, -99], 1);
    rod(root, steel, 3.4, 304, x - Math.sign(x) * 13, 222, -88);
    block(root, dark, [31, 23, 36], [x, 397, -119], 4);
    block(root, white, [37, 12, 42], [x, 413, -119], 4);
    for (const y of [57, 394]) rod(root, steel, 2.7, 3, x, y, -98, 'z');
  }
  block(root, silver, [365, 24, 28], [0, 406, -119], 4);
  block(root, white, [378, 14, 37], [0, 422, -119], 5);
  block(root, dark, [35, 3, 19], [152, 430, -119], 1);

  const bed = new THREE.Group();
  root.add(bed);
  block(bed, silver, [248, 7, 248], [0, 49, 0], 4);
  const plate = block(bed, material('#292c35', .86), [256, 3, 256], [0, 51.5, 0], 1.2);
  const plateMap = texture((ctx, canvas) => {
    ctx.fillStyle = '#292c35'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < 15000; i++) {
      ctx.fillStyle = i % 3 ? '#ffffff0b' : '#00000055';
      ctx.fillRect((i * 79.91) % 512, (i * 173.57) % 512, 1, 1);
    }
    ctx.strokeStyle = '#949598'; ctx.lineWidth = 1;
    ctx.strokeRect(11, 11, 490, 490);
    ctx.fillStyle = '#bbbcc7'; ctx.font = '13px sans-serif'; ctx.fillText('TEXTURED BUILD PLATE', 24, 487);
  }, 512, 512);
  const plateFace = place(bed, new THREE.PlaneGeometry(251, 251),
    new THREE.MeshStandardMaterial({ map: plateMap, roughness: .87 }), 0, BED_TOP + .1, 0);
  plateFace.rotation.x = -Math.PI / 2;
  plateFace.castShadow = false;
  block(bed, dark, [45, 3, 15], [0, 51, 131], 1.3);
  plate.castShadow = false;

  // X slides across the crossbeam; the entire assembly is lifted by Z.
  const gantry = new THREE.Group();
  root.add(gantry);
  block(gantry, silver, [354, 29, 20], [0, 29, -89], 3);
  block(gantry, dark, [346, 12, 4], [0, 29, -77], 1);
  rod(gantry, steel, 2.5, 339, 0, 32, -73, 'x');
  for (const x of [-176, 176]) block(gantry, white, [31, 40, 45], [x, 29, -87], 5);
  block(gantry, dark, [29, 19, 43], [-185, 12, -62], 3);

  const head = new THREE.Group();
  gantry.add(head);
  block(head, dark, [44, 43, 44], [0, 30, -55], 5);
  block(head, white, [58, 48, 39], [0, 32, -31], 7);
  block(head, silver, [48, 13, 37], [0, 12, -23], 4);
  block(head, dark, [44, 31, 12], [0, 33, -8], 5);
  rod(head, black, 12, 3, 4, 34, 0, 'z');
  rod(head, dark, 9.5, 2, 4, 34, 2, 'z');
  for (let i = -2; i <= 2; i++) block(head, silver, [14, 1.2, 1], [4, 34 + i * 3, 3], .35);
  block(head, lime, [4, 4, 2], [-13, 43, -1], .7);
  rod(head, material('#b69b6b', .24, .65), 4.1, 8, 0, 4, 0, 'y', .9);
  block(head, dark, [32, 8, 17], [0, 59, -24], 2);
  for (const x of [-9, -3, 3, 9]) rod(head, silver, 2.6, 6, x, 64, -24);

  // Angled control display, front right.
  const screen = new THREE.Group();
  screen.position.set(163, 56, 162);
  screen.rotation.x = -.48;
  root.add(screen);
  block(root, white, [42, 29, 30], [156, 41, 159], 3);
  block(screen, white, [48, 60, 12], [0, 0, 0], 5);
  block(screen, black, [41, 52, 5], [0, 0, 6], 3);
  const displayMap = texture((ctx, c) => {
    ctx.fillStyle = '#15212a'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#a8d6be'; ctx.font = '27px sans-serif'; ctx.fillText('A1', 16, 38);
    ctx.fillStyle = '#627185'; ctx.fillRect(16, 64, 100, 31); ctx.fillRect(16, 104, 100, 31);
    ctx.fillStyle = '#dbe4ee'; ctx.font = '13px sans-serif'; ctx.fillText('SIMULATION', 23, 84); ctx.fillText('MAKER STUDIO', 22, 125);
  }, 132, 173);
  place(screen, new THREE.PlaneGeometry(35, 46), new THREE.MeshBasicMaterial({ map: displayMap }), 0, 0, 8.6);

  const ams = createAMS(root, { place, block, rod, texture, material });
  function axes(x, y, z) {
    head.position.x = x;
    gantry.position.y = BED_TOP + y;
    bed.position.z = z;
    ams.guide(x, BED_TOP + y + 67);
  }
  axes(-54, 86, 0);
  return { root, bed, axes, ams };
}
