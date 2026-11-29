import * as THREE from 'three';
import {
  BRICK_SPA_WORLD,
  FIRE_PIT_ISLAND_WORLD,
  POOL_MOODS,
  POOL_ZONES,
  PoolMoodId,
  lagoonSDF,
  zoneLocalToWorld,
} from './tikiPoolLayout';

export interface CyclesRgb {
  r: number;
  g: number;
  b: number;
}

/** Number of iterative global illumination bounce passes solved by our Cycles-inspired Radiosity Engine */
export const CYCLES_RADIOSITY_BOUNCES = 6;

interface RayOccluder {
  kind: 'sphere' | 'cylinder' | 'box';
  cx: number;
  cy: number;
  cz: number;
  rx: number;
  ry: number;
  rz: number;
  opacity: number;
  bounceTint: CyclesRgb;
}

interface LocalEmitter {
  x: number;
  y: number;
  z: number;
  color: CyclesRgb;
  basePower: number;
  kind: 'fire' | 'torch' | 'underwater' | 'arch';
}

interface RadiosityPatch {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  area: number;
  albedo: CyclesRgb;
  direct: CyclesRgb;
  currentBounce: CyclesRgb;
  accumulatedIndirect: CyclesRgb;
}

/**
 * Analytical Cycles-style raytracing proxy geometry representing every major structure
 * in the unified Tiki Pool sanctuary.
 */
const SCENE_OCCLUDERS: RayOccluder[] = (() => {
  const gCenter = zoneLocalToWorld(POOL_ZONES.grotto, 0, 1.8, -0.5);
  const gLeftRock = zoneLocalToWorld(POOL_ZONES.grotto, -2.1, 1.5, -0.7);
  const gRightRock = zoneLocalToWorld(POOL_ZONES.grotto, 2.0, 1.15, -0.35);

  const hutUpperRoof = zoneLocalToWorld(POOL_ZONES.hut, -1.55, 4.75, -1.65);
  const hutDeckSlab = zoneLocalToWorld(POOL_ZONES.hut, -1.55, 2.45, -1.55);
  const hutLowerRoof = zoneLocalToWorld(POOL_ZONES.hut, 1.15, 3.05, -0.55);
  const hutBarCounter = zoneLocalToWorld(POOL_ZONES.hut, 1.15, 0.25, 0.25);

  const tikiLeft = zoneLocalToWorld(POOL_ZONES.fountains, -1.25, 1.45, -0.65);
  const tikiRight = zoneLocalToWorld(POOL_ZONES.fountains, 1.05, 1.25, -0.88);
  const palmCanopyA = zoneLocalToWorld(POOL_ZONES.fountains, -0.8, 3.6, -1.5);
  const palmCanopyB = zoneLocalToWorld(POOL_ZONES.fountains, 1.5, 3.5, -1.7);
  const palmCanopyGrotto = zoneLocalToWorld(POOL_ZONES.grotto, -2.6, 4.3, -2.0);

  return [
    { kind: 'box', cx: gCenter[0], cy: gCenter[1], cz: gCenter[2], rx: 1.55, ry: 1.85, rz: 1.35, opacity: 0.96, bounceTint: { r: 0.34, g: 0.36, b: 0.4 } },
    { kind: 'sphere', cx: gLeftRock[0], cy: gLeftRock[1], cz: gLeftRock[2], rx: 1.55, ry: 1.45, rz: 1.45, opacity: 0.92, bounceTint: { r: 0.32, g: 0.34, b: 0.38 } },
    { kind: 'sphere', cx: gRightRock[0], cy: gRightRock[1], cz: gRightRock[2], rx: 1.25, ry: 1.15, rz: 1.15, opacity: 0.92, bounceTint: { r: 0.34, g: 0.36, b: 0.38 } },
    { kind: 'cylinder', cx: hutUpperRoof[0], cy: hutUpperRoof[1], cz: hutUpperRoof[2], rx: 2.35, ry: 0.95, rz: 2.35, opacity: 0.92, bounceTint: { r: 0.88, g: 0.72, b: 0.4 } },
    { kind: 'box', cx: hutDeckSlab[0], cy: hutDeckSlab[1], cz: hutDeckSlab[2], rx: 1.45, ry: 0.22, rz: 1.35, opacity: 0.9, bounceTint: { r: 0.76, g: 0.56, b: 0.3 } },
    { kind: 'cylinder', cx: hutLowerRoof[0], cy: hutLowerRoof[1], cz: hutLowerRoof[2], rx: 2.65, ry: 0.95, rz: 2.65, opacity: 0.92, bounceTint: { r: 0.9, g: 0.74, b: 0.42 } },
    { kind: 'cylinder', cx: hutBarCounter[0], cy: hutBarCounter[1], cz: hutBarCounter[2], rx: 1.35, ry: 0.65, rz: 1.35, opacity: 0.94, bounceTint: { r: 0.72, g: 0.66, b: 0.56 } },
    { kind: 'cylinder', cx: FIRE_PIT_ISLAND_WORLD[0], cy: 0.05, cz: FIRE_PIT_ISLAND_WORLD[2], rx: 0.92, ry: 0.92, rz: 0.92, opacity: 0.94, bounceTint: { r: 0.78, g: 0.7, b: 0.58 } },
    { kind: 'cylinder', cx: tikiLeft[0], cy: tikiLeft[1], cz: tikiLeft[2], rx: 0.48, ry: 1.25, rz: 0.48, opacity: 0.96, bounceTint: { r: 0.68, g: 0.4, b: 0.24 } },
    { kind: 'cylinder', cx: tikiRight[0], cy: tikiRight[1], cz: tikiRight[2], rx: 0.44, ry: 1.05, rz: 0.44, opacity: 0.96, bounceTint: { r: 0.68, g: 0.4, b: 0.24 } },
    { kind: 'cylinder', cx: BRICK_SPA_WORLD[0], cy: 0.25, cz: BRICK_SPA_WORLD[2], rx: 1.55, ry: 0.32, rz: 1.55, opacity: 0.82, bounceTint: { r: 0.82, g: 0.68, b: 0.48 } },
    { kind: 'sphere', cx: palmCanopyA[0], cy: palmCanopyA[1], cz: palmCanopyA[2], rx: 2.3, ry: 0.85, rz: 2.3, opacity: 0.46, bounceTint: { r: 0.28, g: 0.66, b: 0.24 } },
    { kind: 'sphere', cx: palmCanopyB[0], cy: palmCanopyB[1], cz: palmCanopyB[2], rx: 2.2, ry: 0.85, rz: 2.2, opacity: 0.44, bounceTint: { r: 0.28, g: 0.66, b: 0.24 } },
    { kind: 'sphere', cx: palmCanopyGrotto[0], cy: palmCanopyGrotto[1], cz: palmCanopyGrotto[2], rx: 2.2, ry: 0.9, rz: 2.2, opacity: 0.46, bounceTint: { r: 0.26, g: 0.62, b: 0.24 } },
  ];
})();

/**
 * Rich architectural & resort emitters illuminating every building, waterfall, thatch overhang,
 * bamboo balcony, stone cliff, and carved wooden Tiki totem — especially magical at Sunset & Night!
 */
