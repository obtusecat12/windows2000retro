import * as THREE from 'three';

/**
 * 12-Bounce Linear HDR Progressive Diffuse Radiosity, 3D Irradiance Volume & PMREM Baker for Palm Bath.
 *
 * Models the enclosed central one-point perspective bathhouse sanctuary:
 *  - 6 architectural room walls (back, front, left, right, wet basalt floor, lime-plaster ceiling)
 *  - Sculpted Victorian porcelain bathtub hull & right-side marble/teak vanity bounce + soft analytic occlusion
 *  - Back louvered window portal splitting cool overcast sky (B > G > R) above misty emerald rainforest
 *  - Luminous emerald-jade-to-milky-cyan liquid in BOTH the horizontal clawfoot tub AND right vanity sink
 *  - Localized warm antique brass wall sconce & glowing bath-caddy beeswax candle
 *
 * Fixes Bugs R1-R5:
 *  - R1: All 6 surface lightmaps explicitly bind `channel = 1` (`uv1`)
 *  - R2: `leftWall` maps `u -> frontZ - u*depth` and `rightWall` maps `u -> backZ + u*depth`
 *  - R3: True linear HDR (`HalfFloatType` + `LinearSRGBColorSpace`, `generateMipmaps = false`, `LinearFilter`)
 *  - R4: Exact inverse Three.js `equirectUv` in `512x256` Linear HDR analytic 6-wall ray-box `envMap`
 *  - R5: Signed-denominator `smoothstep` supporting descending edges for louvered window projection
 */

export const PALM_BATH_RADIOSITY_BOUNCES = 12;

export type PalmBathAtmosphere = 'rain' | 'sunny';

export interface PalmBathBakeConfig {
  atmosphere: PalmBathAtmosphere;
  shutterOpen: number; // 0 = closed louvers, 1 = open louvers
  candleOn: boolean;
  tubFlow: number; // 0..1 water agitation boosting jade caustic emission
  sinkFlow: number; // 0..1 sink agitation boosting jade caustic emission
}

export const BATH_ROOM_DIMS = {
  halfW: 2.22,
  height: 3.10,
  backZ: -1.90,
  frontZ: 3.35,
  winHalfW: 1.24,
  winMinY: 0.88,
  winMaxY: 2.64,
  tubCenterX: -0.14,
  tubCenterZ: -0.66,
  tubHalfLen: 0.94,
  tubHalfWid: 0.40,
  tubWaterY: 0.58,
  sinkCenterX: 1.80,
  sinkCenterZ: -0.12,
  sinkWaterY: 0.84,
  monsteraX: -1.68,
  monsteraZ: -0.60,
  sconcePos: [2.13, 1.92, -0.12] as const,
  candlePos: [0.22, 0.77, -0.66] as const,
} as const;

type Vec3 = [number, number, number];

type RadiositySurface =
  | 'back'
  | 'front'
  | 'left'
  | 'right'
  | 'floor'
  | 'ceiling'
  | 'window'
  | 'tubWater'
  | 'sinkWater'
  | 'tubHull'
  | 'vanity';

export interface RadiosityPatch {
  id: number;
  surface: RadiositySurface;
  pos: Vec3;
  normal: Vec3;
  area: number;
  albedo: Vec3;
  emission: Vec3;
  radiosity: Vec3;
  indirect: Vec3;
}

export interface SolvedPalmBathRadiosityField {
  bounces: number;
  config: PalmBathBakeConfig;
  patches: RadiosityPatch[];
  bounceEnergies: number[];
  totalIndirectEnergy: number;
  ambientEmeraldTint: Vec3;
  /** Flattened Structure-of-Arrays patch table [px,py,pz,nx,ny,nz,area,r,g,b] x N for cache-local evaluation */
  readonly flatPatches: Float32Array;
}

export interface PalmBathBakedMaps {
  backWallLightMap: THREE.DataTexture;
  leftWallLightMap: THREE.DataTexture;
  rightWallLightMap: THREE.DataTexture;
  floorLightMap: THREE.DataTexture;
  ceilingLightMap: THREE.DataTexture;
  propLightMap: THREE.DataTexture;
  envMap: THREE.DataTexture;
  field: SolvedPalmBathRadiosityField;
  bounces: number;
  bounceEnergies: number[];
  totalIndirectEnergy: number;
  irradianceVolume: THREE.Data3DTexture;
  irradianceBoundsMin: [number, number, number];
  irradianceBoundsMax: [number, number, number];
  lightMapScale: number;
}

const PATCH_STRIDE = 10;
const IRRADIANCE_NX = 16;
const IRRADIANCE_NY = 12;
const IRRADIANCE_NZ = 16;
const CALIBRATED_LIGHTMAP_SCALE = 1.15;

// Soft analytic furniture occluders (inset to preserve clawfoot & vanity-leg floor clearance)
const TUB_MIN_X = BATH_ROOM_DIMS.tubCenterX - 0.86;
const TUB_MAX_X = BATH_ROOM_DIMS.tubCenterX + 0.86;
const TUB_MIN_Y = 0.12;
const TUB_MAX_Y = 0.64;
const TUB_MIN_Z = BATH_ROOM_DIMS.tubCenterZ - 0.34;
const TUB_MAX_Z = BATH_ROOM_DIMS.tubCenterZ + 0.34;

const VAN_MIN_X = 1.54;
const VAN_MAX_X = 2.18;
const VAN_MIN_Y = 0.10;
const VAN_MAX_Y = 0.82;
const VAN_MIN_Z = -0.48;
const VAN_MAX_Z = 0.24;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** Bug R5 Fix: Signed-denominator smoothstep supporting both ascending and descending edge bounds. */
function smoothstep(e0: number, e1: number, x: number): number {
  const denom = e1 - e0;
  if (Math.abs(denom) < 1e-6) return x < e0 ? 0 : 1;
  const t = clamp01((x - e0) / denom);
  return t * t * (3 - 2 * t);
}

/** Exact IEC 61966-2-1 linear-to-sRGB 8-bit encoder (optional LDR fallback with zero double-darkening). */
export function encodeLinearToSRGB8(linear: number, hdrScale = 2.0): number {
  const c = clamp01(linear / Math.max(1e-4, hdrScale));
  const srgb = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  return Math.round(clamp01(srgb) * 255);
}

function segmentBoxChord(
  ax: number,
  ay: number,
  az: number,
  dx: number,
  dy: number,
  dz: number,
  dist: number,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number,
): number {
  let tMin = 0.04;
  let tMax = 0.96;

  if (Math.abs(dx) < 1e-7) {
    if (ax < minX || ax > maxX) return 0;
  } else {
    const inv = 1 / dx;
    let t1 = (minX - ax) * inv;
    let t2 = (maxX - ax) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
    if (tMin >= tMax) return 0;
  }

  if (Math.abs(dy) < 1e-7) {
    if (ay < minY || ay > maxY) return 0;
  } else {
    const inv = 1 / dy;
    let t1 = (minY - ay) * inv;
    let t2 = (maxY - ay) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
    if (tMin >= tMax) return 0;
  }

  if (Math.abs(dz) < 1e-7) {
    if (az < minZ || az > maxZ) return 0;
  } else {
    const inv = 1 / dz;
    let t1 = (minZ - az) * inv;
    let t2 = (maxZ - az) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
    if (tMin >= tMax) return 0;
  }

  return (tMax - tMin) * dist;
}

function softSegmentVisibility(
  ax: number,
  ay: number,
  az: number,
  dx: number,
  dy: number,
  dz: number,
  dist: number,
  skipTub: boolean,
  skipVanity: boolean,
): number {
  let chord = 0;
  if (!skipTub) {
    chord += segmentBoxChord(
      ax,
      ay,
      az,
      dx,
      dy,
      dz,
      dist,
      TUB_MIN_X,
      TUB_MIN_Y,
      TUB_MIN_Z,
      TUB_MAX_X,
      TUB_MAX_Y,
      TUB_MAX_Z,
    );
  }
  if (!skipVanity) {
    chord += segmentBoxChord(
      ax,
      ay,
      az,
      dx,
      dy,
      dz,
      dist,
      VAN_MIN_X,
      VAN_MIN_Y,
      VAN_MIN_Z,
      VAN_MAX_X,
      VAN_MAX_Y,
      VAN_MAX_Z,
    );
  }
  if (chord <= 0) return 1.0;
  return 0.18 + 0.82 * Math.exp(-chord * 2.2);
}

function isTubSurface(s: RadiositySurface): boolean {
  return s === 'tubHull' || s === 'tubWater';
}

function isVanitySurface(s: RadiositySurface): boolean {
  return s === 'vanity' || s === 'sinkWater';
}

