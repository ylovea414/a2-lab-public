import * as THREE from 'three';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const modelFormat = name => name.split('.').at(-1).toLowerCase();

function validateGLB(buffer) {
  const data = new DataView(buffer);
  if (data.byteLength < 20 || data.getUint32(0, true) !== 0x46546c67 ||
      data.getUint32(4, true) !== 2 || data.getUint32(16, true) !== 0x4e4f534a) {
    throw new Error('请选择标准 GLB 2.0 文件。');
  }
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, data.getUint32(12, true))));
  const unsupported = ['KHR_draco_mesh_compression', 'EXT_meshopt_compression', 'KHR_texture_basisu'];
  if (json.extensionsRequired?.some(key => unsupported.includes(key)) ||
      json.meshes?.some(mesh => mesh.primitives.some(part => unsupported.some(key => part.extensions?.[key])))) {
    throw new Error('此 GLB 使用尚未接入的压缩格式，请导出无压缩 GLB。');
  }
  for (const resource of [...(json.buffers ?? []), ...(json.images ?? [])]) {
    if (resource.uri && !resource.uri.startsWith('data:')) throw new Error('请导入内嵌资源的 GLB；外部资源不会加载。');
  }
}

export function disposeModel(root) {
  if (!root) return;
  const geometries = new Set(), materials = new Set(), textures = new Set();
  root.traverse(part => {
    if (part.geometry) geometries.add(part.geometry);
    for (const material of [].concat(part.material ?? [])) {
      materials.add(material);
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    }
  });
  geometries.forEach(geometry => geometry.dispose());
  materials.forEach(material => material.dispose());
  textures.forEach(texture => texture.dispose());
}

export async function parseModel(file, format) {
  if (!file.size || file.size > 35 * 1024 ** 2) throw new Error('请选择不超过 35 MB 的模型文件。');
  let source;
  if (format === 'stl') {
    const geometry = new STLLoader().parse(await file.arrayBuffer());
    geometry.rotateX(-Math.PI / 2); // STL convention: Z is up.
    geometry.computeVertexNormals(); // Some files encode zero or stale facet normals.
    source = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0xd0c8dd, vertexColors: Boolean(geometry.hasColors) }));
  } else if (format === 'obj') {
    source = new OBJLoader().parse(await file.text());
  } else if (format === 'glb') {
    const buffer = await file.arrayBuffer();
    validateGLB(buffer);
    const manager = new THREE.LoadingManager();
    manager.setURLModifier(url => {
      if (url.startsWith('blob:') || url.startsWith('data:')) return url;
      throw new Error('GLB 包含外部资源。');
    });
    source = (await new GLTFLoader(manager).parseAsync(buffer, '')).scene;
  } else throw new Error('支持 STL、OBJ、GLB。');

  const root = new THREE.Group();
  let triangles = 0;
  const inputGeometries = new Set();
  source.updateMatrixWorld(true);
  try {
    source.traverse(part => {
      if (part.geometry) inputGeometries.add(part.geometry);
      if (!part.isMesh) return;
      if (part.isSkinnedMesh || part.isInstancedMesh || part.geometry.morphAttributes.position?.length) {
        throw new Error('请先烘焙骨骼、实例或变形目标，再导出静态网格。');
      }
      const positions = part.geometry.getAttribute('position');
      if (!positions?.count) return;
      triangles += Math.floor((part.geometry.index?.count ?? positions.count) / 3);
      if (triangles > 180000) throw new Error('模型超过 18 万三角面，请先简化后重试。');
      // Transfer geometry and material ownership. Bake transforms but retain UVs and vertex colors.
      const geometry = part.geometry.clone().applyMatrix4(part.matrixWorld);
      const mesh = new THREE.Mesh(geometry, part.material);
      mesh.castShadow = mesh.receiveShadow = true;
      root.add(mesh);
    });
    const size = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3());
    if (!triangles || ![size.x, size.y, size.z].every(Number.isFinite) || size.lengthSq() <= 0) throw new Error('文件没有有效的三维三角网格。');
    inputGeometries.forEach(geometry => geometry.dispose());
    return root;
  } catch (error) {
    disposeModel(source);
    disposeModel(root);
    throw error;
  }
}