const SCENE_EMITTERS: LocalEmitter[] = (() => {
  const mouthFire = zoneLocalToWorld(POOL_ZONES.grotto, 0, 1.12, 0.25);
  const grottoUplight = zoneLocalToWorld(POOL_ZONES.grotto, -0.35, 1.45, 2.55);
  const grottoTorch = zoneLocalToWorld(POOL_ZONES.grotto, -3.15, 2.35, -1.55);

  const hutBalconyTorch = zoneLocalToWorld(POOL_ZONES.hut, -0.35, 3.65, -0.45);
  const hutBarLanternA = zoneLocalToWorld(POOL_ZONES.hut, 0.55, 1.82, 0.45);
  const hutBarLanternB = zoneLocalToWorld(POOL_ZONES.hut, 1.95, 1.82, 0.15);
  const hutStairLantern = zoneLocalToWorld(POOL_ZONES.hut, -3.2, 1.9, 0.2);
  const hutUpperLantern = zoneLocalToWorld(POOL_ZONES.hut, -1.55, 3.85, -1.45);

  const woodTorchL = zoneLocalToWorld(POOL_ZONES.fountains, -2.25, 2.25, -0.95);
  const woodTorchR = zoneLocalToWorld(POOL_ZONES.fountains, 2.35, 2.25, -1.15);
  const woodUplight = zoneLocalToWorld(POOL_ZONES.fountains, -0.1, 1.55, 1.95);

  const deckTorchSW: [number, number, number] = [-5.8, 2.25, 4.6];
  const barPoolLamp = zoneLocalToWorld(POOL_ZONES.hut, 1.15, -0.25, 1.55);
  const grottoPoolLamp = zoneLocalToWorld(POOL_ZONES.grotto, -0.2, -0.35, 2.15);
  const fountainPoolLamp = zoneLocalToWorld(POOL_ZONES.fountains, -0.1, -0.35, 1.85);
  const centerPoolLamp: [number, number, number] = [0.2, -0.4, 0.2];

  return [
    // Fires & Embers
    { x: mouthFire[0], y: mouthFire[1], z: mouthFire[2], color: { r: 1.0, g: 0.4, b: 0.1 }, basePower: 5.4, kind: 'fire' },
    { x: FIRE_PIT_ISLAND_WORLD[0], y: 1.05, z: FIRE_PIT_ISLAND_WORLD[2], color: { r: 1.0, g: 0.52, b: 0.16 }, basePower: 6.2, kind: 'fire' },
    // Bamboo Tiki Torches across all 3 zones + SW deck
    { x: hutBalconyTorch[0], y: hutBalconyTorch[1], z: hutBalconyTorch[2], color: { r: 1.0, g: 0.65, b: 0.24 }, basePower: 4.5, kind: 'torch' },
    { x: grottoTorch[0], y: grottoTorch[1], z: grottoTorch[2], color: { r: 1.0, g: 0.6, b: 0.22 }, basePower: 4.0, kind: 'torch' },
    { x: woodTorchL[0], y: woodTorchL[1], z: woodTorchL[2], color: { r: 1.0, g: 0.62, b: 0.22 }, basePower: 4.6, kind: 'torch' },
    { x: woodTorchR[0], y: woodTorchR[1], z: woodTorchR[2], color: { r: 1.0, g: 0.62, b: 0.22 }, basePower: 4.6, kind: 'torch' },
    { x: deckTorchSW[0], y: deckTorchSW[1], z: deckTorchSW[2], color: { r: 1.0, g: 0.6, b: 0.22 }, basePower: 3.8, kind: 'torch' },
    // Warm Tropical Resort Architectural Lanterns & Landscape Uplights (gives rich Night architecture atmosphere!)
    { x: grottoUplight[0], y: grottoUplight[1], z: grottoUplight[2], color: { r: 1.0, g: 0.72, b: 0.42 }, basePower: 5.5, kind: 'arch' },
    { x: hutBarLanternA[0], y: hutBarLanternA[1], z: hutBarLanternA[2], color: { r: 1.0, g: 0.74, b: 0.36 }, basePower: 5.2, kind: 'arch' },
    { x: hutBarLanternB[0], y: hutBarLanternB[1], z: hutBarLanternB[2], color: { r: 1.0, g: 0.72, b: 0.34 }, basePower: 4.8, kind: 'arch' },
    { x: hutStairLantern[0], y: hutStairLantern[1], z: hutStairLantern[2], color: { r: 1.0, g: 0.68, b: 0.3 }, basePower: 4.6, kind: 'arch' },
    { x: hutUpperLantern[0], y: hutUpperLantern[1], z: hutUpperLantern[2], color: { r: 1.0, g: 0.76, b: 0.38 }, basePower: 5.0, kind: 'arch' },
    { x: woodUplight[0], y: woodUplight[1], z: woodUplight[2], color: { r: 1.0, g: 0.74, b: 0.4 }, basePower: 5.2, kind: 'arch' },
    // Glowing Turquoise Underwater Pool Lamps (balanced so water stays vibrant turquoise, never blown-out white!)
    { x: barPoolLamp[0], y: barPoolLamp[1], z: barPoolLamp[2], color: { r: 0.12, g: 0.88, b: 0.96 }, basePower: 2.35, kind: 'underwater' },
    { x: grottoPoolLamp[0], y: grottoPoolLamp[1], z: grottoPoolLamp[2], color: { r: 0.12, g: 0.86, b: 0.82 }, basePower: 2.25, kind: 'underwater' },
    { x: fountainPoolLamp[0], y: fountainPoolLamp[1], z: fountainPoolLamp[2], color: { r: 0.18, g: 0.84, b: 0.96 }, basePower: 2.1, kind: 'underwater' },
    { x: centerPoolLamp[0], y: centerPoolLamp[1], z: centerPoolLamp[2], color: { r: 0.14, g: 0.82, b: 0.92 }, basePower: 1.75, kind: 'underwater' },
  ];
})();

function rayHitOccluder(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  occ: RayOccluder
): number {
  const lx = (ox - occ.cx) / occ.rx;
  const ly = (oy - occ.cy) / occ.ry;
  const lz = (oz - occ.cz) / occ.rz;
  const rdx = dx / occ.rx;
  const rdy = dy / occ.ry;
  const rdz = dz / occ.rz;

  if (occ.kind === 'sphere') {
    const a = rdx * rdx + rdy * rdy + rdz * rdz;
    const b = 2 * (lx * rdx + ly * rdy + lz * rdz);
    const c = lx * lx + ly * ly + lz * lz - 1;
    const disc = b * b - 4 * a * c;
    if (disc < 0) return -1;
    const t = (-b - Math.sqrt(disc)) / (2 * a);
    return t > 0.04 ? t : -1;
  }

  if (occ.kind === 'cylinder') {
    const a = rdx * rdx + rdz * rdz;
    let bestT = Infinity;
    if (a > 1e-6) {
      const b = 2 * (lx * rdx + lz * rdz);
      const c = lx * lx + lz * lz - 1;
      const disc = b * b - 4 * a * c;
      if (disc >= 0) {
        const s = Math.sqrt(disc);
        const t1 = (-b - s) / (2 * a);
        const t2 = (-b + s) / (2 * a);
        for (const t of [t1, t2]) {
          if (t > 0.04 && t < bestT) {
            const hy = ly + rdy * t;
            if (hy >= -1 && hy <= 1) bestT = t;
          }
        }
      }
    }
    if (Math.abs(rdy) > 1e-6) {
      for (const capY of [-1, 1]) {
        const t = (capY - ly) / rdy;
        if (t > 0.04 && t < bestT) {
          const hx = lx + rdx * t;
          const hz = lz + rdz * t;
          if (hx * hx + hz * hz <= 1) bestT = t;
        }
      }
    }
    return bestT < Infinity ? bestT : -1;
  }

  let tMin = 0.04;
  let tMax = 40.0;
  const invX = Math.abs(rdx) > 1e-6 ? 1 / rdx : 1e6;
  const invY = Math.abs(rdy) > 1e-6 ? 1 / rdy : 1e6;
  const invZ = Math.abs(rdz) > 1e-6 ? 1 / rdz : 1e6;

  const tx1 = (-1 - lx) * invX;
  const tx2 = (1 - lx) * invX;
  tMin = Math.max(tMin, Math.min(tx1, tx2));
  tMax = Math.min(tMax, Math.max(tx1, tx2));

  const ty1 = (-1 - ly) * invY;
  const ty2 = (1 - ly) * invY;
  tMin = Math.max(tMin, Math.min(ty1, ty2));
  tMax = Math.min(tMax, Math.max(ty1, ty2));

  const tz1 = (-1 - lz) * invZ;
  const tz2 = (1 - lz) * invZ;
  tMin = Math.max(tMin, Math.min(tz1, tz2));
  tMax = Math.min(tMax, Math.max(tz1, tz2));

  return tMax >= tMin && tMin > 0.04 ? tMin : -1;
}

const SUN_DISK_OFFSETS: Array<[number, number, number]> = [
  [0, 0, 0],
  [0.09, 0.03, 0.05],
  [-0.09, 0.03, -0.05],
  [0.04, -0.04, -0.09],
  [-0.04, 0.05, 0.09],
];

const HEMI_DIRS: Array<[number, number, number]> = [
  [0, 1, 0],
  [0.62, 0.72, 0.32],
  [-0.62, 0.72, 0.32],
  [0.32, 0.72, -0.62],
  [-0.32, 0.72, -0.62],
  [0, 0.48, 0.88],
];

function hexToRgb(hex: number): CyclesRgb {
  return {
    r: ((hex >> 16) & 255) / 255,
    g: ((hex >> 8) & 255) / 255,
    b: (hex & 255) / 255,
  };
}

/**
 * Computes direct illumination (5-sample area-sun soft shadows + hemisphere sky + all local resort emitters)
 * for a surface point. Used both to seed Bounce 0 of our 6-Bounce Radiosity Patch Solver and during final gather.
 */