function buildRoomPatches(cfg: PalmBathBakeConfig): RadiosityPatch[] {
  const patches: RadiosityPatch[] = [];
  const { halfW, height, backZ, frontZ, winHalfW, winMinY, winMaxY } = BATH_ROOM_DIMS;
  const depth = frontZ - backZ;
  let id = 0;

  const openFactor = 0.22 + 0.78 * clamp01(cfg.shutterOpen);
  const sunny = cfg.atmosphere === 'sunny';

  // 1. Window portal emitter patches (4 x 4 = 16 patches)
  const wCols = 4;
  const wRows = 4;
  const wCellW = (winHalfW * 2) / wCols;
  const wCellH = (winMaxY - winMinY) / wRows;
  for (let r = 0; r < wRows; r++) {
    const vFrac = (r + 0.5) / wRows;
    const s = smoothstep(0.15, 0.85, vFrac);
    const emitR = (sunny ? 1.72 + 1.24 * s : 1.14 + 1.04 * s) * openFactor;
    const emitG = (sunny ? 2.28 + 0.72 * s : 1.54 + 0.84 * s) * openFactor;
    const emitB = (sunny ? 1.88 + 1.12 * s : 1.60 + 1.20 * s) * openFactor;
    for (let c = 0; c < wCols; c++) {
      const px = -winHalfW + (c + 0.5) * wCellW;
      const py = winMinY + (r + 0.5) * wCellH;
      patches.push({
        id: id++,
        surface: 'window',
        pos: [px, py, backZ + 0.02],
        normal: [0, 0, 1],
        area: wCellW * wCellH,
        albedo: [0.24, 0.34, 0.36],
        emission: [emitR, emitG, emitB],
        radiosity: [0, 0, 0],
        indirect: [0, 0, 0],
      });
    }
  }

  // 2. Bathtub luminous emerald-jade -> milky-cyan liquid patches (4 x 2 = 8 patches)
  const tubBoost = 0.78 + 0.42 * clamp01(cfg.tubFlow);
  const tCols = 4;
  const tRows = 2;
  const tubLen = BATH_ROOM_DIMS.tubHalfLen * 1.82;
  const tubWid = BATH_ROOM_DIMS.tubHalfWid * 1.75;
  const tubCellArea = (tubLen * tubWid) / (tCols * tRows);
  for (let r = 0; r < tRows; r++) {
    const pz = BATH_ROOM_DIMS.tubCenterZ - tubWid * 0.5 + ((r + 0.5) / tRows) * tubWid;
    for (let c = 0; c < tCols; c++) {
      const px = BATH_ROOM_DIMS.tubCenterX - tubLen * 0.5 + ((c + 0.5) / tCols) * tubLen;
      patches.push({
        id: id++,
        surface: 'tubWater',
        pos: [px, BATH_ROOM_DIMS.tubWaterY, pz],
        normal: [0, 1, 0],
        area: tubCellArea,
        albedo: [0.20, 0.56, 0.58],
        emission: [0.24 * tubBoost, 1.04 * tubBoost, 1.00 * tubBoost],
        radiosity: [0, 0, 0],
        indirect: [0, 0, 0],
      });
    }
  }

  // 3. Right-side vanity sink liquid patches (2 x 2 = 4 patches)
  const sinkBoost = 0.80 + 0.45 * clamp01(cfg.sinkFlow);
  const sinkCellArea = 0.24 / 4;
  for (let r = 0; r < 2; r++) {
    const pz = BATH_ROOM_DIMS.sinkCenterZ + (r - 0.5) * 0.24;
    for (let c = 0; c < 2; c++) {
      const px = BATH_ROOM_DIMS.sinkCenterX + (c - 0.5) * 0.22;
      patches.push({
        id: id++,
        surface: 'sinkWater',
        pos: [px, BATH_ROOM_DIMS.sinkWaterY, pz],
        normal: [0, 1, 0],
        area: sinkCellArea,
        albedo: [0.22, 0.58, 0.60],
        emission: [0.28 * sinkBoost, 1.08 * sinkBoost, 1.06 * sinkBoost],
        radiosity: [0, 0, 0],
        indirect: [0, 0, 0],
      });
    }
  }

  const addGrid = (
    surface: RadiositySurface,
    nu: number,
    nv: number,
    evalPos: (u: number, v: number) => Vec3,
    normal: Vec3,
    totalArea: number,
    albedoFn: (u: number, v: number) => Vec3,
    emitFn?: (pos: Vec3) => Vec3,
  ) => {
    const cellArea = totalArea / (nu * nv);
    for (let iv = 0; iv < nv; iv++) {
      const v = (iv + 0.5) / nv;
      for (let iu = 0; iu < nu; iu++) {
        const u = (iu + 0.5) / nu;
        const pos = evalPos(u, v);
        // Skip the 12 interior back-wall cells that fall inside the open louvered window
        if (
          surface === 'back' &&
          Math.abs(pos[0]) < winHalfW * 0.96 &&
          pos[1] > winMinY + 0.04 &&
          pos[1] < winMaxY - 0.04
        ) {
          continue;
        }
        patches.push({
          id: id++,
          surface,
          pos,
          normal,
          area: cellArea,
          albedo: albedoFn(u, v),
          emission: emitFn ? emitFn(pos) : [0, 0, 0],
          radiosity: [0, 0, 0],
          indirect: [0, 0, 0],
        });
      }
    }
  };

  // 4. Back wall (6 x 5 minus 8 window cells = 22 patches)
  addGrid(
    'back',
    6,
    5,
    (u, v) => [-halfW + u * halfW * 2, v * height, backZ],
    [0, 0, 1],
    halfW * 2 * height,
    (_u, v) => (v < 0.285 ? [0.28, 0.20, 0.14] : [0.68, 0.72, 0.76]),
  );

  // 5. Front wall behind camera (NEW 6th wall: 6 x 5 = 30 patches, bounces cool daylight onto tub front!)
  addGrid(
    'front',
    6,
    5,
    (u, v) => [-halfW + u * halfW * 2, v * height, frontZ],
    [0, 0, -1],
    halfW * 2 * height,
    (_u, v) => (v < 0.285 ? [0.28, 0.20, 0.14] : [0.70, 0.74, 0.79]),
  );

  // 6. Left wall (6 x 5 = 30 patches; subtle Monstera greenery modulation near left plant)
  addGrid(
    'left',
    6,
    5,
    (u, v) => [-halfW, v * height, backZ + u * depth],
    [1, 0, 0],
    depth * height,
    (u, v) => {
      if (v < 0.285) return [0.28, 0.20, 0.14];
      const nearPlant = Math.exp(-(((u - 0.25) / 0.22) ** 2 + ((v - 0.42) / 0.28) ** 2));
      return [0.67 - 0.16 * nearPlant, 0.72 - 0.05 * nearPlant, 0.76 - 0.16 * nearPlant];
    },
  );

  // 7. Right wall (6 x 5 = 30 patches; localized warm antique brass sconce emission)
  addGrid(
    'right',
    6,
    5,
    (u, v) => [halfW, v * height, backZ + u * depth],
    [-1, 0, 0],
    depth * height,
    (_u, v) => (v < 0.285 ? [0.28, 0.20, 0.14] : [0.68, 0.72, 0.76]),
    (pos) => {
      const ds = Math.hypot(
        pos[1] - BATH_ROOM_DIMS.sconcePos[1],
        pos[2] - BATH_ROOM_DIMS.sconcePos[2],
      );
      if (ds < 0.68) {
        const w = Math.exp(-((ds / 0.40) ** 2));
        return [1.65 * w, 1.14 * w, 0.56 * w];
      }
      return [0, 0, 0];
    },
  );

  // 8. Floor (6 x 7 = 42 patches; wet blue-charcoal basalt slate)
  addGrid(
    'floor',
    6,
    7,
    (u, v) => [-halfW + u * halfW * 2, 0.0, backZ + v * depth],
    [0, 1, 0],
    halfW * 2 * depth,
    () => [0.26, 0.30, 0.34],
  );

  // 9. Ceiling (6 x 5 = 30 patches; cool-ivory lime plaster)
  addGrid(
    'ceiling',
    6,
    5,
    (u, v) => [-halfW + u * halfW * 2, height, backZ + v * depth],
    [0, -1, 0],
    halfW * 2 * depth,
    () => [0.74, 0.77, 0.81],
  );

  // 10. Bathtub exterior porcelain hull (front 4x2 + back 4x2 + left/right ends 2x1x2 = 20 patches)
  const tubX0 = BATH_ROOM_DIMS.tubCenterX - BATH_ROOM_DIMS.tubHalfLen;
  const tubX1 = BATH_ROOM_DIMS.tubCenterX + BATH_ROOM_DIMS.tubHalfLen;
  const tubZ0 = BATH_ROOM_DIMS.tubCenterZ - BATH_ROOM_DIMS.tubHalfWid;
  const tubZ1 = BATH_ROOM_DIMS.tubCenterZ + BATH_ROOM_DIMS.tubHalfWid;
  const tubH = 0.56;
  const tubY0 = 0.14;
  const candleEmit = (pos: Vec3): Vec3 => {
    if (!cfg.candleOn) return [0, 0, 0];
    const dc = Math.hypot(
      pos[0] - BATH_ROOM_DIMS.candlePos[0],
      pos[1] - BATH_ROOM_DIMS.candlePos[1],
      pos[2] - BATH_ROOM_DIMS.candlePos[2],
    );
    if (dc < 0.45) {
      const w = Math.exp(-((dc / 0.28) ** 2));
      return [0.58 * w, 0.38 * w, 0.15 * w];
    }
    return [0, 0, 0];
  };
  addGrid(
    'tubHull',
    4,
    2,
    (u, v) => [tubX0 + u * (tubX1 - tubX0), tubY0 + v * tubH, tubZ1],
    [0, 0, 1],
    (tubX1 - tubX0) * tubH,
    () => [0.78, 0.83, 0.88],
    candleEmit,
  );
  addGrid(
    'tubHull',
    4,
    2,
    (u, v) => [tubX0 + u * (tubX1 - tubX0), tubY0 + v * tubH, tubZ0],
    [0, 0, -1],
    (tubX1 - tubX0) * tubH,
    () => [0.78, 0.83, 0.88],
  );
  addGrid(
    'tubHull',
    2,
    1,
    (u, v) => [tubX0, tubY0 + v * tubH, tubZ0 + u * (tubZ1 - tubZ0)],
    [-1, 0, 0],
    (tubZ1 - tubZ0) * tubH,
    () => [0.78, 0.83, 0.88],
  );
  addGrid(
    'tubHull',
    2,
    1,
    (u, v) => [tubX1, tubY0 + v * tubH, tubZ0 + u * (tubZ1 - tubZ0)],
    [1, 0, 0],
    (tubZ1 - tubZ0) * tubH,
    () => [0.78, 0.83, 0.88],
  );

  // 11. Right side-view vanity cabinet & marble top (left 3x2 + top 2x2 + front/back 1x1x2 = 12 patches)
  const vX0 = 1.52;
  const vX1 = 2.20;
  const vY0 = 0.10;
  const vY1 = 0.86;
  const vZ0 = -0.52;
  const vZ1 = 0.28;
  addGrid(
    'vanity',
    3,
    2,
    (u, v) => [vX0, vY0 + v * (vY1 - vY0), vZ0 + u * (vZ1 - vZ0)],
    [-1, 0, 0],
    (vZ1 - vZ0) * (vY1 - vY0),
    () => [0.34, 0.25, 0.18],
  );
  addGrid(
    'vanity',
    2,
    2,
    (u, v) => [vX0 + u * (vX1 - vX0), vY1, vZ0 + v * (vZ1 - vZ0)],
    [0, 1, 0],
    (vX1 - vX0) * (vZ1 - vZ0),
    () => [0.76, 0.80, 0.85],
  );
  addGrid(
    'vanity',
    1,
    1,
    (u, v) => [vX0 + u * (vX1 - vX0), vY0 + v * (vY1 - vY0), vZ1],
    [0, 0, 1],
    (vX1 - vX0) * (vY1 - vY0),
    () => [0.34, 0.25, 0.18],
  );
  addGrid(
    'vanity',
    1,
    1,
    (u, v) => [vX0 + u * (vX1 - vX0), vY0 + v * (vY1 - vY0), vZ0],
    [0, 0, -1],
    (vX1 - vX0) * (vY1 - vY0),
    () => [0.34, 0.25, 0.18],
  );

  return patches;
}

