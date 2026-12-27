import * as T from 'three';
import type { Fittings } from './palmFittings';
import type { PalmBathTextureSet } from './palmBathTextures';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function seedRandom(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

function mesh(parent: T.Object3D, geo: T.BufferGeometry, mat: T.Material, name: string) {
  const object = new T.Mesh(geo, mat);
  object.name = name;
  object.castShadow = object.receiveShadow = true;
  parent.add(object);
  return object;
}

// Wheel-thrown vessel, foot ring, lip and interior are one continuous revolution.
export function planter(parent: T.Group, f: Fittings, t: PalmBathTextureSet) {
  const rng = seedRandom(423);
  const ceramic = new T.MeshPhysicalMaterial({ ...f.surface('kiln'), clearcoat: 0.48, clearcoatRoughness: 0.14 });
  const clay = new T.MeshStandardMaterial({ ...f.surface('patina'), color: 0xd2b194, roughness: 0.96 });
  function lathe(profile: number[][], material: T.Material, name: string, warp = 0.0027) {
    const curve = new T.SplineCurve(profile.map((p) => new T.Vector2(p[0], p[1])));
    const geo = new T.LatheGeometry(curve.getPoints(profile.length * 4), 88);
    const { position: p, uv } = geo.attributes;
    for (let i = 0; i < p.count; i++) {
      const a = uv.getX(i) * Math.PI * 2,
        y = p.getY(i);
      const w =
        warp * (0.63 * Math.sin(a * 3 + y * 6) + 0.19 * Math.sin(a * 9 + 1.1) + 0.23 * Math.sin(143 * y + a));
      p.setXYZ(i, p.getX(i) + w * Math.sin(a), y + 0.38 * warp * Math.sin(a * 4 + 1), p.getZ(i) + w * Math.cos(a));
    }
    geo.computeVertexNormals();
    return mesh(parent, geo, material, name);
  }
  lathe(
    [
      [0.001, 0.004],
      [0.182, 0.004],
      [0.188, 0.012],
      [0.222, 0.022],
      [0.226, 0.044],
      [0.223, 0.05],
      [0.214, 0.05],
      [0.201, 0.025],
      [0.001, 0.02],
    ],
    ceramic,
    'Saucer',
  );
  lathe(
    [
      [0.001, 0.037],
      [0.14, 0.031],
      [0.147, 0.022],
      [0.16, 0.022],
      [0.163, 0.042],
      [0.155, 0.052],
      [0.181, 0.106],
      [0.209, 0.223],
      [0.218, 0.31],
      [0.213, 0.37],
      [0.205, 0.406],
      [0.211, 0.419],
      [0.222, 0.425],
      [0.224, 0.442],
      [0.216, 0.454],
      [0.201, 0.456],
      [0.19, 0.451],
      [0.188, 0.434],
      [0.184, 0.419],
      [0.19, 0.354],
      [0.176, 0.218],
      [0.113, 0.079],
      [0.001, 0.079],
    ],
    ceramic,
    'Celadon',
  );
  lathe(
    [
      [0.153, 0.05],
      [0.163, 0.051],
      [0.167, 0.06],
      [0.163, 0.063],
    ],
    clay,
    'Bare foot',
    0.001,
  );
  const soil = new T.MeshStandardMaterial({
    map: t.pottingSoilAlbedo,
    normalMap: t.pottingSoilNormal,
    roughness: 0.95,
  });
  const earth = new T.CircleGeometry(0.189, 64);
  earth.rotateX(-Math.PI / 2);
  mesh(parent, earth, soil, 'Potting mix').position.y = 0.421;
  const pebbles = new T.InstancedMesh(
    new T.DodecahedronGeometry(1),
    new T.MeshStandardMaterial({ roughness: 0.82 }),
    129,
  );
  for (let i = 0; i < pebbles.count; i++) {
    const a = rng() * 6.283,
      r = 0.179 * Math.sqrt(rng()),
      size = 0.003 + rng() ** 2 * 0.011;
    const o = new T.Object3D();
    o.position.set(r * Math.cos(a), 0.422, r * Math.sin(a));
    o.scale.set(size, 0.52 * size, 0.88 * size);
    o.rotation.set(rng(), a, rng());
    o.updateMatrix();
    pebbles.setMatrixAt(i, o.matrix);
    pebbles.setColorAt(i, new T.Color().setHSL(0.079, 0.21, 0.1 + 0.48 * rng()));
  }
  parent.add(pebbles);
}

export function floorMat(scene: T.Scene, f: Fittings) {
  const rug = new T.Group();
  rug.rotation.y = 0.101;
  rug.position.set(-0.092, 0, 0.27);
  scene.add(rug);
  const pile = new T.MeshPhysicalMaterial({
    ...f.surface('tuft'),
    sheen: 0.74,
    sheenColor: 0xd1ba97,
    sheenRoughness: 0.84,
    side: T.DoubleSide,
    vertexColors: true,
  });
  const cloth = new T.PlaneGeometry(1, 0.54, 96, 60);
  const { position, uv } = cloth.attributes;
  const tint = [];
  const rng = seedRandom(34);
  function drape(u: number, v: number) {
    const x = (u - 0.5) * 1.04,
      z = (0.5 - v) * 0.54;
    // One corner has been nudged by a wet foot. Keep the centre in contact.
    const pinch = Math.exp(-((x + 0.42) ** 2 / 0.013 + (z - 0.16) ** 2 / 0.044));
    const crest = Math.exp(-(((x + z * 0.47 + 0.47) / 0.035) ** 2)) * pinch;
    const curl = Math.exp(-((x - 0.51) ** 2 / 0.0016 + (z + 0.26) ** 2 / 0.019));
    return new T.Vector3(
      x + 0.007 * Math.sin(8 * z + 1) + 0.028 * pinch,
      0.009 + 0.003 * (1 + Math.sin(41 * x + z * 4)) * 0.5 + 0.042 * crest + 0.033 * curl + 0.005 * pinch,
      z + 0.004 * Math.sin(33 * x) + 0.012 * pinch,
    );
  }
  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i),
      v = uv.getY(i),
      pt = drape(u, v);
    position.setXYZ(i, pt.x, pt.y + 0.0017 * rng(), pt.z);
    const damp = Math.exp(-((u - 0.71) ** 2 / 0.012 + (v - 0.4) ** 2 / 0.079));
    const c = 0.99 - 0.38 * damp - 0.08 * rng();
    tint.push(c, c, c);
    uv.setXY(i, 0.012 + 0.976 * u, 0.017 + 0.966 * v);
  }
  cloth.setAttribute('color', new T.Float32BufferAttribute(tint, 3));
  cloth.computeVertexNormals();
  mesh(rug, cloth, pile, 'Tufted cotton');
  const cord = new T.MeshStandardMaterial({ color: 0x6e633d, roughness: 0.93 });
  for (const end of [0, 1])
    for (const vertical of [true, false]) {
      const points = Array.from({ length: 73 }, (_, j) => (vertical ? drape(end, j / 72) : drape(j / 72, end)));
      mesh(rug, new T.TubeGeometry(new T.CatmullRomCurve3(points), 78, 0.0057, 8), cord, 'Turned hem');
    }
  const strands = [];
  for (const end of [0, 1])
    for (let i = 0; i < 81; i++) {
      const tip = drape(end, (i + rng() * 0.8) / 81),
        side = end * 2 - 1,
        l = 0.011 + 0.033 * rng();
      const p = tip.clone().add(new T.Vector3(side * l, 0.001, rng() * 0.013 - 0.004));
      p.y = 0.0025 + rng() * 0.002;
      const mid = tip.clone().lerp(p, 0.5);
      mid.z += rng() * 0.011 - 0.004;
      mid.y = 0.006 + rng() * 0.005;
      strands.push(new T.TubeGeometry(new T.CatmullRomCurve3([tip, mid, p]), 5, 0.0012 + rng() * 0.0009, 4));
    }
  mesh(
    rug,
    mergeGeometries(strands),
    new T.MeshStandardMaterial({ color: 0xbba686, roughness: 0.95 }),
    'Cotton knots',
  );
  strands.forEach((g) => g.dispose());
}