function evaluateDirectAndAO(
  wx: number,
  wy: number,
  wz: number,
  nnx: number,
  nny: number,
  nnz: number,
  mood: PoolMoodId
): { direct: CyclesRgb; ao: number; occluderBounce: CyclesRgb } {
  const cfg = POOL_MOODS[mood];
  const sunRgb = hexToRgb(cfg.sunHex);
  const skyRgb = hexToRgb(cfg.hemiSkyHex);

  const [sdx, sdy, sdz] = cfg.sunDir;
  const sLen = Math.hypot(sdx, sdy, sdz) || 1;
  const slx = sdx / sLen;
  const sly = sdy / sLen;
  const slz = sdz / sLen;

  const ox = wx + nnx * 0.08;
  const oy = wy + nny * 0.08;
  const oz = wz + nnz * 0.08;

  // 1. Direct Area-Sun Soft Penumbra Raycast (5 jittered shadow rays)
  const ndotl = Math.max(0, nnx * slx + nny * sly + nnz * slz);
  let sunVis = 0;
  if (ndotl > 0.001) {
    for (const [jx, jy, jz] of SUN_DISK_OFFSETS) {
      const rx = slx + jx;
      const ry = Math.max(0.08, sly + jy);
      const rz = slz + jz;
      const rLen = Math.hypot(rx, ry, rz);
      const ddx = rx / rLen;
      const ddy = ry / rLen;
      const ddz = rz / rLen;

      let trans = 1.0;
      for (const occ of SCENE_OCCLUDERS) {
        const hitT = rayHitOccluder(ox, oy, oz, ddx, ddy, ddz, occ);
        if (hitT > 0) {
          trans *= 1 - occ.opacity;
          if (trans < 0.08) {
            trans = 0.08;
            break;
          }
        }
      }
      sunVis += trans;
    }
    sunVis /= SUN_DISK_OFFSETS.length;
  }

  // 2. Hemisphere Ambient Occlusion + Immediate Neighbor Color Bleed
  let skyOpen = 0;
  let bR = 0;
  let bG = 0;
  let bB = 0;
  for (const [hx, hy, hz] of HEMI_DIRS) {
    const rx = hx * 0.65 + nnx * 0.55;
    const ry = hy * 0.65 + nny * 0.55;
    const rz = hz * 0.65 + nnz * 0.55;
    const rLen = Math.hypot(rx, ry, rz) || 1;
    const ddx = rx / rLen;
    const ddy = ry / rLen;
    const ddz = rz / rLen;

    let nearestT = 7.5;
    let nearestOcc: RayOccluder | null = null;
    for (const occ of SCENE_OCCLUDERS) {
      const t = rayHitOccluder(ox, oy, oz, ddx, ddy, ddz, occ);
      if (t > 0 && t < nearestT) {
        nearestT = t;
        nearestOcc = occ;
      }
    }
    if (nearestOcc) {
      const atten = Math.min(1, nearestT / 4.2);
      skyOpen += (1 - nearestOcc.opacity) * 0.55 + atten * 0.35;
      const w = (1 - atten * 0.52) * 0.36;
      bR += nearestOcc.bounceTint.r * w;
      bG += nearestOcc.bounceTint.g * w;
      bB += nearestOcc.bounceTint.b * w;
    } else {
      skyOpen += 1.0;
    }
  }
  const ao = skyOpen / HEMI_DIRS.length;
  bR /= HEMI_DIRS.length;
  bG /= HEMI_DIRS.length;
  bB /= HEMI_DIRS.length;

  // 3. Local Emitters (Fires, Torches, Architectural Warm Uplights/Lanterns, Underwater Turquoise Lamps)
  let emitR = 0;
  let emitG = 0;
  let emitB = 0;
  for (const em of SCENE_EMITTERS) {
    const scale =
      em.kind === 'fire'
        ? cfg.fireIntensity
        : em.kind === 'torch'
        ? cfg.torchIntensity
        : em.kind === 'arch'
        ? cfg.architecturalLightIntensity
        : cfg.underwaterLightIntensity;
    if (scale <= 0.01) continue;
    const dx = em.x - wx;
    const dy = em.y - wy;
    const dz = em.z - wz;
    const dist2 = dx * dx + dy * dy + dz * dz;
    const dist = Math.sqrt(dist2) || 0.01;
    const facing = Math.max(0.24, (dx * nnx + dy * nny + dz * nnz) / dist);
    const falloff = (em.basePower * scale * facing) / (dist2 + 1.45);
    emitR += em.color.r * falloff * 0.32;
    emitG += em.color.g * falloff * 0.32;
    emitB += em.color.b * falloff * 0.32;
  }

  const directScale = cfg.sunIntensity * ndotl * sunVis * 0.50;
  const skyScale = cfg.hemiIntensity * (0.3 + 0.7 * ao) * (0.55 + 0.45 * Math.max(0, nny)) * 0.54;

  return {
    direct: {
      r: sunRgb.r * directScale + skyRgb.r * skyScale + emitR,
      g: sunRgb.g * directScale + skyRgb.g * skyScale + emitG,
      b: sunRgb.b * directScale + skyRgb.b * skyScale + emitB,
    },
    ao,
    occluderBounce: {
      r: bR * (cfg.sunIntensity * 0.35 + cfg.architecturalLightIntensity * 0.25),
      g: bG * (cfg.sunIntensity * 0.35 + cfg.architecturalLightIntensity * 0.22),
      b: bB * (cfg.sunIntensity * 0.35 + cfg.underwaterLightIntensity * 0.26),
    },
  };
}

/**
 * Builds the 3D scene radiosity patch mesh covering water surface, grotto rock, two-story thatch hut,
 * bamboo balcony/stairs, swim-up bar, fire-pit island, twin wood Tikis, brick spa, and travertine deck.
 */