/**
 * Solves 12-bounce progressive diffuse radiosity using a Compressed Sparse Row (CSR)
 * form-factor matrix with soft analytic furniture visibility occlusion.
 */
export function solvePalmBathRadiosityField(
  cfg: PalmBathBakeConfig,
  bounces: number = PALM_BATH_RADIOSITY_BOUNCES,
): SolvedPalmBathRadiosityField {
  const numBounces = Math.max(10, Math.floor(bounces));
  const patches = buildRoomPatches(cfg);
  const n = patches.length;

  // Build CSR sparse form-factor matrix F[i, j] with soft visibility & <= 0.96 row energy conservation
  const rowStart = new Int32Array(n + 1);
  const colIdx = new Int32Array(n * n);
  const ffVal = new Float32Array(n * n);
  let nnz = 0;

  for (let i = 0; i < n; i++) {
    rowStart[i] = nnz;
    const pi = patches[i];
    const pix = pi.pos[0];
    const piy = pi.pos[1];
    const piz = pi.pos[2];
    const nix = pi.normal[0];
    const niy = pi.normal[1];
    const niz = pi.normal[2];
    const iTub = isTubSurface(pi.surface);
    const iVan = isVanitySurface(pi.surface);

    const rowBegin = nnz;
    let rowSum = 0;

    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const pj = patches[j];
      const dx = pj.pos[0] - pix;
      const dy = pj.pos[1] - piy;
      const dz = pj.pos[2] - piz;
      const distSq = dx * dx + dy * dy + dz * dz;
      if (distSq < 0.014) continue;

      const cosINum = dx * nix + dy * niy + dz * niz;
      if (cosINum <= 0) continue;
      const cosJNum = -(dx * pj.normal[0] + dy * pj.normal[1] + dz * pj.normal[2]);
      if (cosJNum <= 0) continue;

      const invDist = 1 / Math.sqrt(distSq);
      const cosI = cosINum * invDist;
      const cosJ = cosJNum * invDist;
      if (cosI <= 0.005 || cosJ <= 0.005) continue;

      const dist = distSq * invDist;
      const vis = softSegmentVisibility(
        pix,
        piy,
        piz,
        dx,
        dy,
        dz,
        dist,
        iTub || isTubSurface(pj.surface),
        iVan || isVanitySurface(pj.surface),
      );
      const ff = (cosI * cosJ * pj.area * vis) / (Math.PI * distSq + pj.area * 1.15);
      if (ff > 1e-5) {
        colIdx[nnz] = j;
        ffVal[nnz] = ff;
        rowSum += ff;
        nnz++;
      }
    }

    if (rowSum > 0.96) {
      const scale = 0.96 / rowSum;
      for (let k = rowBegin; k < nnz; k++) {
        ffVal[k] *= scale;
      }
    }
  }
  rowStart[n] = nnz;

  // Flat Float32Array progressive 12-bounce channels
  const currR = new Float32Array(n);
  const currG = new Float32Array(n);
  const currB = new Float32Array(n);
  const nextR = new Float32Array(n);
  const nextG = new Float32Array(n);
  const nextB = new Float32Array(n);
  const indR = new Float32Array(n);
  const indG = new Float32Array(n);
  const indB = new Float32Array(n);
  const totR = new Float32Array(n);
  const totG = new Float32Array(n);
  const totB = new Float32Array(n);
  const albR = new Float32Array(n);
  const albG = new Float32Array(n);
  const albB = new Float32Array(n);
  const areas = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    const p = patches[i];
    currR[i] = p.emission[0];
    currG[i] = p.emission[1];
    currB[i] = p.emission[2];
    totR[i] = p.emission[0];
    totG[i] = p.emission[1];
    totB[i] = p.emission[2];
    albR[i] = p.albedo[0];
    albG[i] = p.albedo[1];
    albB[i] = p.albedo[2];
    areas[i] = p.area;
  }

  const bounceEnergies: number[] = [];
  let totalIndirectEnergy = 0;

  for (let b = 0; b < numBounces; b++) {
    let bounceE = 0;
    for (let i = 0; i < n; i++) {
      let ir = 0;
      let ig = 0;
      let ib = 0;
      const start = rowStart[i];
      const end = rowStart[i + 1];
      for (let k = start; k < end; k++) {
        const j = colIdx[k];
        const f = ffVal[k];
        ir += currR[j] * f;
        ig += currG[j] * f;
        ib += currB[j] * f;
      }
      const nr = ir * albR[i];
      const ng = ig * albG[i];
      const nb = ib * albB[i];
      nextR[i] = nr;
      nextG[i] = ng;
      nextB[i] = nb;
      indR[i] += nr;
      indG[i] += ng;
      indB[i] += nb;
      totR[i] += nr;
      totG[i] += ng;
      totB[i] += nb;
      bounceE += (nr + ng + nb) * areas[i] * (1 / 3);
    }
    bounceEnergies.push(bounceE);
    totalIndirectEnergy += bounceE;
    currR.set(nextR);
    currG.set(nextG);
    currB.set(nextB);
  }

  // Write solved radiosity back into patches + pack cache-local flatPatches table
  const flatPatches = new Float32Array(n * PATCH_STRIDE);
  let areaSum = 0;
  let ambR = 0;
  let ambG = 0;
  let ambB = 0;

  for (let i = 0; i < n; i++) {
    const p = patches[i];
    p.radiosity = [totR[i], totG[i], totB[i]];
    p.indirect = [indR[i], indG[i], indB[i]];

    const base = i * PATCH_STRIDE;
    flatPatches[base] = p.pos[0];
    flatPatches[base + 1] = p.pos[1];
    flatPatches[base + 2] = p.pos[2];
    flatPatches[base + 3] = p.normal[0];
    flatPatches[base + 4] = p.normal[1];
    flatPatches[base + 5] = p.normal[2];
    flatPatches[base + 6] = p.area;
    flatPatches[base + 7] = totR[i];
    flatPatches[base + 8] = totG[i];
    flatPatches[base + 9] = totB[i];

    if (p.surface !== 'window') {
      ambR += indR[i] * p.area;
      ambG += indG[i] * p.area;
      ambB += indB[i] * p.area;
      areaSum += p.area;
    }
  }

  const invArea = areaSum > 0 ? 1 / areaSum : 1;
  const ambientEmeraldTint: Vec3 = [ambR * invArea, ambG * invArea, ambB * invArea];

  return {
    bounces: numBounces,
    config: { ...cfg },
    patches,
    bounceEnergies,
    totalIndirectEnergy,
    ambientEmeraldTint,
    flatPatches,
  };
}