export function orientObject(root, yaw, tilt) {
  root.rotation.set(THREE.MathUtils.degToRad(tilt), THREE.MathUtils.degToRad(yaw), 0, 'YXZ');
  root.updateMatrixWorld(true);
}

export function fitModel(root, { yaw = 0, tilt = 0, width = 160, height = 135, bed = 0 } = {}) {
  const group = new THREE.Group();
  group.add(root);
  orientObject(root, yaw, tilt);
  const box = new THREE.Box3().setFromObject(group);
  const size = box.getSize(new THREE.Vector3());
  const scale = Math.min(width / Math.max(size.x, size.z, .00001), height / Math.max(size.y, .00001));
  const center = box.getCenter(new THREE.Vector3());
  group.scale.setScalar(scale);
  group.position.set(-center.x * scale, bed - box.min.y * scale, -center.z * scale);
  group.updateMatrixWorld(true);
  return { group, size: size.multiplyScalar(scale) };
}

// Real intersections between the posed triangle mesh and equally spaced horizontal planes.
export function makeSections(group, bed, height, count = 32) {
  const raw = Array.from({ length: count }, (_, index) => ({
    segments: [], height: height * (index + .5) / count,
  }));
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  group.updateMatrixWorld(true);
  group.traverse(mesh => {
    if (!mesh.isMesh) return;
    const attr = mesh.geometry.getAttribute('position');
    const index = mesh.geometry.index;
    const total = index?.count ?? attr.count;
    const points = [a, b, c];
    for (let offset = 0; offset + 2 < total; offset += 3) {
      points.forEach((point, j) => point.fromBufferAttribute(attr, index ? index.getX(offset + j) : offset + j).applyMatrix4(mesh.matrixWorld));
      const low = Math.max(0, Math.ceil((Math.min(a.y, b.y, c.y) - bed) / height * count - .5));
      const high = Math.min(count - 1, Math.floor((Math.max(a.y, b.y, c.y) - bed) / height * count - .5));
      for (let layer = low; layer <= high; layer++) {
        const y = bed + raw[layer].height;
        const hits = [];
        for (let edge = 0; edge < 3; edge++) {
          const first = points[edge], next = points[(edge + 1) % 3];
          if ((first.y > y) === (next.y > y)) continue;
          const t = (y - first.y) / (next.y - first.y);
          hits.push([THREE.MathUtils.lerp(first.x, next.x, t), THREE.MathUtils.lerp(first.z, next.z, t)]);
        }
        if (hits.length === 2 && Math.hypot(hits[0][0] - hits[1][0], hits[0][1] - hits[1][1]) > .0001) {
          raw[layer].segments.push(hits);
        }
      }
    }
  });
  return raw.filter(layer => layer.segments.length).map(({ segments, height }) => {
    // Join shared endpoints to keep neighbouring triangles in contour order.
    const byKey = new Map();
    const pointKey = ([x, z]) => `${Math.round(x * 100)},${Math.round(z * 100)}`;
    segments.forEach((pair, i) => pair.forEach((point, end) => {
      const key = pointKey(point);
      if (!byKey.has(key)) byKey.set(key, []);
      byKey.get(key).push([i, end]);
    }));
    const used = new Set(), ordered = [];
    let length = 0;
    for (let i = 0; i < segments.length; i++) {
      if (used.has(i)) continue;
      let id = i, end = 0;
      do {
        used.add(id);
        const from = segments[id][end], to = segments[id][1 - end];
        const distance = Math.hypot(to[0] - from[0], to[1] - from[1]);
        length += distance;
        ordered.push({ from, to, distance, endAt: length });
        const neighbour = byKey.get(pointKey(to)).find(([candidate]) => !used.has(candidate));
        if (!neighbour) break;
        [id, end] = neighbour;
      } while (true);
    }
    return { height, ordered, length };
  });
}