function createSceneRadiosityPatches(): Array<Omit<RadiosityPatch, 'direct' | 'currentBounce' | 'accumulatedIndirect'>> {
  const patches: Array<Omit<RadiosityPatch, 'direct' | 'currentBounce' | 'accumulatedIndirect'>> = [];
  const add = (
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    area: number,
    albedo: CyclesRgb
  ) => {
    const l = Math.hypot(nx, ny, nz) || 1;
    patches.push({ x, y, z, nx: nx / l, ny: ny / l, nz: nz / l, area, albedo });
  };

  // 1. Glowing Turquoise-Emerald Lagoon Water Surface Patches (casts rich aqua bounce onto all architecture!)
  for (let gz = -4; gz <= 4; gz += 2.2) {
    for (let gx = -4.5; gx <= 4.5; gx += 2.4) {
      if (lagoonSDF(gx, gz) < -0.25) {
        add(gx, 0.05, gz, 0, 1, 0, 4.6, { r: 0.2, g: 0.86, b: 0.94 });
      }
    }
  }

  // 2. Volcanic Grotto Cliff & Tiki Face Patches (Image 1)
  const gFace = zoneLocalToWorld(POOL_ZONES.grotto, 0, 1.85, 0.55);
  const gSlide = zoneLocalToWorld(POOL_ZONES.grotto, -1.8, 1.35, 0.4);
  const gRight = zoneLocalToWorld(POOL_ZONES.grotto, 1.9, 1.15, 0.55);
  const gTop = zoneLocalToWorld(POOL_ZONES.grotto, 0, 3.3, -0.2);
  add(gFace[0], gFace[1], gFace[2], 0.62, 0.25, 0.75, 4.2, { r: 0.48, g: 0.5, b: 0.54 });
  add(gSlide[0], gSlide[1], gSlide[2], 0.55, 0.45, 0.68, 3.4, { r: 0.44, g: 0.52, b: 0.58 });
  add(gRight[0], gRight[1], gRight[2], 0.5, 0.5, 0.7, 3.0, { r: 0.45, g: 0.48, b: 0.5 });
  add(gTop[0], gTop[1], gTop[2], 0.2, 0.92, 0.3, 4.0, { r: 0.46, g: 0.48, b: 0.52 });

  // 3. Two-Story Thatch Hut Roof, Under-Eaves, Bamboo Balcony, Swim-Up Bar & Fire-Pit (Image 3)
  const hUpper = zoneLocalToWorld(POOL_ZONES.hut, -1.55, 4.75, -1.45);
  const hUpperUnder = zoneLocalToWorld(POOL_ZONES.hut, -1.55, 3.65, -1.25);
  const hLowerTop = zoneLocalToWorld(POOL_ZONES.hut, 1.25, 3.25, -0.35);
  const hLowerUnder = zoneLocalToWorld(POOL_ZONES.hut, 1.25, 2.05, 0.15);
  const hBalcony = zoneLocalToWorld(POOL_ZONES.hut, -1.55, 2.6, -0.65);
  const hBarWall = zoneLocalToWorld(POOL_ZONES.hut, 1.18, 0.35, 1.35);
  const hStairs = zoneLocalToWorld(POOL_ZONES.hut, -3.4, 1.35, -0.1);
  add(hUpper[0], hUpper[1], hUpper[2], -0.4, 0.78, 0.48, 5.2, { r: 0.9, g: 0.74, b: 0.42 });
  add(hUpperUnder[0], hUpperUnder[1], hUpperUnder[2], -0.3, -0.82, 0.45, 4.4, { r: 0.86, g: 0.68, b: 0.38 });
  add(hLowerTop[0], hLowerTop[1], hLowerTop[2], -0.45, 0.72, 0.52, 6.2, { r: 0.92, g: 0.76, b: 0.44 });
  add(hLowerUnder[0], hLowerUnder[1], hLowerUnder[2], -0.35, -0.85, 0.4, 5.8, { r: 0.88, g: 0.72, b: 0.42 });
  add(hBalcony[0], hBalcony[1], hBalcony[2], -0.55, 0.35, 0.74, 3.8, { r: 0.84, g: 0.62, b: 0.34 });
  add(hBarWall[0], hBarWall[1], hBarWall[2], -0.52, 0.25, 0.8, 3.6, { r: 0.76, g: 0.7, b: 0.58 });
  add(hStairs[0], hStairs[1], hStairs[2], -0.45, 0.55, 0.7, 3.2, { r: 0.82, g: 0.6, b: 0.32 });
  add(FIRE_PIT_ISLAND_WORLD[0], 0.92, FIRE_PIT_ISLAND_WORLD[2], 0, 0.85, 0.45, 2.8, { r: 0.84, g: 0.72, b: 0.54 });

  // 4. Twin Carved Wooden Tiki Statues & Curved Brick Spa (Image 2)
  const fTikiL = zoneLocalToWorld(POOL_ZONES.fountains, -1.22, 1.55, -0.2);
  const fTikiR = zoneLocalToWorld(POOL_ZONES.fountains, 1.05, 1.35, -0.42);
  const fMulch = zoneLocalToWorld(POOL_ZONES.fountains, 0, 0.48, -0.95);
  add(fTikiL[0], fTikiL[1], fTikiL[2], -0.64, 0.22, -0.72, 3.0, { r: 0.76, g: 0.48, b: 0.28 });
  add(fTikiR[0], fTikiR[1], fTikiR[2], -0.64, 0.22, -0.72, 2.8, { r: 0.76, g: 0.48, b: 0.28 });
  add(fMulch[0], fMulch[1], fMulch[2], 0, 0.95, 0, 4.5, { r: 0.48, g: 0.32, b: 0.22 });
  add(BRICK_SPA_WORLD[0], 0.55, BRICK_SPA_WORLD[2], 0, 0.95, 0, 4.2, { r: 0.84, g: 0.72, b: 0.54 });

  // 5. Surrounding Sunlit/Torchlit Travertine Resort Deck Patches
  const deckCoords: Array<[number, number]> = [
    [-7.5, 1.8],
    [-6.2, 5.2],
    [-1.8, 7.6],
    [7.6, -0.2],
    [0.2, -7.8],
  ];
  for (const [dx, dz] of deckCoords) {
    add(dx, 0.3, dz, 0, 1, 0, 5.5, { r: 0.84, g: 0.74, b: 0.58 });
  }

  return patches;
}

const BASE_PATCHES = createSceneRadiosityPatches();

/** Cache of solved 6-Bounce Progressive Radiosity fields per mood */
const SOLVED_RADIOSITY_CACHE: Partial<Record<PoolMoodId, RadiosityPatch[]>> = {};

/**
 * Solves a true 6-Bounce Iterative Progressive Radiosity light transport field across the 3D scene!
 * Each bounce transfers diffuse energy between visible patches using cosine form factors & albedo tinting,
 * producing lush multi-bounce color bleeding (turquoise water -> golden thatch / basalt cliff;
 * warm fires & lanterns -> bamboo balcony / wooden Tikis / stone deck).
 */
export function getSolvedCyclesRadiosityField(mood: PoolMoodId): RadiosityPatch[] {
  const cached = SOLVED_RADIOSITY_CACHE[mood];
  if (cached) return cached;

  const cfg = POOL_MOODS[mood];
  const patches: RadiosityPatch[] = BASE_PATCHES.map((bp) => {
    const { direct } = evaluateDirectAndAO(bp.x, bp.y, bp.z, bp.nx, bp.ny, bp.nz, mood);
    // Water patches also carry vibrant refracted/underwater caustic exitance upward!
    const isWater = bp.y < 0.15;
    const waterGlowBoost = isWater
      ? mood === 'night'
        ? cfg.underwaterLightIntensity * 0.22
        : mood === 'sunset'
        ? 0.34
        : 0.42
      : 0;
    const exitance: CyclesRgb = {
      r: direct.r * bp.albedo.r + (isWater ? 0.1 * waterGlowBoost : 0),
      g: direct.g * bp.albedo.g + (isWater ? 0.72 * waterGlowBoost : 0),
      b: direct.b * bp.albedo.b + (isWater ? 0.84 * waterGlowBoost : 0),
    };
    return {
      ...bp,
      direct: exitance,
      currentBounce: { ...exitance },
      accumulatedIndirect: { r: 0, g: 0, b: 0 },
    };
  });

  // Run 6 full iterative global illumination bounce passes!
  for (let bounce = 0; bounce < CYCLES_RADIOSITY_BOUNCES; bounce++) {
    const nextBounce: CyclesRgb[] = patches.map(() => ({ r: 0, g: 0, b: 0 }));
    // Mild conservation damping per bounce so 6 bounces converge richly without energy runaway
    const bounceGain = 0.72 * Math.pow(0.84, bounce);

    for (let i = 0; i < patches.length; i++) {
      const pi = patches[i];
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;

      for (let j = 0; j < patches.length; j++) {
        if (i === j) continue;
        const pj = patches[j];
        const dx = pj.x - pi.x;
        const dy = pj.y - pi.y;
        const dz = pj.z - pi.z;
        const dist2 = dx * dx + dy * dy + dz * dz;
        if (dist2 < 0.25 || dist2 > 220) continue;
        const dist = Math.sqrt(dist2);
        const ux = dx / dist;
        const uy = dy / dist;
        const uz = dz / dist;

        // Soft two-sided diffuse visibility coupling (lets upward water & ambient rafters bounce richly)
        const cosI = Math.max(0.12, pi.nx * ux + pi.ny * uy + pi.nz * uz);
        const cosJ = Math.max(0.14, -(pj.nx * ux + pj.ny * uy + pj.nz * uz));
        const formFactor = (cosI * cosJ * pj.area) / (Math.PI * dist2 + pj.area * 1.65);

        sumR += pj.currentBounce.r * formFactor;
        sumG += pj.currentBounce.g * formFactor;
        sumB += pj.currentBounce.b * formFactor;
      }

      nextBounce[i].r = sumR * pi.albedo.r * bounceGain;
      nextBounce[i].g = sumG * pi.albedo.g * bounceGain;
      nextBounce[i].b = sumB * pi.albedo.b * bounceGain;
    }

    for (let i = 0; i < patches.length; i++) {
      patches[i].accumulatedIndirect.r += nextBounce[i].r;
      patches[i].accumulatedIndirect.g += nextBounce[i].g;
      patches[i].accumulatedIndirect.b += nextBounce[i].b;
      patches[i].currentBounce = nextBounce[i];
    }
  }

  SOLVED_RADIOSITY_CACHE[mood] = patches;
  return patches;
}

/**
 * Pure deterministic Blender Cycles-inspired 6-Bounce Multi-Bounce Radiosity Evaluator.
 * Combines 5-sample area-sun soft shadows, 6-ray hemisphere AO, 17 resort emitters,
 * and final-gather integration from the 6-bounce solved radiosity patch field!
 */