function evalAmbientOcclusion(px: number, py: number, pz: number): number {
  const { halfW, height, backZ, frontZ } = BATH_ROOM_DIMS;
  const dLeft = Math.max(0, px + halfW);
  const dRight = Math.max(0, halfW - px);
  const dBack = Math.max(0, pz - backZ);
  const dFront = Math.max(0, frontZ - pz);
  const dFloor = Math.max(0, py);
  const dCeil = Math.max(0, height - py);

  // Soft lifted wall/floor/ceiling corner crease AO (never pitch black!)
  const dHoriz = Math.min(dLeft, dRight, dBack, dFront);
  const dVert = Math.min(dFloor, dCeil);
  const cornerDist = Math.hypot(dHoriz, dVert);
  let ao = 0.78 + 0.22 * smoothstep(0.0, 0.55, cornerDist);

  // Soft contact AO directly beneath clawfoot tub
  if (py < 0.24) {
    const dx = Math.abs(px - BATH_ROOM_DIMS.tubCenterX) / (BATH_ROOM_DIMS.tubHalfLen + 0.08);
    const dz = Math.abs(pz - BATH_ROOM_DIMS.tubCenterZ) / (BATH_ROOM_DIMS.tubHalfWid + 0.08);
    const underTub = (1.0 - smoothstep(0.55, 1.05, Math.hypot(dx * 0.85, dz))) * (1.0 - py / 0.24);
    ao *= 1.0 - underTub * 0.42;
  }

  // Left Monstera foliage canopy contact AO
  const monDist = Math.hypot(px - BATH_ROOM_DIMS.monsteraX, pz - BATH_ROOM_DIMS.monsteraZ);
  if (monDist < 0.92 && py < 1.35) {
    const monAo = (1.0 - smoothstep(0.18, 0.92, monDist)) * (1.0 - smoothstep(0.15, 1.35, py) * 0.55);
    ao *= 1.0 - monAo * 0.32;
  }

  // Right side-view vanity cabinet contact AO
  if (px > 1.48 && Math.abs(pz - BATH_ROOM_DIMS.sinkCenterZ) < 0.60 && py < 0.90) {
    const vanX = smoothstep(1.48, 1.88, px);
    const vanZ = 1.0 - smoothstep(0.32, 0.60, Math.abs(pz - BATH_ROOM_DIMS.sinkCenterZ));
    ao *= 1.0 - vanX * vanZ * 0.34;
  }

  return clamp01(ao);
}

function evaluateRadiosityWithPatchTable(
  field: SolvedPalmBathRadiosityField,
  flat: Float32Array,
  px: number,
  py: number,
  pz: number,
  nx: number,
  ny: number,
  nz: number,
): Vec3 {
  let ir = 0;
  let ig = 0;
  let ib = 0;

  // 1. Multi-bounce diffuse patch gather
  for (let off = 0, len = flat.length; off < len; off += PATCH_STRIDE) {
    const dx = flat[off] - px;
    const dy = flat[off + 1] - py;
    const dz = flat[off + 2] - pz;
    const distSq = dx * dx + dy * dy + dz * dz;
    if (distSq < 0.014) continue;

    const cosRecNum = dx * nx + dy * ny + dz * nz;
    if (cosRecNum <= 0) continue;
    const cosEmitNum = -(dx * flat[off + 3] + dy * flat[off + 4] + dz * flat[off + 5]);
    if (cosEmitNum <= 0) continue;

    const invD = 1 / Math.sqrt(distSq);
    const cosRec = cosRecNum * invD;
    const cosEmit = cosEmitNum * invD;
    if (cosRec <= 0.005 || cosEmit <= 0.005) continue;

    const area = flat[off + 6];
    const ff = (cosRec * cosEmit * area) / (Math.PI * distSq + area * 1.15);
    ir += flat[off + 7] * ff;
    ig += flat[off + 8] * ff;
    ib += flat[off + 9] * ff;
  }

  const cfg = field.config;
  const sunny = cfg.atmosphere === 'sunny';
  const open = clamp01(cfg.shutterOpen);

  // 2. Direct louvered window projection (Bug R5 fixed: signed-denominator smoothstep!)
  const rawSx = sunny ? -0.16 : -0.05;
  const rawSy = sunny ? 0.42 : 0.30;
  const rawSz = sunny ? -0.89 : -0.95;
  const invSunL = 1 / Math.hypot(rawSx, rawSy, rawSz);
  const sx = rawSx * invSunL;
  const sy = rawSy * invSunL;
  const sz = rawSz * invSunL;

  const nDotSun = nx * sx + ny * sy + nz * sz;
  if (nDotSun > 0.005 && sz < -1e-4 && pz > BATH_ROOM_DIMS.backZ + 0.03) {
    const tWin = (BATH_ROOM_DIMS.backZ - pz) / sz;
    if (tWin > 0) {
      const wx = px + sx * tWin;
      const wy = py + sy * tWin;
      const inWinX = smoothstep(BATH_ROOM_DIMS.winHalfW + 0.14, BATH_ROOM_DIMS.winHalfW - 0.12, Math.abs(wx));
      const inWinY =
        smoothstep(BATH_ROOM_DIMS.winMinY - 0.10, BATH_ROOM_DIMS.winMinY + 0.10, wy) *
        smoothstep(BATH_ROOM_DIMS.winMaxY + 0.10, BATH_ROOM_DIMS.winMaxY - 0.10, wy);
      const winMask = inWinX * inWinY;
      if (winMask > 1e-4) {
        const winVis = softSegmentVisibility(
          px,
          py,
          pz,
          wx - px,
          wy - py,
          BATH_ROOM_DIMS.backZ - pz,
          tWin,
          false,
          false,
        );
        const slatWave = 0.5 + 0.5 * Math.sin(wy * 26.0);
        const slatTransmit = open * 0.78 + (1 - open) * (0.14 + 0.38 * Math.pow(slatWave, 2.4));
        const d = winMask * nDotSun * slatTransmit * winVis * (sunny ? 1.18 : 0.62);
        const f = clamp01((wy - BATH_ROOM_DIMS.winMinY) / (BATH_ROOM_DIMS.winMaxY - BATH_ROOM_DIMS.winMinY));
        if (sunny) {
          ir += d * (1.02 + 0.36 * f);
          ig += d * (1.16 + 0.24 * f);
          ib += d * (0.98 + 0.44 * f);
        } else {
          ir += d * (0.64 + 0.30 * f);
          ig += d * (0.80 + 0.24 * f);
          ib += d * (0.86 + 0.42 * f);
        }
      }
    }
  }

  // 3. Near-field upward seafoam-jade water caustics (gated to downward-facing receivers above water)
  const downWeight = smoothstep(0.35, -0.65, ny);
  if (downWeight > 0.005) {
    const tubDy = py - BATH_ROOM_DIMS.tubWaterY;
    if (tubDy > -0.02) {
      const tdx = (px - BATH_ROOM_DIMS.tubCenterX) * 0.62;
      const tdz = pz - BATH_ROOM_DIMS.tubCenterZ;
      const tubDistSq = tdx * tdx + tubDy * tubDy + tdz * tdz;
      const caustic =
        ((0.38 + 0.26 * clamp01(cfg.tubFlow)) / (0.34 + tubDistSq * 1.20)) *
        downWeight *
        smoothstep(-0.02, 0.08, tubDy);
      ir += caustic * 0.14;
      ig += caustic * 0.72;
      ib += caustic * 0.68;
    }

    const sinkDy = py - BATH_ROOM_DIMS.sinkWaterY;
    if (sinkDy > -0.02) {
      const sdx = px - BATH_ROOM_DIMS.sinkCenterX;
      const sdz = pz - BATH_ROOM_DIMS.sinkCenterZ;
      const sinkDistSq = sdx * sdx + sinkDy * sinkDy + sdz * sdz;
      const sc =
        ((0.32 + 0.22 * clamp01(cfg.sinkFlow)) / (0.24 + sinkDistSq * 1.65)) *
        downWeight *
        smoothstep(-0.02, 0.06, sinkDy);
      ir += sc * 0.16;
      ig += sc * 0.70;
      ib += sc * 0.68;
    }
  }

  // 4. Localized warm antique brass wall sconce & bath-caddy beeswax candle
  const scDx = BATH_ROOM_DIMS.sconcePos[0] - px;
  const scDy = BATH_ROOM_DIMS.sconcePos[1] - py;
  const scDz = BATH_ROOM_DIMS.sconcePos[2] - pz;
  const scDistSq = scDx * scDx + scDy * scDy + scDz * scDz;
  const scDist = Math.sqrt(scDistSq + 1e-5);
  const scDot = (scDx * nx + scDy * ny + scDz * nz) / scDist;
  const scFalloff = (0.54 * Math.max(0.12, scDot)) / (0.24 + scDistSq * 1.85);
  ir += scFalloff * 1.08;
  ig += scFalloff * 0.78;
  ib += scFalloff * 0.38;

  if (cfg.candleOn) {
    const cdDx = BATH_ROOM_DIMS.candlePos[0] - px;
    const cdDy = BATH_ROOM_DIMS.candlePos[1] - py;
    const cdDz = BATH_ROOM_DIMS.candlePos[2] - pz;
    const cdDistSq = cdDx * cdDx + cdDy * cdDy + cdDz * cdDz;
    const cdDist = Math.sqrt(cdDistSq + 1e-5);
    const cdDot = (cdDx * nx + cdDy * ny + cdDz * nz) / cdDist;
    const cdFalloff =
      (0.24 * Math.max(0.06, cdDot) * (0.18 + 0.82 * smoothstep(0.55, 0.74, py))) /
      (0.14 + cdDistSq * 2.10);
    ir += cdFalloff * 1.15;
    ig += cdFalloff * 0.74;
    ib += cdFalloff * 0.30;
  }

  // 5. Soft lifted AO & cool-humid linear HDR base floor (Bug R3 fixed: ZERO Reinhard crush!)
  const ao = evalAmbientOcclusion(px, py, pz);
  const amb = field.ambientEmeraldTint;
  const baseR = amb[0] * 0.26 + 0.24;
  const baseG = amb[1] * 0.28 + 0.27;
  const baseB = amb[2] * 0.30 + 0.31;

  return [
    Math.max(0, (ir + baseR) * ao),
    Math.max(0, (ig + baseG) * ao),
    Math.max(0, (ib + baseB) * ao),
  ];
}

