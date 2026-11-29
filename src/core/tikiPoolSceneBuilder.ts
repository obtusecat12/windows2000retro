import * as THREE from 'three';
import {
  POOL_MOODS,
  POOL_ZONES,
  PoolBakePassId,
  PoolMoodId,
  WATERFALL_IMPACTS,
  getPoolDepthAt,
  lagoonSDF,
  zoneLocalToWorld,
} from './tikiPoolLayout';
import {
  TikiPoolCyclesBakeSet,
  assignBarLocalPlanarUv1,
  assignWorldPlanarUv1,
  ensureUv1Copy,
} from './tikiPoolCyclesBaker';
import {
  createPoolFloorMaterial,
  createTikiWaterMaterial,
  createWaterfallStreamMaterial,
} from './tikiPoolShaders';
import { buildTikiBarProps } from './tikiPoolBarProps';
import { TikiPoolTextureSet } from './tikiPoolTextures';

export interface TikiPoolSceneHandles {
  waterMesh: THREE.Mesh;
  waterMaterial: THREE.ShaderMaterial;
  floorMaterial: THREE.ShaderMaterial;
  skyMesh: THREE.Mesh;
  interactiveTargets: THREE.Object3D[];
  applyMood: (mood: PoolMoodId, bakeSet: TikiPoolCyclesBakeSet) => void;
  setBakeViewMode: (mode: PoolBakePassId) => void;
  triggerClickRipple: (wx: number, wz: number, time: number, strength?: number) => void;
  triggerFireFlare: () => void;
  triggerSlideSurge: () => void;
  update: (
    elapsed: number,
    dt: number,
    opts: { flowActive: boolean; slideFlowActive: boolean; mouthFireActive: boolean; firePitActive: boolean }
  ) => void;
  dispose: () => void;
}

interface AnimatedFlame {
  group: THREE.Group;
  glow: THREE.Sprite;
  light?: THREE.PointLight;
  baseScale: number;
  baseIntensity: number;
  phase: number;
  kind: 'mouth' | 'pit' | 'torch';
}

interface MistParticle {
  sprite: THREE.Sprite;
  origin: THREE.Vector3;
  phase: number;
  speed: number;
  spread: number;
  maxH: number;
  baseScale: number;
  zone: 'grotto' | 'slide' | 'fountain' | 'bar';
}

interface Ps1SplashItem {
  crownGroup: THREE.Group;
  rings: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phaseOffset: number }>;
  droplets: Array<{ mesh: THREE.Mesh; angle: number; reach: number; peakH: number; phaseOffset: number }>;
  baseW: number;
  baseH: number;
  ringScale: number;
  phase: number;
  zone: 'grotto' | 'slide' | 'fountain' | 'bar';
}

function deterministicNoise(x: number, y: number, z: number, seed: number): number {
  const v = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + seed * 19.19) * 43758.5453;
  return v - Math.floor(v);
}

/**
 * Builds a craggy low-poly PS2 volcanic rock boulder with deterministic vertex displacement.
 */
function createCraggyRockGeometry(rx: number, ry: number, rz: number, seed: number, detail = 2): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, detail);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n1 = Math.sin(x * 3.1 + seed) * Math.cos(y * 2.7 - seed * 0.7) * Math.sin(z * 3.4 + seed * 1.3);
    const n2 = (deterministicNoise(Math.round(x * 8), Math.round(y * 8), Math.round(z * 8), seed) - 0.5) * 0.2;
    const disp = 0.89 + n1 * 0.14 + n2;
    const ySquash = y < -0.25 ? 0.82 : 1.0;
    pos.setXYZ(i, x * rx * disp, y * ry * disp * ySquash, z * rz * disp);
  }
  geo.computeVertexNormals();
  return ensureUv1Copy(geo);
}

/**
 * Builds a crossed-billboard (十字法贴图) PS2 tropical plant cluster (2 or 3 intersecting alpha-tested planes).
 */
function createCrossPlanePlant(
  texture: THREE.Texture,
  width: number,
  height: number,
  planes = 2,
  tintHex = 0xffffff,
  foliageRegistry?: THREE.MeshPhongMaterial[]
): THREE.Group {
  const group = new THREE.Group();
  const mat = new THREE.MeshPhongMaterial({
    map: texture,
    color: tintHex,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    flatShading: true,
    shininess: 14,
  });
  foliageRegistry?.push(mat);
  const geo = new THREE.PlaneGeometry(width, height);
  geo.translate(0, height * 0.48, 0);
  for (let i = 0; i < planes; i++) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.y = (i / planes) * Math.PI + 0.24;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

/**
 * Builds a PS2 3D Tropical Pineapple Plant:
 * - Sculpted ovoid fruit wrapped in a single seamless diamond-scale rind texture (tiki_pool_pineapple_skin.png)
 * - Crossed-plane (十字法) spiky leaf crown atop the fruit (tiki_pool_pineapple_crown_cross.png)
 * - Optional spreading crossed-plane basal rosette leaves (tiki_pool_pineapple_base_cross.png) for garden beds
 */
function createPs2PineapplePlant(
  textures: TikiPoolTextureSet,
  scale = 1.0,
  withBasalLeaves = true,
  foliageRegistry?: THREE.MeshPhongMaterial[]
): THREE.Group {
  const g = new THREE.Group();

  const skinMat = new THREE.MeshPhongMaterial({
    map: textures.pineappleSkin,
    color: 0xffefc6,
    emissive: 0x1c1002,
    specular: 0x6c4c18,
    shininess: 22,
    flatShading: true,
  });
  foliageRegistry?.push(skinMat);

  const crownMat = new THREE.MeshPhongMaterial({
    map: textures.pineappleCrownCross,
    color: 0xf4fff0,
    alphaTest: 0.34,
    side: THREE.DoubleSide,
    flatShading: true,
    shininess: 16,
  });
  foliageRegistry?.push(crownMat);

  const fruitY = (withBasalLeaves ? 0.34 : 0.23) * scale;
  if (withBasalLeaves) {
    const baseMat = new THREE.MeshPhongMaterial({
      map: textures.pineappleBaseCross,
      color: 0xecffea,
      alphaTest: 0.34,
      side: THREE.DoubleSide,
      flatShading: true,
      shininess: 14,
    });
    foliageRegistry?.push(baseMat);
    const baseGeo = new THREE.PlaneGeometry(1.12 * scale, 0.72 * scale);
    baseGeo.translate(0, 0.34 * scale, 0);
    for (let i = 0; i < 3; i++) {
      const leaf = new THREE.Mesh(baseGeo, baseMat);
      leaf.rotation.y = (i / 3) * Math.PI + 0.15;
      leaf.castShadow = true;
      leaf.receiveShadow = true;
      g.add(leaf);
    }

    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042 * scale, 0.056 * scale, 0.18 * scale, 6),
      new THREE.MeshPhongMaterial({ color: 0x4c7834, flatShading: true })
    );
    stem.position.y = 0.09 * scale;
    g.add(stem);
  }

  // Faceted 3D golden pineapple fruit body wrapped cleanly in seamless scale texture
  const fruitGeo = new THREE.SphereGeometry(0.185 * scale, 10, 8);
  fruitGeo.scale(1.0, 1.36, 1.0);
  const fruit = new THREE.Mesh(fruitGeo, skinMat);
  fruit.position.y = fruitY;
  fruit.castShadow = true;
  fruit.receiveShadow = true;
  g.add(fruit);

  // Crossed-plane (十字法) spiky leaf crown emerging out of the top of the pineapple!
  const crownGeo = new THREE.PlaneGeometry(0.42 * scale, 0.48 * scale);
  crownGeo.translate(0, 0.21 * scale, 0);
  const crownTopY = fruitY + 0.21 * scale;
  for (let i = 0; i < 3; i++) {
    const cPlane = new THREE.Mesh(crownGeo, crownMat);
    cPlane.position.y = crownTopY;
    cPlane.rotation.y = (i / 3) * Math.PI + 0.2;
    cPlane.castShadow = true;
    g.add(cPlane);
  }

  return g;
}

/**
 * Builds an arched PS2 tropical Banana Tree with ringed green-tan pseudostem & drooping torn broad leaves.
 */
function createPs2BananaTree(
  textures: TikiPoolTextureSet,
  height = 2.4,
  scale = 1.0,
  foliageRegistry?: THREE.MeshPhongMaterial[]
): THREE.Group {
  const tree = new THREE.Group();
  const stemMat = new THREE.MeshPhongMaterial({
    map: textures.bambooPoles,
    color: 0x7c9c56,
    flatShading: true,
    shininess: 14,
  });
  foliageRegistry?.push(stemMat);

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11 * scale, 0.17 * scale, height, 7),
    stemMat
  );
  trunk.position.y = height * 0.5;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  const leafW = 0.94 * scale;
  const leafL = 2.08 * scale;
  const leafGeo = new THREE.PlaneGeometry(leafW, leafL, 2, 6);
  const lPos = leafGeo.attributes.position;
  for (let i = 0; i < lPos.count; i++) {
    const ly = lPos.getY(i);
    const lx = lPos.getX(i);
    const t = THREE.MathUtils.clamp((ly + leafL * 0.5) / leafL, 0, 1);
    const archZ = -Math.pow(t, 1.7) * 0.86 * scale;
    const crease = Math.abs(lx) * 0.14;
    lPos.setZ(i, archZ - crease);
  }
  leafGeo.translate(0, leafL * 0.5, 0);
  leafGeo.computeVertexNormals();

  const leafMat = new THREE.MeshPhongMaterial({
    map: textures.plantBananaLeaf,
    alphaTest: 0.36,
    side: THREE.DoubleSide,
    flatShading: true,
    shininess: 22,
  });
  foliageRegistry?.push(leafMat);

  const crown = new THREE.Group();
  crown.position.y = height * 0.94;
  for (let i = 0; i < 7; i++) {
    const m = new THREE.Mesh(leafGeo, leafMat);
    m.rotation.y = (i / 7) * Math.PI * 2 + 0.35;
    m.rotation.x = 0.62 + (i % 3) * 0.24;
    m.castShadow = true;
    crown.add(m);
  }
  tree.add(crown);
  tree.userData.crown = crown;
  return tree;
}

/**
 * Builds a PS2 Tropical Fan Palm (matches the iconic sunlit fan palm behind the left Grotto arch in Image 1!).
 */
function createPs2FanPalm(
  textures: TikiPoolTextureSet,
  height = 2.4,
  scale = 1.0,
  foliageRegistry?: THREE.MeshPhongMaterial[]
): THREE.Group {
  const tree = new THREE.Group();
  const trunkMat = new THREE.MeshPhongMaterial({
    map: textures.woodTikiBark,
    color: 0xa89278,
    flatShading: true,
    shininess: 10,
  });
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11 * scale, 0.16 * scale, height, 7),
    trunkMat
  );
  trunk.position.y = height * 0.5;
  trunk.castShadow = true;
  tree.add(trunk);

  const fanMat = new THREE.MeshPhongMaterial({
    map: textures.plantFanPalm,
    alphaTest: 0.36,
    side: THREE.DoubleSide,
    flatShading: true,
    shininess: 18,
  });
  foliageRegistry?.push(fanMat);

  const fanGeo = new THREE.PlaneGeometry(1.26 * scale, 1.38 * scale, 3, 3);
  const fPos = fanGeo.attributes.position;
  for (let i = 0; i < fPos.count; i++) {
    const x = fPos.getX(i);
    const y = fPos.getY(i);
    const t = THREE.MathUtils.clamp((y + 0.69 * scale) / (1.38 * scale), 0, 1);
    fPos.setZ(i, -Math.pow(t, 1.55) * 0.38 * scale - Math.abs(x) * 0.12);
  }
  fanGeo.translate(0, 0.65 * scale, 0);
  fanGeo.computeVertexNormals();

  const crown = new THREE.Group();
  crown.position.y = height * 0.94;
  for (let i = 0; i < 8; i++) {
    const f = new THREE.Mesh(fanGeo, fanMat);
    f.rotation.y = (i / 8) * Math.PI * 2 + 0.2;
    f.rotation.x = 0.52 + (i % 3) * 0.24;
    f.castShadow = true;
    crown.add(f);
  }
  tree.add(crown);
  tree.userData.crown = crown;
  return tree;
}

/**
 * Builds an arched curved queen palm tree with ringed trunk & gracefully drooping alpha-tested pinnate fronds.
 */
function createPs2PalmTree(
  barkTex: THREE.Texture,
  frondTex: THREE.Texture,
  height: number,
  leanX: number,
  leanZ: number,
  frondCount = 10,
  frondScale = 1.0,
  foliageRegistry?: THREE.MeshPhongMaterial[]
): THREE.Group {
  const tree = new THREE.Group();
  const trunkMat = new THREE.MeshPhongMaterial({
    map: barkTex,
    color: 0xbda894,
    flatShading: true,
    shininess: 10,
  });

  const segs = 7;
  let cx = 0;
  let cy = 0;
  let cz = 0;
  const segH = height / segs;
  for (let i = 0; i < segs; i++) {
    const t = i / (segs - 1);
    const rBot = 0.22 * (1 - t * 0.42);
    const rTop = 0.2 * (1 - t * 0.42);
    const geo = new THREE.CylinderGeometry(rTop, rBot, segH * 1.06, 7);
    const seg = new THREE.Mesh(geo, trunkMat);
    const tx = leanX * t;
    const tz = leanZ * t;
    seg.position.set(cx + tx * segH * 0.5, cy + segH * 0.5, cz + tz * segH * 0.5);
    seg.rotation.z = -tx * 0.65;
    seg.rotation.x = tz * 0.65;
    seg.castShadow = true;
    seg.receiveShadow = true;
    tree.add(seg);
    cx += tx * segH;
    cy += segH * 0.96;
    cz += tz * segH;
  }

  const crown = new THREE.Group();
  crown.position.set(cx, cy, cz);

  const fW = 0.96 * frondScale;
  const fL = 2.65 * frondScale;
  const frondGeo = new THREE.PlaneGeometry(fW, fL, 2, 7);
  const fPos = frondGeo.attributes.position;
  for (let i = 0; i < fPos.count; i++) {
    const fy = fPos.getY(i);
    const fx = fPos.getX(i);
    const t = THREE.MathUtils.clamp((fy + fL * 0.5) / fL, 0, 1);
    const archZ = -Math.pow(t, 1.85) * 1.18 * frondScale;
    const vCrease = Math.abs(fx) * 0.16;
    fPos.setZ(i, archZ - vCrease);
  }
  frondGeo.translate(0, fL * 0.5, 0);
  frondGeo.computeVertexNormals();

  const frondMat = new THREE.MeshPhongMaterial({
    map: frondTex,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    flatShading: true,
    shininess: 18,
  });
  foliageRegistry?.push(frondMat);

  for (let f = 0; f < frondCount; f++) {
    const ang = (f / frondCount) * Math.PI * 2 + (f % 2) * 0.18;
    const mesh = new THREE.Mesh(frondGeo, frondMat);
    mesh.rotation.y = ang;
    mesh.rotation.x = 0.85 + (f % 3) * 0.22;
    mesh.castShadow = true;
    crown.add(mesh);
  }

  tree.add(crown);
  tree.userData.crown = crown;
  return tree;
}

/**
 * Builds a curved ribbon BufferGeometry along a 3D curve (for waterfalls, spillovers, and parabolic Tiki jets).
 */