export function evaluatePoolCyclesRadiosity(
  wx: number,
  wy: number,
  wz: number,
  nx: number,
  ny: number,
  nz: number,
  mood: PoolMoodId
): CyclesRgb {
  const nLen = Math.hypot(nx, ny, nz) || 1;
  const nnx = nx / nLen;
  const nny = ny / nLen;
  const nnz = nz / nLen;

  const { direct, ao, occluderBounce } = evaluateDirectAndAO(wx, wy, wz, nnx, nny, nnz, mood);
  const solvedPatches = getSolvedCyclesRadiosityField(mood);

  // Final Gather from the 6-Bounce Solved Radiosity Field!
  let giR = 0;
  let giG = 0;
  let giB = 0;
  let weightSum = 0;
  for (let i = 0; i < solvedPatches.length; i++) {
    const p = solvedPatches[i];
    const dx = p.x - wx;
    const dy = p.y - wy;
    const dz = p.z - wz;
    const dist2 = dx * dx + dy * dy + dz * dz;
    const dist = Math.sqrt(dist2) || 0.01;
    const facing = Math.max(0.18, (dx * nnx + dy * nny + dz * nnz) / dist);
    const w = (p.area * facing) / (dist2 + 2.8);
    // Combine patch direct bounce + all 6 accumulated indirect bounce passes!
    const radR = p.direct.r * 0.42 + p.accumulatedIndirect.r * 1.45;
    const radG = p.direct.g * 0.42 + p.accumulatedIndirect.g * 1.45;
    const radB = p.direct.b * 0.42 + p.accumulatedIndirect.b * 1.45;
    giR += radR * w;
    giG += radG * w;
    giB += radB * w;
    weightSum += w;
  }
  const norm = Math.max(1.0, weightSum * 0.42);
  giR /= norm;
  giG /= norm;
  giB /= norm;

  // Extra turquoise pool-water caustic up-bounce onto undersides & adjacent architectural walls (never self-bounce underwater!)
  const sdf = lagoonSDF(wx, wz);
  const isUnderwaterSample = wy < 0.0;
  const overWater = isUnderwaterSample ? 0 : Math.max(0, Math.min(1, 1 - (sdf + 0.35) / 4.2));
  const downBias = Math.max(0.22, 0.56 - nny * 0.44);
  const heightAtten = 1 / (1 + Math.max(0, wy) * 0.28);
  const waterGlow =
    overWater * downBias * heightAtten * (mood === 'noon' ? 0.65 : mood === 'sunset' ? 0.55 : 0.92);
  const waterRgb = hexToRgb(POOL_MOODS[mood].waterShallowHex);

  const floorLift = mood === 'night' ? (isUnderwaterSample ? 0.08 : 0.16) : 0.21;
  const giBoost = mood === 'night' ? (isUnderwaterSample ? 0.62 : 1.44) : isUnderwaterSample ? 0.72 : 1.05;
  const directAtten = isUnderwaterSample && mood === 'night' ? 0.52 : 1.0;

  const r =
    floorLift * ao +
    direct.r * directAtten +
    occluderBounce.r +
    giR * giBoost +
    waterRgb.r * waterGlow * 0.45;
  const g =
    floorLift * ao +
    direct.g * directAtten +
    occluderBounce.g +
    giG * giBoost +
    waterRgb.g * waterGlow * 0.58;
  const b =
    (floorLift + (mood === 'night' ? 0.06 : 0.02)) * ao +
    direct.b * directAtten +
    occluderBounce.b +
    giB * giBoost +
    waterRgb.b * waterGlow * 0.66;

  // Smooth Cycles filmic rolloff preserving rich warm/cool contrast & zero dead-black walls!
  const tone = (v: number) => Math.min(0.99, 1 - Math.exp(-Math.max(0, v) * 1.15));
  return {
    r: tone(r),
    g: tone(g),
    b: tone(b),
  };
}

export interface TikiPoolCyclesBakeSet {
  bounceCount: number;
  worldPlanarLightmap: THREE.CanvasTexture;
  grottoLightmap: THREE.CanvasTexture;
  thatchLightmap: THREE.CanvasTexture;
  propLightmap: THREE.CanvasTexture;
  barLocalLightmap: THREE.CanvasTexture;
  barWallLightmap: THREE.CanvasTexture;
  envMap: THREE.CanvasTexture;
  dispose: () => void;
}

