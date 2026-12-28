import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Fittings } from './palmFittings';

type Plate = 'cuts' | 'spray' | 'silt' | 'tide';
type Point = [number, number, number];
const bone = 0xffebc6,
  chalk = 0xfff8eb,
  soot = 0x442811,
  tea = 0x865339;

// One draw per parent and material. Project in local space so stains move with
// their object. A hair of clearance keeps transparent overlays off the substrate.
function marks(parent: T.Object3D, f: Fittings, strength = 1) {
  const batches = new Map<Plate, T.BufferGeometry[]>();
  function stamp(key: Plate, tint: number, p: Point, w: number, h: number, angle = 0, upright = false) {
    const g = new T.PlaneGeometry(w, h);
    g.rotateZ(angle);
    if (!upright) g.rotateX(-Math.PI / 2);
    g.translate(...p);
    g.setAttribute('color', new T.Float32BufferAttribute(Array(4).fill(new T.Color(tint).toArray()).flat(), 3));
    if (!batches.has(key)) batches.set(key, []);
    batches.get(key)!.push(g);
  }
  function finish() {
    for (const [key, parts] of batches) {
      const material = new T.MeshStandardMaterial({
        ...f.surface(key),
        transparent: true,
        vertexColors: true,
        depthWrite: false,
        opacity: strength * { tide: 0.67, cuts: 0.72, spray: 0.5, silt: 0.69 }[key],
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      material.normalScale.setScalar(key === 'cuts' ? 1.18 : 0.74);
      const mesh = new T.Mesh(mergeGeometries(parts), material);
      mesh.userData.surface = 'transfer';
      mesh.name = 'Wear / ' + key;
      mesh.receiveShadow = true;
      mesh.renderOrder = 3;
      parent.add(mesh);
      parts.forEach((g) => g.dispose());
    }
  }
  return { stamp, finish };
}

// Half-flattened caps meet the stone exactly at the contact line.
function beads(parent: T.Object3D, sites: Point[], y: number) {
  const pieces = sites.map(([x, z, r], i) =>
    new T.SphereGeometry(1, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2)
      .scale(r, r * (0.35 + 0.09 * (i % 3)), r * (1.15 + 0.24 * Math.sin(i * 3)))
      .rotateY(i * 2.13)
      .translate(x, y, z),
  );
  const o = new T.Mesh(
    mergeGeometries(pieces),
    new T.MeshPhysicalMaterial({
      color: 0xfafdf7,
      transmission: 0.95,
      ior: 1.333,
      roughness: 0.054,
      clearcoat: 0.6,
      clearcoatRoughness: 0.042,
    }),
  );
  o.name = 'Water / beads';
  o.userData.surface = 'bead';
  parent.add(o);
  pieces.forEach((g) => g.dispose());
}

export function stoneWear(parent: T.Group, f: Fittings) {
  const { stamp, finish } = marks(parent, f);
  const y = 0.84185;
  stamp('tide', tea, [0.392, y, 0.268], 0.123, 0.109, -0.6);
  stamp('tide', chalk, [0.612, y, 0.259], 0.105, 0.11, 2.2);
  stamp('tide', bone, [-0.381, y, 0.194], 0.125, 0.115, 0.72);
  stamp('spray', chalk, [0.323, y, 0.365], 0.234, 0.284, -0.29);
  stamp('spray', tea, [0.475, y, 0.177], 0.187, 0.131, 1.38);
  stamp('spray', chalk, [-0.302, y, 0.286], 0.174, 0.26, 0.47);
  stamp('spray', bone, [0.025, y, 0.602], 0.316, 0.131, -0.05);
  stamp('cuts', soot, [0.56, y, 0.369], 0.163, 0.073, 0.94);
  stamp('cuts', bone, [0.415, y, 0.599], 0.242, 0.116, -0.18);
  stamp('cuts', tea, [-0.271, y, 0.586], 0.17, 0.095, -0.45);
  for (const [x, w] of [
    [-0.55, 0.476],
    [-0.141, 0.492],
    [0.318, 0.538],
    [0.65, 0.27],
  ]) {
    stamp('silt', soot, [x, y, 0.086], w, 0.057, x * 0.03);
    stamp('silt', tea, [x, 0.854, 0.07635], w * 0.88, 0.037, 0, true);
  }
  // Desilvering is confined to the edge of the glass, clear of the timber.
  stamp('silt', 0x291e15, [0.163, 1.197, 0.0827], 0.431, 0.057, 0.003, true);
  stamp('silt', 0x504838, [-0.268, 1.197, 0.0827], 0.189, 0.047, -0.013, true);
  const trace = marks(parent, f, 0.31);
  trace.stamp('spray', 0xded9c5, [0.212, 1.273, 0.08255], 0.147, 0.139, 0.22, true);
  trace.stamp('spray', 0xece9de, [0.077, 1.317, 0.08255], 0.236, 0.18, -1.11, true);
  trace.stamp('spray', 0xe3dcc6, [-0.231, 1.334, 0.08255], 0.163, 0.245, -0.21, true);
  trace.finish();
  stamp('cuts', 0xd0cbb9, [-0.074, 1.263, 0.0826], 0.108, 0.057, 0.47, true);
  finish();
  const decal = new T.Mesh(
    new T.PlaneGeometry(0.094, 0.094),
    new T.MeshStandardMaterial({ map: f.plate('aloha'), color: 0xf6e6d8, alphaTest: 0.45, roughness: 0.51 }),
  );
  decal.rotation.z = 0.139;
  decal.name = 'Transfer / Aloha';
  decal.position.set(0.303, 1.258, 0.0831);
  decal.receiveShadow = true;
  parent.add(decal);
  beads(
    parent,
    [
      [0.327, 0.291, 0.0069],
      [0.316, 0.286, 0.0025],
      [0.379, 0.323, 0.0022],
      [0.366, 0.307, 0.0034],
      [0.391, 0.278, 0.0018],
      [0.29, 0.435, 0.005],
      [0.291, 0.416, 0.0017],
      [0.309, 0.402, 0.0028],
      [-0.299, 0.253, 0.0044],
      [-0.311, 0.235, 0.0024],
      [0.573, 0.451, 0.0031],
      [0.592, 0.467, 0.0012],
    ],
    0.84153,
  );
}

export function woodWear(g: T.Group, f: Fittings, caddy: boolean) {
  const { stamp, finish } = marks(g, f);
  if (caddy) {
    // Keep all marks inside the 43 mm flat strip of each slat.
    for (let i = -2; i <= 2; i++) {
      const x = i * 0.057;
      stamp(
        'cuts',
        i % 2 ? bone : soot,
        [x, 0.02019, 0.294 - 0.025 * Math.sin(i * 12)],
        0.111 + 0.02 * i,
        0.036,
        Math.PI / 2 + 0.03 * i,
      );
      if (i === -1 || i === 1) stamp('tide', soot, [x + i * 0.012, 0.02025, 0.417], 0.032, 0.029, i * 1.1);
      if (i === -2 || i === 1) stamp('silt', tea, [x, 0.02019, 0.436], 0.046, 0.029, 0.021 * i);
      if (i !== 0) stamp('spray', bone, [x, 0.02021, -0.117 + i * 0.039], 0.038, 0.201, i % 2 ? Math.PI : 0);
    }
    for (const sign of [-1, 1]) {
      stamp('silt', soot, [0.147 * sign, 0.03266, 0.191 * sign], 0.39, 0.026, Math.PI / 2);
      stamp('cuts', bone, [0.064 * sign, 0.03118, 0.45 * sign], 0.108, 0.011);
    }
    beads(
      g,
      [
        [0.056, 0.316, 0.0035],
        [0.066, 0.319, 0.002],
        [0.059, 0.298, 0.0014],
        [-0.121, 0.27, 0.0021],
        [-0.109, 0.26, 0.0032],
      ],
      0.02003,
    );
  } else {
    stamp('cuts', bone, [0.085, 0.26719, 0.089], 0.163, 0.055, -0.06);
    stamp('cuts', soot, [0.165, 0.26715, -0.079], 0.028, 0.059, 0.01);
    stamp('silt', soot, [0.087, 0.26717, 0.046], 0.186, 0.028);
    stamp('tide', soot, [0.078, 0.26719, -0.004], 0.145, 0.081);
    stamp('spray', bone, [0.129, 0.2672, 0.076], 0.092, 0.062);
    stamp('cuts', bone, [0.061, 0.221, 0.08922], 0.099, 0.027, 0.02, true);
  }
  finish();
}

export function sillWear(scene: T.Scene, radio: T.Group, f: Fittings) {
  const face = marks(radio, f, 0.72);
  face.stamp('cuts', chalk, [0.064, 0.106, 0.05194], 0.081, 0.03, 0.048, true);
  face.stamp('spray', tea, [-0.057, 0.087, 0.04713], 0.086, 0.09, -0.39, true);
  face.stamp('silt', soot, [0.058, 0.081, 0.04668], 0.105, 0.021, 0.02, true);
  face.stamp('cuts', tea, [-0.053, 0.15318, -0.001], 0.076, 0.038);
  for (const x of [0.035, 0.086]) {
    face.stamp('tide', tea, [x, 0.05, 0.04674], 0.057, 0.057, x * 58, true);
    face.stamp('cuts', soot, [x, 0.05, 0.06843], 0.018, 0.017, x * 44, true);
  }
  face.finish();
  const { stamp, finish } = marks(scene, f, 0.61);
  stamp('tide', 0xd7b37c, [0.676, 0.88828, -1.739], 0.11, 0.099, 1.3);
  stamp('cuts', bone, [0.822, 0.8882, -1.715], 0.31, 0.061, -0.014);
  stamp('silt', soot, [0.766, 0.8882, -1.783], 0.756, 0.129);
  stamp('silt', 0x70614e, [-0.54, 0.8882, -1.79], 1.29, 0.091);
  stamp('spray', 0xbd9662, [1.081, 0.88818, -1.752], 0.129, 0.109);
  stamp('tide', 0xbd9c6b, [-1.658, 0.00054, -0.563], 0.565, 0.547, -0.2);
  stamp('spray', 0xa08463, [-1.414, 0.00056, -0.438], 0.361, 0.258, 0.3);
  stamp('cuts', 0x9c9178, [-0.986, 0.0005, 0.53], 0.307, 0.129, -0.65);
  for (const sign of [-1, 1]) {
    stamp('silt', soot, [sign * 1.69, 0.001, -1.819], 0.98, 0.221);
    stamp('silt', 0x27190c, [sign * 2.145, 0.0008, -0.77], 1.82, 0.263, Math.PI / 2);
  }
  finish();
}