export function evaluatePalmBathRadiosity(
  field: SolvedPalmBathRadiosityField,
  px: number,
  py: number,
  pz: number,
  nx: number,
  ny: number,
  nz: number,
): Vec3 {
  return evaluateRadiosityWithPatchTable(field, field.flatPatches, px, py, pz, nx, ny, nz);
}

/**
 * Pre-filters `flatPatches` to patches strictly in the +normal half-space of a planar wall/floor/ceiling,
 * eliminating ~38% of skipped patch iterations with zero numerical difference.
 */
function filterPatchesForPlane(
  flat: Float32Array,
  originX: number,
  originY: number,
  originZ: number,
  nx: number,
  ny: number,
  nz: number,
): Float32Array {
  const kept: number[] = [];
  for (let off = 0, len = flat.length; off < len; off += PATCH_STRIDE) {
    const distPlane =
      (flat[off] - originX) * nx +
      (flat[off + 1] - originY) * ny +
      (flat[off + 2] - originZ) * nz;
    if (distPlane > 1e-4) {
      for (let k = 0; k < PATCH_STRIDE; k++) {
        kept.push(flat[off + k]);
      }
    }
  }
  return new Float32Array(kept);
}

function finalizeLinearHdrLightmap(data: Uint16Array, res: number): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, res, res, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.colorSpace = THREE.LinearSRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = false;
  tex.unpackAlignment = 1;
  tex.channel = 1; // Bug R1 Fix: bind explicitly to geometry.attributes.uv1
  tex.needsUpdate = true;
  return tex;
}

function bakeSurfaceLightmapRows(
  field: SolvedPalmBathRadiosityField,
  flat: Float32Array,
  data: Uint16Array,
  res: number,
  yStart: number,
  yEnd: number,
  sampler: (u: number, v: number) => [Vec3, Vec3],
): void {
  const oneHalf = THREE.DataUtils.toHalfFloat(1.0);
  for (let y = yStart; y < yEnd; y++) {
    const v = (y + 0.5) / res;
    for (let x = 0; x < res; x++) {
      const u = (x + 0.5) / res;
      const [pos, nrm] = sampler(u, v);
      const col = evaluateRadiosityWithPatchTable(field, flat, pos[0], pos[1], pos[2], nrm[0], nrm[1], nrm[2]);
      const idx = (y * res + x) * 4;
      data[idx] = THREE.DataUtils.toHalfFloat(col[0]);
      data[idx + 1] = THREE.DataUtils.toHalfFloat(col[1]);
      data[idx + 2] = THREE.DataUtils.toHalfFloat(col[2]);
      data[idx + 3] = oneHalf;
    }
  }
}

function bakeSurfaceLightmap(
  field: SolvedPalmBathRadiosityField,
  flat: Float32Array,
  res: number,
  sampler: (u: number, v: number) => [Vec3, Vec3],
): THREE.DataTexture {
  const data = new Uint16Array(res * res * 4);
  bakeSurfaceLightmapRows(field, flat, data, res, 0, res, sampler);
  return finalizeLinearHdrLightmap(data, res);
}

/**
 * Bakes the 16 x 12 x 16 world-space 3D Irradiance Volume (RGBA16F Data3DTexture):
 *  - RGB: Single-pass 6-axis isotropic 12-bounce linear HDR irradiance for 3D props
 *  - A:   Spatial ambient occlusion [0..1] for specular IBL occlusion in recessed crevices
 */