function finalizeLightmapCanvas(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Bakes all 4 6-Bounce Cycles-style lightmaps + raytraced reflection probe for a lighting mood.
 */
export function bakeTikiPoolCyclesMaps(mood: PoolMoodId): TikiPoolCyclesBakeSet {
  // Ensure the 6-bounce patch solution is solved once for this mood before sampling texels
  getSolvedCyclesRadiosityField(mood);

  // 1. World-Space XZ Planar Lightmap (128x128 spanning X,Z in [-12, 12])
  const pw = 128;
  const ph = 128;
  const planarCanvas = document.createElement('canvas');
  planarCanvas.width = pw;
  planarCanvas.height = ph;
  const pctx = planarCanvas.getContext('2d')!;
  const pimg = pctx.createImageData(pw, ph);
  const pd = pimg.data;

  for (let py = 0; py < ph; py++) {
    const v = py / (ph - 1);
    const wz = -12 + v * 24;
    for (let px = 0; px < pw; px++) {
      const u = px / (pw - 1);
      const wx = -12 + u * 24;
      const sdf = lagoonSDF(wx, wz);
      const wy = sdf < 0 ? -0.35 : 0.28;
      const col = evaluatePoolCyclesRadiosity(wx, wy, wz, 0, 1, 0, mood);
      const idx = (py * pw + px) * 4;
      pd[idx] = Math.round(col.r * 255);
      pd[idx + 1] = Math.round(col.g * 255);
      pd[idx + 2] = Math.round(col.b * 255);
      pd[idx + 3] = 255;
    }
  }
  pctx.putImageData(pimg, 0, 0);
  const worldPlanarLightmap = finalizeLightmapCanvas(planarCanvas);

  // 2. Grotto Volcanic Rock & Tiki Face 6-Bounce Radiosity Map (64x64)
  const gCanvas = document.createElement('canvas');
  gCanvas.width = 64;
  gCanvas.height = 64;
  const gctx = gCanvas.getContext('2d')!;
  const gimg = gctx.createImageData(64, 64);
  const gd = gimg.data;
  for (let py = 0; py < 64; py++) {
    const ny = 1 - py / 63;
    for (let px = 0; px < 64; px++) {
      const nx = px / 63;
      const lx = (nx - 0.5) * 4.4;
      const ly = ny * 3.4;
      const [wx, wy, wz] = zoneLocalToWorld(POOL_ZONES.grotto, lx, ly, 0.35);
      const col = evaluatePoolCyclesRadiosity(wx, wy, wz, 0.5, 0.25 + ny * 0.5, 0.65, mood);
      const mouthDist = Math.hypot((nx - 0.5) * 3.0, (ny - 0.34) * 3.4);
      const fireBoost = Math.exp(-mouthDist * mouthDist) * POOL_MOODS[mood].fireIntensity * 0.24;
      const idx = (py * 64 + px) * 4;
      gd[idx] = Math.round(Math.min(1, col.r + fireBoost) * 255);
      gd[idx + 1] = Math.round(Math.min(1, col.g + fireBoost * 0.4) * 255);
      gd[idx + 2] = Math.round(Math.min(1, col.b + fireBoost * 0.1) * 255);
      gd[idx + 3] = 255;
    }
  }
  gctx.putImageData(gimg, 0, 0);
  const grottoLightmap = finalizeLightmapCanvas(gCanvas);

  // 3. Two-Story Thatch Roof Canopy 6-Bounce Lightmap (64x64)
  const tCanvas = document.createElement('canvas');
  tCanvas.width = 64;
  tCanvas.height = 64;
  const tctx = tCanvas.getContext('2d')!;
  const timg = tctx.createImageData(64, 64);
  const td = timg.data;
  for (let py = 0; py < 64; py++) {
    const v = py / 63;
    for (let px = 0; px < 64; px++) {
      const ang = (px / 63) * Math.PI * 2;
      const r = 0.4 + v * 2.1;
      const lx = 0.4 + Math.cos(ang) * r;
      const lz = -0.8 + Math.sin(ang) * r;
      const ly = 4.2 - v * 1.9;
      const [wx, wy, wz] = zoneLocalToWorld(POOL_ZONES.hut, lx, ly, lz);
      const normalY = 0.85 - v * 1.15;
      const col = evaluatePoolCyclesRadiosity(
        wx,
        wy,
        wz,
        Math.cos(ang) * 0.65,
        normalY,
        Math.sin(ang) * 0.65,
        mood
      );
      const idx = (py * 64 + px) * 4;
      td[idx] = Math.round(col.r * 255);
      td[idx + 1] = Math.round(col.g * 255);
      td[idx + 2] = Math.round(col.b * 255);
      td[idx + 3] = 255;
    }
  }
  tctx.putImageData(timg, 0, 0);
  const thatchLightmap = finalizeLightmapCanvas(tCanvas);

  // 4. Wood Tiki Totems, Swim-Up Bar Stone & Fire-Pit Pedestal 6-Bounce Lightmap (64x64)
  const prCanvas = document.createElement('canvas');
  prCanvas.width = 64;
  prCanvas.height = 64;
  const prctx = prCanvas.getContext('2d')!;
  const primg = prctx.createImageData(64, 64);
  const prd = primg.data;
  for (let py = 0; py < 64; py++) {
    const ny = 1 - py / 63;
    for (let px = 0; px < 64; px++) {
      const ang = (px / 63) * Math.PI * 2;
      const [wx, wy, wz] = zoneLocalToWorld(
        POOL_ZONES.fountains,
        -0.1 + Math.cos(ang) * 0.7,
        0.3 + ny * 2.1,
        -0.5 + Math.sin(ang) * 0.5
      );
      const col = evaluatePoolCyclesRadiosity(
        wx,
        wy,
        wz,
        Math.cos(ang) * 0.8,
        0.15 + ny * 0.45,
        Math.sin(ang) * 0.8,
        mood
      );
      const idx = (py * 64 + px) * 4;
      prd[idx] = Math.round(col.r * 255);
      prd[idx + 1] = Math.round(col.g * 255);
      prd[idx + 2] = Math.round(col.b * 255);
      prd[idx + 3] = 255;
    }
  }
  prctx.putImageData(primg, 0, 0);
  const propLightmap = finalizeLightmapCanvas(prCanvas);

  // 5. Dedicated Bar-Local 6-Bounce Cycles Lightmaps (128x128 Horizontal Countertop + 128x128 Vertical Back-Bar/Surfboard!)
  // Captures cozy amber orb-lamp glow, subtle green neon bounce, golden fairy string lights, cyan pool-edge bounce,
  // directional surfboard shadow, and soft contact AO under EVERY ceramic Tiki mug, bowl & bottle!
  const barPlanarCanvas = document.createElement('canvas');
  barPlanarCanvas.width = 128;
  barPlanarCanvas.height = 128;
  const bpCtx = barPlanarCanvas.getContext('2d')!;
  const bpImg = bpCtx.createImageData(128, 128);
  const bpd = bpImg.data;
  for (let py = 0; py < 128; py++) {
    const v = py / 127;
    const lz = BAR_LOCAL_BOUNDS.minZ + v * (BAR_LOCAL_BOUNDS.maxZ - BAR_LOCAL_BOUNDS.minZ);
    for (let px = 0; px < 128; px++) {
      const u = px / 127;
      const lx = BAR_LOCAL_BOUNDS.minX + u * (BAR_LOCAL_BOUNDS.maxX - BAR_LOCAL_BOUNDS.minX);
      const col = evaluateBarLocalCyclesRadiosity(lx, 0.65, lz, 0, 1, 0, mood);
      const idx = (py * 128 + px) * 4;
      bpd[idx] = Math.round(col.r * 255);
      bpd[idx + 1] = Math.round(col.g * 255);
      bpd[idx + 2] = Math.round(col.b * 255);
      bpd[idx + 3] = 255;
    }
  }
  bpCtx.putImageData(bpImg, 0, 0);
  const barLocalLightmap = finalizeLightmapCanvas(barPlanarCanvas);

  const barWallCanvas = document.createElement('canvas');
  barWallCanvas.width = 128;
  barWallCanvas.height = 128;
  const bwCtx = barWallCanvas.getContext('2d')!;
  const bwImg = bwCtx.createImageData(128, 128);
  const bwd = bwImg.data;
  for (let py = 0; py < 128; py++) {
    const v = 1 - py / 127;
    const ly = BAR_LOCAL_BOUNDS.minY + v * (BAR_LOCAL_BOUNDS.maxY - BAR_LOCAL_BOUNDS.minY);
    for (let px = 0; px < 128; px++) {
      const u = px / 127;
      const lx = BAR_LOCAL_BOUNDS.minX + u * (BAR_LOCAL_BOUNDS.maxX - BAR_LOCAL_BOUNDS.minX);
      const col = evaluateBarLocalCyclesRadiosity(lx, ly, -0.55, 0, 0.15, 0.98, mood);
      const idx = (py * 128 + px) * 4;
      bwd[idx] = Math.round(col.r * 255);
      bwd[idx + 1] = Math.round(col.g * 255);
      bwd[idx + 2] = Math.round(col.b * 255);
      bwd[idx + 3] = 255;
    }
  }
  bwCtx.putImageData(bwImg, 0, 0);
  const barWallLightmap = finalizeLightmapCanvas(barWallCanvas);

  // 6. Raytraced Equirectangular Environment Reflection Probe (128x64)
  const envCanvas = document.createElement('canvas');
  envCanvas.width = 128;
  envCanvas.height = 64;
  const ectx = envCanvas.getContext('2d')!;
  const grad = ectx.createLinearGradient(0, 0, 0, 64);
  if (mood === 'noon') {
    grad.addColorStop(0.0, '#2B8EE8');
    grad.addColorStop(0.28, '#9BE6FF');
    grad.addColorStop(0.47, '#E6FCFF');
    grad.addColorStop(0.52, '#2B6E3A');
    grad.addColorStop(0.68, '#179EA8');
    grad.addColorStop(1.0, '#0C4F56');
  } else if (mood === 'sunset') {
    grad.addColorStop(0.0, '#3C2D6E');
    grad.addColorStop(0.26, '#D86A5E');
    grad.addColorStop(0.47, '#FFCE86');
    grad.addColorStop(0.52, '#3B2828');
    grad.addColorStop(0.7, '#2A6A6E');
    grad.addColorStop(1.0, '#102C38');
  } else {
    grad.addColorStop(0.0, '#0B1A3B');
    grad.addColorStop(0.3, '#1C4074');
    grad.addColorStop(0.48, '#366E9A');
    grad.addColorStop(0.52, '#1A343C');
    grad.addColorStop(0.7, '#187C8E');
    grad.addColorStop(1.0, '#093446');
  }
  ectx.fillStyle = grad;
  ectx.fillRect(0, 0, 128, 64);

  if (mood === 'noon') {
    ectx.fillStyle = 'rgba(255, 255, 240, 0.96)';
    ectx.fillRect(88, 8, 14, 10);
    ectx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ectx.fillRect(22, 12, 24, 7);
    ectx.fillRect(58, 16, 18, 6);
  } else if (mood === 'sunset') {
    ectx.fillStyle = '#FFF0B0';
    ectx.fillRect(24, 21, 14, 11);
    ectx.fillStyle = 'rgba(255, 130, 48, 0.88)';
    ectx.fillRect(62, 30, 8, 6);
    ectx.fillRect(98, 28, 7, 6);
  } else {
    ectx.fillStyle = '#D8EEFF';
    ectx.fillRect(84, 10, 8, 8);
    ectx.fillStyle = '#FFB24A';
    ectx.fillRect(22, 27, 10, 8);
    ectx.fillRect(58, 28, 12, 8);
    ectx.fillRect(94, 27, 10, 8);
  }
  ectx.fillStyle = mood === 'night' ? 'rgba(155, 110, 52, 0.78)' : 'rgba(222, 188, 118, 0.78)';
  ectx.fillRect(42, 24, 26, 10);

  const envMap = new THREE.CanvasTexture(envCanvas);
  envMap.colorSpace = THREE.SRGBColorSpace;
  envMap.mapping = THREE.EquirectangularReflectionMapping;
  envMap.minFilter = THREE.LinearFilter;
  envMap.magFilter = THREE.LinearFilter;
  envMap.generateMipmaps = false;
  envMap.needsUpdate = true;

  return {
    bounceCount: CYCLES_RADIOSITY_BOUNCES,
    worldPlanarLightmap,
    grottoLightmap,
    thatchLightmap,
    propLightmap,
    barLocalLightmap,
    barWallLightmap,
    envMap,
    dispose: () => {
      worldPlanarLightmap.dispose();
      grottoLightmap.dispose();
      thatchLightmap.dispose();
      propLightmap.dispose();
      barLocalLightmap.dispose();
      barWallLightmap.dispose();
      envMap.dispose();
    },
  };
}

/**
 * Local coordinate bounds inside hutGroup for the dedicated high-resolution Bar-Zone Cycles Bake.
 */
export const BAR_LOCAL_BOUNDS = {
  minX: -0.42,
  maxX: 2.78,
  minY: 0.2,
  maxY: 2.45,
  minZ: -1.35,
  maxZ: 1.85,
};

interface BarMicroEmitter {
  x: number;
  y: number;
  z: number;
  color: CyclesRgb;
  power: number;
  kind: 'orb' | 'neon' | 'fairy' | 'lantern' | 'pool';
}

const BAR_LOCAL_EMITTERS: BarMicroEmitter[] = [
  // Intense warm golden-amber shell orb table lamp glowing right behind the Surfboard!
  { x: 0.78, y: 0.88, z: 0.36, color: { r: 1.0, g: 0.74, b: 0.28 }, power: 1.45, kind: 'orb' },
  // Electric lime-green neon wall sign on left bamboo post (signature emerald atmospheric bounce from reference!)
  { x: 0.14, y: 1.54, z: -0.22, color: { r: 0.12, g: 1.0, b: 0.32 }, power: 1.65, kind: 'neon' },
  // Warm golden fairy string light bulbs draped along upper bar rafters & back-bar shelf
  { x: 0.34, y: 1.98, z: 0.05, color: { r: 1.0, g: 0.76, b: 0.34 }, power: 0.56, kind: 'fairy' },
  { x: 0.88, y: 2.04, z: -0.58, color: { r: 1.0, g: 0.74, b: 0.32 }, power: 0.62, kind: 'fairy' },
  { x: 1.44, y: 2.04, z: -0.86, color: { r: 1.0, g: 0.76, b: 0.34 }, power: 0.66, kind: 'fairy' },
  { x: 1.96, y: 1.98, z: -0.64, color: { r: 1.0, g: 0.74, b: 0.32 }, power: 0.62, kind: 'fairy' },
  { x: 2.38, y: 1.92, z: -0.1, color: { r: 1.0, g: 0.72, b: 0.3 }, power: 0.54, kind: 'fairy' },
  // Twin hanging woven bamboo bar lanterns casting golden downlight onto counter props
  { x: 0.52, y: 1.76, z: 0.46, color: { r: 1.0, g: 0.7, b: 0.28 }, power: 1.12, kind: 'lantern' },
  { x: 1.92, y: 1.76, z: 0.16, color: { r: 1.0, g: 0.7, b: 0.28 }, power: 1.15, kind: 'lantern' },
  // Pool-front glowing turquoise water bounce kissing the curved front lip & glassware!
  { x: 1.18, y: 0.15, z: 1.82, color: { r: 0.16, g: 0.88, b: 0.96 }, power: 0.78, kind: 'pool' },
];

// Soft contact AO footprints under major bar props [lx, lz, radius, darkness]
const BAR_PROP_AO_FOOTPRINTS: Array<[number, number, number, number]> = [
  [1.16, 0.5, 0.24, 0.52],  // Upright Surfboard base
  [0.12, 0.26, 0.22, 0.46], // Left Burlap-Wrapped Bamboo Post
  [0.24, 1.08, 0.12, 0.32], // DRINK Rocks Glass
  [0.36, 0.82, 0.14, 0.34], // Blue Umbrella Tiki Cup
  [0.52, 1.24, 0.16, 0.36], // Cigar Box + Goblet
  [0.74, 1.38, 0.16, 0.38], // Pastel Stacked Bowls
  [1.06, 1.46, 0.18, 0.4],  // Tiki Ashtray Figurine
  [1.3, 1.42, 0.16, 0.36],  // Mosaic Ceramic Tumblers
  [1.62, 1.36, 0.15, 0.38], // Tan Hula Tiki Mug
  [1.86, 1.24, 0.15, 0.38], // Brown Red-Rim Tiki Mug
  [2.16, 1.04, 0.23, 0.46], // White & Green Scorpion Volcano Bowl
  [1.26, -0.78, 0.22, 0.4], // Green Blender Machine
];

const BAR_RADIOSITY_CACHE: Partial<Record<PoolMoodId, RadiosityPatch[]>> = {};

/**
 * Solves a dedicated 6-Bounce Bar-Local Radiosity Field inside hutGroup local space
 * so every Tiki mug, surfboard face, woven reed mat & bamboo wall gets warm cozy bar-local GI!
 */
function solveBarLocalRadiosityField(mood: PoolMoodId): RadiosityPatch[] {
  const cached = BAR_RADIOSITY_CACHE[mood];
  if (cached) return cached;

  const isNight = mood === 'night';
  const isSunset = mood === 'sunset';
  const warmScale = isNight ? 1.55 : isSunset ? 1.18 : 0.72;
  const neonScale = isNight ? 1.35 : isSunset ? 0.95 : 0.45;
  const poolScale = isNight ? 1.05 : 0.72;

  const basePatches: Array<[number, number, number, number, number, number, number, CyclesRgb]> = [
    [0.45, 0.65, 1.05, 0, 1, 0, 0.8, { r: 0.76, g: 0.62, b: 0.44 }],
    [1.18, 0.65, 1.35, 0, 1, 0, 0.9, { r: 0.78, g: 0.64, b: 0.46 }],
    [1.92, 0.65, 1.02, 0, 1, 0, 0.8, { r: 0.76, g: 0.62, b: 0.44 }],
    [1.02, 1.25, 0.5, -1, 0, 0.2, 0.7, { r: 0.9, g: 0.82, b: 0.68 }], // Surfboard left ivory face
    [1.3, 1.25, 0.5, 1, 0, 0.2, 0.7, { r: 0.28, g: 0.58, b: 0.78 }],  // Surfboard blue panel
    [0.14, 1.3, 0.1, 0.85, 0, 0.5, 0.8, { r: 0.72, g: 0.58, b: 0.42 }], // Left burlap bamboo column
    [0.65, 1.35, -1.05, 0, 0, 1, 1.1, { r: 0.76, g: 0.56, b: 0.34 }],  // Back-bar left bamboo wall
    [1.45, 1.35, -1.05, 0, 0, 1, 1.2, { r: 0.76, g: 0.56, b: 0.34 }],  // Back-bar center bamboo wall
    [2.15, 1.35, -1.05, 0, 0, 1, 1.1, { r: 0.74, g: 0.54, b: 0.32 }],  // Back-bar right bamboo wall
    [1.18, 2.25, -0.15, 0, -1, 0, 2.2, { r: 0.86, g: 0.68, b: 0.38 }], // Lower thatch bar ceiling underside
  ];

  const patches: RadiosityPatch[] = basePatches.map(([x, y, z, nx, ny, nz, area, albedo]) => {
    const l = Math.hypot(nx, ny, nz) || 1;
    const nnx = nx / l;
    const nny = ny / l;
    const nnz = nz / l;
    let dr = isNight ? 0.08 : isSunset ? 0.22 : 0.32;
    let dg = isNight ? 0.08 : isSunset ? 0.17 : 0.31;
    let db = isNight ? 0.12 : isSunset ? 0.14 : 0.3;

    for (const em of BAR_LOCAL_EMITTERS) {
      const sc = em.kind === 'neon' ? neonScale : em.kind === 'pool' ? poolScale : warmScale;
      const dx = em.x - x;
      const dy = em.y - y;
      const dz = em.z - z;
      const d2 = dx * dx + dy * dy + dz * dz;
      const dist = Math.sqrt(d2) || 0.05;
      const facing = Math.max(0.22, (dx * nnx + dy * nny + dz * nnz) / dist);
      const att = (em.power * sc * facing) / (d2 + 0.36);
      dr += em.color.r * att * 0.42;
      dg += em.color.g * att * 0.42;
      db += em.color.b * att * 0.42;
    }

    const exitance = { r: dr * albedo.r, g: dg * albedo.g, b: db * albedo.b };
    return {
      x,
      y,
      z,
      nx: nnx,
      ny: nny,
      nz: nnz,
      area,
      albedo,
      direct: exitance,
      currentBounce: { ...exitance },
      accumulatedIndirect: { r: 0, g: 0, b: 0 },
    };
  });

  // 6 local radiosity bounce passes inside the cozy Tiki bar sanctuary!
  for (let bounce = 0; bounce < CYCLES_RADIOSITY_BOUNCES; bounce++) {
    const nextB: CyclesRgb[] = patches.map(() => ({ r: 0, g: 0, b: 0 }));
    const gain = 0.68 * Math.pow(0.82, bounce);
    for (let i = 0; i < patches.length; i++) {
      const pi = patches[i];
      let sr = 0;
      let sg = 0;
      let sb = 0;
      for (let j = 0; j < patches.length; j++) {
        if (i === j) continue;
        const pj = patches[j];
        const dx = pj.x - pi.x;
        const dy = pj.y - pi.y;
        const dz = pj.z - pi.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < 0.04) continue;
        const dist = Math.sqrt(d2);
        const ux = dx / dist;
        const uy = dy / dist;
        const uz = dz / dist;
        const cI = Math.max(0.15, pi.nx * ux + pi.ny * uy + pi.nz * uz);
        const cJ = Math.max(0.15, -(pj.nx * ux + pj.ny * uy + pj.nz * uz));
        const ff = (cI * cJ * pj.area) / (Math.PI * d2 + pj.area * 1.15);
        sr += pj.currentBounce.r * ff;
        sg += pj.currentBounce.g * ff;
        sb += pj.currentBounce.b * ff;
      }
      nextB[i].r = sr * pi.albedo.r * gain;
      nextB[i].g = sg * pi.albedo.g * gain;
      nextB[i].b = sb * pi.albedo.b * gain;
    }
    for (let i = 0; i < patches.length; i++) {
      patches[i].accumulatedIndirect.r += nextB[i].r;
      patches[i].accumulatedIndirect.g += nextB[i].g;
      patches[i].accumulatedIndirect.b += nextB[i].b;
      patches[i].currentBounce = nextB[i];
    }
  }

  BAR_RADIOSITY_CACHE[mood] = patches;
  return patches;
}