function createCurvedRibbonGeometry(
  points: THREE.Vector3[],
  widthStart: number,
  widthEnd: number,
  sideHint: THREE.Vector3,
  segs = 18
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const pt = curve.getPoint(t);
    const tan = curve.getTangent(t).normalize();
    let side = new THREE.Vector3().crossVectors(tan, sideHint);
    if (side.lengthSq() < 1e-4) {
      side = new THREE.Vector3(1, 0, 0);
    } else {
      side.normalize();
    }
    const halfW = THREE.MathUtils.lerp(widthStart, widthEnd, t) * 0.5;
    const left = pt.clone().addScaledVector(side, -halfW);
    const right = pt.clone().addScaledVector(side, halfW);

    positions.push(left.x, left.y, left.z, right.x, right.y, right.z);
    uvs.push(0, 1 - t, 1, 1 - t);

    if (i < segs) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a smooth 3D concave U-trough curved water slide geometry along a CatmullRomCurve3 (Image 1!).
 * Supports inner conformal sub-arc generation so rushing water hugs the curved trough cleanly with ZERO clipping.
 */
function createCurvedWaterSlideGeometry(
  points: THREE.Vector3[],
  width = 1.02,
  depth = 0.36,
  segs = 22,
  arcStart = 0,
  arcEnd = 1,
  normalLift = 0
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const profileSteps = 8;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const worldUp = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const pt = curve.getPoint(t);
    const tan = curve.getTangent(t).normalize();
    const right = new THREE.Vector3().crossVectors(tan, worldUp).normalize();
    const up = new THREE.Vector3().crossVectors(right, tan).normalize();

    for (let j = 0; j <= profileSteps; j++) {
      const frac = j / profileSteps;
      const s = THREE.MathUtils.lerp(arcStart, arcEnd, frac);
      const ang = (s - 0.5) * Math.PI;
      const lx = Math.sin(ang) * (width * 0.5);
      const ly = (1 - Math.cos(ang)) * depth;
      // Compute inward trough normal for conformal water sheet offset
      const nx = -Math.sin(ang);
      const ny = Math.cos(ang);
      const p = pt
        .clone()
        .addScaledVector(right, lx + nx * normalLift)
        .addScaledVector(up, ly + ny * normalLift);
      positions.push(p.x, p.y, p.z);
      uvs.push(frac, 1 - t);
    }

    if (i < segs) {
      const rowA = i * (profileSteps + 1);
      const rowB = (i + 1) * (profileSteps + 1);
      for (let j = 0; j < profileSteps; j++) {
        indices.push(rowA + j, rowB + j, rowA + j + 1);
        indices.push(rowA + j + 1, rowB + j, rowB + j + 1);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return ensureUv1Copy(geo);
}

/**
 * Builds a volumetric flared 3D tube along a curved path (for multi-layered Left Tiki Spout!).
 */
function createFlaredSpoutTubeGeometry(
  points: THREE.Vector3[],
  rStart: number,
  rEnd: number,
  segs = 18,
  radialSegs = 8
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(segs, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const pt = curve.getPoint(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    // Swell smoothly with aerated water turbulence along the fall
    const rad = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.85));
    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;
      const sin = Math.sin(theta);
      const cos = -Math.cos(theta);
      const vx = pt.x + rad * (cos * N.x + sin * B.x);
      const vy = pt.y + rad * (cos * N.y + sin * B.y);
      const vz = pt.z + rad * (cos * N.z + sin * B.z);
      positions.push(vx, vy, vz);
      uvs.push(u, 1 - t);
    }
    if (i < segs) {
      const rA = i * (radialSegs + 1);
      const rB = (i + 1) * (radialSegs + 1);
      for (let j = 0; j < radialSegs; j++) {
        indices.push(rA + j, rB + j, rA + j + 1);
        indices.push(rA + j + 1, rB + j, rB + j + 1);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a flickering layered additive fire flame cluster + glow halo sprite.
 */
function createFlameBundle(
  glowTex: THREE.Texture,
  scale: number,
  phase: number,
  kind: 'mouth' | 'pit' | 'torch',
  withLight = true
): { root: THREE.Group; handle: AnimatedFlame } {
  const root = new THREE.Group();

  const outerMat = new THREE.MeshBasicMaterial({
    color: 0xff5a14,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const midMat = new THREE.MeshBasicMaterial({
    color: 0xffa824,
    transparent: true,
    opacity: 0.94,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xfff3b8,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const outer = new THREE.Mesh(new THREE.ConeGeometry(0.18 * scale, 0.52 * scale, 6, 1, true), outerMat);
  outer.position.y = 0.24 * scale;
  const mid = new THREE.Mesh(new THREE.ConeGeometry(0.11 * scale, 0.36 * scale, 5, 1, true), midMat);
  mid.position.y = 0.19 * scale;
  const core = new THREE.Mesh(new THREE.ConeGeometry(0.055 * scale, 0.2 * scale, 4, 1, true), coreMat);
  core.position.y = 0.14 * scale;

  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: kind === 'mouth' ? 0xff621a : 0xff9430,
      transparent: true,
      opacity: 0.76,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  glow.position.y = 0.22 * scale;
  glow.scale.set(0.9 * scale, 0.9 * scale, 1);

  root.add(glow, outer, mid, core);

  let light: THREE.PointLight | undefined;
  if (withLight) {
    light = new THREE.PointLight(
      kind === 'mouth' ? 0xff5e18 : 0xff8c2e,
      kind === 'mouth' ? 2.8 : kind === 'pit' ? 2.6 : 1.7,
      kind === 'torch' ? 11.5 : 12.0,
      1.22
    );
    light.position.y = 0.28 * scale;
    root.add(light);
  }

  return {
    root,
    handle: {
      group: root,
      glow,
      light,
      baseScale: scale,
      baseIntensity: light?.intensity ?? 0,
      phase,
      kind,
    },
  };
}

/**
 * Builds a glowing tropical resort woven-bamboo hanging lantern (shines warmly in Sunset & Night!).
 */
function createWovenLantern(
  textures: TikiPoolTextureSet,
  woodMat: THREE.Material,
  cordLen = 0.48
): { group: THREE.Group; glassMat: THREE.MeshPhongMaterial } {
  const g = new THREE.Group();
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, cordLen, 5), woodMat);
  cord.position.y = -cordLen * 0.5;
  const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, 0.07, 6), woodMat);
  capTop.position.y = -cordLen - 0.03;
  const capBot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.08, 0.06, 6), woodMat);
  capBot.position.y = -cordLen - 0.37;

  const glassMat = new THREE.MeshPhongMaterial({
    map: textures.lanternWarm,
    emissiveMap: textures.lanternWarm,
    emissive: new THREE.Color(0xffb44c),
    emissiveIntensity: 0.4,
    color: 0xffe6b8,
    flatShading: true,
    shininess: 30,
  });
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.12, 0.3, 6), glassMat);
  glass.position.y = -cordLen - 0.2;

  g.add(cord, capTop, glass, capBot);
  return { group: g, glassMat };
}

/**
 * Helper adding a 3D bamboo railing section with authentic X-cross diagonal trellis braces & rope lashings (Image 3!).
 */
function createBambooXPanel(
  width: number,
  height: number,
  poleMat: THREE.Material,
  lashingMat: THREE.Material,
  xSegments = 2
): THREE.Group {
  const g = new THREE.Group();
  const rMain = 0.046;
  const rDiag = 0.036;

  const topRail = new THREE.Mesh(new THREE.CylinderGeometry(rMain, rMain, width, 6), poleMat);
  topRail.rotation.z = Math.PI / 2;
  topRail.position.set(0, height, 0);
  topRail.castShadow = true;
  const botRail = new THREE.Mesh(new THREE.CylinderGeometry(rMain, rMain, width, 6), poleMat);
  botRail.rotation.z = Math.PI / 2;
  botRail.position.set(0, 0.08, 0);
  g.add(topRail, botRail);

  const segW = width / xSegments;
  const diagLen = Math.hypot(segW, height - 0.12);
  const diagAng = Math.atan2(segW, height - 0.12);

  for (let i = 0; i <= xSegments; i++) {
    const px = -width * 0.5 + i * segW;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(rMain * 1.12, rMain * 1.12, height + 0.08, 6), poleMat);
    post.position.set(px, height * 0.5, 0);
    post.castShadow = true;
    g.add(post);

    // Rope lashing wrap at top rail joint
    const wrap = new THREE.Mesh(new THREE.CylinderGeometry(rMain * 1.38, rMain * 1.38, 0.12, 6), lashingMat);
    wrap.position.set(px, height - 0.02, 0);
    g.add(wrap);

    if (i < xSegments) {
      const cx = px + segW * 0.5;
      const cy = height * 0.52;
      const d1 = new THREE.Mesh(new THREE.CylinderGeometry(rDiag, rDiag, diagLen, 6), poleMat);
      d1.position.set(cx, cy, 0);
      d1.rotation.z = diagAng;
      d1.castShadow = true;
      const d2 = new THREE.Mesh(new THREE.CylinderGeometry(rDiag, rDiag, diagLen, 6), poleMat);
      d2.position.set(cx, cy, 0);
      d2.rotation.z = -diagAng;
      d2.castShadow = true;
      const centerKnot = new THREE.Mesh(new THREE.SphereGeometry(0.056, 6, 5), lashingMat);
      centerKnot.position.set(cx, cy, 0);
      g.add(d1, d2, centerKnot);
    }
  }
  return g;
}

/**
 * Constructs the entire unified 3-Zone Tiki Pool 3D Sanctuary (v2: 6-Bounce Cycles GI, PS1 Splashes,
 * Zero-Clipping Grotto Slide, Multi-Layered Left Tiki Spout, Seamless Hut Connections, Bird of Paradise & 3D Pineapples).
 */