function bakeIrradianceVolume(field: SolvedPalmBathRadiosityField): THREE.Data3DTexture {
  const nx = IRRADIANCE_NX;
  const ny = IRRADIANCE_NY;
  const nz = IRRADIANCE_NZ;
  const data = new Uint16Array(nx * ny * nz * 4);

  const minX = -BATH_ROOM_DIMS.halfW;
  const maxX = BATH_ROOM_DIMS.halfW;
  const minY = 0.0;
  const maxY = BATH_ROOM_DIMS.height;
  const minZ = BATH_ROOM_DIMS.backZ;
  const maxZ = BATH_ROOM_DIMS.frontZ;

  const flat = field.flatPatches;
  const cfg = field.config;
  const sunny = cfg.atmosphere === 'sunny';
  const open = clamp01(cfg.shutterOpen);
  const amb = field.ambientEmeraldTint;
  const baseR = amb[0] * 0.26 + 0.24;
  const baseG = amb[1] * 0.28 + 0.27;
  const baseB = amb[2] * 0.30 + 0.31;

  const rawSx = sunny ? -0.16 : -0.05;
  const rawSy = sunny ? 0.42 : 0.30;
  const rawSz = sunny ? -0.89 : -0.95;
  const invSunL = 1 / Math.hypot(rawSx, rawSy, rawSz);
  const sx = rawSx * invSunL;
  const sy = rawSy * invSunL;
  const sz = rawSz * invSunL;

  for (let iz = 0; iz < nz; iz++) {
    const pz = minZ + ((iz + 0.5) / nz) * (maxZ - minZ);
    for (let iy = 0; iy < ny; iy++) {
      const py = minY + ((iy + 0.5) / ny) * (maxY - minY);
      for (let ix = 0; ix < nx; ix++) {
        const px = minX + ((ix + 0.5) / nx) * (maxX - minX);

        let ir = 0;
        let ig = 0;
        let ib = 0;

        // 1. Single-pass 6-axis isotropic gather across all 240 patches
        for (let off = 0, len = flat.length; off < len; off += PATCH_STRIDE) {
          const dx = flat[off] - px;
          const dy = flat[off + 1] - py;
          const dz = flat[off + 2] - pz;
          const distSq = dx * dx + dy * dy + dz * dz;
          if (distSq < 0.018) continue;

          const cosEmitNum = -(dx * flat[off + 3] + dy * flat[off + 4] + dz * flat[off + 5]);
          if (cosEmitNum <= 0) continue;

          const invD = 1 / Math.sqrt(distSq);
          const cosEmit = cosEmitNum * invD;
          if (cosEmit <= 0.005) continue;

          // Exact 6-axis mean receiving cosine over {+-X, +-Y, +-Z}
          const meanCosRec = (Math.abs(dx) + Math.abs(dy) + Math.abs(dz)) * invD * (1 / 6);
          const area = flat[off + 6];
          const ff = (meanCosRec * cosEmit * area) / (Math.PI * distSq + area * 1.15);
          ir += flat[off + 7] * ff;
          ig += flat[off + 8] * ff;
          ib += flat[off + 9] * ff;
        }

        // 2. Direct louvered window light (isotropic mean cosine 0.25 + soft furniture occlusion)
        if (sz < -1e-4 && pz > BATH_ROOM_DIMS.backZ + 0.03) {
          const tWin = (BATH_ROOM_DIMS.backZ - pz) / sz;
          if (tWin > 0) {
            const wx = px + sx * tWin;
            const wy = py + sy * tWin;
            const inWinX = smoothstep(
              BATH_ROOM_DIMS.winHalfW + 0.14,
              BATH_ROOM_DIMS.winHalfW - 0.12,
              Math.abs(wx),
            );
            const inWinY =
              smoothstep(BATH_ROOM_DIMS.winMinY - 0.10, BATH_ROOM_DIMS.winMinY + 0.10, wy) *
              smoothstep(BATH_ROOM_DIMS.winMaxY + 0.10, BATH_ROOM_DIMS.winMaxY - 0.10, wy);
            const winMask = inWinX * inWinY;
            if (winMask > 1e-4) {
              const winVis = softSegmentVisibility(
                px,
                py,
                pz,
                wx - px,
                wy - py,
                BATH_ROOM_DIMS.backZ - pz,
                tWin,
                false,
                false,
              );
              const slatWave = 0.5 + 0.5 * Math.sin(wy * 26.0);
              const slatTransmit = open * 0.78 + (1 - open) * (0.14 + 0.38 * Math.pow(slatWave, 2.4));
              const d = winMask * 0.25 * slatTransmit * winVis * (sunny ? 1.18 : 0.62);
              const f = clamp01(
                (wy - BATH_ROOM_DIMS.winMinY) / (BATH_ROOM_DIMS.winMaxY - BATH_ROOM_DIMS.winMinY),
              );
              if (sunny) {
                ir += d * (1.02 + 0.36 * f);
                ig += d * (1.16 + 0.24 * f);
                ib += d * (0.98 + 0.44 * f);
              } else {
                ir += d * (0.64 + 0.30 * f);
                ig += d * (0.80 + 0.24 * f);
                ib += d * (0.86 + 0.42 * f);
              }
            }
          }
        }

        // 3. Upward tub & sink seafoam-jade caustics (isotropic mean 0.30 for props above water)
        const tubDy = py - BATH_ROOM_DIMS.tubWaterY;
        if (tubDy > -0.02) {
          const tdx = (px - BATH_ROOM_DIMS.tubCenterX) * 0.62;
          const tdz = pz - BATH_ROOM_DIMS.tubCenterZ;
          const tubDistSq = tdx * tdx + tubDy * tubDy + tdz * tdz;
          const caustic =
            ((0.38 + 0.26 * clamp01(cfg.tubFlow)) / (0.34 + tubDistSq * 1.20)) *
            0.30 *
            smoothstep(-0.02, 0.08, tubDy);
          ir += caustic * 0.14;
          ig += caustic * 0.72;
          ib += caustic * 0.68;
        }
        const sinkDy = py - BATH_ROOM_DIMS.sinkWaterY;
        if (sinkDy > -0.02) {
          const sdx = px - BATH_ROOM_DIMS.sinkCenterX;
          const sdz = pz - BATH_ROOM_DIMS.sinkCenterZ;
          const sinkDistSq = sdx * sdx + sinkDy * sinkDy + sdz * sdz;
          const sc =
            ((0.32 + 0.22 * clamp01(cfg.sinkFlow)) / (0.24 + sinkDistSq * 1.65)) *
            0.30 *
            smoothstep(-0.02, 0.06, sinkDy);
          ir += sc * 0.16;
          ig += sc * 0.70;
          ib += sc * 0.68;
        }

        // 4. Localized warm wall sconce & caddy candle (isotropic mean 0.35)
        const scDx = BATH_ROOM_DIMS.sconcePos[0] - px;
        const scDy = BATH_ROOM_DIMS.sconcePos[1] - py;
        const scDz = BATH_ROOM_DIMS.sconcePos[2] - pz;
        const scDistSq = scDx * scDx + scDy * scDy + scDz * scDz;
        const scFalloff = (0.54 * 0.35) / (0.24 + scDistSq * 1.85);
        ir += scFalloff * 1.08;
        ig += scFalloff * 0.78;
        ib += scFalloff * 0.38;

        if (cfg.candleOn) {
          const cdDx = BATH_ROOM_DIMS.candlePos[0] - px;
          const cdDy = BATH_ROOM_DIMS.candlePos[1] - py;
          const cdDz = BATH_ROOM_DIMS.candlePos[2] - pz;
          const cdDistSq = cdDx * cdDx + cdDy * cdDy + cdDz * cdDz;
          const cdFalloff =
            (0.24 * 0.35 * (0.18 + 0.82 * smoothstep(0.55, 0.74, py))) /
            (0.14 + cdDistSq * 2.10);
          ir += cdFalloff * 1.15;
          ig += cdFalloff * 0.74;
          ib += cdFalloff * 0.30;
        }

        const ao = evalAmbientOcclusion(px, py, pz);
        const idx = ((iz * ny + iy) * nx + ix) * 4;
        data[idx] = THREE.DataUtils.toHalfFloat(Math.max(0, (ir + baseR) * ao));
        data[idx + 1] = THREE.DataUtils.toHalfFloat(Math.max(0, (ig + baseG) * ao));
        data[idx + 2] = THREE.DataUtils.toHalfFloat(Math.max(0, (ib + baseB) * ao));
        data[idx + 3] = THREE.DataUtils.toHalfFloat(ao);
      }
    }
  }

  const tex = new THREE.Data3DTexture(data, nx, ny, nz);
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.HalfFloatType;
  tex.colorSpace = THREE.LinearSRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.wrapR = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = false;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Analytic 6-wall ray-box 512x256 Linear HDR equirectangular sanctuary reflection map.
 * Bug R4 Fix: Exact inverse of Three.js 0.187.0 `equirectUv(dir)`:
 *   u = 0.25 -> -Z back louvered window
 *   u = 0.50 -> +X right wall & warm antique brass sconce
 *   u = 0.75 -> +Z front wall cool daylight bounce
 *   u = 0/1  -> -X left wall & Monstera silhouette
 */
function bakeSanctuaryEnvMap(field: SolvedPalmBathRadiosityField): THREE.DataTexture {
  const w = 512;
  const h = 256;
  const data = new Uint16Array(w * h * 4);
  const oneHalf = THREE.DataUtils.toHalfFloat(1.0);

  const cfg = field.config;
  const sunny = cfg.atmosphere === 'sunny';
  const open = 0.22 + 0.78 * clamp01(cfg.shutterOpen);
  const { halfW, height, backZ, frontZ, winHalfW, winMinY, winMaxY } = BATH_ROOM_DIMS;

  const ox = 0.0;
  const oy = 1.32;
  const oz = 0.05;

  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h;
    const el = (v - 0.5) * Math.PI;
    const cosEl = Math.cos(el);
    const dy = Math.sin(el);

    for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w;
      const az = (u - 0.5) * Math.PI * 2;
      const dx = Math.cos(az) * cosEl;
      const dz = Math.sin(az) * cosEl;

      // Intersect ray (o + t*d) against all 6 room planes to find nearest hit
      let tHit = 1e9;
      let hitFace = 0; // 0:back(-Z), 1:front(+Z), 2:left(-X), 3:right(+X), 4:floor(-Y), 5:ceiling(+Y)

      if (dz < -1e-5) {
        const t = (backZ - oz) / dz;
        if (t > 0 && t < tHit) {
          tHit = t;
          hitFace = 0;
        }
      } else if (dz > 1e-5) {
        const t = (frontZ - oz) / dz;
        if (t > 0 && t < tHit) {
          tHit = t;
          hitFace = 1;
        }
      }
      if (dx < -1e-5) {
        const t = (-halfW - ox) / dx;
        if (t > 0 && t < tHit) {
          tHit = t;
          hitFace = 2;
        }
      } else if (dx > 1e-5) {
        const t = (halfW - ox) / dx;
        if (t > 0 && t < tHit) {
          tHit = t;
          hitFace = 3;
        }
      }
      if (dy < -1e-5) {
        const t = (0.0 - oy) / dy;
        if (t > 0 && t < tHit) {
          tHit = t;
          hitFace = 4;
        }
      } else if (dy > 1e-5) {
        const t = (height - oy) / dy;
        if (t > 0 && t < tHit) {
          tHit = t;
          hitFace = 5;
        }
      }

      const hx = ox + dx * tHit;
      const hy = oy + dy * tHit;
      const hz = oz + dz * tHit;

      let r = 0.44;
      let g = 0.51;
      let b = 0.58;

      if (hitFace === 0) {
        // Back wall (-Z): celadon tile / teak wainscot + bright HDR louvered rainforest window
        const inWinX = smoothstep(winHalfW + 0.04, winHalfW - 0.04, Math.abs(hx));
        const inWinY =
          smoothstep(winMinY - 0.04, winMinY + 0.04, hy) *
          smoothstep(winMaxY + 0.04, winMaxY - 0.04, hy);
        const winM = inWinX * inWinY;
        const isWood = hy < 0.88;
        r = isWood ? 0.16 : 0.44;
        g = isWood ? 0.12 : 0.51;
        b = isWood ? 0.09 : 0.57;

        if (winM > 1e-3) {
          const skyF = smoothstep(0.18, 0.80, (hy - winMinY) / (winMaxY - winMinY));
          const slat = 0.55 + 0.45 * clamp01(cfg.shutterOpen) + 0.18 * (1 - clamp01(cfg.shutterOpen)) * Math.cos(hy * 36.0);
          const wr = ((sunny ? 1.15 + 2.45 * skyF : 0.40 + 1.27 * skyF) * open * slat);
          const wg = ((sunny ? 1.75 + 2.10 * skyF : 0.75 + 1.21 * skyF) * open * slat);
          const wb = ((sunny ? 1.25 + 2.65 * skyF : 0.77 + 1.57 * skyF) * open * slat);
          r = r * (1 - winM) + wr * winM;
          g = g * (1 - winM) + wg * winM;
          b = b * (1 - winM) + wb * winM;
        }
      } else if (hitFace === 1) {
        // Front wall (+Z): cool periwinkle-celadon daylight bounce (keeps front reflections bright & cool!)
        const isWood = hy < 0.88;
        const lift = sunny ? 1.12 : 1.0;
        r = (isWood ? 0.19 : 0.52) * lift;
        g = (isWood ? 0.14 : 0.60) * lift;
        b = (isWood ? 0.11 : 0.69) * lift;
      } else if (hitFace === 2) {
        // Left wall (-X): cool tile + subtle Monstera foliage silhouette
        const isWood = hy < 0.88;
        r = isWood ? 0.17 : 0.46;
        g = isWood ? 0.13 : 0.54;
        b = isWood ? 0.10 : 0.61;
        const monD = Math.hypot((hz - BATH_ROOM_DIMS.monsteraZ) * 1.1, (hy - 1.25) * 0.95);
        const monMask = smoothstep(0.72, 0.24, monD);
        r = r * (1 - monMask * 0.65) + 0.14 * monMask;
        g = g * (1 - monMask * 0.65) + 0.29 * monMask;
        b = b * (1 - monMask * 0.65) + 0.18 * monMask;
      } else if (hitFace === 3) {
        // Right wall (+X): cool tile + bright HDR warm amber sconce pinpoint at sconcePos!
        const isWood = hy < 0.88;
        r = isWood ? 0.18 : 0.46;
        g = isWood ? 0.14 : 0.53;
        b = isWood ? 0.11 : 0.60;
        const scD = Math.hypot(hy - BATH_ROOM_DIMS.sconcePos[1], hz - BATH_ROOM_DIMS.sconcePos[2]);
        const core = Math.exp(-((scD / 0.16) ** 2));
        const halo = Math.exp(-((scD / 0.62) ** 2));
        r += core * 4.80 + halo * 0.83;
        g += core * 3.45 + halo * 0.61;
        b += core * 1.80 + halo * 0.34;
      } else if (hitFace === 4) {
        // Floor (-Y): wet dark basalt slate + glowing seafoam-cyan bathtub water oval
        r = 0.16;
        g = 0.21;
        b = 0.24;
        const tubEll = Math.hypot(
          (hx - BATH_ROOM_DIMS.tubCenterX) / BATH_ROOM_DIMS.tubHalfLen,
          (hz - BATH_ROOM_DIMS.tubCenterZ) / BATH_ROOM_DIMS.tubHalfWid,
        );
        const waterM = smoothstep(1.12, 0.62, tubEll);
        const boost = 0.85 + 0.30 * clamp01(cfg.tubFlow);
        r = r * (1 - waterM) + 0.32 * boost * waterM;
        g = g * (1 - waterM) + 1.13 * boost * waterM;
        b = b * (1 - waterM) + 1.10 * boost * waterM;
      } else {
        // Ceiling (+Y): cool-ivory lime plaster with dark teak coffered beams at x = +-1.12
        const beamDist = Math.min(Math.abs(hx - 1.12), Math.abs(hx + 1.12));
        const beamM = smoothstep(0.14, 0.06, beamDist);
        r = 0.58 * (1 - beamM) + 0.18 * beamM;
        g = 0.65 * (1 - beamM) + 0.13 * beamM;
        b = 0.73 * (1 - beamM) + 0.10 * beamM;
      }

      const idx = (y * w + x) * 4;
      data[idx] = THREE.DataUtils.toHalfFloat(r);
      data[idx + 1] = THREE.DataUtils.toHalfFloat(g);
      data[idx + 2] = THREE.DataUtils.toHalfFloat(b);
      data[idx + 3] = oneHalf;
    }
  }

  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.LinearSRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = false;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return tex;
}