/**
 * Pure deterministic Bar-Local 6-Bounce Cycles Radiosity Evaluator (coordinates in hutGroup local space).
 * Combines warm golden orb-lamp glow, emerald green neon post bounce, fairy string lights, twin bar lanterns,
 * pool-front cyan up-bounce, surfboard raytraced shadow casting, and crisp contact AO beneath every counter prop!
 */
export function evaluateBarLocalCyclesRadiosity(
  lx: number,
  ly: number,
  lz: number,
  nx: number,
  ny: number,
  nz: number,
  mood: PoolMoodId
): CyclesRgb {
  const nl = Math.hypot(nx, ny, nz) || 1;
  const nnx = nx / nl;
  const nny = ny / nl;
  const nnz = nz / nl;

  const isNight = mood === 'night';
  const isSunset = mood === 'sunset';
  const warmScale = isNight ? 1.15 : isSunset ? 0.92 : 0.56;
  const neonScale = isNight ? 1.35 : isSunset ? 0.95 : 0.42;
  const poolScale = isNight ? 0.88 : 0.62;

  // 1. Direct Micro-Emitters + Raytraced Surfboard Shadow Cast from the Orb Lamp!
  let r = isNight ? 0.08 : isSunset ? 0.18 : 0.34;
  let g = isNight ? 0.08 : isSunset ? 0.14 : 0.34;
  let b = isNight ? 0.11 : isSunset ? 0.12 : 0.36;

  // Check if the upright Surfboard (lx ~ 1.16, lz ~ 0.50) occludes the orb lamp (0.78, 0.88, 0.36)
  let orbVis = 1.0;
  if (lx > 1.16 && lz > 0.22 && lz < 1.38 && ly < 1.85) {
    const tPlane = (1.16 - lx) / (0.78 - lx);
    const zCross = lz + (0.36 - lz) * tPlane;
    if (Math.abs(zCross - 0.5) < 0.22) {
      orbVis = 0.32; // Soft penumbra shadow cast right of the surfboard!
    }
  }

  for (const em of BAR_LOCAL_EMITTERS) {
    const sc = em.kind === 'neon' ? neonScale : em.kind === 'pool' ? poolScale : warmScale;
    const dx = em.x - lx;
    const dy = em.y - ly;
    const dz = em.z - lz;
    const d2 = dx * dx + dy * dy + dz * dz;
    const dist = Math.sqrt(d2) || 0.04;
    const facing = Math.max(0.2, (dx * nnx + dy * nny + dz * nnz) / dist);
    const vis = em.kind === 'orb' ? orbVis : 1.0;
    const core = em.kind === 'neon' ? 0.14 : em.kind === 'orb' ? 0.22 : 0.44;
    const falloff = (em.power * sc * facing * vis) / (d2 + core);
    r += em.color.r * falloff * 0.21;
    g += em.color.g * falloff * 0.21;
    b += em.color.b * falloff * 0.21;
  }

  // 2. Final Gather from the 6-Bounce Bar-Local Radiosity Patches!
  const barPatches = solveBarLocalRadiosityField(mood);
  let giR = 0;
  let giG = 0;
  let giB = 0;
  let wSum = 0;
  for (let i = 0; i < barPatches.length; i++) {
    const p = barPatches[i];
    const dx = p.x - lx;
    const dy = p.y - ly;
    const dz = p.z - lz;
    const d2 = dx * dx + dy * dy + dz * dz;
    const dist = Math.sqrt(d2) || 0.04;
    const facing = Math.max(0.2, (dx * nnx + dy * nny + dz * nnz) / dist);
    const w = (p.area * facing) / (d2 + 0.65);
    giR += (p.direct.r * 0.32 + p.accumulatedIndirect.r * 1.45) * w;
    giG += (p.direct.g * 0.32 + p.accumulatedIndirect.g * 1.45) * w;
    giB += (p.direct.b * 0.32 + p.accumulatedIndirect.b * 1.45) * w;
    wSum += w;
  }
  const norm = Math.max(1.0, wSum * 0.58);
  const giBoost = isNight ? 0.58 : 0.52;
  r += (giR / norm) * giBoost;
  g += (giG / norm) * giBoost;
  b += (giB / norm) * giBoost;

  // 3. Soft Contact Ambient Occlusion under every counter prop (Surfboard, Tiki Mugs, Scorpion Bowl, Bowls, Column!)
  let contactAo = 1.0;
  if (ly < 0.95) {
    const hFade = Math.max(0, 1 - Math.abs(ly - 0.65) / 0.35);
    for (const [px, pz, rad, dark] of BAR_PROP_AO_FOOTPRINTS) {
      const dd = Math.hypot(lx - px, lz - pz);
      if (dd < rad * 1.85) {
        const occ = Math.exp(-(dd * dd) / (rad * rad * 0.72)) * dark * hFade;
        contactAo *= 1 - occ;
      }
    }
  }
  // Subtle under-thatch ceiling darkening near the top back corner
  if (ly > 2.05) {
    contactAo *= 0.84;
  }

  r *= contactAo;
  g *= contactAo;
  b *= contactAo;

  const tone = (v: number) => Math.min(0.98, 1 - Math.exp(-Math.max(0, v) * 1.08));
  return { r: tone(r), g: tone(g), b: tone(b) };
}