// Damp dust collects at the back of a ledge. Vary the width, the exposed
// edge, and the number of particles rather than stamping one stain everywhere.
export function weatherSeams(scene: T.Scene, t: PalmBathTextureSet) {
  const rng = seedRandom(192);
  const mat = new T.MeshStandardMaterial({
    color: 0x483327,
    roughness: 0.98,
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    map: t.seamGrime,
  });
  const dust = new T.MeshStandardMaterial({
    color: 0x644c37,
    roughness: 0.92,
    side: T.DoubleSide,
    vertexColors: true,
  });
  const seams: T.BufferGeometry[] = [],
    grains: T.BufferGeometry[] = [];
  function seam(start: number[], end: number[], width: number[]) {
    const a = new T.Vector3(...start),
      b = new T.Vector3(...end),
      dir = new T.Vector3(...width);
    const g = new T.PlaneGeometry(1, 1, 86, 3);
    const { position, uv } = g.attributes;
    const colors = [];
    for (let i = 0; i < position.count; i++) {
      const s = uv.getX(i),
        v = uv.getY(i),
        falloff = 0.42 + 0.18 * Math.sin(19 * s) + 0.4 * rng();
      const pt = a
        .clone()
        .lerp(b, s)
        .addScaledVector(dir, v * falloff);
      position.setXYZ(i, pt.x, pt.y, pt.z);
      const value = 0.27 + 0.48 * v + 0.36 * rng();
      colors.push(value, value, value);
    }
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    g.computeVertexNormals();
    seams.push(g);
    const stain = g.clone();
    stain.deleteAttribute('color');
    for (let i = 0; i < position.count; i++) {
      const v = uv.getY(i),
        pt = a
          .clone()
          .lerp(b, uv.getX(i))
          .addScaledVector(dir, v * 6.2);
      stain.attributes.position.setXYZ(i, pt.x, pt.y, pt.z);
    }
    const film = mesh(scene, stain, mat, 'Damp perimeter');
    film.castShadow = false;
    film.userData.surface = 'dirt';
    for (let i = 0; i < Math.floor(a.distanceTo(b) * 95); i++) {
      const p = a
        .clone()
        .lerp(b, rng())
        .addScaledVector(dir, rng() ** 3 * 2.7);
      const size = 0.0006 + 0.0027 * rng() ** 3;
      const q = new T.IcosahedronGeometry(size, 0).scale(1, 0.8 + rng(), 1.1);
      q.translate(p.x, p.y, p.z);
      grains.push(q);
    }
  }
  for (const s of [-1, 1]) {
    seam([s * 2.217, 0.902, -1.896], [s * 2.217, 3.0, -1.896], [-s * 0.016, 0, 0]);
    seam([s * 2.217, 0.902, -1.896], [s * 2.217, 3.0, -1.896], [0, 0, 0.017]);
    seam([s * 2.217, 0.918, -1.894], [s * 2.217, 0.918, 3.33], [0, 0.014, 0]);
    seam([s * 2.162, 0.002, -1.848], [s * 2.162, 0.002, 3.3], [-s * 0.023, 0, 0]);
    seam([s * 1.333, 0.924, -1.896], [s * 1.333, 2.742, -1.896], [s * 0.014, 0, 0]);
    seam([s * 1.225, 0.889, -1.943], [s * 1.225, 0.889, -1.68], [-s * 0.019, 0, 0]);
  }
  seam([-1.23, 0.889, -1.885], [1.23, 0.889, -1.885], [0, 0, 0.025]);
  seam([-2.16, 0.003, -1.854], [2.16, 0.003, -1.854], [0, 0, 0.02]);
  seam([2.141, 0.843, -0.899], [2.141, 0.843, 0.657], [-0.009, 0, 0]);
  seam([2.214, 0.926, -0.899], [2.214, 0.926, 0.657], [0, 0.006, 0]);
  mesh(scene, mergeGeometries(seams), dust, 'Aged caulking');
  mesh(scene, mergeGeometries(grains), new T.MeshStandardMaterial({ color: 0x62472d, roughness: 0.91 }), 'Silt');
  [...seams, ...grains].forEach((g) => g.dispose());
}