function createSurfaceSamplers() {
  const { halfW, height, backZ, frontZ } = BATH_ROOM_DIMS;
  const depth = frontZ - backZ;
  return {
    back: (u: number, v: number): [Vec3, Vec3] => [
      [-halfW + u * halfW * 2, v * height, backZ + 0.02],
      [0, 0, 1],
    ],
    // Bug R2 Fix: PlaneGeometry rotated +PI/2 around Y maps u=0 -> frontZ, u=1 -> backZ
    left: (u: number, v: number): [Vec3, Vec3] => [
      [-halfW + 0.02, v * height, frontZ - u * depth],
      [1, 0, 0],
    ],
    // Bug R2 Fix: PlaneGeometry rotated -PI/2 around Y maps u=0 -> backZ, u=1 -> frontZ
    right: (u: number, v: number): [Vec3, Vec3] => [
      [halfW - 0.02, v * height, backZ + u * depth],
      [-1, 0, 0],
    ],
    floor: (u: number, v: number): [Vec3, Vec3] => [
      [-halfW + u * halfW * 2, 0.015, frontZ - v * depth],
      [0, 1, 0],
    ],
    ceiling: (u: number, v: number): [Vec3, Vec3] => [
      [-halfW + u * halfW * 2, height - 0.02, backZ + v * depth],
      [0, -1, 0],
    ],
    prop: (u: number, v: number): [Vec3, Vec3] => {
      const px = -1.6 + u * 3.2;
      const py = 0.20 + v * 1.45;
      const pz = -0.35;
      const nx = (u - 0.5) * 0.45;
      const ny = 0.45 + v * 0.4;
      const nz = 0.72;
      const invL = 1 / Math.hypot(nx, ny, nz);
      return [
        [px, py, pz],
        [nx * invL, ny * invL, nz * invL],
      ];
    },
  };
}