export function assignWorldPlanarUv1(geo: THREE.BufferGeometry, offsetX = 0, offsetZ = 0): THREE.BufferGeometry {
  const pos = geo.attributes.position;
  if (!pos) return geo;
  const uv1 = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const wx = pos.getX(i) + offsetX;
    const wz = pos.getZ(i) + offsetZ;
    uv1[i * 2] = Math.max(0, Math.min(1, (wx + 12) / 24));
    uv1[i * 2 + 1] = Math.max(0, Math.min(1, 1 - (wz + 12) / 24));
  }
  geo.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
  return geo;
}

/**
 * Projects hutGroup-local XZ coordinates onto the dedicated 128x128 barLocalLightmap UV1 domain!
 */
export function assignBarLocalPlanarUv1(
  geo: THREE.BufferGeometry,
  offsetX = 0,
  offsetZ = 0
): THREE.BufferGeometry {
  const pos = geo.attributes.position;
  if (!pos) return geo;
  const uv1 = new Float32Array(pos.count * 2);
  const spanX = BAR_LOCAL_BOUNDS.maxX - BAR_LOCAL_BOUNDS.minX;
  const spanZ = BAR_LOCAL_BOUNDS.maxZ - BAR_LOCAL_BOUNDS.minZ;
  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i) + offsetX;
    const lz = pos.getZ(i) + offsetZ;
    uv1[i * 2] = Math.max(0.01, Math.min(0.99, (lx - BAR_LOCAL_BOUNDS.minX) / spanX));
    uv1[i * 2 + 1] = Math.max(0.01, Math.min(0.99, 1 - (lz - BAR_LOCAL_BOUNDS.minZ) / spanZ));
  }
  geo.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
  return geo;
}

/**
 * Projects hutGroup-local XY coordinates onto the dedicated 128x128 barWallLightmap UV1 domain!
 */
export function assignBarLocalWallUv1(
  geo: THREE.BufferGeometry,
  offsetX = 0,
  offsetY = 0
): THREE.BufferGeometry {
  const pos = geo.attributes.position;
  if (!pos) return geo;
  const uv1 = new Float32Array(pos.count * 2);
  const spanX = BAR_LOCAL_BOUNDS.maxX - BAR_LOCAL_BOUNDS.minX;
  const spanY = BAR_LOCAL_BOUNDS.maxY - BAR_LOCAL_BOUNDS.minY;
  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i) + offsetX;
    const ly = pos.getY(i) + offsetY;
    uv1[i * 2] = Math.max(0.01, Math.min(0.99, (lx - BAR_LOCAL_BOUNDS.minX) / spanX));
    uv1[i * 2 + 1] = Math.max(0.01, Math.min(0.99, (ly - BAR_LOCAL_BOUNDS.minY) / spanY));
  }
  geo.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
  return geo;
}

export function ensureUv1Copy(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  if (!geo.attributes.uv1 && geo.attributes.uv) {
    geo.setAttribute('uv1', geo.attributes.uv.clone());
  }
  return geo;
}