export function buildTikiPoolScene(
  scene: THREE.Scene,
  textures: TikiPoolTextureSet,
  bakeSet: TikiPoolCyclesBakeSet,
  reflectionTex: THREE.Texture,
  initialMood: PoolMoodId
): TikiPoolSceneHandles {
  const interactiveTargets: THREE.Object3D[] = [];
  const waterfallMaterials: Array<{ mat: THREE.ShaderMaterial; kind: 'grotto' | 'slide' | 'fountain' | 'bar' }> = [];
  const lightmapMaterials: Array<{
    mat: THREE.MeshPhongMaterial;
    slot: 'world' | 'grotto' | 'thatch' | 'prop';
    baseColor: THREE.Color;
    baseMap: THREE.Texture | null;
  }> = [];
  const envMaterials: THREE.MeshPhongMaterial[] = [];
  const foliageMaterials: THREE.MeshPhongMaterial[] = [];
  const lanternGlassMats: THREE.MeshPhongMaterial[] = [];
  const flames: AnimatedFlame[] = [];
  const mistParticles: MistParticle[] = [];
  const ps1Splashes: Ps1SplashItem[] = [];
  const swayingPalms: THREE.Group[] = [];
  const underwaterLights: THREE.PointLight[] = [];

  const registerLmMat = (
    mat: THREE.MeshPhongMaterial,
    slot: 'world' | 'grotto' | 'thatch' | 'prop'
  ): THREE.MeshPhongMaterial => {
    lightmapMaterials.push({
      mat,
      slot,
      baseColor: mat.color.clone(),
      baseMap: mat.map ?? null,
    });
    return mat;
  };

  // =========================================================================
  // 0. 360° PS2 TROPICAL JUNGLE HORIZON SKYBOX & ATMOSPHERIC LIGHTING RIG
  // =========================================================================
  const skyGeo = new THREE.CylinderGeometry(38, 38, 28, 28, 1, true);
  skyGeo.scale(-1, 1, 1);
  const skyMat = new THREE.MeshBasicMaterial({
    map: textures.skyNoon,
    fog: false,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.position.set(0, 5.2, 0);
  scene.add(skyMesh);

  const skyCapMat = new THREE.MeshBasicMaterial({ color: POOL_MOODS[initialMood].skyTopHex, fog: false });
  const skyCap = new THREE.Mesh(new THREE.CircleGeometry(39, 24), skyCapMat);
  skyCap.rotation.x = Math.PI / 2;
  skyCap.position.y = 19.0;
  scene.add(skyCap);

  const hemiLight = new THREE.HemisphereLight(
    POOL_MOODS[initialMood].hemiSkyHex,
    POOL_MOODS[initialMood].hemiGroundHex,
    POOL_MOODS[initialMood].hemiIntensity
  );
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(
    POOL_MOODS[initialMood].sunHex,
    POOL_MOODS[initialMood].sunIntensity
  );
  sunLight.position.set(
    POOL_MOODS[initialMood].sunDir[0] * 18,
    POOL_MOODS[initialMood].sunDir[1] * 18,
    POOL_MOODS[initialMood].sunDir[2] * 18
  );
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.left = -13;
  sunLight.shadow.camera.right = 13;
  sunLight.shadow.camera.top = 13;
  sunLight.shadow.camera.bottom = -13;
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 42;
  sunLight.shadow.bias = -0.0012;
  scene.add(sunLight);

  // Warm Tropical Resort Architectural Uplights & Lanterns (bathe every building in warm golden atmosphere at Night!)
  const grottoFillPos = zoneLocalToWorld(POOL_ZONES.grotto, -0.35, 2.25, 2.95);
  const grottoFillLight = new THREE.PointLight(0xdff7ff, 1.25, 13.5, 1.15);
  grottoFillLight.position.set(...grottoFillPos);
  scene.add(grottoFillLight);

  const woodTikiFillPos = zoneLocalToWorld(POOL_ZONES.fountains, -0.15, 2.1, 2.4);
  const woodTikiFillLight = new THREE.PointLight(0xffe8c8, 1.45, 13.5, 1.15);
  woodTikiFillLight.position.set(...woodTikiFillPos);
  scene.add(woodTikiFillLight);

  const barUnderLanternPos = zoneLocalToWorld(POOL_ZONES.hut, 1.18, 1.85, 0.35);
  const barUnderLantern = new THREE.PointLight(0xffc272, 0.85, 12.0, 1.18);
  barUnderLantern.position.set(...barUnderLanternPos);
  scene.add(barUnderLantern);

  const upperHutLanternPos = zoneLocalToWorld(POOL_ZONES.hut, -1.65, 3.65, -0.6);
  const upperHutLanternLight = new THREE.PointLight(0xffb862, 0.4, 13.5, 1.15);
  upperHutLanternLight.position.set(...upperHutLanternPos);
  scene.add(upperHutLanternLight);

  // Subtle turquoise pool-water upward bounce (gentle so basalt rocks never show harsh flat specular triangles!)
  const waterBounceLight = new THREE.DirectionalLight(0x38e8f8, 0.32);
  waterBounceLight.position.set(0, -6.5, 0.5);
  scene.add(waterBounceLight);

  // Underwater turquoise pool lamps glowing up through the lagoon at Sunset & Night
  const uwCoords: Array<[number, number, number]> = [
    zoneLocalToWorld(POOL_ZONES.grotto, 0, -0.55, 2.2),
    zoneLocalToWorld(POOL_ZONES.hut, 1.1, -0.35, 1.65),
    zoneLocalToWorld(POOL_ZONES.fountains, -0.1, -0.45, 1.8),
  ];
  uwCoords.forEach(([ux, uy, uz]) => {
    const pl = new THREE.PointLight(0x2cf2ff, POOL_MOODS[initialMood].underwaterLightIntensity, 11.5, 1.25);
    pl.position.set(ux, uy, uz);
    scene.add(pl);
    underwaterLights.push(pl);
  });

  // =========================================================================
  // 1. UNIFIED LAGOON POOL FLOOR, DECK SURROUND, COPING BORDER & WATER MESH
  // =========================================================================
  const floorMaterial = createPoolFloorMaterial(
    textures.floorPlaster,
    textures.waterCaustics,
    bakeSet.worldPlanarLightmap,
    initialMood
  );

  const gridN = 84;
  const span = 18.0;
  const floorPositions: number[] = [];
  const floorUvs: number[] = [];
  const floorIndices: number[] = [];
  const floorVertMap = new Int32Array((gridN + 1) * (gridN + 1)).fill(-1);

  for (let iz = 0; iz <= gridN; iz++) {
    const vz = iz / gridN;
    const wz = -span * 0.5 + vz * span;
    for (let ix = 0; ix <= gridN; ix++) {
      const vx = ix / gridN;
      const wx = -span * 0.5 + vx * span;
      const sdf = lagoonSDF(wx, wz);
      if (sdf < 0.72) {
        const idx = floorPositions.length / 3;
        floorVertMap[iz * (gridN + 1) + ix] = idx;
        const y = sdf < 0 ? -getPoolDepthAt(wx, wz) : Math.min(0.24, sdf * 0.65);
        floorPositions.push(wx, y, wz);
        floorUvs.push(vx, vz);
      }
    }
  }
  for (let iz = 0; iz < gridN; iz++) {
    for (let ix = 0; ix < gridN; ix++) {
      const a = floorVertMap[iz * (gridN + 1) + ix];
      const b = floorVertMap[iz * (gridN + 1) + ix + 1];
      const c = floorVertMap[(iz + 1) * (gridN + 1) + ix];
      const d = floorVertMap[(iz + 1) * (gridN + 1) + ix + 1];
      if (a >= 0 && b >= 0 && c >= 0 && d >= 0) {
        floorIndices.push(a, c, b, b, c, d);
      }
    }
  }
  const poolFloorGeo = new THREE.BufferGeometry();
  poolFloorGeo.setAttribute('position', new THREE.Float32BufferAttribute(floorPositions, 3));
  poolFloorGeo.setAttribute('uv', new THREE.Float32BufferAttribute(floorUvs, 2));
  poolFloorGeo.setIndex(floorIndices);
  poolFloorGeo.computeVertexNormals();
  const poolFloorMesh = new THREE.Mesh(poolFloorGeo, floorMaterial);
  poolFloorMesh.receiveShadow = true;
  scene.add(poolFloorMesh);

  // Surrounding Travertine Resort Pool Deck
  const deckN = 76;
  const deckSpan = 26.0;
  const deckPositions: number[] = [];
  const deckUvs: number[] = [];
  const deckIndices: number[] = [];
  const deckVertMap = new Int32Array((deckN + 1) * (deckN + 1)).fill(-1);

  for (let iz = 0; iz <= deckN; iz++) {
    const vz = iz / deckN;
    const wz = -deckSpan * 0.5 + vz * deckSpan;
    for (let ix = 0; ix <= deckN; ix++) {
      const vx = ix / deckN;
      const wx = -deckSpan * 0.5 + vx * deckSpan;
      const sdf = lagoonSDF(wx, wz);
      if (sdf > -0.28) {
        const idx = deckPositions.length / 3;
        deckVertMap[iz * (deckN + 1) + ix] = idx;
        const edgeDip = sdf < 0 ? sdf * 0.45 : 0;
        deckPositions.push(wx, 0.24 + edgeDip, wz);
        deckUvs.push(wx * 0.22, wz * 0.22);
      }
    }
  }
  for (let iz = 0; iz < deckN; iz++) {
    for (let ix = 0; ix < deckN; ix++) {
      const a = deckVertMap[iz * (deckN + 1) + ix];
      const b = deckVertMap[iz * (deckN + 1) + ix + 1];
      const c = deckVertMap[(iz + 1) * (deckN + 1) + ix];
      const d = deckVertMap[(iz + 1) * (deckN + 1) + ix + 1];
      if (a >= 0 && b >= 0 && c >= 0 && d >= 0) {
        deckIndices.push(a, c, b, b, c, d);
      }
    }
  }
  const deckGeo = new THREE.BufferGeometry();
  deckGeo.setAttribute('position', new THREE.Float32BufferAttribute(deckPositions, 3));
  deckGeo.setAttribute('uv', new THREE.Float32BufferAttribute(deckUvs, 2));
  deckGeo.setIndex(deckIndices);
  deckGeo.computeVertexNormals();
  assignWorldPlanarUv1(deckGeo);

  const deckMat = registerLmMat(
    new THREE.MeshPhongMaterial({
      map: textures.travertineCoping,
      lightMap: bakeSet.worldPlanarLightmap,
      lightMapIntensity: 1.55,
      color: 0xeedec6,
      flatShading: true,
      shininess: 14,
    }),
    'world'
  );
  const deckMesh = new THREE.Mesh(deckGeo, deckMat);
  deckMesh.receiveShadow = true;
  scene.add(deckMesh);

  const grassRingGeo = new THREE.RingGeometry(12.2, 36.5, 36);
  grassRingGeo.rotateX(-Math.PI / 2);
  const grassMat = new THREE.MeshPhongMaterial({
    color: 0x2a662b,
    flatShading: true,
    shininess: 6,
  });
  const grassMesh = new THREE.Mesh(grassRingGeo, grassMat);
  grassMesh.position.y = 0.2;
  grassMesh.receiveShadow = true;
  scene.add(grassMesh);

  const copingMat = registerLmMat(
    new THREE.MeshPhongMaterial({
      map: textures.travertineCoping,
      lightMap: bakeSet.worldPlanarLightmap,
      lightMapIntensity: 1.48,
      color: 0xf7e6ca,
      flatShading: true,
      shininess: 18,
    }),
    'world'
  );
  const tileWallMat = registerLmMat(
    new THREE.MeshPhongMaterial({
      map: textures.waterlineTile,
      lightMap: bakeSet.worldPlanarLightmap,
      lightMapIntensity: 1.38,
      color: 0xdff5ff,
      flatShading: true,
      shininess: 42,
    }),
    'world'
  );
  const pebblesMat = registerLmMat(
    new THREE.MeshPhongMaterial({
      map: textures.mossyPebbles,
      lightMap: bakeSet.worldPlanarLightmap,
      lightMapIntensity: 1.45,
      color: 0xdce4d6,
      flatShading: true,
      shininess: 14,
    }),
    'world'
  );

  // Freeform Lagoon Shoreline Coping & Waterline Mosaic Tiles
  const shoreSamples = 112;
  const shorePts: Array<{ x: number; z: number; nx: number; nz: number }> = [];
  for (let i = 0; i < shoreSamples; i++) {
    const ang = (i / shoreSamples) * Math.PI * 2;
    const dx = Math.cos(ang);
    const dz = Math.sin(ang);
    let lo = 1.5;
    let hi = 11.0;
    for (let it = 0; it < 16; it++) {
      const mid = (lo + hi) * 0.5;
      if (lagoonSDF(0.15 + dx * mid, 0.1 + dz * mid) < 0) lo = mid;
      else hi = mid;
    }
    const r = (lo + hi) * 0.5;
    const sx = 0.15 + dx * r;
    const sz = 0.1 + dz * r;
    const eps = 0.08;
    const gx = lagoonSDF(sx + eps, sz) - lagoonSDF(sx - eps, sz);
    const gz = lagoonSDF(sx, sz + eps) - lagoonSDF(sx, sz - eps);
    const gl = Math.hypot(gx, gz) || 1;
    shorePts.push({ x: sx, z: sz, nx: gx / gl, nz: gz / gl });
  }

  const copingBlockGeo = ensureUv1Copy(new THREE.BoxGeometry(0.56, 0.12, 0.44));
  const tileStripGeo = ensureUv1Copy(new THREE.BoxGeometry(0.56, 0.44, 0.08));
  for (let i = 0; i < shoreSamples; i++) {
    const pt = shorePts[i];
    const next = shorePts[(i + 1) % shoreSamples];
    const mx = (pt.x + next.x) * 0.5;
    const mz = (pt.z + next.z) * 0.5;
    const segLen = Math.hypot(next.x - pt.x, next.z - pt.z);
    const yaw = Math.atan2(next.x - pt.x, next.z - pt.z) + Math.PI / 2;

    // Leave NW Grotto cove open so volcanic basalt rocks plunge directly into emerald water
    const distGrotto = Math.hypot(mx - POOL_ZONES.grotto.x, mz - POOL_ZONES.grotto.z);
    if (distGrotto < 3.45) continue;

    const stone = new THREE.Mesh(copingBlockGeo, copingMat);
    stone.scale.x = Math.max(0.75, segLen / 0.5);
    stone.position.set(mx + pt.nx * 0.16, 0.28, mz + pt.nz * 0.16);
    stone.rotation.y = yaw;
    stone.receiveShadow = true;
    stone.castShadow = true;
    scene.add(stone);

    const tile = new THREE.Mesh(tileStripGeo, tileWallMat);
    tile.scale.x = Math.max(0.75, segLen / 0.5);
    tile.position.set(mx - pt.nx * 0.02, 0.03, mz - pt.nz * 0.02);
    tile.rotation.y = yaw;
    tile.receiveShadow = true;
    scene.add(tile);
  }

  // Optical PS2 Undulating Water Surface Mesh (high-res 96x96 grid for lively fountain landing waves!)
  const waterN = 96;
  const wPositions: number[] = [];
  const wUvs: number[] = [];
  const wDepths: number[] = [];
  const wShores: number[] = [];
  const wIndices: number[] = [];
  const wVertMap = new Int32Array((waterN + 1) * (waterN + 1)).fill(-1);

  for (let iz = 0; iz <= waterN; iz++) {
    const vz = iz / waterN;
    const wz = -span * 0.5 + vz * span;
    for (let ix = 0; ix <= waterN; ix++) {
      const vx = ix / waterN;
      const wx = -span * 0.5 + vx * span;
      const sdf = lagoonSDF(wx, wz);
      if (sdf < 0.35) {
        const idx = wPositions.length / 3;
        wVertMap[iz * (waterN + 1) + ix] = idx;
        wPositions.push(wx, 0.0, wz);
        wUvs.push(vx, vz);
        wDepths.push(Math.max(0.24, getPoolDepthAt(wx, wz)));
        wShores.push(Math.max(0, -sdf));
      }
    }
  }
  for (let iz = 0; iz < waterN; iz++) {
    for (let ix = 0; ix < waterN; ix++) {
      const a = wVertMap[iz * (waterN + 1) + ix];
      const b = wVertMap[iz * (waterN + 1) + ix + 1];
      const c = wVertMap[(iz + 1) * (waterN + 1) + ix];
      const d = wVertMap[(iz + 1) * (waterN + 1) + ix + 1];
      if (a >= 0 && b >= 0 && c >= 0 && d >= 0) {
        wIndices.push(a, c, b, b, c, d);
      }
    }
  }
  const waterGeo = new THREE.BufferGeometry();
  waterGeo.setAttribute('position', new THREE.Float32BufferAttribute(wPositions, 3));
  waterGeo.setAttribute('uv', new THREE.Float32BufferAttribute(wUvs, 2));
  waterGeo.setAttribute('aDepth', new THREE.Float32BufferAttribute(wDepths, 1));
  waterGeo.setAttribute('aShoreDist', new THREE.Float32BufferAttribute(wShores, 1));
  waterGeo.setIndex(wIndices);
  waterGeo.computeVertexNormals();

  const waterMaterial = createTikiWaterMaterial(
    textures.waterCaustics,
    reflectionTex,
    bakeSet.worldPlanarLightmap,
    initialMood
  );
  const waterMesh = new THREE.Mesh(waterGeo, waterMaterial);
  waterMesh.renderOrder = 4;
  waterMesh.userData = { hitKind: 'water' };
  scene.add(waterMesh);
  interactiveTargets.push(waterMesh);

  // =========================================================================
  // 2. ZONE 1: VOLCANIC ROCK TIKI GROTTO, GLOWING FIRE-MOUTH & ZERO-CLIPPING SLIDE (IMAGE 1)
  // =========================================================================
  const grottoGroup = new THREE.Group();
  grottoGroup.position.set(POOL_ZONES.grotto.x, POOL_ZONES.grotto.y, POOL_ZONES.grotto.z);
  grottoGroup.rotation.y = POOL_ZONES.grotto.yaw;
  scene.add(grottoGroup);

  // Natural matte volcanic basalt materials (low specular so ZERO icy cyan/white shards flash!)
  const basaltMat = registerLmMat(
    new THREE.MeshPhongMaterial({
      map: textures.basaltRock,
      bumpMap: textures.basaltBump,
      bumpScale: 0.09,
      lightMap: bakeSet.grottoLightmap,
      lightMapIntensity: 1.72,
      color: 0xe0e4ec,
      emissive: 0x1e2228,
      specular: 0x262d34,
      shininess: 10,
      flatShading: true,
    }),
    'grotto'
  );

  const wetBasaltMat = registerLmMat(
    new THREE.MeshPhongMaterial({
      map: textures.basaltRock,
      bumpMap: textures.basaltBump,
      bumpScale: 0.07,
      lightMap: bakeSet.grottoLightmap,
      lightMapIntensity: 1.68,
      color: 0xc8cfd8,
      emissive: 0x181e24,
      specular: 0x3b4852,
      shininess: 16,
      flatShading: true,
    }),
    'grotto'
  );

  const tikiFaceMat = registerLmMat(
    new THREE.MeshPhongMaterial({
      map: textures.volcanicFace,
      bumpMap: textures.volcanicFaceBump,
      bumpScale: 0.16,
      lightMap: bakeSet.grottoLightmap,
      lightMapIntensity: 1.82,
      color: 0xf4f7fc,
      emissive: 0x242830,
      specular: 0x2c343d,
      shininess: 14,
      flatShading: true,
    }),
    'grotto'
  );

  // 2a. Giant Carved Volcanic Stone Tiki Face Monolith
  const tikiHeadGroup = new THREE.Group();
  tikiHeadGroup.userData = { hitKind: 'tiki-mouth' };

  const headCoreGeo = ensureUv1Copy(new THREE.BoxGeometry(2.42, 3.18, 1.95, 6, 8, 4));
  const hPos = headCoreGeo.attributes.position;
  for (let i = 0; i < hPos.count; i++) {
    const x = hPos.getX(i);
    const y = hPos.getY(i);
    const z = hPos.getZ(i);
    const round = 1 - Math.abs(x / 1.24) * 0.1 * (z > 0 ? 1 : 0.35);
    const crag = (deterministicNoise(Math.round(x * 5), Math.round(y * 5), Math.round(z * 5), 11) - 0.5) * 0.05;
    hPos.setXYZ(i, x * (1 - (y > 1.0 ? 0.04 : 0)) + crag, y + crag * 0.4, z * round + (z > 0 ? crag * 0.4 : 0));
  }
  headCoreGeo.computeVertexNormals();
  const headCore = new THREE.Mesh(headCoreGeo, [
    basaltMat,
    basaltMat,
    basaltMat,
    basaltMat,
    tikiFaceMat,
    basaltMat,
  ]);
  headCore.position.set(0, 1.56, -0.58);
  headCore.castShadow = true;
  headCore.receiveShadow = true;
  headCore.userData = { hitKind: 'tiki-mouth' };
  tikiHeadGroup.add(headCore);
  interactiveTargets.push(headCore);

  const browCap = new THREE.Mesh(createCraggyRockGeometry(1.42, 0.44, 0.96, 12, 2), basaltMat);
  browCap.position.set(0.02, 3.14, -0.25);
  browCap.castShadow = true;
  tikiHeadGroup.add(browCap);

  const summitLeft = new THREE.Mesh(createCraggyRockGeometry(0.64, 0.52, 0.72, 13, 2), basaltMat);
  summitLeft.position.set(-0.88, 3.45, -0.58);
  summitLeft.castShadow = true;
  const summitRight = new THREE.Mesh(createCraggyRockGeometry(1.22, 0.78, 1.0, 14, 2), basaltMat);
  summitRight.position.set(0.96, 3.55, -0.82);
  summitRight.castShadow = true;
  tikiHeadGroup.add(summitLeft, summitRight);

  // Heavy Furrowed V-Slanting Diagonal Eyebrows
  const browBarGeo = ensureUv1Copy(new THREE.BoxGeometry(1.02, 0.34, 0.46));
  const browLeft = new THREE.Mesh(browBarGeo, basaltMat);
  browLeft.position.set(-0.46, 2.34, 0.24);
  browLeft.rotation.set(0.08, 0.14, 0.46);
  browLeft.castShadow = true;
  const browRight = new THREE.Mesh(browBarGeo, basaltMat);
  browRight.position.set(0.46, 2.34, 0.24);
  browRight.rotation.set(0.08, -0.14, -0.46);
  browRight.castShadow = true;
  tikiHeadGroup.add(browLeft, browRight);

  const darkCavernMat = new THREE.MeshBasicMaterial({ color: 0x100b0a });
  const eyeSlitL = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.14, 0.14), darkCavernMat);
  eyeSlitL.position.set(-0.48, 2.12, 0.35);
  eyeSlitL.rotation.z = 0.44;
  const eyeSlitR = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.14, 0.14), darkCavernMat);
  eyeSlitR.position.set(0.48, 2.12, 0.35);
  eyeSlitR.rotation.z = -0.44;
  tikiHeadGroup.add(eyeSlitL, eyeSlitR);

  // Broad Flaring Volcanic Stone Nose & Nostrils
  const noseBridge = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.92, 5), basaltMat);
  noseBridge.position.set(0, 1.96, 0.38);
  noseBridge.rotation.x = 0.24;
  noseBridge.scale.set(1.0, 1.0, 0.68);
  noseBridge.castShadow = true;
  const nostrilL = new THREE.Mesh(createCraggyRockGeometry(0.28, 0.24, 0.28, 15, 1), basaltMat);
  nostrilL.position.set(-0.34, 1.66, 0.42);
  const nostrilR = new THREE.Mesh(createCraggyRockGeometry(0.28, 0.24, 0.28, 16, 1), basaltMat);
  nostrilR.position.set(0.34, 1.66, 0.42);
  tikiHeadGroup.add(noseBridge, nostrilL, nostrilR);

  // Thick Arched Upper Lip, Roaring Mouth Cavern & Central Wet Stone Spillway Tongue
  const upperLip = new THREE.Mesh(createCraggyRockGeometry(1.08, 0.24, 0.42, 17, 2), wetBasaltMat);
  upperLip.position.set(0, 1.38, 0.34);
  const cheekL = new THREE.Mesh(createCraggyRockGeometry(0.4, 0.8, 0.44, 18, 2), wetBasaltMat);
  cheekL.position.set(-0.96, 1.12, 0.22);
  const cheekR = new THREE.Mesh(createCraggyRockGeometry(0.4, 0.8, 0.44, 19, 2), wetBasaltMat);
  cheekR.position.set(0.96, 1.12, 0.22);
  const mouthCavern = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.56, 0.55), darkCavernMat);
  mouthCavern.position.set(0, 1.04, 0.14);
  mouthCavern.userData = { hitKind: 'tiki-mouth' };
  interactiveTargets.push(mouthCavern);

  const mouthSill = new THREE.Mesh(createCraggyRockGeometry(0.38, 0.44, 0.42, 20, 2), wetBasaltMat);
  mouthSill.position.set(0, 0.54, 0.42);
  tikiHeadGroup.add(upperLip, cheekL, cheekR, mouthCavern, mouthSill);

  // Glowing Volcanic Fire & Molten Embers deep inside Tiki Mouth
  const lavaMat = new THREE.MeshBasicMaterial({
    map: textures.lavaEmbers,
    color: 0xffa65e,
  });
  const mouthEmberBed = new THREE.Mesh(new THREE.SphereGeometry(0.28, 7, 5), lavaMat);
  mouthEmberBed.scale.set(1.45, 0.45, 0.85);
  mouthEmberBed.position.set(0.04, 0.96, 0.26);
  tikiHeadGroup.add(mouthEmberBed);

  const mouthFire = createFlameBundle(textures.glowSprite, 0.8, 0.6, 'mouth', true);
  mouthFire.root.position.set(0.04, 0.96, 0.3);
  tikiHeadGroup.add(mouthFire.root);
  flames.push(mouthFire.handle);

  grottoGroup.add(tikiHeadGroup);

  // 2b. Twin Thick White Frothy Waterfalls Pouring Out of Tiki Mouth Corners
  const mouthWfMat = createWaterfallStreamMaterial(textures.waterfallFoam, {
    speed: 2.05,
    opacity: 0.95,
    tintHex: 0xf4fdff,
    fireTopGlow: 0.92,
    stretchY: 1.5,
  });
  waterfallMaterials.push({ mat: mouthWfMat, kind: 'grotto' });

  for (const side of [-1, 1]) {
    const sx = side * 0.45;
    const pts = [
      new THREE.Vector3(sx * 0.85, 1.04, 0.32),
      new THREE.Vector3(sx * 0.96, 0.82, 0.62),
      new THREE.Vector3(sx * 1.04, 0.42, 0.78),
      new THREE.Vector3(sx * 1.12, -0.05, 0.86),
    ];
    const wfGeo = createCurvedRibbonGeometry(pts, 0.36, 0.58, new THREE.Vector3(0, 0, 1), 16);
    const wfMesh = new THREE.Mesh(wfGeo, mouthWfMat);
    wfMesh.renderOrder = 6;
    grottoGroup.add(wfMesh);

    const wfCoreGeo = createCurvedRibbonGeometry(pts, 0.24, 0.42, new THREE.Vector3(1, 0, 0.3), 14);
    const wfCore = new THREE.Mesh(wfCoreGeo, mouthWfMat);
    wfCore.renderOrder = 6;
    grottoGroup.add(wfCore);
  }

  // 2c. ZERO-CLIPPING Curved Concave Wet Rock Water Slide & Clean Rock Arch Overhang (Faithful to Image 1!)
  // Curves organically out from behind Tiki's left temple, sweeps down-left into a gleaming concave rock bowl,
  // and banks cleanly forward-right to a rock-cradled exit spillway lip!
  const slidePoints = [
    new THREE.Vector3(-1.26, 1.66, -0.46),
    new THREE.Vector3(-1.92, 1.08, -0.06),
    new THREE.Vector3(-2.14, 0.56, 0.24),
    new THREE.Vector3(-1.86, 0.3, 0.52),
  ];
  const slideMat = registerLmMat(
    new THREE.MeshPhongMaterial({
      map: textures.slideWet,
      lightMap: bakeSet.grottoLightmap,
      lightMapIntensity: 1.42,
      color: 0xa4b8c4,
      emissive: 0x121a20,
      specular: 0x4e6672,
      shininess: 22,
      side: THREE.DoubleSide,
    }),
    'grotto'
  );

  const slideGeo = createCurvedWaterSlideGeometry(slidePoints, 1.02, 0.36, 22, 0, 1, 0);
  const slideMesh = new THREE.Mesh(slideGeo, slideMat);
  slideMesh.castShadow = true;
  slideMesh.receiveShadow = true;
  slideMesh.userData = { hitKind: 'water-slide' };
  grottoGroup.add(slideMesh);
  interactiveTargets.push(slideMesh);

  // Conformal concave rushing water film seated cleanly INSIDE the curved U-trough (ZERO flat ribbon clipping!)
  const slideWaterMat = createWaterfallStreamMaterial(textures.waterfallFoam, {
    speed: 2.35,
    opacity: 0.44,
    tintHex: 0xd8f4ff,
    stretchY: 2.2,
    additive: false,
  });
  waterfallMaterials.push({ mat: slideWaterMat, kind: 'slide' });
  const slideConformalWaterGeo = createCurvedWaterSlideGeometry(slidePoints, 1.02, 0.36, 22, 0.22, 0.78, 0.03);
  const slideConformalWater = new THREE.Mesh(slideConformalWaterGeo, slideWaterMat);
  slideConformalWater.renderOrder = 6;
  grottoGroup.add(slideConformalWater);

  // Frothy aerated waterfall spilling off the rounded slide exit lip straight into the pool!
  const slideSpillMat = createWaterfallStreamMaterial(textures.waterfallFoam, {
    speed: 2.45,
    opacity: 0.92,
    tintHex: 0xf2fdff,
    stretchY: 1.5,
  });
  waterfallMaterials.push({ mat: slideSpillMat, kind: 'slide' });
  const slideExitPts = [
    new THREE.Vector3(-1.88, 0.33, 0.48),
    new THREE.Vector3(-1.85, 0.16, 0.72),
    new THREE.Vector3(-1.82, -0.05, 0.94),
  ];
  const slideExitMesh = new THREE.Mesh(
    createCurvedRibbonGeometry(slideExitPts, 0.56, 0.76, new THREE.Vector3(0, 0, 1), 10),
    slideSpillMat
  );
  slideExitMesh.renderOrder = 6;
  grottoGroup.add(slideExitMesh);

  // Rock housing tightly cradling the slide exterior & underside (ZERO boulders inside the concave slide interior!)
  const slideExitSillRock = new THREE.Mesh(createCraggyRockGeometry(0.86, 0.34, 0.5, 21, 2), wetBasaltMat);
  slideExitSillRock.position.set(-1.86, -0.04, 0.32);
  slideExitSillRock.castShadow = true;
  slideExitSillRock.receiveShadow = true;

  const archBrowUpper = new THREE.Mesh(createCraggyRockGeometry(0.84, 0.42, 0.68, 22, 2), basaltMat);
  archBrowUpper.position.set(-1.42, 2.38, -0.02);
  archBrowUpper.rotation.z = 0.32;
  archBrowUpper.castShadow = true;

  const archBrowOuter = new THREE.Mesh(createCraggyRockGeometry(0.86, 0.44, 0.72, 23, 2), basaltMat);
  archBrowOuter.position.set(-2.32, 1.84, 0.14);
  archBrowOuter.rotation.z = 0.42;
  archBrowOuter.castShadow = true;

  const slideLeftWallRock = new THREE.Mesh(createCraggyRockGeometry(0.76, 0.88, 0.85, 24, 2), basaltMat);
  slideLeftWallRock.position.set(-3.22, 0.86, 0.08);
  slideLeftWallRock.castShadow = true;

  const slideLeftFrontRock = new THREE.Mesh(createCraggyRockGeometry(0.62, 0.48, 0.58, 25, 2), wetBasaltMat);
  slideLeftFrontRock.position.set(-2.98, 0.3, 0.74);
  slideLeftFrontRock.castShadow = true;

  grottoGroup.add(slideExitSillRock, archBrowUpper, archBrowOuter, slideLeftWallRock, slideLeftFrontRock);

  // Delicate glistening overhang curtain strands dripping cleanly IN FRONT OF the slide brow (ZERO slide piercing!)
  const curtainMat = createWaterfallStreamMaterial(textures.waterfallFoam, {
    speed: 1.85,
    opacity: 0.58,
    tintHex: 0xe8fcff,
    stretchY: 2.8,
    additive: false,
  });
  waterfallMaterials.push({ mat: curtainMat, kind: 'grotto' });
  const curtainSpecs: Array<[number, number, number]> = [
    [-2.42, 1.62, 0.24],
    [-2.14, 1.82, 0.16],
    [-1.88, 1.98, 0.08],
    [-1.64, 2.12, 0.02],
    [-1.42, 2.24, 0.02],
    [-1.24, 2.34, 0.06],
  ];
  curtainSpecs.forEach(([sx, topY, botY], idx) => {
    const zFront = 0.52 + (idx % 2) * 0.03;
    const pts = [
      new THREE.Vector3(sx, topY, zFront - 0.04),
      new THREE.Vector3(sx, (topY + botY) * 0.52, zFront + 0.02),
      new THREE.Vector3(sx, botY, zFront + 0.06),
    ];
    const sMesh = new THREE.Mesh(
      createCurvedRibbonGeometry(pts, 0.036, 0.072, new THREE.Vector3(0, 0, 1), 10),
      curtainMat
    );
    sMesh.renderOrder = 6;
    grottoGroup.add(sMesh);
  });

  // Flanking Right & Back Volcanic Cliff Boulders + Low Foreground Left Rock
  const rockSpecs: Array<[number, number, number, number, number, number, number, boolean]> = [
    [1.65, 0.72, 0.28, 0.96, 0.76, 0.82, 30, true],
    [2.52, 0.58, 0.68, 0.94, 0.62, 0.84, 31, true],
    [2.25, 1.65, -0.68, 1.15, 1.12, 0.98, 32, false],
    [0.15, 2.45, -1.78, 1.75, 1.55, 1.25, 33, false],
    [-1.92, 1.98, -1.72, 1.38, 1.25, 1.15, 34, false],
    [-3.85, 0.54, 0.96, 0.82, 0.52, 0.72, 35, true],
    [-2.35, -0.04, 3.25, 0.72, 0.32, 0.55, 36, true],
  ];
  rockSpecs.forEach(([x, y, z, rx, ry, rz, seed, wet]) => {
    const r = new THREE.Mesh(createCraggyRockGeometry(rx, ry, rz, seed, 2), wet ? wetBasaltMat : basaltMat);
    r.position.set(x, y, z);
    r.castShadow = true;
    r.receiveShadow = true;
    grottoGroup.add(r);
  });

  // Zone 1 Lush Tropical Botanicals: Fan Palm (exact Image 1 back-left!), Forked Dracaena,
  // Bird of Paradise, 3D Pineapple, Monstera, Red Hibiscus, Banana Tree & Lime Bushes!
  const grottoFanPalm = createPs2FanPalm(textures, 2.25, 1.05, foliageMaterials);
  grottoFanPalm.position.set(-2.68, 1.38, -1.38);
  grottoGroup.add(grottoFanPalm);
  swayingPalms.push(grottoFanPalm);

  const grottoPalm = createPs2PalmTree(textures.woodTikiBark, textures.plantPalmFrond, 3.85, -0.18, 0.22, 10, 1.05, foliageMaterials);
  grottoPalm.position.set(-3.15, 1.25, -2.35);
  grottoGroup.add(grottoPalm);
  swayingPalms.push(grottoPalm);

  const dracGroup = new THREE.Group();
  dracGroup.position.set(1.82, 1.05, 0.36);
  const paleStemMat = new THREE.MeshPhongMaterial({ color: 0xc2b59b, flatShading: true });
  const stemMain = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.048, 1.55, 5), paleStemMat);
  stemMain.position.y = 0.76;
  const stemBranchL = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.032, 0.95, 5), paleStemMat);
  stemBranchL.position.set(-0.22, 1.62, 0.05);
  stemBranchL.rotation.z = 0.42;
  const stemBranchR = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.032, 1.05, 5), paleStemMat);
  stemBranchR.position.set(0.28, 1.72, -0.06);
  stemBranchR.rotation.z = -0.46;
  dracGroup.add(stemMain, stemBranchL, stemBranchR);

  const tuftA = createCrossPlanePlant(textures.plantDracaena, 0.88, 0.82, 2, 0xffffff, foliageMaterials);
  tuftA.position.set(-0.38, 1.92, 0.08);
  const tuftB = createCrossPlanePlant(textures.plantDracaena, 0.96, 0.88, 2, 0xffffff, foliageMaterials);
  tuftB.position.set(0.46, 2.04, -0.1);
  const tuftC = createCrossPlanePlant(textures.plantDracaena, 0.78, 0.72, 2, 0xffffff, foliageMaterials);
  tuftC.position.set(0.04, 1.48, 0.08);
  dracGroup.add(tuftA, tuftB, tuftC);
  grottoGroup.add(dracGroup);

  // Bird of Paradise, 3D Pineapple, Monstera, Hibiscus & Banana Tree flanking Grotto right terrace!
  const gBop1 = createCrossPlanePlant(textures.plantBirdOfParadise, 1.38, 1.48, 3, 0xffffff, foliageMaterials);
  gBop1.position.set(2.58, 0.76, 0.74);
  const gPineapple1 = createPs2PineapplePlant(textures, 0.95, true, foliageMaterials);
  gPineapple1.position.set(2.12, 0.88, 0.82);
  const gMonstera = createCrossPlanePlant(textures.plantMonsteraCross, 1.42, 1.18, 3, 0xffffff, foliageMaterials);
  gMonstera.position.set(3.22, 0.56, 0.42);
  const gHibiscus = createCrossPlanePlant(textures.plantHibiscusRed, 1.32, 1.24, 3, 0xffffff, foliageMaterials);
  gHibiscus.position.set(3.02, 0.66, 1.12);
  const gBanana = createPs2BananaTree(textures, 2.35, 0.95, foliageMaterials);
  gBanana.position.set(3.55, 0.34, -0.82);
  swayingPalms.push(gBanana);
  const bushLeftBack = createCrossPlanePlant(textures.plantAlocasiaCross, 1.65, 1.45, 3, 0xd8ffd4, foliageMaterials);
  bushLeftBack.position.set(-3.55, 1.08, -1.28);
  grottoGroup.add(gBop1, gPineapple1, gMonstera, gHibiscus, gBanana, bushLeftBack);

  // Tilted Bamboo Tiki Torch on the rise behind left (baked into Cycles GI, flame sprite flickers)
  const gTorchPole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.055, 1.95, 6),
    new THREE.MeshPhongMaterial({ map: textures.bambooPoles, flatShading: true })
  );
  gTorchPole.position.set(-3.28, 1.42, -1.55);
  gTorchPole.rotation.z = -0.18;
  const gTorchFlame = createFlameBundle(textures.glowSprite, 0.58, 1.9, 'torch', false);
  gTorchFlame.root.position.set(-3.11, 2.38, -1.55);
  grottoGroup.add(gTorchPole, gTorchFlame.root);
  flames.push(gTorchFlame.handle);

  // =========================================================================
  // 3. ZONE 2: TWIN CARVED WOODEN TIKI FOUNTAINS, MULTI-LAYER LEFT SPOUT &
  //    SEAMLESS CURVED BRICK SPA (IMAGE 2)
  // =========================================================================
  const fountainGroup = new THREE.Group();
  fountainGroup.position.set(POOL_ZONES.fountains.x, POOL_ZONES.fountains.y, POOL_ZONES.fountains.z);
  fountainGroup.rotation.y = POOL_ZONES.fountains.yaw;
  scene.add(fountainGroup);

  // Raised Mulch Planter Terrace + Mossy Pebble Edge Trim
  const mulchMat = registerLmMat(
    new THREE.MeshPhongMaterial({
      map: textures.mulchBed,
      lightMap: bakeSet.worldPlanarLightmap,
      lightMapIntensity: 1.4,
      color: 0xc29a82,
      flatShading: true,
      shininess: 6,
    }),
    'world'
  );
  const mulchGeo = ensureUv1Copy(new THREE.BoxGeometry(6.35, 0.34, 2.65, 8, 1, 4));
  const mPos = mulchGeo.attributes.position;
  for (let i = 0; i < mPos.count; i++) {
    const mx = mPos.getX(i);
    const my = mPos.getY(i);
    const mz = mPos.getZ(i);
    if (my > 0) {
      mPos.setY(i, my + Math.max(0, 0.16 - Math.abs(mx) * 0.03 - Math.abs(mz) * 0.05));
    }
  }
  mulchGeo.computeVertexNormals();
  const mulchMesh = new THREE.Mesh(mulchGeo, mulchMat);
  mulchMesh.position.set(0.2, 0.24, -1.35);
  mulchMesh.receiveShadow = true;
  fountainGroup.add(mulchMesh);

  // Mossy river pebble edging tucked cleanly behind the coping
  const pebbleTrim = new THREE.Mesh(ensureUv1Copy(new THREE.BoxGeometry(5.55, 0.12, 0.34)), pebblesMat);
  pebbleTrim.position.set(0.62, 0.35, -0.34);
  pebbleTrim.receiveShadow = true;
  fountainGroup.add(pebbleTrim);

  // Pool Edge Coping & Waterline Tiles trimmed cleanly to butt flush into the Curved Brick Spa at x = -2.14!
  const z2CopingCurve = new THREE.Mesh(ensureUv1Copy(new THREE.BoxGeometry(5.54, 0.16, 0.48)), copingMat);
  z2CopingCurve.position.set(0.64, 0.34, -0.02);
  z2CopingCurve.receiveShadow = true;
  z2CopingCurve.castShadow = true;
  fountainGroup.add(z2CopingCurve);

  const z2WaterlineTiles = new THREE.Mesh(ensureUv1Copy(new THREE.BoxGeometry(5.5, 0.44, 0.1)), tileWallMat);
  z2WaterlineTiles.position.set(0.64, 0.08, 0.2);
  fountainGroup.add(z2WaterlineTiles);

  // Stepped brick junction shoulder uniting the flat Zone 2 coping smoothly into the curved Brick Spa!
  const spaJunctionShoulder = new THREE.Mesh(
    ensureUv1Copy(new THREE.BoxGeometry(0.66, 0.46, 0.68)),
    copingMat
  );
  spaJunctionShoulder.position.set(-2.22, 0.26, 0.16);
  spaJunctionShoulder.rotation.y = 0.28;
  spaJunctionShoulder.castShadow = true;
  spaJunctionShoulder.receiveShadow = true;
  fountainGroup.add(spaJunctionShoulder);

  // Carved Wooden Tiki Totem Builder
  const woodFrontMat = registerLmMat(
    new THREE.MeshPhongMaterial({
      map: textures.woodTikiFront,
      lightMap: bakeSet.propLightmap,
      lightMapIntensity: 1.85,
      color: 0xf5c89e,
      emissive: 0x301a0a,
      specular: 0x6c482a,
      shininess: 20,
      flatShading: true,
    }),
    'prop'
  );
  const woodBarkMat = registerLmMat(
    new THREE.MeshPhongMaterial({
      map: textures.woodTikiBark,
      lightMap: bakeSet.propLightmap,
      lightMapIntensity: 1.75,
      color: 0xdca276,
      emissive: 0x261408,
      specular: 0x563820,
      shininess: 14,
      flatShading: true,
    }),
    'prop'
  );

  const createCarvedWoodTiki = (height: number, radius: number): THREE.Group => {
    const g = new THREE.Group();
    const bodyGeo = ensureUv1Copy(new THREE.CylinderGeometry(radius * 0.96, radius * 1.04, height, 12));
    const body = new THREE.Mesh(bodyGeo, woodBarkMat);
    body.position.y = height * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    body.userData = { hitKind: 'wood-fountains' };
    g.add(body);
    interactiveTargets.push(body);

    const faceArcGeo = ensureUv1Copy(
      new THREE.CylinderGeometry(
        radius * 0.99,
        radius * 1.06,
        height * 0.94,
        10,
        1,
        true,
        -Math.PI * 0.42,
        Math.PI * 0.84
      )
    );
    const faceArc = new THREE.Mesh(faceArcGeo, woodFrontMat);
    faceArc.position.y = height * 0.51;
    faceArc.castShadow = true;
    faceArc.receiveShadow = true;
    faceArc.userData = { hitKind: 'wood-fountains' };
    g.add(faceArc);
    interactiveTargets.push(faceArc);

    const brow3d = new THREE.Mesh(new THREE.BoxGeometry(radius * 1.38, 0.14, 0.14), woodBarkMat);
    brow3d.position.set(0, height * 0.72, radius * 0.93);
    const nose3d = new THREE.Mesh(new THREE.BoxGeometry(0.16, height * 0.22, 0.18), woodBarkMat);
    nose3d.position.set(0, height * 0.54, radius * 0.98);
    const nostrilBar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.13, 0.16), woodBarkMat);
    nostrilBar.position.set(0, height * 0.45, radius * 0.96);

    // Carved protruding wooden mouth spout lip + recessed dark spout cavity
    const mouthLip = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.045, 6, 10), woodBarkMat);
    mouthLip.position.set(0, height * 0.34, radius * 0.98);
    const mouthHole = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.15, 8), darkCavernMat);
    mouthHole.rotation.x = Math.PI / 2;
    mouthHole.position.set(0, height * 0.34, radius * 0.94);
    g.add(brow3d, nose3d, nostrilBar, mouthLip, mouthHole);

    return g;
  };

  // Left Taller Wooden Tiki Statue — RICH 4-LAYER VOLUMETRIC FROTHY SPOUT (NOT single-layered, ZERO spa collision!)
  const leftWoodTiki = createCarvedWoodTiki(2.38, 0.41);
  leftWoodTiki.position.set(-1.22, 0.36, -0.62);
  leftWoodTiki.rotation.y = 0.14;
  fountainGroup.add(leftWoodTiki);

  const jetCoreMat = createWaterfallStreamMaterial(textures.waterfallFoam, {
    speed: 2.55,
    opacity: 0.96,
    tintHex: 0xffffff,
    stretchY: 1.75,
  });
  const jetVeilMat = createWaterfallStreamMaterial(textures.waterfallFoam, {
    speed: 2.15,
    opacity: 0.84,
    tintHex: 0xe6fbff,
    stretchY: 1.5,
  });
  const jetSprayMat = createWaterfallStreamMaterial(textures.waterfallFoam, {
    speed: 2.95,
    opacity: 0.72,
    tintHex: 0xf4feff,
    stretchY: 2.8,
    additive: true,
  });
  waterfallMaterials.push(
    { mat: jetCoreMat, kind: 'fountain' },
    { mat: jetVeilMat, kind: 'fountain' },
    { mat: jetSprayMat, kind: 'fountain' }
  );

  // Layer 1: Solid Volumetric Flared 3D Tube Core arcing cleanly from Left Tiki mouth -> open lagoon water!
  const leftJetCorePts = [
    new THREE.Vector3(-1.17, 1.16, -0.2),
    new THREE.Vector3(-1.13, 1.08, 0.36),
    new THREE.Vector3(-1.09, 0.64, 0.94),
    new THREE.Vector3(-1.06, -0.04, 1.36),
  ];
  const jetTubeMesh = new THREE.Mesh(createFlaredSpoutTubeGeometry(leftJetCorePts, 0.085, 0.175, 18, 8), jetCoreMat);
  jetTubeMesh.renderOrder = 6;
  fountainGroup.add(jetTubeMesh);

  // Layer 2: Wide Billowing Outer Aerated Veil + Perpendicular Crossed Volumetric Ribbon!
  const jetVeilPts = [
    new THREE.Vector3(-1.17, 1.19, -0.18),
    new THREE.Vector3(-1.12, 1.12, 0.4),
    new THREE.Vector3(-1.08, 0.68, 1.0),
    new THREE.Vector3(-1.05, -0.05, 1.44),
  ];
  const jetVeilA = new THREE.Mesh(
    createCurvedRibbonGeometry(jetVeilPts, 0.22, 0.64, new THREE.Vector3(0, 1, 0), 16),
    jetVeilMat
  );
  const jetVeilB = new THREE.Mesh(
    createCurvedRibbonGeometry(jetVeilPts, 0.2, 0.48, new THREE.Vector3(1, 0, 0), 16),
    jetVeilMat
  );
  jetVeilA.renderOrder = 6;
  jetVeilB.renderOrder = 6;
  fountainGroup.add(jetVeilA, jetVeilB);

  // Layer 3: Lower Stepped Secondary Frothy Under-Cascade tumbling underneath the main spout!
  const leftUnderCascadePts = [
    new THREE.Vector3(-1.18, 1.07, -0.18),
    new THREE.Vector3(-1.16, 0.86, 0.26),
    new THREE.Vector3(-1.15, 0.44, 0.66),
    new THREE.Vector3(-1.14, -0.04, 0.96),
  ];
  const jetUnderA = new THREE.Mesh(
    createCurvedRibbonGeometry(leftUnderCascadePts, 0.18, 0.56, new THREE.Vector3(0, 0, 1), 14),
    jetVeilMat
  );
  const jetUnderB = new THREE.Mesh(
    createCurvedRibbonGeometry(leftUnderCascadePts, 0.14, 0.36, new THREE.Vector3(1, 0, 0), 14),
    jetCoreMat
  );
  jetUnderA.renderOrder = 6;
  jetUnderB.renderOrder = 6;
  fountainGroup.add(jetUnderA, jetUnderB);

  // Layer 4: 4 Flanking Fine Aerated Spray Arcs bursting out around the main plume!
  [-0.14, -0.06, 0.06, 0.15].forEach((sideSpread, idx) => {
    const sprayPts = [
      new THREE.Vector3(-1.17 + sideSpread * 0.35, 1.15, -0.18),
      new THREE.Vector3(-1.12 + sideSpread * 0.9, 1.05 + (idx % 2) * 0.08, 0.42),
      new THREE.Vector3(-1.06 + sideSpread * 1.45, -0.03, 1.24 + (idx % 2) * 0.22),
    ];
    const sprayMesh = new THREE.Mesh(
      createCurvedRibbonGeometry(sprayPts, 0.032, 0.085, new THREE.Vector3(0, 1, 0), 12),
      jetSprayMat
    );
    sprayMesh.renderOrder = 6;
    fountainGroup.add(sprayMesh);
  });

  // Right Carved Wooden Tiki Statue (Dramatic 14-Stream Graceful Parabolic Water Fan!)
  const rightWoodTiki = createCarvedWoodTiki(1.94, 0.39);
  rightWoodTiki.position.set(1.05, 0.36, -0.88);
  rightWoodTiki.rotation.y = -0.14;
  fountainGroup.add(rightWoodTiki);

  const fanStreamMat = createWaterfallStreamMaterial(textures.waterfallFoam, {
    speed: 3.15,
    opacity: 0.82,
    tintHex: 0xeafcff,
    stretchY: 3.2,
    additive: true,
  });
  waterfallMaterials.push({ mat: fanStreamMat, kind: 'fountain' });

  const streamCount = 14;
  const mouthOrigin = new THREE.Vector3(1.02, 1.02, -0.46);
  const fanLandingPointsWorld: Array<[number, number]> = [];
  for (let s = 0; s < streamCount; s++) {
    const frac = s / (streamCount - 1);
    const fanAng = THREE.MathUtils.lerp(-0.72, 0.96, frac);
    const reach = 2.15 + Math.sin(frac * Math.PI) * 1.25;
    const peakH = 1.56 + Math.sin(frac * Math.PI) * 0.44 + (s % 2) * 0.08;
    const dx = Math.sin(fanAng) * reach;
    const dz = Math.cos(fanAng) * reach;

    const arcPts: THREE.Vector3[] = [];
    for (let k = 0; k <= 10; k++) {
      const t = k / 10;
      const px = mouthOrigin.x + dx * t;
      const pz = mouthOrigin.z + dz * t;
      const py =
        mouthOrigin.y * (1 - t) * (1 - t) +
        2 * (peakH * 1.15) * t * (1 - t) +
        -0.02 * t * t;
      arcPts.push(new THREE.Vector3(px, py, pz));
    }
    const streamMesh = new THREE.Mesh(
      createCurvedRibbonGeometry(arcPts, 0.03, 0.072, new THREE.Vector3(0, 1, 0), 14),
      fanStreamMat
    );
    streamMesh.renderOrder = 6;
    fountainGroup.add(streamMesh);

    const wLand = zoneLocalToWorld(POOL_ZONES.fountains, mouthOrigin.x + dx, 0, mouthOrigin.z + dz);
    fanLandingPointsWorld.push([wLand[0], wLand[2]]);
  }

  // Seamlessly Connected Curved Raised Brick/Travertine Circular Spa (Hot Tub) in Left Foreground!
  const spaGroup = new THREE.Group();
  spaGroup.position.set(-3.48, 0, 1.25);

  const spaOuterWall = new THREE.Mesh(
    ensureUv1Copy(new THREE.CylinderGeometry(1.42, 1.48, 0.72, 24, 1, true)),
    copingMat
  );
  spaOuterWall.position.y = 0.14;
  spaOuterWall.castShadow = true;
  spaOuterWall.receiveShadow = true;

  // Protruding Bullnose Brick Collar Ring for authentic stepped masonry detail!
  const spaBullnoseCollar = new THREE.Mesh(
    ensureUv1Copy(new THREE.CylinderGeometry(1.5, 1.46, 0.12, 24, 1, true)),
    copingMat
  );
  spaBullnoseCollar.position.y = 0.47;
  spaBullnoseCollar.castShadow = true;
  spaBullnoseCollar.receiveShadow = true;

  const spaRimGeo = new THREE.RingGeometry(0.98, 1.5, 24, 2);
  spaRimGeo.rotateX(-Math.PI / 2);
  const sPos = spaRimGeo.attributes.position;
  const sUv = spaRimGeo.attributes.uv;
  for (let i = 0; i < sPos.count; i++) {
    const a = Math.atan2(sPos.getZ(i), sPos.getX(i));
    const r = Math.hypot(sPos.getX(i), sPos.getZ(i));
    sUv.setXY(i, (a / Math.PI) * 5.0, (r - 0.98) * 2.2);
  }
  ensureUv1Copy(spaRimGeo);
  const spaRimTop = new THREE.Mesh(spaRimGeo, copingMat);
  spaRimTop.position.y = 0.53;
  spaRimTop.receiveShadow = true;
  spaRimTop.castShadow = true;

  const spaInnerWall = new THREE.Mesh(
    ensureUv1Copy(new THREE.CylinderGeometry(0.98, 0.98, 0.64, 20, 1, true)),
    tileWallMat
  );
  spaInnerWall.scale.x = -1;
  spaInnerWall.position.y = 0.2;

  const spaWaterMat = new THREE.MeshPhongMaterial({
    map: textures.waterCaustics,
    envMap: bakeSet.envMap,
    reflectivity: 0.45,
    color: 0x3ee8f2,
    emissive: 0x0b5868,
    specular: 0xffffff,
    shininess: 110,
    transparent: true,
    opacity: 0.9,
  });
  envMaterials.push(spaWaterMat);
  const spaWater = new THREE.Mesh(new THREE.CircleGeometry(0.99, 20), spaWaterMat);
  spaWater.rotation.x = -Math.PI / 2;
  spaWater.position.y = 0.41;

  // Recessed stone spillway lip + 2-layer frothy Spa Spillover falling cleanly into open lagoon water!
  const spillLipStone = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.54), tileWallMat);
  spillLipStone.position.set(1.36, 0.49, 0.28);
  spillLipStone.rotation.y = -0.22;

  const spaSpillPts = [
    new THREE.Vector3(1.38, 0.5, 0.26),
    new THREE.Vector3(1.56, 0.25, 0.3),
    new THREE.Vector3(1.66, -0.04, 0.32),
  ];
  const spaSpillOuter = new THREE.Mesh(
    createCurvedRibbonGeometry(spaSpillPts, 0.46, 0.58, new THREE.Vector3(0, 0, 1), 10),
    jetVeilMat
  );
  const spaSpillCore = new THREE.Mesh(
    createCurvedRibbonGeometry(spaSpillPts, 0.28, 0.42, new THREE.Vector3(0, 1, 0), 10),
    jetCoreMat
  );
  spaSpillOuter.renderOrder = 6;
  spaSpillCore.renderOrder = 6;

  spaGroup.add(spaOuterWall, spaBullnoseCollar, spaRimTop, spaInnerWall, spaWater, spillLipStone, spaSpillOuter, spaSpillCore);
  fountainGroup.add(spaGroup);

  // Twin Standing Bamboo Tiki Torches flanking Zone 2 Wooden Tikis (illuminates Tikis & plants in Sunset/Night!)
  for (const [tx, tz, ph] of [
    [-2.38, -0.95, 1.1],
    [2.38, -1.15, 3.4],
  ]) {
    const tPole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.06, 1.95, 6),
      new THREE.MeshPhongMaterial({ map: textures.bambooPoles, flatShading: true })
    );
    tPole.position.set(tx, 1.3, tz);
    tPole.castShadow = true;
    const tFlame = createFlameBundle(textures.glowSprite, 0.62, ph, 'torch', false);
    tFlame.root.position.set(tx, 2.32, tz);
    fountainGroup.add(tPole, tFlame.root);
    flames.push(tFlame.handle);
  }

  // Zone 2 Tropical Botanicals: Upgraded Organic Crimson Bromeliads, 3D Seamless-Skin Pineapples,
  // Bird of Paradise, Red Torch Ginger, Monstera, Hibiscus, Banana Tree & 3 Overarching Queen Palms!
  const bromPositions: Array<[number, number, number]> = [
    [-1.68, -0.34, 0.94],
    [-0.64, -0.36, 1.05],
    [-0.12, -0.46, 1.14],
    [0.36, -0.38, 1.02],
    [0.74, -0.34, 0.96],
    [1.56, -0.42, 1.0],
  ];
  bromPositions.forEach(([bx, bz, sc]) => {
    const brom = createCrossPlanePlant(textures.plantBromeliad, sc * 0.95, sc * 0.98, 2, 0xffffff, foliageMaterials);
    brom.position.set(bx, 0.38, bz);
    brom.rotation.y = bx * 1.4;
    fountainGroup.add(brom);
  });

  // 3D Pineapples (seamless skin + crossed crown & basal leaves!) framing Zone 2 planter!
  const z2PineappleCoords: Array<[number, number, number]> = [
    [-1.92, -0.36, 0.95],
    [1.86, -0.36, 0.98],
    [2.42, -0.58, 0.86],
  ];
  z2PineappleCoords.forEach(([px, pz, sc]) => {
    const pine = createPs2PineapplePlant(textures, sc, true, foliageMaterials);
    pine.position.set(px, 0.36, pz);
    pine.rotation.y = px * 0.9;
    fountainGroup.add(pine);
  });

  // Vivid Bird of Paradise, Red Torch Ginger, Monstera & Red Hibiscus around Zone 2 Tikis!
  const z2Exotics: Array<[THREE.Texture, number, number, number, number]> = [
    [textures.plantBirdOfParadise, -2.14, -0.88, 1.42, 1.56],
    [textures.plantBirdOfParadise, 2.08, -0.86, 1.46, 1.6],
    [textures.plantGingerTorch, -0.32, -1.02, 1.05, 1.38],
    [textures.plantGingerTorch, 1.72, -1.08, 1.05, 1.34],
    [textures.plantMonsteraCross, -2.65, -0.55, 1.48, 1.24],
    [textures.plantHibiscusRed, 2.74, -0.42, 1.4, 1.32],
    [textures.plantAlocasiaCross, -3.15, -1.25, 1.65, 1.55],
  ];
  z2Exotics.forEach(([tex, ex, ez, w, h]) => {
    const pl = createCrossPlanePlant(tex, w, h, 3, 0xffffff, foliageMaterials);
    pl.position.set(ex, 0.36, ez);
    pl.rotation.y = ex * 0.8;
    fountainGroup.add(pl);
  });

  const z2Banana = createPs2BananaTree(textures, 2.55, 1.02, foliageMaterials);
  z2Banana.position.set(-3.62, 0.28, -1.68);
  fountainGroup.add(z2Banana);
  swayingPalms.push(z2Banana);

  const z2PalmSpecs: Array<[number, number, number, number, number, number]> = [
    [-0.85, -1.28, 2.75, -0.14, 0.28, 1.24],
    [0.48, -1.5, 2.98, 0.06, 0.24, 1.28],
    [2.12, -1.44, 2.7, 0.16, 0.22, 1.18],
  ];
  z2PalmSpecs.forEach(([px, pz, h, lx, lz, fsc]) => {
    const p = createPs2PalmTree(textures.woodTikiBark, textures.plantPalmFrond, h, lx, lz, 12, fsc, foliageMaterials);
    p.position.set(px, 0.35, pz);
    fountainGroup.add(p);
    swayingPalms.push(p);
  });

  for (let hx = -3.4; hx <= 3.6; hx += 1.0) {
    const tex = Math.abs(Math.round(hx)) % 3 === 0 ? textures.plantMonsteraCross : textures.plantFernBush;
    const hedge = createCrossPlanePlant(tex, 1.95, 2.32, 3, 0x90d682, foliageMaterials);
    hedge.position.set(hx, 0.32, -2.22 + Math.sin(hx) * 0.18);
    fountainGroup.add(hedge);
  }

  // =========================================================================
  // 4. ZONE 3: SEAMLESS TWO-STORY CASCADING THATCH TIKI HUT, BAMBOO BALCONY/STAIRS,
  //    SWIM-UP SUNKEN BAR WITH DRY PIT & IN-POOL FIRE-PIT ISLAND (IMAGE 3)
  // =========================================================================
  const hutGroup = new THREE.Group();
  hutGroup.position.set(POOL_ZONES.hut.x, POOL_ZONES.hut.y, POOL_ZONES.hut.z);
  hutGroup.rotation.y = POOL_ZONES.hut.yaw;
  scene.add(hutGroup);

  const thatchMat = registerLmMat(
    new THREE.MeshPhongMaterial({
      map: textures.thatchRoof,
      lightMap: bakeSet.thatchLightmap,
      lightMapIntensity: 1.55,
      color: 0xf6e6c8,
      emissive: 0x1e1508,
      flatShading: true,
      side: THREE.DoubleSide,
      shininess: 8,
    }),
    'thatch'
  );
  const thatchFringeMat = new THREE.MeshPhongMaterial({
    map: textures.thatchFringe,
    color: 0xecd8b2,
    emissive: 0x1a1206,
    alphaTest: 0.36,
    side: THREE.DoubleSide,
    flatShading: true,
    shininess: 6,
  });
  foliageMaterials.push(thatchFringeMat);

  const bambooMat = registerLmMat(
    new THREE.MeshPhongMaterial({
      map: textures.bambooPoles,
      lightMap: bakeSet.propLightmap,
      lightMapIntensity: 1.52,
      color: 0xf2d49c,
      emissive: 0x1a1106,
      specular: 0x5c4222,
      shininess: 20,
      flatShading: true,
    }),
    'prop'
  );
  const woodDeckMat = registerLmMat(
    new THREE.MeshPhongMaterial({
      map: textures.woodPlanksDeck,
      lightMap: bakeSet.propLightmap,
      lightMapIntensity: 1.52,
      color: 0xf0d6b4,
      emissive: 0x181008,
      shininess: 16,
      flatShading: true,
    }),
    'prop'
  );
  const lashingMat = registerLmMat(
    new THREE.MeshPhongMaterial({
      map: textures.bambooLashingCap,
      lightMap: bakeSet.propLightmap,
      lightMapIntensity: 1.45,
      color: 0xe6cda0,
      flatShading: true,
      shininess: 8,
    }),
    'prop'
  );
  const stackedStoneMat = registerLmMat(
    new THREE.MeshPhongMaterial({
      map: textures.stackedStone,
      lightMap: bakeSet.propLightmap,
      lightMapIntensity: 1.5,
      color: 0xe6dfd2,
      emissive: 0x161410,
      flatShading: true,
      shininess: 14,
    }),
    'prop'
  );

  // 4a. Grounded Timber Support Columns, Knee Braces & Rope Lashings (ZERO floating posts!)
  const upperDeckY = 2.45;
  const deckColCoords: Array<[number, number, number]> = [
    [-2.75, -0.45, 4.28],
    [-0.35, -0.45, 4.28],
    [-2.75, -2.75, 4.28],
    [-0.35, -2.75, 4.28],
    // Lower swim-up bar roof columns seated solidly on travertine deck plinths
    [0.18, -1.85, 2.75],
    [2.88, -1.62, 2.75],
    [2.64, -0.18, 2.68],
  ];
  deckColCoords.forEach(([px, pz, h]) => {
    const col = new THREE.Mesh(ensureUv1Copy(new THREE.CylinderGeometry(0.145, 0.165, h, 8)), bambooMat);
    col.position.set(px, 0.24 + h * 0.5, pz);
    col.castShadow = true;
    col.receiveShadow = true;
    hutGroup.add(col);

    // Solid stacked-stone plinth seated cleanly into deck
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.28, 8), stackedStoneMat);
    base.position.set(px, 0.32, pz);
    hutGroup.add(base);

    // Woven rope lashing wrap at top eave beam connection
    const topLash = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.22, 8), lashingMat);
    topLash.position.set(px, 0.24 + h - 0.18, pz);
    hutGroup.add(topLash);
  });

  // Diagonal bamboo knee-braces tying upper & lower bar columns smoothly into roof eaves!
  const braceSpecs: Array<[number, number, number, number, number]> = [
    [-2.52, 3.85, -0.45, 0, -0.68],
    [-0.58, 3.85, -0.45, 0, 0.68],
    [0.42, 2.52, -1.85, 0, -0.68],
    [2.64, 2.52, -1.62, 0, 0.68],
    [2.42, 2.48, -0.18, 0, 0.68],
  ];
  braceSpecs.forEach(([bx, by, bz, rx, rz]) => {
    const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.72, 6), bambooMat);
    brace.position.set(bx, by, bz);
    brace.rotation.set(rx, 0, rz);
    hutGroup.add(brace);
  });

  // Upper Balcony Teak Plank Floor Slab + Heavy Fascia Beam
  const upperDeckMesh = new THREE.Mesh(ensureUv1Copy(new THREE.BoxGeometry(2.78, 0.22, 2.58)), woodDeckMat);
  upperDeckMesh.position.set(-1.55, upperDeckY, -1.6);
  upperDeckMesh.castShadow = true;
  upperDeckMesh.receiveShadow = true;
  hutGroup.add(upperDeckMesh);

  // Signature 3D Bamboo X-Cross-Braced Balcony Railings (with CLEAN OPEN STAIRWAY ENTRY on left side!)
  const frontRail = createBambooXPanel(2.42, 1.02, bambooMat, lashingMat, 3);
  frontRail.position.set(-1.55, upperDeckY + 0.1, -0.38);
  const rightRail = createBambooXPanel(2.35, 1.02, bambooMat, lashingMat, 3);
  rightRail.rotation.y = Math.PI / 2;
  rightRail.position.set(-0.3, upperDeckY + 0.1, -1.6);
  const backRail = createBambooXPanel(2.42, 1.02, bambooMat, lashingMat, 3);
  backRail.position.set(-1.55, upperDeckY + 0.1, -2.78);
  // Short rear-left balcony guard rail leaving wide clean doorway (-1.62..-0.42) for the stairs!
  const leftBackRail = createBambooXPanel(1.08, 1.02, bambooMat, lashingMat, 1);
  leftBackRail.rotation.y = Math.PI / 2;
  leftBackRail.position.set(-2.75, upperDeckY + 0.1, -2.22);
  hutGroup.add(frontRail, rightRail, backRail, leftBackRail);

  // Balcony Corner Finial Torch
  const balcTorchPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.035, 0.45, 7), bambooMat);
  balcTorchPole.position.set(-0.32, upperDeckY + 1.32, -0.38);
  const balcFlame = createFlameBundle(textures.glowSprite, 0.54, 2.7, 'torch', false);
  balcFlame.root.position.set(-0.32, upperDeckY + 1.56, -0.38);
  hutGroup.add(balcTorchPole, balcFlame.root);
  flames.push(balcFlame.handle);

  // Seamlessly Connected Teak Plank Staircase Descending from Balcony Doorway -> Wooden Footbridge!
  const stairSteps = 9;
  const stairStart = new THREE.Vector3(-2.76, upperDeckY - 0.06, -1.14);
  const stairEnd = new THREE.Vector3(-4.04, 0.48, 0.88);
  const stairYaw = Math.atan2(stairEnd.x - stairStart.x, stairEnd.z - stairStart.z);
  const stairSideDir = new THREE.Vector3(Math.cos(stairYaw), 0, -Math.sin(stairYaw)).normalize();

  // Flush top stair landing step tying cleanly into the balcony floor
  const topLanding = new THREE.Mesh(ensureUv1Copy(new THREE.BoxGeometry(0.45, 0.16, 1.02)), woodDeckMat);
  topLanding.position.set(-2.92, upperDeckY - 0.02, -1.14);
  hutGroup.add(topLanding);

  for (let s = 0; s < stairSteps; s++) {
    const t = (s + 0.5) / stairSteps;
    const sp = new THREE.Vector3().lerpVectors(stairStart, stairEnd, t);
    const tread = new THREE.Mesh(ensureUv1Copy(new THREE.BoxGeometry(0.96, 0.085, 0.36)), woodDeckMat);
    tread.position.copy(sp);
    tread.rotation.y = stairYaw;
    tread.castShadow = true;
    tread.receiveShadow = true;
    hutGroup.add(tread);
  }

  const stairVec = new THREE.Vector3().subVectors(stairEnd, stairStart);
  const stairLen = stairVec.length();
  const stairMid = new THREE.Vector3().addVectors(stairStart, stairEnd).multiplyScalar(0.5);
  const stairDir = stairVec.clone().normalize();
  const stairQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), stairDir);

  for (const offsetSide of [-0.48, 0.48]) {
    const perp = stairSideDir.clone().multiplyScalar(offsetSide);
    const stringer = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, stairLen + 0.16, 6), bambooMat);
    stringer.position.copy(stairMid).add(perp);
    stringer.quaternion.copy(stairQuat);
    stringer.castShadow = true;

    const handrail = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, stairLen + 0.12, 6), bambooMat);
    handrail.position.copy(stairMid).add(perp).add(new THREE.Vector3(0, 0.9, 0));
    handrail.quaternion.copy(stairQuat);
    handrail.castShadow = true;

    // Grounded vertical newel posts anchoring both top (balcony) and bottom (footbridge) ends!
    const topNewel = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 1.06, 6), bambooMat);
    topNewel.position.copy(stairStart).add(perp).add(new THREE.Vector3(0, 0.48, 0));
    const botNewel = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.066, 1.12, 6), bambooMat);
    botNewel.position.copy(stairEnd).add(perp).add(new THREE.Vector3(0, 0.44, 0));
    const botLash = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.12, 6), lashingMat);
    botLash.position.copy(stairEnd).add(perp).add(new THREE.Vector3(0, 0.9, 0));

    hutGroup.add(stringer, handrail, topNewel, botNewel, botLash);

    for (let k = 0; k < 5; k++) {
      const f = (k + 0.5) / 5;
      const bp = new THREE.Vector3().lerpVectors(stairStart, stairEnd, f).add(perp);
      const picket = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.9, 5), bambooMat);
      picket.position.set(bp.x, bp.y + 0.45, bp.z);
      picket.rotation.z = k % 2 === 0 ? 0.24 : -0.24;
      hutGroup.add(picket);
    }
  }

  // Outdoor Patio BBQ / Counter Cabinet tucked neatly beneath Upper Balcony + fresh tabletop Pineapple!
  const cabinetMat = registerLmMat(
    new THREE.MeshPhongMaterial({
      map: textures.travertineCoping,
      lightMap: bakeSet.propLightmap,
      lightMapIntensity: 1.45,
      color: 0xe6d6bc,
      flatShading: true,
    }),
    'prop'
  );
  const cabinet = new THREE.Mesh(ensureUv1Copy(new THREE.BoxGeometry(1.52, 0.9, 0.72)), cabinetMat);
  cabinet.position.set(-1.65, 0.7, -2.05);
  cabinet.castShadow = true;
  cabinet.receiveShadow = true;
  const bbqGrill = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.24, 0.56),
    new THREE.MeshPhongMaterial({ color: 0x9aa4ac, specular: 0xffffff, shininess: 95, flatShading: true })
  );
  bbqGrill.position.set(-1.35, 1.24, -2.02);
  const bbqPineapple = createPs2PineapplePlant(textures, 0.56, false, foliageMaterials);
  bbqPineapple.position.set(-2.08, 1.15, -1.96);
  hutGroup.add(cabinet, bbqGrill, bbqPineapple);

  // Seamless Teak-Plank Footbridge Seated Directly Under the Bottom of the Stairs!
  const bridgeGroup = new THREE.Group();
  bridgeGroup.position.set(-4.18, 0.42, 1.36);
  bridgeGroup.rotation.y = 0.24;
  const bridgeDeck = new THREE.Mesh(ensureUv1Copy(new THREE.BoxGeometry(2.26, 0.14, 1.18)), woodDeckMat);
  bridgeDeck.castShadow = true;
  bridgeDeck.receiveShadow = true;
  bridgeGroup.add(bridgeDeck);
  for (const [bx, bz] of [
    [-0.95, -0.45],
    [0.95, -0.45],
    [-0.95, 0.45],
    [0.95, 0.45],
  ]) {
    const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.095, 0.65, 6), bambooMat);
    piling.position.set(bx, -0.26, bz);
    bridgeGroup.add(piling);
  }
  const bridgeRailFront = createBambooXPanel(2.14, 0.76, bambooMat, lashingMat, 2);
  bridgeRailFront.position.set(0, 0.06, 0.54);
  bridgeGroup.add(bridgeRailFront);
  hutGroup.add(bridgeGroup);

  // 4b. UNIFIED SEAMLESS TWO-STORY CASCADING GOLDEN PALM-THATCH CHICKEE ROOF (ZERO HARD SEAMS!)
  // Upper Hipped-Dome Chickee Canopy
  const upperThatchGeo = new THREE.ConeGeometry(2.38, 1.68, 18, 4, true);
  const utPos = upperThatchGeo.attributes.position;
  for (let i = 0; i < utPos.count; i++) {
    const ux = utPos.getX(i);
    const uy = utPos.getY(i);
    const uz = utPos.getZ(i);
    const normH = THREE.MathUtils.clamp((uy + 0.84) / 1.68, 0, 1);
    const flare = 1 + (1 - normH) * 0.14;
    const organic = 1 + Math.sin(Math.atan2(uz, ux) * 7.0) * 0.025;
    const yCurve = uy - Math.pow(normH, 2.35) * 0.22;
    utPos.setXYZ(i, ux * flare * organic, yCurve, uz * flare * organic * 0.92);
  }
  upperThatchGeo.computeVertexNormals();
  ensureUv1Copy(upperThatchGeo);
  const upperThatch = new THREE.Mesh(upperThatchGeo, thatchMat);
  upperThatch.position.set(-1.55, 4.92, -1.62);
  upperThatch.castShadow = true;
  upperThatch.receiveShadow = true;
  hutGroup.add(upperThatch);

  // Partial-Arc Upper Shaggy Fringe ONLY around exposed outer left/back/front-left eaves
  // (OMITS the right cascading valley so ZERO fringe ever pokes through the flowing lower slope!)
  const upperFringeGeo = new THREE.CylinderGeometry(
    2.58,
    2.74,
    0.58,
    18,
    1,
    true,
    Math.PI * 0.65,
    Math.PI * 1.38
  );
  const upperFringe = new THREE.Mesh(upperFringeGeo, thatchFringeMat);
  upperFringe.position.set(-1.55, 3.92, -1.62);
  upperFringe.scale.set(1, 1, 0.92);
  hutGroup.add(upperFringe);

  // SINGLE CONTINUOUS ORGANIC CASCADING ROOF SHELL sweeping seamlessly from Upper Peak -> Broad Lower Bar Umbrella!
  // Replaces the old double-overlapping saddle + lower cone seam with one continuous sculpted chickee slope!
  const cascSegU = 26;
  const cascSegV = 16;
  const cVerts: number[] = [];
  const cUvs: number[] = [];
  const cIdxs: number[] = [];
  const lowerCenterX = 1.28;
  const lowerCenterZ = -0.45;
  for (let iv = 0; iv <= cascSegV; iv++) {
    const v = iv / cascSegV; // 0 = high tucked inside upper dome slope -> 1 = wide outer lower drip eave
    const smoothV = v * v * (3 - 2 * v);
    for (let iu = 0; iu <= cascSegU; iu++) {
      const u = iu / cascSegU;
      const ang = THREE.MathUtils.lerp(-Math.PI * 0.85, Math.PI * 0.98, u);

      // Centerline glides seamlessly from upper hut shoulder (-1.05, 5.05, -1.48) -> lower bar dome (1.28, 3.35, -0.45)
      const cx = THREE.MathUtils.lerp(-0.98, lowerCenterX, Math.pow(v, 0.72));
      const cz = THREE.MathUtils.lerp(-1.48, lowerCenterZ, Math.pow(v, 0.78));
      const domePeakY = THREE.MathUtils.lerp(5.12, 3.68, smoothV);

      const radX = THREE.MathUtils.lerp(0.62, 3.12, Math.pow(v, 0.76));
      const radZ = THREE.MathUtils.lerp(0.55, 2.78, Math.pow(v, 0.76));
      const organicWave = 1 + Math.sin(ang * 6.0) * 0.025 * v;

      const px = cx + Math.sin(ang) * radX * organicWave;
      const pz = cz + Math.cos(ang) * radZ * organicWave;
      // Smooth hipped bell-curve drop toward the outer eave (v=1 reaches clean uniform eave y = 2.26!)
      const eaveDrop = Math.pow(v, 1.55) * 1.42;
      const py = domePeakY - eaveDrop;

      cVerts.push(px, py, pz);
      cUvs.push(u * 3.8, v * 2.6);
    }
  }
  for (let iv = 0; iv < cascSegV; iv++) {
    for (let iu = 0; iu < cascSegU; iu++) {
      const a = iv * (cascSegU + 1) + iu;
      const b = a + 1;
      const c = (iv + 1) * (cascSegU + 1) + iu;
      const d = c + 1;
      cIdxs.push(a, c, b, b, c, d);
    }
  }
  const cascGeo = new THREE.BufferGeometry();
  cascGeo.setAttribute('position', new THREE.Float32BufferAttribute(cVerts, 3));
  cascGeo.setAttribute('uv', new THREE.Float32BufferAttribute(cUvs, 2));
  cascGeo.setIndex(cIdxs);
  cascGeo.computeVertexNormals();
  ensureUv1Copy(cascGeo);
  const cascRoof = new THREE.Mesh(cascGeo, thatchMat);
  cascRoof.castShadow = true;
  cascRoof.receiveShadow = true;
  hutGroup.add(cascRoof);

  // Shaggy Alpha-Cutout Drip Fringe cleanly following ONLY the outer lower drip edge!
  const lowerFringe = new THREE.Mesh(
    new THREE.CylinderGeometry(3.04, 3.24, 0.68, 26, 1, true),
    thatchFringeMat
  );
  lowerFringe.position.set(lowerCenterX, 2.02, lowerCenterZ);
  lowerFringe.scale.set(1.0, 1.0, 0.89);
  hutGroup.add(lowerFringe);

  // Interior exposed bamboo rafters tucked neatly underneath the lower bar canopy (zero roof poke-through!)
  for (let r = 0; r < 8; r++) {
    const a = (r / 8) * Math.PI * 2;
    const rafter = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.05, 2.05, 5), bambooMat);
    rafter.position.set(lowerCenterX + Math.sin(a) * 1.02, 2.38, lowerCenterZ + Math.cos(a) * 0.92);
    rafter.rotation.order = 'YXZ';
    rafter.rotation.y = a;
    rafter.rotation.x = 1.34;
    hutGroup.add(rafter);
  }

  // 4 Glowing Woven-Bamboo Resort Hanging Lanterns (Upper Hut, Lower Bar Left/Right & Stair Post!)
  const lanternCoords: Array<[number, number, number, number]> = [
    [0.52, 2.38, 0.46, 0.42],
    [1.92, 2.38, 0.16, 0.42],
    [-1.55, 4.35, -1.45, 0.46],
    [-3.18, 2.24, 0.15, 0.34],
  ];
  lanternCoords.forEach(([lx, ly, lz, cord]) => {
    const { group: lGroup, glassMat } = createWovenLantern(textures, woodBarkMat, cord);
    lGroup.position.set(lx, ly, lz);
    hutGroup.add(lGroup);
    lanternGlassMats.push(glassMat);
  });

  // 4c. Swim-Up Sunken Pool Bar: Solid Dry Interior Pit, Thick Glossy Wet-Granite Top & Fresh Pineapple!
  const barCenter = new THREE.Vector3(1.18, 0, 0.25);

  // Semicircular outer stacked-stone bar wall facing the pool
  const barWallGeo = ensureUv1Copy(
    new THREE.CylinderGeometry(1.34, 1.4, 1.44, 18, 1, false, -Math.PI * 0.58, Math.PI * 1.16)
  );
  const barWall = new THREE.Mesh(barWallGeo, stackedStoneMat);
  barWall.position.set(barCenter.x, -0.18, barCenter.z);
  barWall.castShadow = true;
  barWall.receiveShadow = true;
  hutGroup.add(barWall);

  // SOLID DRY INTERIOR BARTENDER PIT FLOOR (y = +0.08 cleanly above water plane — ZERO water inside bar!)
  const barDryPitFloor = new THREE.Mesh(
    ensureUv1Copy(new THREE.CylinderGeometry(1.26, 1.28, 0.18, 16)),
    copingMat
  );
  barDryPitFloor.position.set(barCenter.x, 0.04, barCenter.z - 0.12);
  barDryPitFloor.receiveShadow = true;
  hutGroup.add(barDryPitFloor);

  // Interior service back-bar credenza shelf receiving dedicated Bar-Local Cycles GI Bake!
  const backBarShelfGeo = assignBarLocalPlanarUv1(new THREE.BoxGeometry(1.62, 0.72, 0.46), barCenter.x + 0.22, barCenter.z - 1.04);
  const backBarShelfMat = new THREE.MeshPhongMaterial({
    map: textures.woodPlanksDeck,
    lightMap: bakeSet.barLocalLightmap,
    lightMapIntensity: 1.65,
    color: 0xe6c8a0,
    emissive: 0x160e06,
    shininess: 16,
    flatShading: true,
  });
  const backBarShelf = new THREE.Mesh(backBarShelfGeo, backBarShelfMat);
  backBarShelf.position.set(barCenter.x + 0.22, 0.46, barCenter.z - 1.04);
  backBarShelf.castShadow = true;
  backBarShelf.receiveShadow = true;
  hutGroup.add(backBarShelf);

  // Thick 3D Extruded Curved Wet-Granite Swim-Up Bar Countertop baked with dedicated 128x128 Bar-Local Cycles Lightmap!
  const barTopMat = new THREE.MeshPhongMaterial({
    map: textures.barGraniteWet,
    lightMap: bakeSet.barLocalLightmap,
    lightMapIntensity: 1.72,
    color: 0xdce8ee,
    envMap: bakeSet.envMap,
    reflectivity: 0.44,
    specular: 0xd8f8ff,
    shininess: 108,
    flatShading: true,
  });
  envMaterials.push(barTopMat);

  const counterShape = new THREE.Shape();
  const cStart = -Math.PI * 0.08;
  const cEnd = Math.PI * 1.08;
  counterShape.absarc(0, 0, 1.5, cStart, cEnd, false);
  counterShape.absarc(0, 0, 0.84, cEnd, cStart, true);
  counterShape.closePath();
  const barTopGeo = new THREE.ExtrudeGeometry(counterShape, {
    depth: 0.095,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.014,
    bevelSegments: 1,
    curveSegments: 18,
  });
  // ExtrudeGeometry sits in XY; rotating +Math.PI/2 around X makes +Y shape arc point toward +Z (poolward)!
  barTopGeo.rotateX(Math.PI / 2);
  assignBarLocalPlanarUv1(barTopGeo, barCenter.x, barCenter.z);
  const barTop = new THREE.Mesh(barTopGeo, barTopMat);
  barTop.position.set(barCenter.x, 0.62, barCenter.z);
  barTop.castShadow = true;
  barTop.receiveShadow = true;
  hutGroup.add(barTop);

  // Handcrafted Low-Fi PS2 Swim-Up Bar Props (30 unique textures + dedicated Bar-Local 6-Bounce Cycles Bake!)
  const barPropsHandles = buildTikiBarProps(hutGroup, textures, bakeSet, initialMood, barCenter);

  // FOUR Crisp Submerged Underwater Pool Bar Stools clearly visible beneath translucent water!
  const stoolMat = new THREE.MeshPhongMaterial({
    map: textures.floorPlaster,
    color: 0x82f0f6,
    emissive: 0x185662,
    specular: 0xd0ffff,
    shininess: 40,
    flatShading: true,
  });
  const stoolTrimMat = new THREE.MeshPhongMaterial({
    color: 0x1a7888,
    emissive: 0x0a3842,
    flatShading: true,
  });
  for (let i = 0; i < 4; i++) {
    const ang = THREE.MathUtils.lerp(-0.9, 0.74, i / 3);
    const sx = barCenter.x + Math.sin(ang) * 1.98;
    const sz = barCenter.z + Math.cos(ang) * 1.98;
    const stoolTop = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.27, 0.14, 12), stoolMat);
    stoolTop.position.set(sx, -0.1, sz);
    const stoolRing = new THREE.Mesh(new THREE.TorusGeometry(0.275, 0.028, 6, 12), stoolTrimMat);
    stoolRing.rotation.x = Math.PI / 2;
    stoolRing.position.set(sx, -0.04, sz);
    const stoolStem = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.74, 8), stoolMat);
    stoolStem.position.set(sx, -0.5, sz);
    hutGroup.add(stoolTop, stoolRing, stoolStem);
  }

  // Curved Submerged Pool Entry Steps on left flank of Swim-Up Bar
  for (let st = 0; st < 3; st++) {
    const step = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15 + st * 0.34, 1.15 + st * 0.34, 0.18, 12, 1, false, -0.2, 1.35),
      stoolMat
    );
    step.position.set(-1.35, -0.16 - st * 0.22, 0.55);
    hutGroup.add(step);
  }

  // Stepped Stacked-Stone Mini Waterfall snugly joined to the left flank of the Swim-Up Bar!
  const miniWfRocks = [
    [-0.36, 0.66, -0.48, 0.68, 0.34, 0.46],
    [-0.36, 0.38, -0.16, 0.74, 0.3, 0.48],
    [-0.36, 0.12, 0.14, 0.78, 0.26, 0.44],
  ];
  miniWfRocks.forEach(([x, y, z, w, h, d]) => {
    const slab = new THREE.Mesh(ensureUv1Copy(new THREE.BoxGeometry(w, h, d)), stackedStoneMat);
    slab.position.set(x, y, z);
    slab.castShadow = true;
    slab.receiveShadow = true;
    hutGroup.add(slab);
  });
  const barCascMat = createWaterfallStreamMaterial(textures.waterfallFoam, {
    speed: 1.75,
    opacity: 0.86,
    tintHex: 0xecfcff,
    stretchY: 1.5,
  });
  waterfallMaterials.push({ mat: barCascMat, kind: 'bar' });
  const barCascPts = [
    new THREE.Vector3(-0.35, 0.8, -0.28),
    new THREE.Vector3(-0.35, 0.46, 0.08),
    new THREE.Vector3(-0.35, -0.02, 0.45),
  ];
  const barCascMesh = new THREE.Mesh(
    createCurvedRibbonGeometry(barCascPts, 0.38, 0.58, new THREE.Vector3(0, 0, 1), 10),
    barCascMat
  );
  barCascMesh.renderOrder = 6;
  hutGroup.add(barCascMesh);

  // 4d. IN-POOL TIERED STONE FIRE-PIT ISLAND WITH GLOWING LAVA BOWL & STARFISH (Image 3!)
  const fireIsland = new THREE.Group();
  fireIsland.position.set(-1.15, 0, 2.35);
  fireIsland.userData = { hitKind: 'fire-pit' };

  const islandSubBase = new THREE.Mesh(
    ensureUv1Copy(new THREE.CylinderGeometry(0.95, 1.12, 0.92, 10)),
    stackedStoneMat
  );
  islandSubBase.position.y = -0.44;
  fireIsland.add(islandSubBase);

  const islandPedestal = new THREE.Mesh(
    ensureUv1Copy(new THREE.CylinderGeometry(0.68, 0.78, 0.92, 10)),
    stackedStoneMat
  );
  islandPedestal.position.set(-0.18, 0.38, -0.08);
  islandPedestal.castShadow = true;
  islandPedestal.receiveShadow = true;
  islandPedestal.userData = { hitKind: 'fire-pit' };
  fireIsland.add(islandPedestal);
  interactiveTargets.push(islandPedestal);

  const pitRim = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.13, 7, 12), stackedStoneMat);
  pitRim.rotation.x = Math.PI / 2;
  pitRim.position.set(-0.18, 0.85, -0.08);
  fireIsland.add(pitRim);

  const pitLavaBed = new THREE.Mesh(new THREE.CircleGeometry(0.54, 12), lavaMat);
  pitLavaBed.rotation.x = -Math.PI / 2;
  pitLavaBed.position.set(-0.18, 0.84, -0.08);
  pitLavaBed.userData = { hitKind: 'fire-pit' };
  fireIsland.add(pitLavaBed);
  interactiveTargets.push(pitLavaBed);

  const pitFire = createFlameBundle(textures.glowSprite, 0.96, 4.1, 'pit', true);
  pitFire.root.position.set(-0.18, 0.84, -0.08);
  fireIsland.add(pitFire.root);
  flames.push(pitFire.handle);

  const islandStep = new THREE.Mesh(
    ensureUv1Copy(new THREE.CylinderGeometry(0.48, 0.56, 0.58, 9)),
    stackedStoneMat
  );
  islandStep.position.set(0.46, 0.24, 0.24);
  islandStep.castShadow = true;
  islandStep.receiveShadow = true;
  fireIsland.add(islandStep);

  const starfishMat = new THREE.MeshPhongMaterial({ color: 0xf4c45c, flatShading: true });
  for (let arm = 0; arm < 5; arm++) {
    const a = (arm / 5) * Math.PI * 2;
    const limb = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.16, 4), starfishMat);
    limb.rotation.z = -Math.PI / 2;
    limb.rotation.y = a;
    limb.position.set(0.46 + Math.cos(a) * 0.06, 0.55, 0.24 + Math.sin(a) * 0.06);
    fireIsland.add(limb);
  }
  hutGroup.add(fireIsland);

  // 4e. Foreground Right Coral-Stone Planter Column + Rich Zone 3 Tropical Botanicals!
  const planterGroup = new THREE.Group();
  planterGroup.position.set(3.08, 0, 2.55);
  const colShaft = new THREE.Mesh(ensureUv1Copy(new THREE.CylinderGeometry(0.32, 0.36, 1.45, 8)), stackedStoneMat);
  colShaft.position.y = 0.28;
  colShaft.castShadow = true;
  const colCap = new THREE.Mesh(ensureUv1Copy(new THREE.BoxGeometry(1.12, 0.24, 1.05)), stackedStoneMat);
  colCap.position.y = 1.05;
  colCap.castShadow = true;
  colCap.receiveShadow = true;
  const flowerCrown = createCrossPlanePlant(textures.plantFlowerVine, 1.65, 1.48, 3, 0xffffff, foliageMaterials);
  flowerCrown.position.set(-0.18, 0.92, 0.05);
  const flowerDrape = createCrossPlanePlant(textures.plantFlowerVine, 1.15, 1.12, 2, 0xffffff, foliageMaterials);
  flowerDrape.position.set(-0.42, 0.48, 0.28);
  planterGroup.add(colShaft, colCap, flowerCrown, flowerDrape);
  hutGroup.add(planterGroup);

  // Bird of Paradise, 3D Pineapple, Red Hibiscus, Monstera, Torch Ginger & Banana Tree framing Zone 3!
  const z3BopLeft = createCrossPlanePlant(textures.plantBirdOfParadise, 1.45, 1.56, 3, 0xffffff, foliageMaterials);
  z3BopLeft.position.set(-3.35, 0.26, 0.32);
  const z3PineappleBridge = createPs2PineapplePlant(textures, 0.98, true, foliageMaterials);
  z3PineappleBridge.position.set(-3.12, 0.26, 1.42);
  const z3HibiscusRight = createCrossPlanePlant(textures.plantHibiscusRed, 1.48, 1.38, 3, 0xffffff, foliageMaterials);
  z3HibiscusRight.position.set(3.75, 0.26, 1.35);
  const z3BopRight = createCrossPlanePlant(textures.plantBirdOfParadise, 1.5, 1.62, 3, 0xffffff, foliageMaterials);
  z3BopRight.position.set(3.55, 0.26, 0.35);
  const z3MonsteraBack = createCrossPlanePlant(textures.plantMonsteraCross, 1.55, 1.35, 3, 0xffffff, foliageMaterials);
  z3MonsteraBack.position.set(3.15, 0.26, -1.92);
  const z3GingerStair = createCrossPlanePlant(textures.plantGingerTorch, 1.15, 1.44, 3, 0xffffff, foliageMaterials);
  z3GingerStair.position.set(-2.98, 0.26, -1.95);
  const z3Banana = createPs2BananaTree(textures, 2.55, 1.0, foliageMaterials);
  z3Banana.position.set(4.15, 0.24, -1.25);
  swayingPalms.push(z3Banana);
  hutGroup.add(z3BopLeft, z3PineappleBridge, z3HibiscusRight, z3BopRight, z3MonsteraBack, z3GingerStair, z3Banana);

  // 4f. Florida-Style Dark Aluminum Screened Pool Enclosure (Lanai Cage) framing Zone 3 Background!
  const lanaiMat = new THREE.MeshPhongMaterial({
    color: 0x242c33,
    specular: 0x627482,
    shininess: 55,
    flatShading: true,
  });
  const screenGlassMat = new THREE.MeshBasicMaterial({
    color: 0x90d0ec,
    transparent: true,
    opacity: 0.06,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const lanaiXs = [-5.1, -2.55, 0.0, 2.55, 5.1];
  const backZ = -3.85;
  const eaveY = 4.95;
  const ridgeY = 7.45;
  const ridgeZ = 1.15;

  lanaiXs.forEach((lx) => {
    const vPost = new THREE.Mesh(new THREE.BoxGeometry(0.11, eaveY, 0.11), lanaiMat);
    vPost.position.set(lx, eaveY * 0.5, backZ);
    hutGroup.add(vPost);

    const pStart = new THREE.Vector3(lx, eaveY, backZ);
    const pEnd = new THREE.Vector3(lx, ridgeY, ridgeZ);
    const rLen = pStart.distanceTo(pEnd);
    const rMid = pStart.clone().add(pEnd).multiplyScalar(0.5);
    const rQuat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      pEnd.clone().sub(pStart).normalize()
    );
    const rafter = new THREE.Mesh(new THREE.BoxGeometry(0.1, rLen, 0.12), lanaiMat);
    rafter.position.copy(rMid);
    rafter.quaternion.copy(rQuat);
    hutGroup.add(rafter);
  });

  [1.8, 3.4, eaveY].forEach((py) => {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(10.35, 0.09, 0.09), lanaiMat);
    beam.position.set(0, py, backZ);
    hutGroup.add(beam);
  });
  [0.35, 0.72, 1.0].forEach((f) => {
    const ry = THREE.MathUtils.lerp(eaveY, ridgeY, f);
    const rz = THREE.MathUtils.lerp(backZ, ridgeZ, f);
    const purlin = new THREE.Mesh(new THREE.BoxGeometry(10.35, 0.09, 0.1), lanaiMat);
    purlin.position.set(0, ry, rz);
    hutGroup.add(purlin);
  });
  const backScreen = new THREE.Mesh(new THREE.PlaneGeometry(10.2, eaveY), screenGlassMat);
  backScreen.position.set(0, eaveY * 0.5, backZ - 0.05);
  hutGroup.add(backScreen);

  // =========================================================================
  // 5. PERIMETER TROPICAL PALMS, FAN PALMS, BANANA TREES, BIRD OF PARADISE,
  //    3D SEAMLESS-SKIN PINEAPPLES & LUSH CROSS-PLANE GARDEN
  // =========================================================================
  const perimPalms: Array<[number, number, number, number, number, number]> = [
    [-9.4, -1.6, 4.4, 0.2, 0.1, 1.05],
    [-10.6, 3.2, 4.2, 0.16, -0.14, 0.96],
    [-2.5, 9.6, 4.3, 0.12, -0.22, 1.02],
    [9.4, -1.2, 4.5, -0.2, 0.1, 1.04],
    [9.2, 5.2, 4.0, -0.18, -0.14, 0.94],
    [0.2, -9.2, 4.8, 0.08, 0.18, 1.08],
  ];
  perimPalms.forEach(([px, pz, h, lx, lz, fsc]) => {
    const palm = createPs2PalmTree(textures.woodTikiBark, textures.plantPalmFrond, h, lx, lz, 10, fsc, foliageMaterials);
    palm.position.set(px, 0.22, pz);
    scene.add(palm);
    swayingPalms.push(palm);
  });

  // Perimeter 3D Fan Palms & Banana Trees adding layered architectural silhouettes (clear of SW Overview sightline!)
  const perimFanPalmA = createPs2FanPalm(textures, 2.7, 1.15, foliageMaterials);
  perimFanPalmA.position.set(-9.6, 0.22, -0.5);
  const perimFanPalmB = createPs2FanPalm(textures, 2.5, 1.08, foliageMaterials);
  perimFanPalmB.position.set(8.6, 0.22, 1.4);
  const perimBananaA = createPs2BananaTree(textures, 2.65, 1.04, foliageMaterials);
  perimBananaA.position.set(-10.2, 0.22, 1.2);
  const perimBananaB = createPs2BananaTree(textures, 2.65, 1.02, foliageMaterials);
  perimBananaB.position.set(-0.9, 0.22, -8.3);
  scene.add(perimFanPalmA, perimFanPalmB, perimBananaA, perimBananaB);
  swayingPalms.push(perimFanPalmA, perimFanPalmB, perimBananaA, perimBananaB);

  // Outer lush crossed-plane (十字法) tropical garden hedge (varied species!)
  const outerHedgeCount = 26;
  const hedgeTextures = [
    textures.plantFernBush,
    textures.plantMonsteraCross,
    textures.plantHibiscusRed,
    textures.plantAlocasiaCross,
    textures.plantFlowerVine,
  ];
  for (let i = 0; i < outerHedgeCount; i++) {
    const ang = (i / outerHedgeCount) * Math.PI * 2;
    const hx = Math.cos(ang) * 11.4;
    const hz = Math.sin(ang) * 11.4;
    if (hx < -4.2 && hz > 4.2) continue;
    const hedge = createCrossPlanePlant(
      hedgeTextures[i % hedgeTextures.length],
      2.65,
      2.35 + (i % 3) * 0.42,
      3,
      i % 2 === 0 ? 0x90d484 : 0x76be72,
      foliageMaterials
    );
    hedge.position.set(hx, 0.2, hz);
    hedge.rotation.y = ang + 0.5;
    scene.add(hedge);
  }

  // Diverse Foreground & Deck Corner Botanical Beds (Bird of Paradise, Pineapples, Monstera, Hibiscus, Alocasia, Torch Ginger!)
  const perimExotics: Array<[number, number, THREE.Texture, number, number]> = [
    [-7.4, 1.6, textures.plantBirdOfParadise, 1.55, 1.68],
    [-6.9, 3.6, textures.plantHibiscusRed, 1.48, 1.38],
    [-5.1, 6.2, textures.plantBirdOfParadise, 1.58, 1.72],
    [-3.6, 6.8, textures.plantMonsteraCross, 1.55, 1.32],
    [-1.6, 7.2, textures.plantAlocasiaCross, 1.68, 1.52],
    [-0.5, -7.2, textures.plantBirdOfParadise, 1.52, 1.66],
    [0.8, -7.1, textures.plantGingerTorch, 1.22, 1.48],
    [7.7, 0.3, textures.plantHibiscusRed, 1.45, 1.36],
    [7.6, -1.9, textures.plantMonsteraCross, 1.56, 1.32],
    [-6.6, 4.9, textures.plantGingerTorch, 1.18, 1.45],
  ];
  perimExotics.forEach(([sx, sz, tex, w, h]) => {
    const plant = createCrossPlanePlant(tex, w, h, 3, 0xffffff, foliageMaterials);
    plant.position.set(sx, 0.24, sz);
    plant.rotation.y = sx * 0.7;
    scene.add(plant);
  });

  // Foreground Deck 3D Seamless-Skin Pineapple Clusters (prominently visible in Overview & Night views!)
  const deckPineapples: Array<[number, number, number]> = [
    [-6.25, 4.15, 1.06],
    [-5.55, 5.45, 0.96],
    [-2.55, 6.95, 1.02],
    [7.15, 0.95, 0.98],
    [0.15, -6.95, 1.04],
  ];
  deckPineapples.forEach(([px, pz, sc]) => {
    const p = createPs2PineapplePlant(textures, sc, true, foliageMaterials);
    p.position.set(px, 0.24, pz);
    p.rotation.y = px * 1.1;
    scene.add(p);
  });

  // Standing SW Deck Bamboo Tiki Torch for warm balanced Sunset & Night foreground glow
  const swTorchPole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 2.05, 6), bambooMat);
  swTorchPole.position.set(-5.8, 1.25, 4.6);
  swTorchPole.castShadow = true;
  const swTorchFlame = createFlameBundle(textures.glowSprite, 0.66, 5.2, 'torch', true);
  swTorchFlame.root.position.set(-5.8, 2.3, 4.6);
  scene.add(swTorchPole, swTorchFlame.root);
  flames.push(swTorchFlame.handle);

  // =========================================================================
  // 6. PS1-STYLE PIXELATED WATER SPLASH CROWNS, EXPANDING FOAM RINGS,
  //    BOUNCING PIXEL DROPLETS & RISING WATERFALL MIST!
  // =========================================================================
  const splashCrownMat = new THREE.MeshBasicMaterial({
    map: textures.splashBurstPs1,
    color: 0xf4feff,
    transparent: true,
    opacity: 0.94,
    alphaTest: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const dropletGeo = new THREE.PlaneGeometry(0.075, 0.075);
  const dropletMat = new THREE.MeshBasicMaterial({
    color: 0xf2feff,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });

  const addPs1SplashAt = (
    wx: number,
    wz: number,
    sizeW: number,
    sizeH: number,
    ringRad: number,
    phase: number,
    zoneTag: Ps1SplashItem['zone'],
    dropletCount = 4
  ) => {
    // 1. Crossed-Plane (十字法) PS1 Pixelated Splash Starburst Crown!
    const crownGroup = new THREE.Group();
    crownGroup.position.set(wx, -0.02, wz);
    const cGeo = new THREE.PlaneGeometry(sizeW, sizeH);
    cGeo.translate(0, sizeH * 0.46, 0);
    for (let p = 0; p < 2; p++) {
      const plane = new THREE.Mesh(cGeo, splashCrownMat);
      plane.rotation.y = (p / 2) * Math.PI + phase * 0.35;
      plane.renderOrder = 7;
      crownGroup.add(plane);
    }
    scene.add(crownGroup);

    // 2. Two staggered expanding PS1 pixelated foam splash rings flat on the choppy water!
    const rings: Ps1SplashItem['rings'] = [];
    for (let r = 0; r < 2; r++) {
      const rMat = new THREE.MeshBasicMaterial({
        map: textures.splashRingPs1,
        color: 0xf0feff,
        transparent: true,
        opacity: 0.85,
        alphaTest: 0.12,
        depthWrite: false,
      });
      const rGeo = new THREE.PlaneGeometry(ringRad * 1.45, ringRad * 1.45);
      rGeo.rotateX(-Math.PI / 2);
      const rMesh = new THREE.Mesh(rGeo, rMat);
      rMesh.position.set(wx, 0.045 + r * 0.008, wz);
      rMesh.renderOrder = 6;
      scene.add(rMesh);
      rings.push({ mesh: rMesh, mat: rMat, phaseOffset: r * 0.5 });
    }

    // 3. Bouncing crisp pixelated PS1 water beads leaping upward from impact!
    const droplets: Ps1SplashItem['droplets'] = [];
    for (let d = 0; d < dropletCount; d++) {
      const dMesh = new THREE.Mesh(dropletGeo, dropletMat);
      dMesh.position.set(wx, 0.06, wz);
      dMesh.renderOrder = 8;
      scene.add(dMesh);
      droplets.push({
        mesh: dMesh,
        angle: (d / dropletCount) * Math.PI * 2 + phase * 1.3,
        reach: ringRad * (0.28 + (d % 3) * 0.14),
        peakH: sizeH * (0.72 + (d % 2) * 0.42),
        phaseOffset: d / dropletCount,
      });
    }

    ps1Splashes.push({
      crownGroup,
      rings,
      droplets,
      baseW: sizeW,
      baseH: sizeH,
      ringScale: ringRad,
      phase,
      zone: zoneTag,
    });
  };

  // Attach vibrant PS1 Splash Crowns + Rings to EVERY ONE of the 16 synchronized WATERFALL_IMPACTS!
  WATERFALL_IMPACTS.forEach((imp, impIdx) => {
    const zoneTag: Ps1SplashItem['zone'] =
      imp.zone === 'grotto'
        ? 'grotto'
        : imp.zone === 'slide'
        ? 'slide'
        : imp.zone === 'bar-cascade'
        ? 'bar'
        : 'fountain';
    const isBig = imp.zone === 'grotto' || imp.zone === 'fountain-jet' || imp.zone === 'slide';
    const isFan = imp.zone === 'fountain-fan';
    addPs1SplashAt(
      imp.x,
      imp.z,
      isBig ? 0.78 : isFan ? 0.44 : 0.54,
      isBig ? 0.58 : isFan ? 0.36 : 0.42,
      isBig ? 1.05 : isFan ? 0.58 : 0.74,
      impIdx * 0.93,
      zoneTag,
      isBig ? 4 : 3
    );
  });

  // Extra crisp individual PS1 micro-splash crowns right where ALL 14 parabolic fan streams hit the water!
  fanLandingPointsWorld.forEach(([fx, fz], idx) => {
    if (idx % 2 === 1) {
      addPs1SplashAt(fx, fz, 0.36, 0.32, 0.46, idx * 0.67 + 2.1, 'fountain', 2);
    }
  });

  // Rising fine mist spray puffs complementing the crisp PS1 splash crowns
  const mistBaseMat = new THREE.SpriteMaterial({
    map: textures.mistSprite,
    color: 0xeaffff,
    transparent: true,
    opacity: 0.4,
    depthWrite: false,
  });

  WATERFALL_IMPACTS.forEach((imp, impIdx) => {
    if (imp.zone === 'fountain-fan' && impIdx % 2 === 1) return;
    const count = imp.zone === 'grotto' || imp.zone === 'fountain-jet' ? 4 : 2;
    const zoneTag: MistParticle['zone'] =
      imp.zone === 'grotto'
        ? 'grotto'
        : imp.zone === 'slide'
        ? 'slide'
        : imp.zone === 'bar-cascade'
        ? 'bar'
        : 'fountain';
    for (let k = 0; k < count; k++) {
      const sp = new THREE.Sprite(mistBaseMat.clone());
      sp.position.set(imp.x, 0.1, imp.z);
      sp.renderOrder = 7;
      scene.add(sp);
      mistParticles.push({
        sprite: sp,
        origin: new THREE.Vector3(imp.x, 0.04, imp.z),
        phase: impIdx * 1.37 + k * 0.85,
        speed: 0.85 + (k % 3) * 0.28,
        spread: imp.radius * 0.24,
        maxH: imp.zone === 'grotto' ? 0.62 : 0.44,
        baseScale: imp.zone === 'grotto' ? 0.42 : 0.3,
        zone: zoneTag,
      });
    }
  });

  // =========================================================================
  // 7. RUNTIME STATE, MOOD SWITCHER (6-BOUNCE CYCLES GI), BAKE VIEW & ANIMATION
  // =========================================================================
  let currentMood: PoolMoodId = initialMood;
  let currentBakeMode: PoolBakePassId = 'combined';
  let fireFlareBoost = 0;
  let slideSurgeBoost = 0;

  const getLightmapGain = (slot: 'world' | 'grotto' | 'thatch' | 'prop', mood: PoolMoodId): number => {
    if (mood === 'night') {
      return slot === 'thatch' ? 2.28 : slot === 'grotto' ? 2.15 : slot === 'prop' ? 2.15 : 1.92;
    }
    if (mood === 'sunset') {
      return slot === 'grotto' ? 1.84 : slot === 'thatch' ? 1.68 : slot === 'prop' ? 1.8 : 1.58;
    }
    return slot === 'grotto' ? 1.72 : slot === 'thatch' ? 1.56 : slot === 'prop' ? 1.72 : 1.5;
  };

  const applyMood = (mood: PoolMoodId, nextBake: TikiPoolCyclesBakeSet) => {
    currentMood = mood;
    const cfg = POOL_MOODS[mood];

    scene.background = new THREE.Color(cfg.fogHex);
    scene.fog = new THREE.Fog(cfg.fogHex, 30, 72);
    skyCapMat.color.setHex(cfg.skyTopHex);
    skyMat.map =
      mood === 'noon' ? textures.skyNoon : mood === 'sunset' ? textures.skySunset : textures.skyNight;
    skyMat.needsUpdate = true;

    hemiLight.color.setHex(cfg.hemiSkyHex);
    hemiLight.groundColor.setHex(cfg.hemiGroundHex);
    hemiLight.intensity = currentBakeMode === 'lightmap' ? 0.16 : cfg.hemiIntensity;

    sunLight.color.setHex(cfg.sunHex);
    sunLight.intensity = currentBakeMode === 'lightmap' ? 0.2 : cfg.sunIntensity;
    sunLight.position.set(cfg.sunDir[0] * 18, cfg.sunDir[1] * 18, cfg.sunDir[2] * 18);

    // Rich warm architectural resort lighting in Sunset & Night (keeps Grotto, Hut, Stairs & Tikis gloriously lit!)
    const lmMute = currentBakeMode === 'lightmap' ? 0.12 : 1.0;
    grottoFillLight.color.setHex(mood === 'noon' ? 0xdff7ff : mood === 'sunset' ? 0xffbb82 : 0xffb262);
    grottoFillLight.intensity = (mood === 'noon' ? 1.25 : mood === 'sunset' ? 1.58 : 2.85) * lmMute;

    woodTikiFillLight.color.setHex(mood === 'noon' ? 0xffe8c8 : mood === 'sunset' ? 0xffae64 : 0xffa64a);
    woodTikiFillLight.intensity = (mood === 'noon' ? 1.45 : mood === 'sunset' ? 1.85 : 3.25) * lmMute;

    barUnderLantern.color.setHex(mood === 'noon' ? 0xffdfa8 : 0xffb656);
    barUnderLantern.intensity = (mood === 'noon' ? 0.8 : mood === 'sunset' ? 1.95 : 3.2) * lmMute;

    upperHutLanternLight.color.setHex(mood === 'noon' ? 0xffe4b2 : 0xffb454);
    upperHutLanternLight.intensity = (mood === 'noon' ? 0.35 : mood === 'sunset' ? 1.75 : 3.05) * lmMute;

    waterBounceLight.intensity = mood === 'noon' ? 0.28 : mood === 'sunset' ? 0.32 : 0.48;
    underwaterLights.forEach((ul) => {
      ul.intensity = cfg.underwaterLightIntensity;
    });

    // Glow woven bamboo hanging lanterns warmly in Sunset & Night!
    lanternGlassMats.forEach((gm) => {
      gm.emissiveIntensity = mood === 'noon' ? 0.38 : mood === 'sunset' ? 1.38 : 2.35;
    });

    // Gentle resort moonlight/bounce fill on cross-plane foliage so plants stay rich & dimensional at Night!
    const folEmissiveHex = mood === 'night' ? 0x10221c : mood === 'sunset' ? 0x120a04 : 0x000000;
    foliageMaterials.forEach((fm) => {
      if (fm !== thatchFringeMat) {
        fm.emissive.setHex(folEmissiveHex);
      } else {
        fm.emissive.setHex(mood === 'night' ? 0x261a0a : 0x181004);
      }
    });

    // Update all 6-Bounce Cycles-baked Lightmaps & Raytraced EnvMaps across the scene
    lightmapMaterials.forEach((entry) => {
      entry.mat.lightMap =
        entry.slot === 'world'
          ? nextBake.worldPlanarLightmap
          : entry.slot === 'grotto'
          ? nextBake.grottoLightmap
          : entry.slot === 'thatch'
          ? nextBake.thatchLightmap
          : nextBake.propLightmap;
      if (currentBakeMode !== 'lightmap') {
        entry.mat.lightMapIntensity = getLightmapGain(entry.slot, mood);
      }
      entry.mat.needsUpdate = true;
    });
    envMaterials.forEach((m) => {
      m.envMap = nextBake.envMap;
      m.needsUpdate = true;
    });

    // Update dedicated Bar-Local 6-Bounce Cycles Lightmaps on bar countertop, back-bar shelf & all bar props!
    barTopMat.lightMap = nextBake.barLocalLightmap;
    backBarShelfMat.lightMap = nextBake.barLocalLightmap;
    if (currentBakeMode !== 'lightmap') {
      barTopMat.lightMapIntensity = mood === 'night' ? 2.15 : mood === 'sunset' ? 1.85 : 1.72;
      backBarShelfMat.lightMapIntensity = mood === 'night' ? 2.1 : mood === 'sunset' ? 1.82 : 1.65;
    }
    barTopMat.needsUpdate = true;
    backBarShelfMat.needsUpdate = true;
    barPropsHandles.applyMood(mood, nextBake);

    waterMaterial.uniforms.tWorldLightmap.value = nextBake.worldPlanarLightmap;
    waterMaterial.uniforms.uShallowColor.value.setHex(cfg.waterShallowHex);
    waterMaterial.uniforms.uDeepColor.value.setHex(cfg.waterDeepHex);
    waterMaterial.uniforms.uCausticTint.value.setHex(cfg.causticTintHex);
    waterMaterial.uniforms.uCausticStrength.value = cfg.causticStrength;
    waterMaterial.uniforms.uSunDir.value.set(...cfg.sunDir).normalize();
    waterMaterial.uniforms.uSunColor.value.setHex(cfg.sunHex);
    waterMaterial.uniforms.uSkyHorizon.value.setHex(cfg.skyHorizonHex);
    waterMaterial.uniforms.uSkyTop.value.setHex(cfg.skyTopHex);
    waterMaterial.uniforms.uFireIntensity.value = cfg.fireIntensity;
    waterMaterial.uniforms.uUnderwaterIntensity.value = cfg.underwaterLightIntensity;

    floorMaterial.uniforms.tWorldLightmap.value = nextBake.worldPlanarLightmap;
    floorMaterial.uniforms.uCausticTint.value.setHex(cfg.causticTintHex);
    floorMaterial.uniforms.uCausticStrength.value = cfg.causticStrength;
  };

  const setBakeViewMode = (mode: PoolBakePassId) => {
    currentBakeMode = mode;
    const modeIdx = mode === 'combined' ? 0 : mode === 'lightmap' ? 1 : 2;
    waterMaterial.uniforms.uBakeViewMode.value = modeIdx;
    floorMaterial.uniforms.uBakeViewMode.value = modeIdx;

    const cfg = POOL_MOODS[currentMood];
    const lmMute = mode === 'lightmap' ? 0.12 : 1.0;
    sunLight.intensity = mode === 'lightmap' ? 0.2 : cfg.sunIntensity;
    hemiLight.intensity = mode === 'lightmap' ? 0.16 : cfg.hemiIntensity;
    grottoFillLight.intensity = (currentMood === 'noon' ? 1.25 : currentMood === 'sunset' ? 1.58 : 2.85) * lmMute;
    woodTikiFillLight.intensity = (currentMood === 'noon' ? 1.45 : currentMood === 'sunset' ? 1.85 : 3.25) * lmMute;
    barUnderLantern.intensity = (currentMood === 'noon' ? 0.8 : currentMood === 'sunset' ? 1.95 : 3.2) * lmMute;
    upperHutLanternLight.intensity = (currentMood === 'noon' ? 0.35 : currentMood === 'sunset' ? 1.75 : 3.05) * lmMute;

    lightmapMaterials.forEach((entry) => {
      if (mode === 'lightmap') {
        entry.mat.map = null;
        entry.mat.color.setHex(0xeef2f4);
        entry.mat.lightMapIntensity = 1.55;
      } else {
        entry.mat.map = entry.baseMap;
        entry.mat.color.copy(entry.baseColor);
        entry.mat.lightMapIntensity = getLightmapGain(entry.slot, currentMood);
      }
      entry.mat.needsUpdate = true;
    });

    if (mode === 'lightmap') {
      barTopMat.map = null;
      barTopMat.color.setHex(0xf2f4f6);
      barTopMat.lightMapIntensity = 1.7;
      backBarShelfMat.map = null;
      backBarShelfMat.color.setHex(0xf2f4f6);
      backBarShelfMat.lightMapIntensity = 1.68;
    } else {
      barTopMat.map = textures.barGraniteWet;
      barTopMat.color.setHex(0xdce8ee);
      barTopMat.lightMapIntensity = currentMood === 'night' ? 2.15 : currentMood === 'sunset' ? 1.85 : 1.72;
      backBarShelfMat.map = textures.woodPlanksDeck;
      backBarShelfMat.color.setHex(0xe6c8a0);
      backBarShelfMat.lightMapIntensity = currentMood === 'night' ? 2.1 : currentMood === 'sunset' ? 1.82 : 1.65;
    }
    barTopMat.needsUpdate = true;
    backBarShelfMat.needsUpdate = true;
    barPropsHandles.setBakeViewMode(mode);
  };

  const triggerClickRipple = (wx: number, wz: number, time: number, strength = 1.0) => {
    waterMaterial.uniforms.uClickRipple.value.set(wx, wz, time, strength);
  };

  const triggerFireFlare = () => {
    fireFlareBoost = 1.4;
  };

  const triggerSlideSurge = () => {
    slideSurgeBoost = 1.35;
  };

  const update = (
    elapsed: number,
    dt: number,
    opts: { flowActive: boolean; slideFlowActive: boolean; mouthFireActive: boolean; firePitActive: boolean }
  ) => {
    fireFlareBoost = Math.max(0, fireFlareBoost - dt * 1.15);
    slideSurgeBoost = Math.max(0, slideSurgeBoost - dt * 0.95);
    barPropsHandles.update(elapsed);

    const flowVal = opts.flowActive ? 1.0 : 0.0;
    const anyFire = opts.mouthFireActive || opts.firePitActive ? 1.0 : 0.0;

    waterMaterial.uniforms.uTime.value = elapsed;
    waterMaterial.uniforms.uFlowActive.value = flowVal;
    waterMaterial.uniforms.uFireActive.value = anyFire;
    floorMaterial.uniforms.uTime.value = elapsed;

    // Animate waterfall & fountain streams
    waterfallMaterials.forEach((entry) => {
      entry.mat.uniforms.uTime.value = elapsed;
      const active =
        entry.kind === 'slide' ? (opts.flowActive && opts.slideFlowActive ? 1 : 0) : flowVal;
      entry.mat.uniforms.uFlowActive.value = active;
      if (entry.kind === 'grotto') {
        entry.mat.uniforms.uFireActive.value = opts.mouthFireActive ? 1 + fireFlareBoost * 0.6 : 0;
      }
      if (entry.kind === 'slide') {
        entry.mat.uniforms.uSpeed.value = 2.35 + slideSurgeBoost * 2.1;
      }
    });

    spaWater.rotation.z = elapsed * 0.08;

    // Subtle organic candlelight flicker on Night architectural lanterns/uplights!
    if (currentBakeMode !== 'lightmap' && currentMood !== 'noon') {
      const flickA = 0.94 + Math.sin(elapsed * 5.8) * 0.06;
      const flickB = 0.94 + Math.cos(elapsed * 6.4 + 1.4) * 0.06;
      const baseWood = currentMood === 'night' ? 3.25 : 1.85;
      const baseBar = currentMood === 'night' ? 3.2 : 1.95;
      const baseUpper = currentMood === 'night' ? 3.05 : 1.75;
      woodTikiFillLight.intensity = baseWood * flickA;
      barUnderLantern.intensity = baseBar * flickB;
      upperHutLanternLight.intensity = baseUpper * flickA;
    }

    // Animate flickering fires
    const cfg = POOL_MOODS[currentMood];
    flames.forEach((f) => {
      const enabled =
        f.kind === 'mouth'
          ? opts.mouthFireActive
          : f.kind === 'pit'
          ? opts.firePitActive
          : true;
      f.group.visible = enabled;
      if (!enabled) return;

      const t = elapsed * 8.2 + f.phase;
      const flicker = 0.88 + Math.sin(t) * 0.14 + Math.cos(t * 1.73) * 0.08;
      const boost = f.kind === 'mouth' || f.kind === 'pit' ? 1 + fireFlareBoost * 0.55 : 1;
      f.group.scale.set(boost, flicker * boost, boost);
      f.group.rotation.y = elapsed * 1.4 + f.phase;
      f.glow.scale.set(
        0.85 * f.baseScale * boost * flicker,
        0.92 * f.baseScale * boost * flicker,
        1
      );
      if (f.light) {
        const moodScale = f.kind === 'torch' ? cfg.torchIntensity : cfg.fireIntensity;
        f.light.intensity = f.baseIntensity * moodScale * flicker * boost;
      }
    });

    // Animate crisp PS1-style pixelated water splash crowns, expanding rings & bouncing droplets!
    // Uses quantized 14fps PS1 animation stepping on the crown burst for unmistakable nostalgic PS1 splash energy!
    const ps1Tick = Math.floor(elapsed * 14.0) / 14.0;
    ps1Splashes.forEach((sp) => {
      const active =
        sp.zone === 'slide' ? opts.flowActive && opts.slideFlowActive : opts.flowActive;
      sp.crownGroup.visible = active;
      sp.rings.forEach((r) => {
        r.mesh.visible = active;
      });
      sp.droplets.forEach((d) => {
        d.mesh.visible = active;
      });
      if (!active) return;

      const pulse = 0.72 + Math.abs(Math.sin(ps1Tick * 7.8 + sp.phase)) * 0.58;
      const spreadXZ = 0.84 + Math.cos(ps1Tick * 6.4 + sp.phase * 1.7) * 0.22;
      sp.crownGroup.scale.set(spreadXZ, pulse, spreadXZ);
      sp.crownGroup.rotation.y = ps1Tick * 1.1 + sp.phase;

      sp.rings.forEach((r) => {
        const cyc = (elapsed * 1.35 + sp.phase * 0.27 + r.phaseOffset) % 1;
        const sc = 0.44 + cyc * 1.04;
        r.mesh.scale.set(sc, 1, sc);
        r.mesh.rotation.y = sp.phase + cyc * 0.4;
        r.mat.opacity = Math.sin(cyc * Math.PI) * 0.86;
      });

      const cx = sp.crownGroup.position.x;
      const cz = sp.crownGroup.position.z;
      sp.droplets.forEach((d) => {
        const cyc = (elapsed * 2.15 + sp.phase * 0.4 + d.phaseOffset) % 1;
        const dist = d.reach * (0.2 + cyc * 1.15);
        const h = Math.sin(cyc * Math.PI) * d.peakH;
        d.mesh.position.set(
          cx + Math.cos(d.angle) * dist,
          0.03 + h,
          cz + Math.sin(d.angle) * dist
        );
        d.mesh.rotation.y = elapsed * 4.0 + d.angle;
        const sc = 0.65 + (1 - cyc) * 0.65;
        d.mesh.scale.set(sc, sc, 1);
      });
    });

    // Animate rising waterfall splash mist sprites
    mistParticles.forEach((mp) => {
      const active =
        mp.zone === 'slide' ? opts.flowActive && opts.slideFlowActive : opts.flowActive;
      mp.sprite.visible = active;
      if (!active) return;

      const cyc = (elapsed * mp.speed + mp.phase) % 1;
      const ang = mp.phase * 4.2 + cyc * 2.1;
      const rad = mp.spread * (0.35 + cyc * 0.95);
      mp.sprite.position.set(
        mp.origin.x + Math.cos(ang) * rad,
        mp.origin.y + Math.sin(cyc * Math.PI) * mp.maxH,
        mp.origin.z + Math.sin(ang) * rad
      );
      const sc = mp.baseScale * (0.55 + cyc * 0.95);
      mp.sprite.scale.set(sc, sc, 1);
      (mp.sprite.material as THREE.SpriteMaterial).opacity = Math.sin(cyc * Math.PI) * 0.46;
    });

    // Gentle tropical trade-wind palm & banana crown sway
    swayingPalms.forEach((palm, idx) => {
      const crown = palm.userData.crown as THREE.Group | undefined;
      if (!crown) return;
      crown.rotation.z = Math.sin(elapsed * 1.15 + idx * 1.3) * 0.05;
      crown.rotation.x = Math.cos(elapsed * 0.85 + idx * 0.9) * 0.036;
    });
  };

  const dispose = () => {
    scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mat) => mat?.dispose());
      } else if ((obj as THREE.Sprite).isSprite) {
        (obj as THREE.Sprite).material?.dispose();
      }
    });
  };

  applyMood(initialMood, bakeSet);

  return {
    waterMesh,
    waterMaterial,
    floorMaterial,
    skyMesh,
    interactiveTargets,
    applyMood,
    setBakeViewMode,
    triggerClickRipple,
    triggerFireFlare,
    triggerSlideSurge,
    update,
    dispose,
  };
}