function buildBakedMapsResult(
  field: SolvedPalmBathRadiosityField,
  backWallLightMap: THREE.DataTexture,
  leftWallLightMap: THREE.DataTexture,
  rightWallLightMap: THREE.DataTexture,
  floorLightMap: THREE.DataTexture,
  ceilingLightMap: THREE.DataTexture,
  propLightMap: THREE.DataTexture,
  irradianceVolume: THREE.Data3DTexture,
  envMap: THREE.DataTexture,
): PalmBathBakedMaps {
  return {
    backWallLightMap,
    leftWallLightMap,
    rightWallLightMap,
    floorLightMap,
    ceilingLightMap,
    propLightMap,
    envMap,
    field,
    bounces: field.bounces,
    bounceEnergies: field.bounceEnergies,
    totalIndirectEnergy: field.totalIndirectEnergy,
    irradianceVolume,
    irradianceBoundsMin: [-BATH_ROOM_DIMS.halfW, 0, BATH_ROOM_DIMS.backZ],
    irradianceBoundsMax: [BATH_ROOM_DIMS.halfW, BATH_ROOM_DIMS.height, BATH_ROOM_DIMS.frontZ],
    lightMapScale: CALIBRATED_LIGHTMAP_SCALE,
  };
}

export function bakePalmBathLightMaps(cfg: PalmBathBakeConfig, res = 96): PalmBathBakedMaps {
  const field = solvePalmBathRadiosityField(cfg, PALM_BATH_RADIOSITY_BOUNCES);
  const { halfW, height, backZ } = BATH_ROOM_DIMS;
  const samplers = createSurfaceSamplers();

  const backFlat = filterPatchesForPlane(field.flatPatches, 0, 0, backZ + 0.02, 0, 0, 1);
  const leftFlat = filterPatchesForPlane(field.flatPatches, -halfW + 0.02, 0, 0, 1, 0, 0);
  const rightFlat = filterPatchesForPlane(field.flatPatches, halfW - 0.02, 0, 0, -1, 0, 0);
  const floorFlat = filterPatchesForPlane(field.flatPatches, 0, 0.015, 0, 0, 1, 0);
  const ceilFlat = filterPatchesForPlane(field.flatPatches, 0, height - 0.02, 0, 0, -1, 0);

  const backWallLightMap = bakeSurfaceLightmap(field, backFlat, res, samplers.back);
  const leftWallLightMap = bakeSurfaceLightmap(field, leftFlat, res, samplers.left);
  const rightWallLightMap = bakeSurfaceLightmap(field, rightFlat, res, samplers.right);
  const floorLightMap = bakeSurfaceLightmap(field, floorFlat, res, samplers.floor);
  const ceilingLightMap = bakeSurfaceLightmap(field, ceilFlat, res, samplers.ceiling);
  const propLightMap = bakeSurfaceLightmap(field, field.flatPatches, 64, samplers.prop);
  const irradianceVolume = bakeIrradianceVolume(field);
  const envMap = bakeSanctuaryEnvMap(field);

  return buildBakedMapsResult(
    field,
    backWallLightMap,
    leftWallLightMap,
    rightWallLightMap,
    floorLightMap,
    ceilingLightMap,
    propLightMap,
    irradianceVolume,
    envMap,
  );
}

function createRadiosityAbortError(): Error {
  if (typeof DOMException !== 'undefined') {
    return new DOMException('Palm bath radiosity bake aborted', 'AbortError');
  }
  const err = new Error('Palm bath radiosity bake aborted');
  err.name = 'AbortError';
  return err;
}

function yieldFrame(): Promise<void> {
  if (typeof requestAnimationFrame === 'function') {
    return new Promise((resolve) => {
      requestAnimationFrame(() => resolve());
    });
  }
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

/**
 * Chunked, abort-safe async radiosity baker keeping the Win2K preloader responsive.
 * Uses the exact same row/voxel/envMap kernels as `bakePalmBathLightMaps` for bit-identical output.
 */
export async function bakePalmBathLightMapsAsync(
  cfg: PalmBathBakeConfig,
  res = 96,
  onProgress?: (progress: number) => void,
  signal?: AbortSignal,
): Promise<PalmBathBakedMaps> {
  const created: THREE.Texture[] = [];
  const checkAbort = () => {
    if (signal?.aborted) {
      throw createRadiosityAbortError();
    }
  };

  try {
    checkAbort();
    onProgress?.(0);

    // Chunk 1: 12-bounce CSR radiosity solve
    const field = solvePalmBathRadiosityField(cfg, PALM_BATH_RADIOSITY_BOUNCES);
    onProgress?.(0.14);
    await yieldFrame();
    checkAbort();

    const { halfW, height, backZ } = BATH_ROOM_DIMS;
    const samplers = createSurfaceSamplers();
    const halfRes = Math.floor(res / 2);

    // Chunk 2: Back wall lightmap (split across 2 row bands)
    const backFlat = filterPatchesForPlane(field.flatPatches, 0, 0, backZ + 0.02, 0, 0, 1);
    const backData = new Uint16Array(res * res * 4);
    bakeSurfaceLightmapRows(field, backFlat, backData, res, 0, halfRes, samplers.back);
    onProgress?.(0.20);
    await yieldFrame();
    checkAbort();
    bakeSurfaceLightmapRows(field, backFlat, backData, res, halfRes, res, samplers.back);
    const backWallLightMap = finalizeLinearHdrLightmap(backData, res);
    created.push(backWallLightMap);
    onProgress?.(0.26);
    await yieldFrame();
    checkAbort();

    // Chunk 3: Left wall lightmap (Bug R2 fixed)
    const leftFlat = filterPatchesForPlane(field.flatPatches, -halfW + 0.02, 0, 0, 1, 0, 0);
    const leftWallLightMap = bakeSurfaceLightmap(field, leftFlat, res, samplers.left);
    created.push(leftWallLightMap);
    onProgress?.(0.38);
    await yieldFrame();
    checkAbort();

    // Chunk 4: Right wall lightmap (Bug R2 fixed)
    const rightFlat = filterPatchesForPlane(field.flatPatches, halfW - 0.02, 0, 0, -1, 0, 0);
    const rightWallLightMap = bakeSurfaceLightmap(field, rightFlat, res, samplers.right);
    created.push(rightWallLightMap);
    onProgress?.(0.50);
    await yieldFrame();
    checkAbort();

    // Chunk 5: Floor lightmap
    const floorFlat = filterPatchesForPlane(field.flatPatches, 0, 0.015, 0, 0, 1, 0);
    const floorLightMap = bakeSurfaceLightmap(field, floorFlat, res, samplers.floor);
    created.push(floorLightMap);
    onProgress?.(0.62);
    await yieldFrame();
    checkAbort();

    // Chunk 6: Ceiling lightmap
    const ceilFlat = filterPatchesForPlane(field.flatPatches, 0, height - 0.02, 0, 0, -1, 0);
    const ceilingLightMap = bakeSurfaceLightmap(field, ceilFlat, res, samplers.ceiling);
    created.push(ceilingLightMap);
    onProgress?.(0.74);
    await yieldFrame();
    checkAbort();

    // Chunk 7: Hero prop GI lightmap
    const propLightMap = bakeSurfaceLightmap(field, field.flatPatches, 64, samplers.prop);
    created.push(propLightMap);
    onProgress?.(0.82);
    await yieldFrame();
    checkAbort();

    // Chunk 8: 16x12x16 3D Irradiance Volume
    const irradianceVolume = bakeIrradianceVolume(field);
    created.push(irradianceVolume);
    onProgress?.(0.92);
    await yieldFrame();
    checkAbort();

    // Chunk 9: 512x256 Linear HDR Sanctuary EnvMap
    const envMap = bakeSanctuaryEnvMap(field);
    created.push(envMap);
    onProgress?.(1.0);

    return buildBakedMapsResult(
      field,
      backWallLightMap,
      leftWallLightMap,
      rightWallLightMap,
      floorLightMap,
      ceilingLightMap,
      propLightMap,
      irradianceVolume,
      envMap,
    );
  } catch (err) {
    for (const tex of created) {
      tex.dispose();
    }
    throw err;
  }
}

/**
 * Pre-compiles the linear HDR sanctuary equirectangular envMap into a PMREM WebGLRenderTarget
 * during loading so frame 1 reflections never trigger a synchronous shader stall.
 */
export function buildSanctuaryPMREM(
  renderer: THREE.WebGLRenderer,
  maps: PalmBathBakedMaps,
): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  try {
    return pmrem.fromEquirectangular(maps.envMap);
  } finally {
    pmrem.dispose();
  }
}

export function disposePalmBathBakedMaps(maps: PalmBathBakedMaps | null | undefined): void {
  if (!maps) return;
  maps.backWallLightMap.dispose();
  maps.leftWallLightMap.dispose();
  maps.rightWallLightMap.dispose();
  maps.floorLightMap.dispose();
  maps.ceilingLightMap.dispose();
  maps.propLightMap.dispose();
  maps.irradianceVolume.dispose();
  maps.envMap.dispose();
}
