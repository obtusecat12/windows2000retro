// Tiki Cascade — PixelCore WebGL2 16/32-bit Sanctuary Renderer (Day & Dusk/Night Afterglow)
// Hybrid-ready: renders Layers 0..5 (clouds, volcanic peaks, dense 64-palm coastal forest,
// 4-tier turquoise lagoon, 6 monumental statues, varied driftwood-rope lanterns, growing pineapple,
// Bird of Paradise, tropical flowers, live lights, caustics & spouts), while leaving the bottom
// foreground rock bank cleanly open for the reused original tc_layer5_pool4_front.png + desktop waterfall!
import { createRenderer } from './pixelcore/gfx/renderer.js';
import {
  rampFrom, buildPalette, paletteBudget, registerPalette,
  litRamp, mixRamps, airRamps,
} from './pixelcore/gfx/palette.js';
import { hexToLinear, clamp, lerp } from './pixelcore/core/math.js';
import { setFrame } from './pixelcore/core/scale.js';
import { cycle } from './pixelcore/core/period.js';
import { valueNoise, hash2 } from './pixelcore/core/rng.js';
import { createEvents } from './pixelcore/core/events.js';
import { bakeScene } from './pixelcore/world/bake.js';
import { liveFromLayer } from './pixelcore/world/camera.js';
import { keyLight } from './pixelcore/gfx/lightenv.js';
import { bakeOcclusion } from './pixelcore/paint/rimbake.js';
import { reflectBand } from './pixelcore/paint/water.js';
import { shapePoly, shapeEllipse, shapeBlob, shapeRect, shapeOp, shapeEdge } from './pixelcore/paint/form-shape.js';
import { formFlat, formRound, formRelief, formBevel } from './pixelcore/paint/form-frame.js';
import { patternOf } from './pixelcore/paint/form-material.js';
import { paintSurface } from './pixelcore/paint/form-surface.js';
import { createWind } from './pixelcore/live/core.js';
import { createLife } from './pixelcore/live/life.js';
import { createField } from './pixelcore/live/field.js';
import { createWarp } from './pixelcore/live/painted.js';

export const TIKI_PC_WIDTH = 384;
export const TIKI_PC_HEIGHT = 224;
const W = TIKI_PC_WIDTH;
const H = TIKI_PC_HEIGHT;
const WORLD_W = 544; // Generous parallax pan range (+/- 75px) with zero blank edges!
const CAM_CENTER_X = (WORLD_W - W) >> 1; // 80
const T = 6; // Seamless 6-second loop
const SEED = 20007;

// ---------------------------------------------------------------------------
// 1. Palettes — High-Contrast 4-Tier Water Steps (Day & Dusk/Night Afterglow)
// ---------------------------------------------------------------------------
const DAY_SKY      = rampFrom([0x4ec4d2, 0x82dcdf, 0xb8eff0, 0xe8fbfa], 8);
const DAY_CLOUD    = rampFrom([0x84d0d8, 0xb8e8ec, 0xe2f7f7, 0xffffff], 6);
const DAY_MTN_FAR  = rampFrom([0x4ea6b4, 0x72c2c8, 0x9cdedb, 0xcaf1ef], 5);
const DAY_MTN_MID  = rampFrom([0x226864, 0x35867a, 0x55a894, 0x84cbb4], 5);
const DAY_GROVE    = rampFrom([0x0a1e16, 0x153526, 0x245235, 0x3a7346, 0x589458, 0x7db36c], 6);
const DAY_GTRUNK   = rampFrom([0x1c1a16, 0x363028, 0x564c3f, 0x786c5c], 4);

const DAY_W_FAR    = rampFrom([0x8ef3ee, 0xa8faf6, 0xbefcf8, 0xe4fffe], 5);
const DAY_W_MID    = rampFrom([0x32dcd2, 0x4eece1, 0x6ef6ec, 0xbefff9], 5);
const DAY_W_NEAR   = rampFrom([0x12a49a, 0x1ec2b4, 0x2ed4c4, 0x84f5ea], 5);
const DAY_W_FRONT  = rampFrom([0x2ed4e0, 0x48e6ee, 0x6cf4f8, 0xc4fffd], 5);

const NGT_SKY      = rampFrom([0x121933, 0x26264c, 0x54365e, 0x994a62, 0xd87058, 0xf4a468], 9);
const NGT_CLOUD    = rampFrom([0x252446, 0x543a5c, 0x9b5362, 0xde8264, 0xffbf82], 6);
const NGT_MTN_FAR  = rampFrom([0x1e203e, 0x342c50, 0x5d3d5f, 0x945668], 5);
const NGT_MTN_MID  = rampFrom([0x101c2d, 0x1c2f40, 0x2f4352, 0x545464], 5);
const NGT_GROVE    = rampFrom([0x071216, 0x0d1f24, 0x163033, 0x244545, 0x385b54, 0x547466], 6);
const NGT_GTRUNK   = rampFrom([0x121216, 0x221f26, 0x382e34, 0x544244], 4);

const NGT_W_FAR    = rampFrom([0x303858, 0x56486c, 0x985e6e, 0xdc8c6e], 5);
const NGT_W_MID    = rampFrom([0x12384c, 0x205466, 0x367682, 0x6e989c], 5);
const NGT_W_NEAR   = rampFrom([0x081e30, 0x0f3246, 0x1a4c5e, 0x347482], 5);
const NGT_W_FRONT  = rampFrom([0x123e54, 0x1f5e72, 0x348896, 0x6ac0c6], 5);

const STONE_RAMP   = rampFrom([0x142220, 0x2b3e38, 0x4e665c, 0x7d9485, 0xb6cab4], 9);
const BASALT_ROCK  = rampFrom([0x0d1615, 0x182623, 0x283a34, 0x3e544b, 0x5a7064], 6);
const WET_STONE    = rampFrom([0x0b1d22, 0x17343a, 0x2b565a, 0x4f8484], 5);
const MOSS_ROCK    = rampFrom([0x10241a, 0x1f3f2a, 0x366237, 0x5a8c43, 0x88b558], 6);
const PALM_LEAF    = rampFrom([0x082016, 0x133c27, 0x236034, 0x408640, 0x6fb250], 6);
const TRUNK_RAMP   = rampFrom([0x1c1f17, 0x3a372a, 0x625a43, 0x8f8568], 5);
const FOAM_RAMP    = rampFrom([0x129ab4, 0x38d8da, 0x94faf4, 0xdcfffc, 0xffffff], 5);

const LANTERN_GLOW = rampFrom([0x5c0e08, 0xa41c0c, 0xe44412, 0xff8222, 0xffcc54, 0xfff6b8], 6);
const ROPE_RAMP    = rampFrom([0x261b10, 0x4e3a24, 0x846642, 0xb89668], 4);
const PINE_GOLD    = rampFrom([0x5e3c0e, 0xa87218, 0xdda82e, 0xffe066], 4);
const PINE_LEAF    = rampFrom([0x123832, 0x225a48, 0x3d825e, 0x68ad74], 4);
const FLOWER_RED   = rampFrom([0x7a1220, 0xc82236, 0xf24a52, 0xff9890], 4);
const FLOWER_BLUE  = rampFrom([0x142c7a, 0x2458c4, 0x4692f2, 0x98d4ff], 4);

const DAY_SUN = [1.0, 0.97, 0.88];
const DAY_ENV = {
  palette: 'tiki_day',
  loop: T,
  litClamp: 1.06,
  sky: { top: hexToLinear(0x4ec4d2), bottom: hexToLinear(0xe4fbfa) },
  ambient: { near: [0.17, 0.25, 0.27], far: [0.30, 0.44, 0.46] },
  ...keyLight({ azimuth: 130, elevation: 36, caster: 24, color: DAY_SUN, intensity: 1.30 }),
  fog: { near: hexToLinear(0x88efee), far: hexToLinear(0xb4f7f6), start: 0.68, density: 0.36 },
  occlusion: { fill: 0.82, key: 0.44 },
  bloom: { threshold: 0.82, intensity: 0.28, halo: 0 },
  lights: { dither: 0.0 },
};

const NGT_SUN = [0.95, 0.56, 0.44];
const NGT_ENV = {
  palette: 'tiki_night',
  loop: T,
  litClamp: 0.92,
  sky: { top: hexToLinear(0x121933), bottom: hexToLinear(0xe88660) },
  ambient: { near: [0.11, 0.16, 0.24], far: [0.18, 0.22, 0.34] },
  ...keyLight({ azimuth: 138, elevation: 22, caster: 24, color: NGT_SUN, intensity: 0.42 }),
  fog: { near: hexToLinear(0x303658), far: hexToLinear(0x6e4866), start: 0.60, density: 0.48 },
  occlusion: { fill: 0.82, key: 0.45 },
  bloom: { threshold: 0.60, intensity: 0.62, halo: 0 },
  lights: { dither: 0.015 },
};

const LANTERN_LIN = hexToLinear(0xff6414);

const registeredPalettes = { day: false, night: false };
function ensurePalette(mode) {
  const key = mode === 'night' ? 'night' : 'day';
  if (registeredPalettes[key]) return;
  registeredPalettes[key] = true;
  const reg = (name, env, sky, cloud, mtnF, mtnM, grove, gTrunk, wF, wM, wN, wFr, isNight) => {
    const keyMax = env.sun.color.map((c) => c * env.sun.intensity * 1.65);
    const lampMax = LANTERN_LIN.map((c) => c * (isNight ? 2.5 : 0.75));
    const litOpt = { steps: 4, from: 0, to: 1, litClamp: env.litClamp };
    const spec = {
      ramps: [
        sky, cloud, mtnF, mtnM, grove, gTrunk,
        wF, wM, wN, wFr,
        STONE_RAMP, BASALT_ROCK, WET_STONE, MOSS_ROCK, PALM_LEAF, TRUNK_RAMP, FOAM_RAMP,
        LANTERN_GLOW, ROPE_RAMP, PINE_GOLD, PINE_LEAF, FLOWER_RED, FLOWER_BLUE,
        ...mixRamps(
          [STONE_RAMP.slice(1, 7), BASALT_ROCK.slice(0, 5), MOSS_ROCK.slice(1, 5), PALM_LEAF.slice(0, 5)],
          isNight ? [keyMax, lampMax] : [keyMax],
          { ...litOpt, steps: isNight ? 3 : 4, fill: env.ambient.near },
        ),
        litRamp(STONE_RAMP.slice(1, 5), keyMax, { ...litOpt, steps: 3, fill: env.ambient.far, fog: env.fog.far, fogAmount: 0.35 }),
        litRamp(wN.slice(0, 4), lampMax, { ...litOpt, steps: 3, fill: env.ambient.near }),
        ...airRamps(sky, env, { fogAt: [0.88, 0.74] }),
      ],
    };
    const b = paletteBudget(spec);
    if (b.count > 256) throw new Error(`TikiCascade palette ${name} over budget: ${b.count}`);
    registerPalette(name, buildPalette(spec));
  };
  if (key === 'night') {
    reg('tiki_night', NGT_ENV, NGT_SKY, NGT_CLOUD, NGT_MTN_FAR, NGT_MTN_MID, NGT_GROVE, NGT_GTRUNK, NGT_W_FAR, NGT_W_MID, NGT_W_NEAR, NGT_W_FRONT, true);
  } else {
    reg('tiki_day', DAY_ENV, DAY_SKY, DAY_CLOUD, DAY_MTN_FAR, DAY_MTN_MID, DAY_GROVE, DAY_GTRUNK, DAY_W_FAR, DAY_W_MID, DAY_W_NEAR, DAY_W_FRONT, false);
  }
}

const LAYERS = [
  { name: 'sky',        z: 1.00, parallax: 0.08 },
  { name: 'farPalms',   z: 0.88, parallax: 0.22 },
  { name: 'tier1',      z: 0.74, parallax: 0.42 },
  { name: 'tier2Hero',  z: 0.56, parallax: 0.66 },
  { name: 'tier3Near',  z: 0.38, parallax: 0.90 },
  { name: 'tier4Front', z: 0.24, parallax: 1.08 },
];

const WATER_Z = { tier1: 0.76, tier2Hero: 0.58, tier3Near: 0.40, tier4Front: 0.26 };

const MAT_STONE        = { ramp: STONE_RAMP,  body: 4, wear: 0.26, pattern: patternOf('grain',  { cell: [6, 6], seed: 101 }), light: { gloss: 0.10 } };
const MAT_STONE_CARVED = { ramp: STONE_RAMP,  body: 5, wear: 0.14, light: { gloss: 0.16 } };
const MAT_BASALT       = { ramp: BASALT_ROCK, body: 2, wear: 0.34, pattern: patternOf('clumps', { cell: [7, 5], seed: 205 }), light: { gloss: 0.16 } };
const MAT_BASALT_DARK  = { ramp: BASALT_ROCK, body: 1, wear: 0.28, pattern: patternOf('grain',  { cell: [5, 5], seed: 209 }), light: { gloss: 0.32 } };
const MAT_MOSS_ROCK    = { ramp: MOSS_ROCK,   body: 3, wear: 0.28, pattern: patternOf('clumps', { cell: [6, 5], seed: 202 }), light: { gloss: 0.06 } };
const MAT_MOSS_CAP     = { ramp: MOSS_ROCK,   body: 4, wear: 0.20, light: { gloss: 0.04 } };
const LIGHT_DIR        = [-0.66, -0.75];

// ---------------------------------------------------------------------------
// Procedural Painters
// ---------------------------------------------------------------------------
function fbm2(x, y, seed) {
  return (
    valueNoise(x, y, seed) * 0.55 +
    valueNoise(x * 2.13 + 7.1, y * 2.13 + 3.7, seed + 17) * 0.30 +
    valueNoise(x * 4.41 + 19.3, y * 4.41 + 11.2, seed + 39) * 0.15
  );
}

function paintOrganicSkyAndClouds(pb, skyRamp, cloudRamp, isNight) {
  const bw = pb.w;
  const bayer = [[0, 2], [3, 1]];
  pb.brush({ z: 1.0, occ: 0, nx: 0, ny: -1, ztest: false });

  for (let y = 0; y < H; y++) {
    const v = clamp(y / 128, 0, 1);
    const curve = isNight ? Math.pow(v, 1.35) : v;
    const f = curve * (skyRamp.length - 1);
    const i0 = Math.floor(f);
    const i1 = Math.min(skyRamp.length - 1, i0 + 1);
    const thrBase = f - i0;
    for (let x = 0; x < bw; x++) {
      const thr = (bayer[y & 1][x & 1] + 0.5) / 4;
      pb.put(x, y, thrBase > thr ? skyRamp[i1] : skyRamp[i0]);
    }
  }

  if (isNight) {
    for (let s = 0; s < 42; s++) {
      const sx = Math.floor(hash2(s, 1, SEED) * bw);
      const sy = Math.floor(hash2(s, 2, SEED) * 44);
      const bright = hash2(s, 3, SEED);
      pb.put(sx, sy, bright > 0.72 ? 0xfff5d6 : bright > 0.4 ? 0xbcc6ea : 0x7b88b8);
    }
  }

  for (let y = 4; y < 118; y++) {
    const upperEnv = Math.exp(-Math.pow((y - 36) / 27, 2));
    const midEnv   = Math.exp(-Math.pow((y - 76) / 18, 2)) * 0.78;
    const envY     = Math.max(upperEnv, midEnv);
    if (envY < 0.12) continue;

    for (let x = 0; x < bw; x++) {
      const wx = fbm2(x * 0.016, y * 0.045, SEED + 11) * 26;
      const wy = fbm2(x * 0.022 + 5, y * 0.038 + 2, SEED + 29) * 10;
      const nMain = fbm2((x + wx) * 0.018, (y + wy) * 0.052, SEED + 51);
      const nFine = fbm2((x + wx * 0.5) * 0.048, (y + wy * 0.5) * 0.095, SEED + 83);
      const openBreak = 0.85 + 0.25 * Math.sin(x * 0.022 + 0.6) * Math.cos(x * 0.009 - 0.3);
      const density = (nMain * 0.72 + nFine * 0.28) * envY * openBreak;
      const threshold = y < 65 ? 0.39 : 0.44;
      if (density < threshold) continue;

      const ldx = isNight ? 0 : -4.5;
      const ldy = isNight ? 3.5 : -4.5;
      const nLit = fbm2((x + wx + ldx) * 0.018, (y + wy + ldy) * 0.052, SEED + 51) * envY;
      const thickness = clamp((density - threshold) / 0.32, 0, 1);

      let lit;
      if (isNight) {
        const horizonWarmth = clamp((y - 18) / 86, 0, 1);
        lit = clamp(horizonWarmth * 0.68 + (nLit - density) * 1.4 + (1 - thickness) * 0.18, 0, 1);
      } else {
        const topBright = clamp((86 - y) / 72, 0, 1) * 0.38;
        lit = clamp(0.46 + (density - nLit) * 2.2 + topBright + thickness * 0.18, 0, 1);
      }

      const d = ((bayer[y & 1][x & 1] / 4) - 0.375) * 0.09;
      const idx = clamp(Math.floor(clamp(lit + d, 0, 0.999) * cloudRamp.length), 0, cloudRamp.length - 1);
      pb.put(x, y, cloudRamp[idx]);
    }
  }
}

function paintVolcanicMountain(pb, cx, baseY, halfW, peakH, zBase, ramp, seed, hasCaldera = false, isNight = false) {
  const x0 = Math.max(0, Math.floor(cx - halfW));
  const x1 = Math.min(pb.w - 1, Math.ceil(cx + halfW));
  const ridgeY = new Float32Array(x1 - x0 + 1);

  for (let x = x0; x <= x1; x++) {
    const u = (x - cx) / halfW;
    const au = Math.abs(u);
    let profile = Math.pow(Math.max(0, 1 - au), 1.30);
    profile += Math.exp(-Math.pow((u + 0.44) * 4.0, 2)) * 0.44;
    profile += Math.exp(-Math.pow((u - 0.48) * 3.6, 2)) * 0.38;
    if (hasCaldera && au < 0.15) profile -= (0.15 - au) * 0.80;
    const crag = (valueNoise(x * 0.055, seed, seed) - 0.5) * 0.14 * (1 - au * 0.55);
    ridgeY[x - x0] = baseY - Math.max(0, (profile + crag) * peakH);
  }

  pb.brush({ z: zBase, occ: 0, nx: 0, ny: -1, ztest: false });
  const bayer = [[0, 2], [3, 1]];
  for (let x = x0; x <= x1; x++) {
    const topY = Math.round(ridgeY[x - x0]);
    if (topY >= baseY) continue;
    const u = (x - cx) / halfW;
    const yL = ridgeY[Math.max(0, x - x0 - 2)];
    const yR = ridgeY[Math.min(ridgeY.length - 1, x - x0 + 2)];
    const slopeDir = clamp((yL - yR) * 0.24, -1, 1);

    for (let y = topY; y <= baseY; y++) {
      const hFrac = clamp((baseY - y) / Math.max(1, peakH), 0, 1);
      const down = y - topY;
      const fluteCoord = (x - cx) * 0.14 - Math.sign(u || 1) * down * 0.085;
      const flute = Math.sin(fluteCoord * 2.2 + valueNoise(x * 0.06, y * 0.06, seed) * 2.0);
      const isLitFace = (u < 0.1 ? 0.35 : -0.25) + slopeDir * 0.45 + flute * 0.36;

      let toneVal;
      if (isNight) {
        const rim = down <= 2 ? 0.58 : down <= 4 ? 0.24 : 0;
        toneVal = clamp(0.18 + isLitFace * 0.20 + (1 - hFrac) * 0.22 + rim, 0, 1);
      } else {
        const mistLift = (1 - hFrac) * 0.38;
        const rim = down <= 2 && isLitFace > -0.1 ? 0.24 : 0;
        toneVal = clamp(0.42 + isLitFace * 0.42 + mistLift + rim, 0, 1);
      }

      const f = toneVal * (ramp.length - 1);
      const i0 = Math.floor(f);
      const i1 = Math.min(ramp.length - 1, i0 + 1);
      const thr = (bayer[y & 1][x & 1] + 0.5) / 4;
      pb.put(x, y, (f - i0) > thr ? ramp[i1] : ramp[i0]);
    }
  }
}

function paintDenseCoastalPalmGrove(pb, horizonY, zBase, groveRamp, trunkRamp, seed) {
  const bw = pb.w;

  pb.brush({ z: zBase + 0.022, occ: 0, nx: 0, ny: -0.7, ztest: false });
  for (let x = 0; x < bw; x++) {
    const u = x / bw;
    const treelineH = 26 + Math.cos(u * Math.PI * 1.15) * 8 + Math.sin(u * Math.PI * 5.2) * 3.5 + valueNoise(x * 0.09, seed, seed) * 7;
    const topY = Math.round(horizonY - treelineH);
    for (let y = topY; y <= horizonY + 2; y++) {
      const f = (y - topY) / Math.max(1, treelineH);
      const cl = valueNoise(x * 0.16, y * 0.16, seed + 13);
      const c = f < 0.28 ? (cl > 0.5 ? groveRamp[2] : groveRamp[1])
        : f < 0.65 ? (cl > 0.55 ? groveRamp[1] : groveRamp[0])
        : groveRamp[0];
      pb.put(x, y, c);
    }
  }

  const rows = [
    { count: 28, zOff:  0.014, hMin: 24, hMax: 34, crownSc: 0.60, darkShift: 0, trunkW: 1 },
    { count: 24, zOff:  0.004, hMin: 28, hMax: 41, crownSc: 0.74, darkShift: 1, trunkW: 1.3 },
    { count: 18, zOff: -0.006, hMin: 30, hMax: 46, crownSc: 0.86, darkShift: 2, trunkW: 1.7 },
  ];

  for (let rIdx = 0; rIdx < rows.length; rIdx++) {
    const row = rows[rIdx];
    const tz = zBase + row.zOff;
    for (let i = 0; i < row.count; i++) {
      const u = (i + 0.5) / row.count;
      const baseX = Math.round(u * (bw + 16) - 8 + (hash2(i, rIdx * 7 + 1, seed) - 0.5) * 9);
      const slopeBias = lerp(6, -5, u) + Math.sin(u * Math.PI * 3.1 + 0.5) * 4;
      const h = Math.round(clamp(lerp(row.hMin, row.hMax, hash2(i, rIdx * 7 + 2, seed)) + slopeBias, 22, 48));
      const clusterLean = u < 0.65 ? 11 : (u < 0.85 ? 5 : -8);
      const lean = Math.round(clusterLean + (hash2(i, rIdx * 7 + 3, seed) - 0.45) * 14);

      const steps = h * 2;
      let cx = baseX, cy = horizonY - h;
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const tx = baseX + lean * Math.pow(t, 1.28) + Math.sin(t * Math.PI) * (lean * 0.10);
        const ty = horizonY - 1 - t * h;
        const ix = Math.round(tx), iy = Math.round(ty);
        const trC = trunkRamp[clamp(row.darkShift + (t > 0.6 ? 1 : 0), 0, trunkRamp.length - 1)];
        const trDark = trunkRamp[Math.max(0, row.darkShift - 1)];
        pb.brush({ z: tz + 0.002, occ: 0, nx: -0.35, ny: -0.3 });
        pb.put(ix, iy, trC);
        if (row.trunkW > 1.2 && t < 0.72) pb.put(ix + 1, iy, trDark);
        if (row.trunkW > 1.5 && t < 0.25) pb.put(ix - 1, iy, trC);
        if (s === steps) { cx = ix; cy = iy; }
      }

      const nFronds = rIdx === 0 ? 8 : (rIdx === 1 ? 10 : 12);
      for (let fIdx = 0; fIdx < nFronds; fIdx++) {
        const ang = lerp(-3.05, 0.42, fIdx / (nFronds - 1)) + (hash2(i, fIdx + rIdx * 23, seed) - 0.5) * 0.24;
        const fLen = (15 + hash2(i, fIdx + 61 + rIdx * 11, seed) * 8) * row.crownSc;
        const droop = 0.52 + Math.abs(Math.cos(ang)) * 0.42;
        const fSteps = Math.max(8, Math.round(fLen * 1.1));

        for (let s = 1; s <= fSteps; s++) {
          const f = s / fSteps;
          const fx = cx + Math.cos(ang) * (f * fLen);
          const fy = cy + Math.sin(ang) * (f * fLen) * 0.68 + Math.pow(f, 1.75) * fLen * droop;
          const rx = Math.round(fx), ry = Math.round(fy);

          const spineIdx = clamp(row.darkShift + (f < 0.55 ? 3 : 2), 0, groveRamp.length - 1);
          const bodyIdx  = clamp(row.darkShift + 1, 0, groveRamp.length - 1);
          const deepIdx  = clamp(row.darkShift, 0, groveRamp.length - 1);

          pb.brush({ z: tz, occ: 0, nx: -0.25, ny: -0.82 });
          pb.put(rx, ry, groveRamp[spineIdx]);
          pb.put(rx, ry + 1, groveRamp[bodyIdx]);

          if (s >= 2 && s % 2 === 0) {
            const drop = Math.max(2, Math.round(Math.sin(f * Math.PI) * 7.8 * row.crownSc));
            for (let l = 1; l <= drop; l++) {
              pb.put(rx, ry + l, l > drop * 0.62 ? groveRamp[deepIdx] : groveRamp[bodyIdx]);
            }
          }
        }
      }
    }
  }
}

function paintMossyIslet(pb, cx, waterY, halfW, height, zBase, seed) {
  const pts = [];
  const steps = 18;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const x = cx - halfW + u * halfW * 2;
    const arch = Math.sin(u * Math.PI);
    const bump = (valueNoise(u * 5.8, seed * 0.37, seed) - 0.5) * height * 0.48;
    const y = waterY - Math.max(3, arch * height + bump * arch);
    pts.push(x, y);
  }
  for (let i = steps; i >= 0; i--) {
    const u = i / steps;
    const x = cx - halfW + u * halfW * 2;
    const arch = Math.sin(u * Math.PI);
    const dip = arch * (2.6 + valueNoise(u * 8.2, seed + 5, seed) * 2.6);
    pts.push(x, waterY + dip);
  }
  const rawShape = shapeEdge(shapePoly(pts), { kind: 'chip', amp: 1.4, cell: 4, seed });
  const rockForm = formRelief({ shape: rawShape, round: 4, bumps: [[0.15, 3.2], [0.24, 1.4]], facets: 6, seed, depth: 5 });
  paintSurface(pb, rawShape, rockForm, MAT_BASALT, { z: zBase, origin: [cx, waterY] });

  const numSkirt = Math.max(4, Math.round(halfW / 10));
  for (let i = 0; i < numSkirt; i++) {
    const t = (i + 0.5) / numSkirt;
    const bx = Math.round(cx - halfW * 0.88 + t * halfW * 1.76 + (hash2(i, 1, seed) - 0.5) * 4);
    const brx = Math.round(6 + hash2(i, 2, seed) * 6);
    const bry = Math.round(4 + hash2(i, 3, seed) * (height * 0.34));
    const by = Math.round(waterY - 1 - Math.sin(t * Math.PI) * (height * 0.22));
    const rockPoly = shapeEdge(shapeBlob(bx, by, brx, bry, { amp: 0.22, lobes: 5, seed: seed + i * 17 }), { kind: 'chip', amp: 1.2, cell: 3, seed: seed + i * 29 });
    const bForm = formRound({ of: 'dome', box: [bx - brx, by - bry, brx * 2, bry * 2], bands: 4, light: LIGHT_DIR, tilt: [0.88, -0.65] });
    paintSurface(pb, rockPoly, bForm, i % 2 === 0 ? MAT_BASALT_DARK : MAT_BASALT, { z: zBase - 0.006, origin: [bx, by] });

    const mossMask = shapeOp(rockPoly, shapeRect(bx - brx, by - bry - 1, brx * 2 + 1, Math.max(2, Math.round(bry * 0.68))), 'and');
    paintSurface(pb, mossMask, formRound({ of: 'dome', box: [bx - brx, by - bry, brx * 2, bry * 1.4], bands: 3, light: LIGHT_DIR }), i % 3 === 0 ? MAT_MOSS_CAP : MAT_MOSS_ROCK, { z: zBase - 0.009, ztest: false, origin: [bx, by] });
  }

  for (let x = Math.round(cx - halfW - 3); x <= Math.round(cx + halfW + 3); x++) {
    let edgeY = -1;
    for (let y = waterY + 6; y >= waterY - 3; y--) {
      if (pb.has(x, y) && pb.zAt(x, y) <= zBase + 0.005) { edgeY = y; break; }
    }
    if (edgeY >= 0) {
      const fv = hash2(x >> 1, edgeY, seed + 41);
      pb.brush({ z: zBase - 0.011, occ: 0, nx: -0.1, ny: 0.65, ztest: false });
      pb.put(x, edgeY, BASALT_ROCK[0]);
      if (pb.has(x, edgeY - 1)) pb.put(x, edgeY - 1, fv > 0.35 ? BASALT_ROCK[0] : BASALT_ROCK[1]);
      if (pb.has(x, edgeY - 2)) pb.put(x, edgeY - 2, fv > 0.55 ? BASALT_ROCK[2] : BASALT_ROCK[1]);
      const n = hash2(x, edgeY, seed + 55);
      if (n > 0.32) {
        pb.brush({ z: zBase - 0.012, occ: 0, nx: 0, ny: -1, ztest: false });
        pb.put(x, edgeY + 1, n > 0.72 ? FOAM_RAMP[4] : FOAM_RAMP[2]);
      }
    }
  }
}

function paintHuggingBoulder(pb, bx, by, rx, ry, zBase, seed, mossy = false) {
  const blob = shapeEdge(shapeBlob(bx, by, rx, ry, { amp: 0.22, lobes: 5, seed }), { kind: 'chip', amp: 1.0, cell: 3, seed: seed + 13 });
  const form = formRound({ of: 'dome', box: [bx - rx, by - ry, rx * 2, ry * 2], bands: 4, light: LIGHT_DIR, tilt: [0.88, -0.64] });
  paintSurface(pb, blob, form, MAT_BASALT_DARK, { z: zBase, origin: [bx, by] });
  if (mossy) {
    const topCap = shapeOp(blob, shapeRect(bx - rx, by - ry - 1, rx * 2 + 1, Math.max(2, Math.round(ry * 0.72))), 'and');
    paintSurface(pb, topCap, form, MAT_MOSS_ROCK, { z: zBase - 0.002, ztest: false, origin: [bx, by] });
  }
}

function paintSingleDriftwoodLantern(pb, cx, baseY, variant, tiltDir, zBase, isNight, layer, parallax, waterY, seed, lanternsOut) {
  const isTall = variant === 'tall';
  const glassW = isTall ? 9  : 11;
  const glassH = isTall ? 10 : 7;
  const hw = glassW >> 1;
  const capW = glassW + 2;
  const capHw = capW >> 1;
  const botCapY = baseY - 3;
  const glassTopY = botCapY - glassH;
  const topCapY = glassTopY - 3;

  const emisOuter = isNight ? 135 : 55;
  const emisInner = isNight ? 185 : 85;
  const emisCore  = isNight ? 235 : 125;

  const slingH = isTall ? 10 : 6;
  const anchorX = cx + tiltDir * (isTall ? 3 : 2);
  const anchorY = topCapY - slingH;

  // Weathered driftwood stake/hook anchoring the hanging rope organically into the rock behind!
  if (isTall) {
    pb.brush({ z: zBase + 0.002, occ: 0, emis: 0, nx: -0.4, ny: -0.4, ztest: false });
    pb.line(anchorX + tiltDir * 2, baseY + 1, anchorX + tiltDir, anchorY - 1, TRUNK_RAMP[0]);
    pb.line(anchorX + tiltDir * 1, baseY + 1, anchorX, anchorY - 1, TRUNK_RAMP[2]);
    pb.put(anchorX - tiltDir, anchorY, TRUNK_RAMP[1]);
  }

  // Braided hemp rope & fishnet suspension sling
  pb.brush({ z: zBase - 0.001, occ: 0, emis: 0, nx: -0.3, ny: -0.5, ztest: false });
  pb.line(cx - hw + 1, topCapY, anchorX - 1, anchorY + 2, ROPE_RAMP[2]);
  pb.line(cx - hw + 2, topCapY, anchorX,     anchorY + 2, ROPE_RAMP[1]);
  pb.line(cx + hw - 1, topCapY, anchorX + 1, anchorY + 2, ROPE_RAMP[1]);
  pb.line(cx + hw - 2, topCapY, anchorX,     anchorY + 2, ROPE_RAMP[0]);
  pb.rect(anchorX - 1, anchorY, 3, 2, ROPE_RAMP[3]);
  pb.put(anchorX + tiltDir * 2, anchorY + 1, ROPE_RAMP[2]);
  for (let sy = anchorY + 3; sy < topCapY; sy += 2) {
    const f = (sy - anchorY) / Math.max(1, slingH);
    const span = Math.round(f * (hw - 1));
    for (let sx = -span; sx <= span; sx += 2) {
      pb.put(Math.round(lerp(anchorX, cx, f)) + sx, sy, ROPE_RAMP[(sx + sy) & 1 ? 1 : 2]);
    }
  }
  if (isTall) {
    pb.put(cx, baseY, ROPE_RAMP[1]);
    pb.put(cx + tiltDir, baseY + 1, ROPE_RAMP[2]);
    pb.put(cx + tiltDir, baseY + 2, ROPE_RAMP[0]);
  }

  // Thick weathered driftwood wood caps
  pb.brush({ z: zBase - 0.004, occ: 0, emis: 0, nx: -0.4, ny: -0.5, ztest: false });
  pb.rect(cx - capHw, topCapY, capW, 3, TRUNK_RAMP[1]);
  pb.rect(cx - capHw + 1, topCapY, capW - 2, 1, TRUNK_RAMP[3]);
  pb.rect(cx - capHw, topCapY + 2, capW, 1, TRUNK_RAMP[0]);
  pb.rect(cx - capHw, botCapY, capW, 3, TRUNK_RAMP[0]);
  pb.rect(cx - capHw + 1, botCapY, capW - 2, 1, TRUNK_RAMP[2]);
  pb.rect(cx - capHw + 1, botCapY + 1, capW - 3, 1, TRUNK_RAMP[1]);

  // Plump glowing crimson-vermilion-orange glass float orb
  const gcy = Math.round(glassTopY + glassH * 0.5);
  for (let y = glassTopY; y < botCapY; y++) {
    const dy = (y - gcy) / Math.max(1, glassH * 0.52);
    const bulge = isTall ? (1 - dy * dy * 0.16) : (1 - dy * dy * 0.28);
    const rowHw = Math.max(2, Math.round((hw + (isTall ? 0 : 0.6)) * bulge));
    for (let dx = -rowHw; dx <= rowHw; dx++) {
      const rx = dx / Math.max(1, rowHw);
      const dist = Math.hypot(rx * 0.92, dy * 0.85);
      let c, emis;
      if (dist < 0.28) { c = isNight ? LANTERN_GLOW[5] : LANTERN_GLOW[4]; emis = emisCore; }
      else if (dist < 0.54) { c = isNight ? LANTERN_GLOW[3] : LANTERN_GLOW[2]; emis = emisInner; }
      else if (dist < 0.82) { c = isNight ? LANTERN_GLOW[2] : LANTERN_GLOW[1]; emis = emisOuter; }
      else { c = LANTERN_GLOW[0]; emis = Math.round(emisOuter * 0.5); }
      pb.brush({ z: zBase - 0.002, occ: 0, emis, nx: rx * 0.5, ny: dy * 0.4, ztest: false });
      pb.put(cx + dx, y, c);
    }
  }

  // Dark diagonal fishnet crisscross & braided outer hemp straps
  pb.brush({ z: zBase - 0.006, occ: 0, emis: 0, nx: -0.25, ny: -0.25, ztest: false });
  for (let y = glassTopY; y < botCapY; y++) {
    const dy = (y - gcy) / Math.max(1, glassH * 0.52);
    const bulge = isTall ? (1 - dy * dy * 0.16) : (1 - dy * dy * 0.28);
    const rowHw = Math.max(2, Math.round((hw + (isTall ? 0 : 0.6)) * bulge));
    pb.put(cx - rowHw, y, ROPE_RAMP[2]);
    pb.put(cx + rowHw, y, ROPE_RAMP[0]);
    for (let dx = -rowHw + 1; dx <= rowHw - 1; dx++) {
      if (Math.abs(dx) <= 1 && Math.abs(y - gcy) <= 1) continue;
      if (((dx + y + seed) & 3) === 0 || ((dx - y + 16 + seed) & 3) === 0) pb.put(cx + dx, y, ROPE_RAMP[0]);
    }
  }

  lanternsOut.push({ layer, parallax, z: zBase - 0.007, lx: cx, ly: gcy, waterY, scale: isTall ? 1.08 : 1.0, seed });
}

function paintLanternCluster(pb, cx, baseY, zBase, isNight, layer, parallax, waterY, seed, lanternsOut) {
  paintSingleDriftwoodLantern(pb, cx - 6, baseY - 3, 'squat', -1, zBase,         isNight, layer, parallax, waterY, seed, lanternsOut);
  paintSingleDriftwoodLantern(pb, cx + 6, baseY + 2, 'tall',   1, zBase - 0.008, isNight, layer, parallax, waterY, seed + 19, lanternsOut);
}

function paintRealGrowingPineapple(pb, cx, baseY, zBase) {
  const leaves = [
    { ang: -2.42, len: 15, droop: 0.35, back: true },
    { ang: -1.92, len: 16, droop: 0.22, back: true },
    { ang: -1.22, len: 16, droop: 0.22, back: true },
    { ang: -0.72, len: 15, droop: 0.35, back: true },
    { ang: -2.86, len: 15, droop: 0.45, back: false },
    { ang: -2.62, len: 17, droop: 0.36, back: false },
    { ang: -2.18, len: 15, droop: 0.25, back: false },
    { ang: -0.96, len: 15, droop: 0.25, back: false },
    { ang: -0.52, len: 17, droop: 0.36, back: false },
    { ang: -0.28, len: 15, droop: 0.45, back: false },
  ];
  for (let i = 0; i < leaves.length; i++) {
    const lf = leaves[i];
    const lz = lf.back ? (zBase + 0.004) : (zBase - 0.005);
    for (let s = 1; s <= lf.len; s++) {
      const f = s / lf.len;
      const fx = cx + Math.cos(lf.ang) * s;
      const fy = baseY + Math.sin(lf.ang) * s * 0.72 + f * f * lf.len * lf.droop;
      const rx = Math.round(fx), ry = Math.round(fy);
      const c = lf.back ? PINE_LEAF[f > 0.65 ? 2 : 0] : PINE_LEAF[f > 0.72 ? 3 : f > 0.35 ? 2 : 1];
      pb.brush({ z: lz, occ: 0, nx: Math.cos(lf.ang) * 0.4 - 0.2, ny: -0.75 });
      pb.put(rx, ry, c);
      if (f < 0.60) pb.put(rx, ry + 1, PINE_LEAF[0]);
    }
  }
  pb.brush({ z: zBase - 0.001, occ: 0, nx: -0.2, ny: -0.5, ztest: false });
  pb.rect(cx - 1, baseY - 5, 3, 5, PINE_LEAF[1]);

  const fruitY = baseY - 9;
  const body = shapeEllipse(cx, fruitY, 3.8, 4.8);
  paintSurface(
    pb, body,
    formRound({ of: 'sphere', box: [cx - 4, fruitY - 5, 8, 10], bands: 3, light: LIGHT_DIR }),
    { ramp: PINE_GOLD, body: 2, light: { gloss: 0.14 } },
    { z: zBase - 0.003, ztest: false },
  );
  pb.brush({ z: zBase - 0.004, occ: 0, nx: -0.3, ny: -0.5, ztest: false });
  pb.put(cx - 2, fruitY - 2, PINE_GOLD[0]); pb.put(cx,     fruitY - 2, PINE_GOLD[0]); pb.put(cx + 2, fruitY - 2, PINE_GOLD[0]);
  pb.put(cx - 1, fruitY,     PINE_GOLD[0]); pb.put(cx + 1, fruitY,     PINE_GOLD[0]);
  pb.put(cx - 2, fruitY + 2, PINE_GOLD[0]); pb.put(cx,     fruitY + 2, PINE_GOLD[0]); pb.put(cx + 2, fruitY + 2, PINE_GOLD[0]);
  pb.put(cx - 1, fruitY - 1, PINE_GOLD[3]); pb.put(cx - 1, fruitY + 1, PINE_GOLD[3]);

  pb.brush({ z: zBase - 0.006, occ: 0, nx: -0.3, ny: -0.8, ztest: false });
  pb.line(cx, fruitY - 5, cx,     fruitY - 10, PINE_LEAF[3]);
  pb.line(cx, fruitY - 5, cx - 3, fruitY - 9,  PINE_LEAF[2]);
  pb.line(cx, fruitY - 5, cx + 3, fruitY - 9,  PINE_LEAF[1]);
  pb.line(cx, fruitY - 5, cx - 4, fruitY - 7,  PINE_LEAF[2]);
  pb.line(cx, fruitY - 5, cx + 4, fruitY - 7,  PINE_LEAF[1]);
}

function paintBirdOfParadise(pb, cx, baseY, dir, zBase) {
  const topX = cx + dir * 3, topY = baseY - 14;
  pb.brush({ z: zBase, occ: 0, nx: -0.2, ny: -0.6, ztest: false });
  pb.line(cx, baseY, topX, topY, PALM_LEAF[2]);
  pb.line(topX - dir * 1, topY, topX + dir * 5, topY - 1, PALM_LEAF[4]);
  pb.line(topX, topY + 1, topX + dir * 4, topY, PALM_LEAF[1]);
  pb.brush({ z: zBase - 0.002, occ: 0, nx: -0.3, ny: -0.8, ztest: false });
  pb.line(topX + dir * 1, topY - 1, topX + dir * 0, topY - 5, LANTERN_GLOW[4]);
  pb.line(topX + dir * 2, topY - 1, topX + dir * 3, topY - 6, LANTERN_GLOW[3]);
  pb.put(topX + dir * 3, topY - 5, LANTERN_GLOW[5]);
  pb.line(topX + dir * 3, topY - 1, topX + dir * 6, topY - 3, FLOWER_BLUE[2]);
  pb.put(topX + dir * 5, topY - 3, FLOWER_BLUE[3]);
}

function paintTropicalFlower(pb, cx, cy, kind, zBase) {
  const ramp = kind === 'red' ? FLOWER_RED : FLOWER_BLUE;
  pb.brush({ z: zBase, occ: 0, nx: -0.2, ny: -0.7, ztest: false });
  pb.put(cx - 1, cy - 1, ramp[3]); pb.put(cx + 1, cy - 1, ramp[2]);
  pb.put(cx - 2, cy,     ramp[2]); pb.put(cx + 2, cy,     ramp[1]);
  pb.put(cx - 1, cy + 1, ramp[1]); pb.put(cx + 1, cy + 1, ramp[0]);
  pb.put(cx,     cy - 2, ramp[3]); pb.put(cx,     cy + 1, ramp[1]);
  pb.put(cx,     cy,     PINE_GOLD[3]);
}

function paintFernRosette(pb, cx, cy, radius, zBase, seed) {
  const fronds = 5 + (seed % 3);
  for (let i = 0; i < fronds; i++) {
    const u = i / (fronds - 1);
    const ang = lerp(-Math.PI * 0.94, -Math.PI * 0.06, u) + (hash2(i, 4, seed) - 0.5) * 0.14;
    const len = radius * (0.76 + hash2(i, 5, seed) * 0.34);
    const droop = 0.24 + Math.abs(u - 0.5) * 0.52;
    const prevZ = zBase - (i % 2) * 0.003;
    for (let s = 1; s <= Math.round(len); s++) {
      const f = s / len;
      const fx = cx + Math.cos(ang) * s;
      const fy = cy + Math.sin(ang) * s + f * f * len * droop * 0.45;
      const halfThick = Math.max(1, Math.round((1 - f * 0.72) * (radius * 0.21)));
      const toneIdx = f > 0.65 ? 4 : f > 0.3 ? 3 : 1;
      pb.brush({ z: prevZ, occ: 0, nx: Math.cos(ang) * 0.4 - 0.35, ny: -0.75 + f * 0.35 });
      const perpX = -Math.sin(ang), perpY = Math.cos(ang);
      for (let d = -halfThick; d <= halfThick; d++) {
        const px = Math.round(fx + perpX * d), py = Math.round(fy + perpY * d);
        pb.put(px, py, Math.abs(d) === halfThick ? PALM_LEAF[Math.min(5, toneIdx + 1)] : PALM_LEAF[toneIdx]);
      }
    }
  }
}

function paintPalmTree(pb, baseX, baseY, height, leanX, frondScale, zBase, seed, opts = {}) {
  const pose = opts.pose ?? 'arch';
  const dir = leanX >= 0 ? 1 : -1;
  const sweep = opts.sweep ?? 1.0;

  const p0x = baseX, p0y = baseY;
  const p3x = baseX + leanX, p3y = baseY - height;
  let p1x, p1y, p2x, p2y;
  if (pose === 'sCurve') {
    p1x = baseX + leanX * 0.85 * sweep; p1y = baseY - height * 0.32;
    p2x = baseX + leanX * 1.16 * sweep; p2y = baseY - height * 0.72;
  } else if (pose === 'windswept') {
    p1x = baseX + leanX * 0.30;         p1y = baseY - height * 0.45;
    p2x = baseX + leanX * 0.86 * sweep; p2y = baseY - height * 0.88;
  } else {
    p1x = baseX + leanX * 0.20;         p1y = baseY - height * 0.42;
    p2x = baseX + leanX * 0.74 * sweep; p2y = baseY - height * 0.84;
  }

  const bez = (u) => {
    const mu = 1 - u;
    return [
      mu * mu * mu * p0x + 3 * mu * mu * u * p1x + 3 * mu * u * u * p2x + u * u * u * p3x,
      mu * mu * mu * p0y + 3 * mu * mu * u * p1y + 3 * mu * u * u * p2y + u * u * u * p3y,
    ];
  };

  const steps = Math.max(48, Math.round(height * 3.0));
  let crownX = Math.round(p3x), crownY = Math.round(p3y);
  let prevPt = [p0x, p0y];

  for (let s = 0; s <= steps; s++) {
    const u = s / steps;
    const [tx, ty] = bez(u);
    const dxT = tx - prevPt[0], dyT = ty - prevPt[1];
    const tLen = Math.hypot(dxT, dyT) || 1;
    const perpX = -dyT / tLen, perpY = dxT / tLen;
    prevPt = [tx, ty];

    const flare = u < 0.14 ? (1 - u / 0.14) * 1.5 * frondScale : 0;
    const rad = Math.max(1.25, lerp(3.0 * frondScale, 1.25 * frondScale, Math.pow(u, 0.85)) + flare);
    const segPhase = Math.floor(u * height * 0.26);
    const segNotch = (Math.floor(u * height * 0.78) % 3 === 0) ? -1 : 0;
    const r = Math.ceil(rad);
    const ix = Math.round(tx), iy = Math.round(ty);

    for (let oy = -r; oy <= r; oy++) {
      for (let ox = -r; ox <= r; ox++) {
        if (ox * ox + oy * oy > (rad + 0.35) * (rad + 0.35)) continue;
        const frac = clamp((ox * perpX + oy * perpY) / Math.max(1, rad), -1, 1);
        const barkBand = ((segPhase & 1) === 0 && segNotch < 0) ? -1 : 0;
        const tone = TRUNK_RAMP[clamp(2 + (frac < -0.22 ? 1 : frac > 0.28 ? -1 : 0) + barkBand, 0, TRUNK_RAMP.length - 1)];
        pb.brush({ z: zBase + 0.004, occ: 0, nx: frac * 0.85, ny: -0.22 });
        pb.put(ix + ox, iy + oy, tone);
      }
    }
    if (s === steps) { crownX = ix; crownY = iy; }
  }

  if (frondScale >= 0.72) {
    for (const [dx, dy] of [[-2, 2], [2, 2], [0, 3], [-1, 1]]) {
      pb.brush({ z: zBase - 0.004, occ: 0, nx: -0.35, ny: -0.65 });
      pb.disc(crownX + dx, crownY + dy, 2, TRUNK_RAMP[0]);
      pb.put(crownX + dx - 1, crownY + dy - 1, TRUNK_RAMP[2]);
    }
  }

  const frondSpecs = [
    { ang: -2.55 + dir * 0.12, len: 0.96, droop: 0.58, back: true },
    { ang: -1.92 + dir * 0.10, len: 0.80, droop: 0.36, back: true },
    { ang: -1.05 + dir * 0.14, len: 0.84, droop: 0.38, back: true },
    { ang: -0.42 + dir * 0.12, len: 0.98, droop: 0.56, back: true },
    { ang: -2.92 + dir * 0.15, len: 1.08, droop: 0.82, back: false },
    { ang: -2.25 + dir * 0.14, len: 0.95, droop: 0.50, back: false },
    { ang: -1.52 + dir * 0.18, len: 0.74, droop: 0.28, back: false },
    { ang: -0.78 + dir * 0.16, len: 1.04, droop: 0.56, back: false },
    { ang: -0.12 + dir * 0.15, len: 1.16, droop: 0.86, back: false },
    { ang:  0.24 + dir * 0.10, len: 0.94, droop: 0.95, back: false },
  ];

  let minX = crownX, maxX = crownX, minY = crownY, maxY = crownY;
  for (let i = 0; i < frondSpecs.length; i++) {
    const fs = frondSpecs[i];
    const baseAng = fs.ang + (hash2(i, 7, seed) - 0.5) * 0.14;
    const len = (21 + hash2(i, 8, seed) * 10) * fs.len * frondScale;
    const droop = fs.droop * (0.9 + hash2(i, 9, seed) * 0.22);
    const fSteps = Math.max(14, Math.round(len * 1.15));
    const frondZ = fs.back ? (zBase + 0.008) : (zBase - 0.007 - (i % 3) * 0.002);

    for (let s = 1; s <= fSteps; s++) {
      const f = s / fSteps;
      const dist = f * len;
      const fx = crownX + Math.cos(baseAng) * dist;
      const fy = crownY + Math.sin(baseAng) * dist * 0.68 + Math.pow(f, 1.85) * len * droop;
      const rx = Math.round(fx), ry = Math.round(fy);
      minX = Math.min(minX, rx - 3); maxX = Math.max(maxX, rx + 3);
      minY = Math.min(minY, ry - 3); maxY = Math.max(maxY, ry + 10);

      const spineTone = fs.back
        ? PALM_LEAF[f < 0.55 ? 3 : 2]
        : PALM_LEAF[f < 0.50 ? 5 : f < 0.80 ? 4 : 3];
      pb.brush({ z: frondZ, occ: 0, nx: Math.cos(baseAng) * 0.45 - 0.2, ny: -0.82 });
      pb.put(rx, ry, spineTone);
      pb.put(rx, ry + 1, fs.back ? PALM_LEAF[1] : PALM_LEAF[2]);

      if (s >= 2 && s % 2 === 0) {
        const leafLen = Math.max(2, Math.round(Math.sin(Math.pow(f, 0.85) * Math.PI) * 10.0 * frondScale));
        const sideDir = Math.cos(baseAng) >= 0 ? 1 : -1;
        for (let l = 1; l <= leafLen; l++) {
          const lf = l / leafLen;
          const lx = Math.round(fx + sideDir * (l * 0.20 + lf * lf * 1.3));
          const ly = Math.round(fy + l * 0.92);
          const lc = fs.back
            ? (lf < 0.40 ? PALM_LEAF[2] : lf < 0.78 ? PALM_LEAF[1] : PALM_LEAF[0])
            : (lf < 0.28 ? PALM_LEAF[4] : lf < 0.62 ? PALM_LEAF[3] : lf < 0.85 ? PALM_LEAF[2] : PALM_LEAF[1]);
          pb.brush({ z: frondZ + 0.002, occ: 0, nx: sideDir * 0.3 - 0.25, ny: -0.45 + lf * 0.55 });
          pb.put(lx, ly, lc);
          maxY = Math.max(maxY, ly + 1);
        }
      }
    }
  }
  return { x: Math.max(0, minX - 2), y: Math.max(0, minY - 2), w: Math.max(8, maxX - minX + 4), h: Math.max(8, maxY - minY + 4) };
}

function carveSpoutMouth(pb, mx, my, mouthRx, mouthRy, zBase, seed, style = 'round') {
  const outerRim = style === 'wide'
    ? shapeEdge(shapeRect(mx - mouthRx - 2, my - mouthRy - 2, (mouthRx + 2) * 2, (mouthRy + 2) * 2), { kind: 'chip', amp: 0.9, cell: 3, seed })
    : shapeEllipse(mx, my, mouthRx + 2, mouthRy + 2);
  paintSurface(pb, outerRim, formBevel(outerRim, { width: 2, profile: 'round', tilt: 0.9, depth: 3 }), MAT_STONE_CARVED, { z: zBase - 0.011, ztest: false, origin: [mx, my] });

  const cavity = style === 'wide'
    ? shapeEdge(shapeRect(mx - mouthRx, my - mouthRy, mouthRx * 2, mouthRy * 2), { kind: 'chip', amp: 0.6, cell: 3, seed: seed + 3 })
    : shapeEllipse(mx, my, mouthRx, mouthRy);
  pb.brush({ z: zBase + 0.022, occ: 0, nx: 0, ny: 0.35, ztest: false });
  for (let y = cavity.y; y < cavity.y + cavity.h; y++) {
    for (let x = cavity.x; x < cavity.x + cavity.w; x++) {
      if (cavity.m[(y - cavity.y) * cavity.w + (x - cavity.x)]) {
        const dy = (y - my) / Math.max(1, mouthRy);
        pb.put(x, y, dy < 0.15 ? STONE_RAMP[0] : WET_STONE[0]);
      }
    }
  }

  const lipY = Math.round(my + mouthRy);
  pb.brush({ z: zBase - 0.014, occ: 0, nx: -0.25, ny: -0.88, ztest: false });
  for (let dx = -mouthRx; dx <= mouthRx; dx++) {
    pb.put(mx + dx, lipY, WET_STONE[3]);
    pb.put(mx + dx, lipY + 1, WET_STONE[1]);
  }
  const runnelH = Math.max(4, Math.round(mouthRy * 2.2));
  pb.brush({ z: zBase - 0.008, occ: 0, nx: -0.15, ny: -0.5, ztest: false });
  for (let dy = 2; dy <= runnelH + 1; dy++) {
    const rw = Math.max(1, mouthRx - Math.floor(dy * 0.25));
    for (let dx = -rw; dx <= rw; dx++) {
      if (pb.has(mx + dx, lipY + dy)) pb.put(mx + dx, lipY + dy, Math.abs(dx) < rw ? WET_STONE[1] : WET_STONE[2]);
    }
  }
}

function paintSunMaskStatue(pb, cx, baseY, r, zBase, seed) {
  const cy = Math.round(baseY - r * 0.72);
  for (let i = 0; i < 13; i++) {
    const ang = lerp(-Math.PI * 1.12, Math.PI * 0.12, i / 12);
    const poly = shapePoly([
      cx + Math.cos(ang - 0.125) * r * 0.88, cy + Math.sin(ang - 0.125) * r * 0.88,
      cx + Math.cos(ang) * r * 1.46,         cy + Math.sin(ang) * r * 1.46,
      cx + Math.cos(ang + 0.125) * r * 0.88, cy + Math.sin(ang + 0.125) * r * 0.88,
    ]);
    paintSurface(pb, poly, formBevel(poly, { width: 2, profile: 'ridge', tilt: 0.84, depth: 3 }), MAT_STONE, { z: zBase + 0.004, origin: [cx, cy] });
  }
  const disc = shapeEdge(shapeEllipse(cx, cy, r, r * 0.96), { kind: 'chip', amp: 1, cell: 5, seed });
  paintSurface(pb, disc, formRound({ of: 'dome', box: [cx - r, cy - r, r * 2, r * 2], bands: 4, light: LIGHT_DIR, tilt: [0.90, -0.62] }), MAT_STONE, { z: zBase, origin: [cx, cy] });

  const innerRing = shapeOp(shapeEllipse(cx, cy, r * 0.82, r * 0.78), shapeEllipse(cx, cy, r * 0.68, r * 0.65), 'sub');
  paintSurface(pb, innerRing, formBevel(innerRing, { width: 2, profile: 'groove', tilt: 0.78, depth: 3 }), MAT_STONE_CARVED, { z: zBase - 0.005, ztest: false });

  const eyeY = Math.round(cy - r * 0.16), eyeDx = Math.max(4, Math.round(r * 0.34));
  for (const side of [-1, 1]) {
    const ex = cx + side * eyeDx;
    pb.brush({ z: zBase + 0.015, occ: 0, nx: 0, ny: 0.45, ztest: false });
    pb.ellipse(ex, eyeY, Math.max(2, Math.round(r * 0.19)), Math.max(2, Math.round(r * 0.14)), STONE_RAMP[0]);
    const eyeBall = shapeEllipse(ex, eyeY, Math.max(1.5, r * 0.12), Math.max(1.5, r * 0.10));
    paintSurface(pb, eyeBall, formRound({ of: 'sphere', box: [ex - 2, eyeY - 2, 4, 4], bands: 3, light: LIGHT_DIR }), MAT_STONE_CARVED, { z: zBase - 0.008, ztest: false });
  }
  const nose = shapePoly([cx, cy - r * 0.24, cx + r * 0.14, cy + r * 0.12, cx - r * 0.14, cy + r * 0.12]);
  paintSurface(pb, nose, formBevel(nose, { width: 2, profile: 'ridge', tilt: 0.90, depth: 4 }), MAT_STONE_CARVED, { z: zBase - 0.012, ztest: false });

  const mouthY = Math.round(cy + r * 0.40), mouthR = Math.max(3, Math.round(r * 0.21));
  carveSpoutMouth(pb, cx, mouthY, mouthR, Math.max(2, Math.round(mouthR * 0.82)), zBase, seed + 11, 'round');
  return { mouthX: cx, mouthY: mouthY + 1, lipW: mouthR * 2 };
}

function paintObeliskTotem(pb, cx, baseY, w, h, zBase, seed) {
  const topY = Math.round(baseY - h), hw = Math.round(w * 0.5);
  const bodyPoly = shapeEdge(shapePoly([
    cx - hw * 0.86, topY + h * 0.18, cx + hw * 0.86, topY + h * 0.18,
    cx + hw * 1.05, baseY + 6,       cx - hw * 1.05, baseY + 6,
  ]), { kind: 'chip', amp: 1, cell: 5, seed });
  paintSurface(pb, bodyPoly, formRound({ of: 'cylinder', box: [cx - hw, topY, w, h], bands: 4, light: LIGHT_DIR, tilt: [0.90, -0.68] }), MAT_STONE, { z: zBase, origin: [cx, baseY] });

  const crown = shapePoly([cx, topY, cx + hw * 1.06, topY + h * 0.20, cx - hw * 1.06, topY + h * 0.20]);
  paintSurface(pb, crown, formBevel(crown, { width: 3, profile: 'ridge', tilt: 0.90, depth: 4 }), MAT_STONE_CARVED, { z: zBase - 0.006, origin: [cx, topY] });

  const band = shapeRect(cx - hw - 1, Math.round(topY + h * 0.20), w + 2, 3);
  paintSurface(pb, band, formBevel(band, { width: 1, profile: 'bevel', tilt: 0.88, depth: 3 }), MAT_STONE_CARVED, { z: zBase - 0.009, ztest: false });

  const browY = Math.round(topY + h * 0.34);
  const brow = shapeRect(cx - hw + 1, browY, w - 2, 3);
  paintSurface(pb, brow, formBevel(brow, { width: 1, profile: 'bevel', tilt: 0.92, depth: 4 }), MAT_STONE_CARVED, { z: zBase - 0.011, ztest: false });

  const eyeY = browY + 4, eyeOff = Math.max(3, Math.round(hw * 0.46));
  pb.brush({ z: zBase + 0.016, occ: 0, nx: 0, ny: 0.45, ztest: false });
  pb.rect(cx - eyeOff - 2, eyeY, 4, 3, STONE_RAMP[0]);
  pb.rect(cx + eyeOff - 2, eyeY, 4, 3, STONE_RAMP[0]);
  pb.brush({ z: zBase - 0.008, occ: 0, nx: -0.2, ny: -0.8, ztest: false });
  pb.rect(cx - eyeOff - 2, eyeY + 3, 4, 1, STONE_RAMP[6]);
  pb.rect(cx + eyeOff - 2, eyeY + 3, 4, 1, STONE_RAMP[6]);

  const nose = shapeRect(cx - 2, browY + 2, 4, Math.max(7, Math.round(h * 0.22)));
  paintSurface(pb, nose, formBevel(nose, { width: 2, profile: 'ridge', tilt: 0.90, depth: 4 }), MAT_STONE_CARVED, { z: zBase - 0.012, ztest: false });

  const mouthY = Math.round(topY + h * 0.67), mouthRx = Math.max(3, Math.round(hw * 0.40)), mouthRy = Math.max(2, Math.round(h * 0.065));
  carveSpoutMouth(pb, cx, mouthY, mouthRx, mouthRy, zBase, seed + 23, 'wide');
  return { mouthX: cx, mouthY: mouthY + 1, lipW: mouthRx * 2 };
}

function paintMoaiStatue(pb, cx, baseY, w, h, tiltRad, zBase, seed) {
  const cos = Math.cos(tiltRad), sin = Math.sin(tiltRad);
  const rotPt = (lx, ly) => [cx + lx * cos - ly * sin, baseY + lx * sin + ly * cos];
  const hw = w * 0.5;

  const outlineLocal = [
    [-hw * 0.50, -h], [ hw * 0.50, -h], [ hw * 0.78, -h * 0.84], [ hw * 0.88, -h * 0.55],
    [ hw * 1.00, -h * 0.28], [ hw * 1.08, 6], [-hw * 1.08, 6], [-hw * 1.00, -h * 0.28],
    [-hw * 0.88, -h * 0.55], [-hw * 0.78, -h * 0.84],
  ];
  const pts = outlineLocal.flatMap(([lx, ly]) => rotPt(lx, ly));
  const body = shapeEdge(shapePoly(pts), { kind: 'chip', amp: 1.2, cell: 5, seed });
  paintSurface(pb, body, formRound({ of: 'cylinder', box: [body.x, body.y, body.w, body.h], bands: 5, light: LIGHT_DIR, tilt: [0.92, -0.72] }), MAT_STONE, { z: zBase, origin: [cx, baseY] });

  for (const side of [-1, 1]) {
    const ear = shapePoly([
      rotPt(side * hw * 0.86, -h * 0.60), rotPt(side * hw * 1.06, -h * 0.56),
      rotPt(side * hw * 1.04, -h * 0.34), rotPt(side * hw * 0.88, -h * 0.36),
    ].flat());
    paintSurface(pb, ear, formBevel(ear, { width: 2, profile: 'bevel', tilt: 0.85, depth: 3 }), MAT_STONE_CARVED, { z: zBase - 0.004, origin: [cx, baseY] });
  }

  const brow = shapePoly([
    rotPt(-hw * 0.78, -h * 0.73), rotPt(hw * 0.78, -h * 0.73),
    rotPt( hw * 0.72, -h * 0.64), rotPt(-hw * 0.72, -h * 0.64),
  ].flat());
  paintSurface(pb, brow, formBevel(brow, { width: 2, profile: 'bevel', tilt: 0.94, depth: 5 }), MAT_STONE_CARVED, { z: zBase - 0.011, ztest: false });

  const browShadow = shapePoly([
    rotPt(-hw * 0.70, -h * 0.64), rotPt(hw * 0.70, -h * 0.64),
    rotPt( hw * 0.66, -h * 0.59), rotPt(-hw * 0.66, -h * 0.59),
  ].flat());
  pb.brush({ z: zBase + 0.015, occ: 0, nx: 0, ny: 0.65, ztest: false });
  for (let y = browShadow.y; y < browShadow.y + browShadow.h; y++) {
    for (let x = browShadow.x; x < browShadow.x + browShadow.w; x++) {
      if (browShadow.m[(y - browShadow.y) * browShadow.w + (x - browShadow.x)]) pb.put(x, y, STONE_RAMP[1]);
    }
  }

  for (const side of [-1, 1]) {
    const [ex, ey] = rotPt(side * hw * 0.38, -h * 0.58);
    const rx = Math.max(2, Math.round(hw * 0.25)), ry = Math.max(2, Math.round(h * 0.052));
    pb.brush({ z: zBase + 0.018, occ: 0, nx: 0, ny: 0.5, ztest: false });
    pb.ellipse(Math.round(ex), Math.round(ey), rx, ry, STONE_RAMP[0]);
    const lid = shapeEllipse(Math.round(ex), Math.round(ey) + 1, Math.max(1.5, rx * 0.70), Math.max(1.2, ry * 0.58));
    paintSurface(pb, lid, formRound({ of: 'sphere', box: [lid.x, lid.y, lid.w, lid.h], bands: 3, light: LIGHT_DIR }), MAT_STONE_CARVED, { z: zBase - 0.008, ztest: false });
  }

  const nose = shapePoly([
    rotPt(-hw * 0.14, -h * 0.67), rotPt(hw * 0.14, -h * 0.67),
    rotPt( hw * 0.30, -h * 0.42), rotPt(hw * 0.17, -h * 0.38),
    rotPt(-hw * 0.17, -h * 0.38), rotPt(-hw * 0.30, -h * 0.42),
  ].flat());
  paintSurface(pb, nose, formBevel(nose, { width: 2.5, profile: 'ridge', tilt: 0.94, depth: 5 }), MAT_STONE_CARVED, { z: zBase - 0.014, ztest: false });

  const [nx, ny] = rotPt(hw * 0.06, -h * 0.36);
  pb.brush({ z: zBase + 0.014, occ: 0, nx: 0.2, ny: 0.6, ztest: false });
  pb.ellipse(Math.round(nx), Math.round(ny), Math.max(2, Math.round(hw * 0.20)), 2, STONE_RAMP[0]);

  const [m1x, m1y] = rotPt(-hw * 0.22, -h * 0.94);
  const mossCrown = shapeOp(shapeEdge(shapeBlob(m1x, m1y, hw * 0.42, h * 0.06, { amp: 0.35, lobes: 5, seed: seed + 31 }), { kind: 'chip', amp: 1, cell: 3, seed: seed + 32 }), body, 'and');
  paintSurface(pb, mossCrown, formFlat({ origin: [cx, baseY] }), MAT_MOSS_ROCK, { z: zBase - 0.006, ztest: false });

  const [m2x, m2y] = rotPt(hw * 0.52, -h * 0.14);
  const mossCheek = shapeOp(shapeBlob(m2x, m2y, hw * 0.34, h * 0.10, { amp: 0.30, lobes: 4, seed: seed + 37 }), body, 'and');
  paintSurface(pb, mossCheek, formFlat({ origin: [cx, baseY] }), MAT_MOSS_ROCK, { z: zBase - 0.006, ztest: false });

  const [mx, my] = rotPt(0, -h * 0.26);
  const mouthRx = Math.max(3, Math.round(hw * 0.26)), mouthRy = Math.max(3, Math.round(h * 0.062));
  carveSpoutMouth(pb, Math.round(mx), Math.round(my), mouthRx, mouthRy, zBase, seed + 41, 'round');
  return { mouthX: Math.round(mx), mouthY: Math.round(my) + 1, lipW: mouthRx * 2 };
}

function paintKuWarriorStatue(pb, cx, baseY, w, h, zBase, seed) {
  const topY = Math.round(baseY - h), hw = Math.round(w * 0.5);
  for (let i = 0; i < 7; i++) {
    const u = (i / 6) * 2 - 1;
    const px = Math.round(cx + u * hw * 0.86), pw = Math.max(3, Math.round(w * 0.13));
    const ph = Math.round(h * (0.28 - Math.abs(u) * 0.06));
    const pShape = shapeEdge(shapeRect(px - (pw >> 1), topY + Math.round(Math.abs(u) * 3), pw, ph), { kind: 'chip', amp: 0.8, cell: 3, seed: seed + i });
    paintSurface(pb, pShape, formBevel(pShape, { width: 1.5, profile: 'ridge', tilt: 0.88, depth: 3 }), MAT_STONE_CARVED, { z: zBase + 0.004, origin: [px, topY] });
  }
  const headTop = Math.round(topY + h * 0.22);
  const head = shapeEdge(shapePoly([
    cx - hw * 0.96, headTop, cx + hw * 0.96, headTop,
    cx + hw * 1.06, baseY + 6, cx - hw * 1.06, baseY + 6,
  ]), { kind: 'chip', amp: 1.2, cell: 4, seed: seed + 13 });
  paintSurface(pb, head, formRound({ of: 'cylinder', box: [cx - hw, headTop, w, baseY - headTop], bands: 5, light: LIGHT_DIR, tilt: [0.92, -0.70] }), MAT_STONE, { z: zBase, origin: [cx, baseY] });

  const band = shapeRect(cx - hw - 1, headTop - 1, w + 2, 4);
  paintSurface(pb, band, formBevel(band, { width: 1.5, profile: 'bevel', tilt: 0.90, depth: 4 }), MAT_STONE_CARVED, { z: zBase - 0.009, ztest: false });

  const browY = Math.round(headTop + h * 0.16);
  const brow = shapePoly([
    cx - hw * 0.85, browY - 2, cx, browY + 3, cx + hw * 0.85, browY - 2,
    cx + hw * 0.82, browY + 2, cx, browY + 6, cx - hw * 0.82, browY + 2,
  ]);
  paintSurface(pb, brow, formBevel(brow, { width: 2, profile: 'bevel', tilt: 0.94, depth: 4 }), MAT_STONE_CARVED, { z: zBase - 0.012, ztest: false });

  for (const side of [-1, 1]) {
    const ex = cx + side * Math.round(hw * 0.44), ey = browY + 5;
    pb.brush({ z: zBase + 0.018, occ: 0, nx: 0, ny: 0.5, ztest: false });
    pb.ellipse(ex, ey, Math.max(3, Math.round(hw * 0.25)), 3, STONE_RAMP[0]);
    pb.brush({ z: zBase - 0.008, occ: 0, nx: -0.25, ny: -0.8, ztest: false });
    pb.ellipse(ex, ey + 1, Math.max(2, Math.round(hw * 0.15)), 2, STONE_RAMP[6]);
  }
  const nose = shapePoly([cx - 2, browY + 4, cx + 2, browY + 4, cx + Math.round(hw * 0.34), browY + 12, cx - Math.round(hw * 0.34), browY + 12]);
  paintSurface(pb, nose, formBevel(nose, { width: 2, profile: 'ridge', tilt: 0.90, depth: 4 }), MAT_STONE_CARVED, { z: zBase - 0.013, ztest: false });

  const mouthY = Math.round(baseY - h * 0.24), mouthRx = Math.max(5, Math.round(hw * 0.44)), mouthRy = Math.max(3, Math.round(h * 0.095));
  carveSpoutMouth(pb, cx, mouthY, mouthRx, mouthRy, zBase, seed + 51, 'wide');
  return { mouthX: cx, mouthY: mouthY + 1, lipW: mouthRx * 2 };
}

function paintFrogSpiritStatue(pb, cx, baseY, w, h, zBase, seed) {
  const hw = Math.round(w * 0.5), cy = Math.round(baseY - h * 0.44);
  const body = shapeEdge(shapeEllipse(cx, cy, hw, Math.round(h * 0.60)), { kind: 'chip', amp: 1.2, cell: 5, seed });
  paintSurface(pb, body, formRound({ of: 'dome', box: [cx - hw, cy - Math.round(h * 0.60), w, Math.round(h * 1.2)], bands: 5, light: LIGHT_DIR, tilt: [0.90, -0.68] }), MAT_STONE, { z: zBase, origin: [cx, baseY] });

  const crownMoss = shapeOp(shapeBlob(cx, cy - Math.round(h * 0.46), hw * 0.46, h * 0.16, { amp: 0.30, lobes: 4, seed: seed + 7 }), body, 'and');
  paintSurface(pb, crownMoss, formFlat({ origin: [cx, baseY] }), MAT_MOSS_ROCK, { z: zBase - 0.004, ztest: false });
  const cheekMoss = shapeOp(shapeBlob(cx - hw * 0.58, cy + 2, hw * 0.28, h * 0.18, { amp: 0.28, lobes: 4, seed: seed + 13 }), body, 'and');
  paintSurface(pb, cheekMoss, formFlat({ origin: [cx, baseY] }), MAT_MOSS_ROCK, { z: zBase - 0.004, ztest: false });

  const eyeOff = Math.round(hw * 0.48), eyeY = Math.round(cy - h * 0.44), eyeR = Math.max(5, Math.round(w * 0.16));
  for (const side of [-1, 1]) {
    const ex = cx + side * eyeOff;
    const dome = shapeEllipse(ex, eyeY, eyeR, eyeR);
    paintSurface(pb, dome, formRound({ of: 'sphere', box: [ex - eyeR, eyeY - eyeR, eyeR * 2, eyeR * 2], bands: 4, light: LIGHT_DIR }), MAT_STONE_CARVED, { z: zBase - 0.009, origin: [ex, eyeY] });
    pb.brush({ z: zBase + 0.012, occ: 0, nx: 0, ny: 0.35, ztest: false });
    pb.disc(ex, eyeY + 1, Math.max(2, eyeR - 3), STONE_RAMP[0]);
    pb.brush({ z: zBase - 0.012, occ: 0, nx: -0.3, ny: -0.7, ztest: false });
    pb.disc(ex, eyeY + 1, Math.max(1, eyeR - 4), STONE_RAMP[6]);
  }
  const browBridge = shapeRect(cx - eyeOff + 2, eyeY + 2, (eyeOff - 2) * 2, 3);
  paintSurface(pb, browBridge, formBevel(browBridge, { width: 1, profile: 'bevel', tilt: 0.88, depth: 3 }), MAT_STONE_CARVED, { z: zBase - 0.010, ztest: false });
  pb.brush({ z: zBase + 0.012, occ: 0, nx: 0, ny: 0.2, ztest: false });
  pb.rect(cx - 4, cy - 3, 2, 2, STONE_RAMP[0]);
  pb.rect(cx + 3, cy - 3, 2, 2, STONE_RAMP[0]);

  const mouthY = Math.round(baseY - h * 0.26), mouthRx = Math.max(6, Math.round(hw * 0.44)), mouthRy = Math.max(3, Math.round(h * 0.12));
  carveSpoutMouth(pb, cx, mouthY, mouthRx, mouthRy, zBase, seed + 61, 'wide');
  return { mouthX: cx, mouthY: mouthY + 1, lipW: mouthRx * 2 };
}

function paintWaterTier(pb, y0, y1, waterRamp, zWater, seed, brightenDown = false, isNight = false) {
  const w = pb.w, h = Math.max(1, y1 - y0);
  const bayer = [[0, 2], [3, 1]];
  pb.brush({ z: zWater, occ: 0, nx: 0, ny: -0.94, ztest: false });
  for (let y = y0; y < y1; y++) {
    const dy = y - y0;
    const v = dy / h;
    const grad = brightenDown ? lerp(0.18, 0.90, v) : lerp(0.68, 0.22, v);
    for (let x = 0; x < w; x++) {
      const swell = (valueNoise(x * 0.05, y * 0.34, seed) - 0.5) * 0.18;
      const d = ((bayer[y & 1][x & 1] / 4) - 0.375) * 0.12;
      const val = clamp(grad + swell + d, 0, 0.99);
      const idx = clamp(Math.floor(val * (waterRamp.length - 1)), 0, waterRamp.length - 2);
      const c = (!isNight && dy === 0 && ((x + (seed & 3)) % 3 !== 0)) ? waterRamp[waterRamp.length - 2] : waterRamp[idx];
      pb.put(x, y, c);
    }
  }
}

function bakeLagoonReflections(pb, waterY, maxDepth, waterRamp, zWater, seed, gap = 0.54) {
  pb.brush({ z: zWater, occ: 0, nx: 0, ny: -0.94, ztest: false });
  reflectBand(pb, pb, {
    x: 0, y: waterY + 2, w: pb.w, h: maxDepth,
    srcY: waterY, stretch: 1.4, jitter: 2, gap, row: 1, seed,
    tone: (c) => {
      const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
      const luma = (r * 0.3 + g * 0.59 + b * 0.11) / 255;
      if (luma < 0.30) return waterRamp[0];
      if (luma < 0.56) return waterRamp[1];
      return waterRamp[2];
    },
  });
}

// ---------------------------------------------------------------------------
// Module-level baked scene cache so re-opening Tiki Cascade or toggling Day <-> Night is instant!
const BAKED_CACHE = { day: null, night: null };

function cloneBakedLayers(layers) {
  return layers.map((L) => ({
    ...L,
    albedo: new Uint8Array(L.albedo),
    aux: new Uint8Array(L.aux),
  }));
}

// Fast 2D canvas fallback in case WebGL2 context creation fails or is lost on low-end GPUs
function createFallback2DController(canvas, getBakedForMode, initialMode) {
  let mode = initialMode;
  let timeSec = 0;
  let layerCanvases = [];
  let spouts = [];
  let lanterns = [];
  const camera = { x: CAM_CENTER_X, y: 0 };

  const rebuild = (nextMode) => {
    mode = nextMode;
    const entry = getBakedForMode(mode);
    spouts = entry.spouts.map((s) => ({ ...s, boost: 0 }));
    lanterns = entry.lanterns;
    layerCanvases = entry.baked.layers.map((L) => {
      const c = document.createElement('canvas');
      c.width = L.width;
      c.height = L.height;
      const cctx = c.getContext('2d');
      if (cctx) {
        const img = cctx.createImageData(L.width, L.height);
        img.data.set(L.albedo);
        // Albedo alpha channel in PixelCore stores occ/0; use aux z-byte (0 = empty) for opacity!
        for (let i = 0; i < L.width * L.height; i++) {
          img.data[i * 4 + 3] = L.aux[i * 4] > 0 ? 255 : 0;
        }
        cctx.putImageData(img, 0, 0);
      }
      return { canvas: c, parallax: L.parallax ?? 1 };
    });
  };
  rebuild(initialMode);

  return {
    getMode: () => mode,
    getCameraDeltaX: () => camera.x - CAM_CENTER_X,
    setMode(nextMode) {
      if (nextMode !== mode) rebuild(nextMode);
    },
    boostSpoutAt(vx, vy) {
      for (const sp of spouts) {
        const sx = sp.lx - camera.x * sp.parallax;
        const sy = sp.ly;
        if (Math.hypot(vx - sx, vy - sy) < 30 * sp.scale) sp.boost = 1.0;
      }
    },
    renderFrame(dt, opts) {
      const stepDt = Math.min(0.05, Math.max(0.001, dt));
      timeSec += stepDt;
      const isNight = mode === 'night';
      const pMult = opts.parallaxMult ?? 1.0;
      camera.x = clamp(CAM_CENTER_X + (opts.scrollX * 0.45 + opts.mouseX * 26) * pMult, 4, WORLD_W - W - 4);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = isNight ? '#121933' : '#4ec4d2';
      ctx.fillRect(0, 0, W, H);
      for (const lc of layerCanvases) {
        const dx = -Math.round(camera.x * lc.parallax);
        ctx.drawImage(lc.canvas, dx, 0);
      }
      // Simple live spouts + warm lantern glow in fallback mode
      for (const sp of spouts) {
        if (sp.boost > 0) sp.boost = Math.max(0, sp.boost - stepDt * 0.48);
        const sx = Math.round(sp.lx - camera.x * sp.parallax);
        const sy = Math.round(sp.ly);
        const h = Math.max(8, Math.round(sp.splashY - sy));
        ctx.fillStyle = isNight ? 'rgba(130, 214, 224, 0.85)' : 'rgba(220, 255, 252, 0.92)';
        ctx.fillRect(sx - 2, sy, 4, h);
      }
      for (const ln of lanterns) {
        const lx = Math.round(ln.lx - camera.x * ln.parallax);
        const ly = Math.round(ln.ly);
        ctx.fillStyle = isNight ? 'rgba(255, 168, 64, 0.55)' : 'rgba(255, 196, 96, 0.25)';
        ctx.fillRect(lx - 4, ly - 4, 8, 8);
      }
    },
    dispose() {},
  };
}

export function createTikiCascadePixelCore(canvas, initialMode = 'day') {
  const S = setFrame(W, H);
  ensurePalette(initialMode);
  canvas.width = W;
  canvas.height = H;

  const getBakedForMode = (targetMode) => {
    const key = targetMode === 'night' ? 'night' : 'day';
    if (BAKED_CACHE[key]) return BAKED_CACHE[key];
    const isNight = key === 'night';
    const skyR   = isNight ? NGT_SKY     : DAY_SKY;
    const cloudR = isNight ? NGT_CLOUD   : DAY_CLOUD;
    const mtnFR  = isNight ? NGT_MTN_FAR : DAY_MTN_FAR;
    const mtnMR  = isNight ? NGT_MTN_MID : DAY_MTN_MID;
    const groveR = isNight ? NGT_GROVE   : DAY_GROVE;
    const gTrkR  = isNight ? NGT_GTRUNK  : DAY_GTRUNK;
    const wFar   = isNight ? NGT_W_FAR   : DAY_W_FAR;
    const wMid   = isNight ? NGT_W_MID   : DAY_W_MID;
    const wNear  = isNight ? NGT_W_NEAR  : DAY_W_NEAR;
    const wFront = isNight ? NGT_W_FRONT : DAY_W_FRONT;

    const spouts = [];
    const lanterns = [];
    const palmWarps = [];
    const waterBands = [];
    const floatFlowers = [];

    const baked = bakeScene({
      seed: SEED,
      view: [W, H],
      size: [WORLD_W, H],
      layers: LAYERS,
      stages: [
        {
          name: 'sky',
          paint(ctx) {
            const pb = ctx.layers.sky;
            const sx = (x) => x + Math.floor(CAM_CENTER_X * 0.08);
            paintOrganicSkyAndClouds(pb, skyR, cloudR, isNight);
            paintVolcanicMountain(pb, sx(76),  125, 102, 82, 1.0, mtnFR, 151, true,  isNight);
            paintVolcanicMountain(pb, sx(224), 125, 96,  66, 1.0, mtnFR, 152, false, isNight);
            paintVolcanicMountain(pb, sx(338), 125, 104, 84, 1.0, mtnFR, 153, true,  isNight);
          },
        },
        {
          name: 'farPalms',
          paint(ctx) {
            const pb = ctx.layers.farPalms;
            const z = 0.88;
            const sx = (x) => x + Math.floor(CAM_CENTER_X * 0.22);
            const horizonY = 124;
            paintVolcanicMountain(pb, sx(26),  horizonY, 86, 68, z + 0.025, mtnMR, 211, false, isNight);
            paintVolcanicMountain(pb, sx(368), horizonY, 90, 72, z + 0.025, mtnMR, 212, true,  isNight);
            paintDenseCoastalPalmGrove(pb, horizonY, z, groveR, gTrkR, 240);
          },
        },
        {
          name: 'tier1',
          paint(ctx) {
            const pb = ctx.layers.tier1;
            const z = 0.74, p = 0.42, waterY = 125;
            const sx = (x) => x + Math.floor(CAM_CENTER_X * p);
            const sunX = sx(96);
            const obeX = sx(292);

            paintWaterTier(pb, waterY, 162, wFar, WATER_Z.tier1, 301, false, isNight);

            paintMossyIslet(pb, sunX, waterY, 46, 13, z, 311);
            const p1 = paintPalmTree(pb, sunX - 24, waterY - 7, 66, -24, 0.86, z + 0.012, 312, { pose: 'windswept', sweep: 1.15 });
            palmWarps.push({ layer: 'tier1', ...p1, amp: 1.5 });
            const sunMouth = paintSunMaskStatue(pb, sunX + 2, waterY - 5, 19, z - 0.004, 313);
            paintHuggingBoulder(pb, sunX - 18, waterY - 4, 8, 5, z - 0.013, 316, true);
            paintFernRosette(pb, sunX - 15, waterY - 5, 10, z - 0.016, 314);
            paintFernRosette(pb, sunX + 20, waterY - 5, 10, z - 0.016, 315);
            paintTropicalFlower(pb, sunX - 20, waterY - 9, 'blue', z - 0.018);

            paintMossyIslet(pb, obeX, waterY, 46, 13, z, 321);
            const p2 = paintPalmTree(pb, obeX + 20, waterY - 7, 68, 24, 0.88, z + 0.012, 322, { pose: 'sCurve', sweep: 1.14 });
            palmWarps.push({ layer: 'tier1', ...p2, amp: 1.5 });
            const obeMouth = paintObeliskTotem(pb, obeX - 2, waterY - 5, 18, 46, z - 0.004, 323);
            paintHuggingBoulder(pb, obeX + 14, waterY - 4, 9, 6, z - 0.013, 326, false);
            paintFernRosette(pb, obeX - 18, waterY - 5, 10, z - 0.016, 324);
            paintFernRosette(pb, obeX + 18, waterY - 5, 10, z - 0.016, 325);
            paintSingleDriftwoodLantern(pb, obeX + 17, waterY - 6, 'tall', 1, z - 0.018, isNight, 'tier1', p, waterY, 391, lanterns);

            bakeLagoonReflections(pb, waterY, 18, wFar, WATER_Z.tier1, 330, 0.54);
            bakeOcclusion(pb, { reach: 4, contact: true, crevice: true, gap: 2 });

            spouts.push(
              { id: 'tier1_sun_mask', layer: 'tier1', parallax: p, z: z - 0.028, lx: sunMouth.mouthX, ly: sunMouth.mouthY, lipW: sunMouth.lipW, splashLx: sunMouth.mouthX, splashLy: waterY + 12, scale: 0.80, arcX: 0, seed: 401, boost: 0 },
              { id: 'tier1_obelisk',  layer: 'tier1', parallax: p, z: z - 0.028, lx: obeMouth.mouthX, ly: obeMouth.mouthY, lipW: obeMouth.lipW, splashLx: obeMouth.mouthX, splashLy: waterY + 12, scale: 0.78, arcX: 0, seed: 402, boost: 0 },
            );
            waterBands.push({ layer: 'tier1', parallax: p, z: WATER_Z.tier1, y0: waterY + 1, y1: 153, cell: [10, 4], alpha: isNight ? 0.16 : 0.44, shimmerAmp: 1 });
          },
        },
        {
          name: 'tier2Hero',
          paint(ctx) {
            const pb = ctx.layers.tier2Hero;
            const z = 0.56, p = 0.66, waterY = 154;
            const sx = (x) => x + Math.floor(CAM_CENTER_X * p);
            const centerX = sx(194);

            paintWaterTier(pb, waterY, 192, wMid, WATER_Z.tier2Hero, 501, false, isNight);
            paintMossyIslet(pb, centerX, waterY, 84, 18, z, 510);

            const hp1 = paintPalmTree(pb, centerX - 58, waterY - 8, 80, -26, 0.98, z + 0.016, 511, { pose: 'windswept', sweep: 1.15 });
            const hp2 = paintPalmTree(pb, centerX + 54, waterY - 8, 82,  22, 1.00, z + 0.016, 512, { pose: 'arch',      sweep: 1.12 });
            const hp3 = paintPalmTree(pb, centerX + 20, waterY - 12, 98, 18, 1.04, z + 0.020, 513, { pose: 'sCurve',    sweep: 1.10 });
            palmWarps.push(
              { layer: 'tier2Hero', ...hp1, amp: 2.0 },
              { layer: 'tier2Hero', ...hp2, amp: 2.0 },
              { layer: 'tier2Hero', ...hp3, amp: 2.2 },
            );

            const tiltMouth = paintMoaiStatue(pb, centerX - 34, waterY - 7, 26, 56, -0.24, z - 0.004, 514);
            const tallMouth = paintMoaiStatue(pb, centerX + 16, waterY - 8, 34, 88,  0.06, z - 0.007, 515);

            paintHuggingBoulder(pb, centerX - 10, waterY - 6, 15, 9, z - 0.014, 516, false);
            paintHuggingBoulder(pb, centerX + 42, waterY - 6, 14, 8, z - 0.014, 526, true);
            paintFernRosette(pb, centerX - 52, waterY - 5, 13, z - 0.017, 517);
            paintFernRosette(pb, centerX + 44, waterY - 6, 14, z - 0.017, 519);

            paintRealGrowingPineapple(pb, centerX - 10, waterY - 7, z - 0.018);
            paintTropicalFlower(pb, centerX - 50, waterY - 9, 'red', z - 0.019);
            paintLanternCluster(pb, centerX + 40, waterY - 6, z - 0.020, isNight, 'tier2Hero', p, waterY, 591, lanterns);

            // Subtle outer edge islets so wide dragging pan feels lush all the way across!
            const farL = sx(-24), farR = sx(412);
            paintMossyIslet(pb, farL, waterY, 34, 13, z, 581);
            paintPalmTree(pb, farL - 6, waterY - 7, 68, -16, 0.88, z + 0.014, 582, { pose: 'arch', sweep: 1.1 });
            paintMossyIslet(pb, farR, waterY, 34, 13, z, 583);
            paintPalmTree(pb, farR + 6, waterY - 7, 68, 16, 0.88, z + 0.014, 584, { pose: 'windswept', sweep: 1.1 });

            bakeLagoonReflections(pb, waterY, 22, wMid, WATER_Z.tier2Hero, 540, 0.50);
            bakeOcclusion(pb, { reach: 5, contact: true, crevice: true, gap: 2 });

            spouts.push(
              { id: 'hero_tilted_moai', layer: 'tier2Hero', parallax: p, z: z - 0.030, lx: tiltMouth.mouthX, ly: tiltMouth.mouthY, lipW: tiltMouth.lipW, splashLx: tiltMouth.mouthX - 6, splashLy: waterY + 15, scale: 1.06, arcX: -6, seed: 602, boost: 0 },
              { id: 'hero_tall_moai',   layer: 'tier2Hero', parallax: p, z: z - 0.032, lx: tallMouth.mouthX, ly: tallMouth.mouthY, lipW: tallMouth.lipW, splashLx: tallMouth.mouthX + 5, splashLy: waterY + 18, scale: 1.24, arcX: 5,  seed: 603, boost: 0 },
            );
            waterBands.push({ layer: 'tier2Hero', parallax: p, z: WATER_Z.tier2Hero, y0: waterY + 1, y1: 182, cell: [13, 5], alpha: isNight ? 0.20 : 0.48, shimmerAmp: 1 });
            floatFlowers.push(
              { layer: 'tier2Hero', parallax: p, z: WATER_Z.tier2Hero - 0.012, lx: centerX - 78, ly: waterY + 16, kind: 'red',  seed: 651 },
              { layer: 'tier2Hero', parallax: p, z: WATER_Z.tier2Hero - 0.012, lx: centerX + 76, ly: waterY + 14, kind: 'blue', seed: 652 },
            );
          },
        },
        {
          name: 'tier3Near',
          paint(ctx) {
            const pb = ctx.layers.tier3Near;
            const z = 0.38, p = 0.90, waterY = 183;
            const sx = (x) => x + Math.floor(CAM_CENTER_X * p);
            const kuX   = sx(58);
            const frogX = sx(316);

            paintWaterTier(pb, waterY, 216, wNear, WATER_Z.tier3Near, 701, false, isNight);

            paintMossyIslet(pb, kuX, waterY, 58, 15, z, 710);
            const kp = paintPalmTree(pb, kuX - 38, waterY - 7, 94, -18, 1.08, z + 0.014, 711, { pose: 'sCurve', sweep: 1.14 });
            palmWarps.push({ layer: 'tier3Near', ...kp, amp: 2.3 });
            const kuMouth = paintKuWarriorStatue(pb, kuX - 4, waterY - 5, 36, 56, z - 0.005, 712);
            paintHuggingBoulder(pb, kuX - 28, waterY - 5, 11, 7, z - 0.013, 715, false);
            paintHuggingBoulder(pb, kuX + 22, waterY - 5, 13, 8, z - 0.013, 716, true);
            paintFernRosette(pb, kuX - 30, waterY - 5, 13, z - 0.016, 713);
            paintFernRosette(pb, kuX + 28, waterY - 5, 13, z - 0.016, 714);
            paintBirdOfParadise(pb, kuX + 36, waterY - 6, 1, z - 0.018);
            paintSingleDriftwoodLantern(pb, kuX + 22, waterY - 6, 'squat', -1, z - 0.019, isNight, 'tier3Near', p, waterY, 791, lanterns);

            paintMossyIslet(pb, frogX, waterY, 60, 15, z, 720);
            const fp = paintPalmTree(pb, frogX + 38, waterY - 7, 94, 18, 1.08, z + 0.014, 721, { pose: 'windswept', sweep: 1.18 });
            palmWarps.push({ layer: 'tier3Near', ...fp, amp: 2.3 });
            const frogMouth = paintFrogSpiritStatue(pb, frogX + 2, waterY - 4, 48, 38, z - 0.005, 722);
            paintHuggingBoulder(pb, frogX - 28, waterY - 4, 13, 8, z - 0.013, 725, true);
            paintHuggingBoulder(pb, frogX + 28, waterY - 4, 11, 6, z - 0.013, 726, false);
            paintFernRosette(pb, frogX - 34, waterY - 5, 13, z - 0.016, 723);
            paintFernRosette(pb, frogX + 28, waterY - 5, 13, z - 0.016, 724);
            paintBirdOfParadise(pb, frogX - 42, waterY - 6, -1, z - 0.018);
            paintTropicalFlower(pb, frogX - 36, waterY - 8, 'blue', z - 0.018);
            paintSingleDriftwoodLantern(pb, frogX - 26, waterY - 5, 'tall', 1, z - 0.019, isNight, 'tier3Near', p, waterY, 792, lanterns);

            bakeLagoonReflections(pb, waterY, 20, wNear, WATER_Z.tier3Near, 730, 0.46);
            bakeOcclusion(pb, { reach: 5, contact: true, crevice: true, gap: 2 });

            spouts.push(
              { id: 'tier3_ku_warrior',  layer: 'tier3Near', parallax: p, z: z - 0.030, lx: kuMouth.mouthX,   ly: kuMouth.mouthY,   lipW: kuMouth.lipW,   splashLx: kuMouth.mouthX,   splashLy: waterY + 15, scale: 1.18, arcX: 0, seed: 801, boost: 0 },
              { id: 'tier3_frog_spirit', layer: 'tier3Near', parallax: p, z: z - 0.030, lx: frogMouth.mouthX, ly: frogMouth.mouthY, lipW: frogMouth.lipW, splashLx: frogMouth.mouthX, splashLy: waterY + 15, scale: 1.16, arcX: 0, seed: 802, boost: 0 },
            );
            waterBands.push({ layer: 'tier3Near', parallax: p, z: WATER_Z.tier3Near, y0: waterY + 1, y1: 204, cell: [16, 6], alpha: isNight ? 0.22 : 0.56, shimmerAmp: 1 });
            floatFlowers.push(
              { layer: 'tier3Near', parallax: p, z: WATER_Z.tier3Near - 0.012, lx: sx(146), ly: waterY + 14, kind: 'red',  seed: 851 },
              { layer: 'tier3Near', parallax: p, z: WATER_Z.tier3Near - 0.012, lx: sx(238), ly: waterY + 18, kind: 'gold', seed: 852 },
            );
          },
        },
        {
          name: 'tier4Front',
          paint(ctx) {
            const pb = ctx.layers.tier4Front;
            const p = 1.08, waterY = 204;
            // Hybrid reuse: paint ONLY the luminous bright sky-aquamarine Tier 4 brink water here;
            // the original tc_layer5_pool4_front.png mossy rock rim + spillway gap overlays seamlessly on top!
            paintWaterTier(pb, waterY, H, wFront, WATER_Z.tier4Front, 901, true, isNight);
            waterBands.push({ layer: 'tier4Front', parallax: p, z: WATER_Z.tier4Front, y0: waterY + 1, y1: H, cell: [18, 6], alpha: isNight ? 0.26 : 0.62, shimmerAmp: 1 });
          },
        },
      ],
    });

    const entry = { baked, spouts, lanterns, palmWarps, waterBands, floatFlowers };
    BAKED_CACHE[key] = entry;
    return entry;
  };

  let renderer = null;
  try {
    renderer = createRenderer(canvas, {
      width: W,
      height: H,
      autoResize: false,
      nopasses: 'gi,shafts',
      quality: 'low',
      guard: 0,
      skyMap: false,
      profile: false,
    });
  } catch (err) {
    console.warn('[TikiCascade] WebGL2 unavailable, falling back to crisp 2D renderer:', err);
    return createFallback2DController(canvas, getBakedForMode, initialMode);
  }

  const events = createEvents();
  let mode = initialMode;
  let timeSec = 0;
  let lifeAccum = 0;
  let life = null;
  let spouts = [];
  let lanterns = [];
  let palmWarps = [];
  let waterBands = [];
  let floatFlowers = [];
  const camera = { x: CAM_CENTER_X, y: 0 };
  const TMP_P = { x: 0, y: 0 };

  const buildForMode = (nextMode) => {
    mode = nextMode;
    const isNight = mode === 'night';
    ensurePalette(mode);
    const cached = getBakedForMode(mode);
    spouts = cached.spouts.map((s) => ({ ...s, boost: 0 }));
    lanterns = cached.lanterns;
    palmWarps = cached.palmWarps;
    waterBands = cached.waterBands;
    floatFlowers = cached.floatFlowers;

    const env = isNight ? NGT_ENV : DAY_ENV;
    renderer.setEnvironment(env);
    renderer.preloadPalette(env.palette);
    renderer.setLayers(cloneBakedLayers(cached.baked.layers));

    const wind = createWind({ x: S.len(9), gust: S.len(11), seed: SEED, loop: T });
    life = createLife({ wind, events, view: [W, H], seed: SEED, loop: T });
    const breeze = life.add(createField('wind', { amp: S.len(2.1) }));
    for (const pw of palmWarps) {
      const buf = cached.baked.buffers[pw.layer];
      if (!buf) continue;
      life.add(createWarp({ layer: buf, name: pw.layer, x: pw.x, y: pw.y, w: pw.w, h: pw.h, field: breeze, pin: 'bottom', amp: pw.amp }));
    }
    life.update(0, camera);
  };

  buildForMode(initialMode);

  const drawSpout = (r, sp, t, isNight, flowMult) => {
    const { batch, fx } = r;
    liveFromLayer(TMP_P, sp.lx, sp.ly, sp.parallax, r.camera);
    const mx = Math.round(TMP_P.x), my = Math.round(TMP_P.y);
    liveFromLayer(TMP_P, sp.splashLx, sp.splashLy, sp.parallax, r.camera);
    const sx = Math.round(TMP_P.x), sy = Math.round(TMP_P.y + sp.boost * 2);
    if (mx < r.camera.x - 40 || mx > r.camera.x + W + 40) return;

    const flow = flowMult * (1 + sp.boost * 0.65);
    const jetH = Math.max(12, sy - my);
    const loopPhase = (t / T) * Math.PI * 2;
    const throatW = Math.max(3, Math.round(sp.lipW * 0.78 * Math.sqrt(Math.max(0.6, flow))));
    const halfThroat = throatW >> 1;
    const zSpout = sp.z;

    const cEdge = isNight ? 0x104a60 : FOAM_RAMP[0];
    const cMid  = isNight ? 0x207a8e : FOAM_RAMP[1];
    const cLit  = isNight ? 0x4eb8c0 : FOAM_RAMP[2];
    const cFoam = isNight ? 0x8ee2e4 : FOAM_RAMP[3];
    const cHi   = isNight ? 0xd2f8f8 : FOAM_RAMP[4];

    batch.style({ z: zSpout, occ: 0, emis: isNight ? 18 : 6, shade: 'flat' });
    const shimmerX = Math.round(Math.sin(loopPhase * 12 + sp.seed) * 0.5);
    batch.rect(mx - halfThroat, my - 2, throatW, 2, cEdge);
    batch.rect(mx - halfThroat, my - 1, throatW, 2, cLit);
    batch.rect(mx - Math.max(1, halfThroat - 1) + shimmerX, my - 1, Math.max(2, throatW - 2), 1, cHi);

    for (const side of [-1, 1]) {
      const dp = cycle(t, T, 3, hash2(sp.seed, side + 5, 19));
      batch.rect(mx + side * (halfThroat + 1), my + 1 + Math.round(dp * dp * Math.min(9, jetH * 0.32)), 1, dp < 0.65 ? 2 : 1, dp < 0.45 ? cFoam : cMid);
    }

    const steps = Math.max(14, Math.round(jetH));
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const lift = Math.sin(u * Math.PI) * 2.4 * sp.scale * flow;
      const py = Math.round(my - lift + (u * 0.55 + u * u * 0.45) * jetH);
      const wobble = Math.sin(u * 9 - loopPhase * 6 + sp.seed) * (0.35 + u * 0.55);
      const px = Math.round(mx + sp.arcX * u + wobble);

      const wFrac = u < 0.25 ? lerp(0.95, 0.70, u / 0.25) : lerp(0.70, 1.05 * Math.sqrt(flow), (u - 0.25) / 0.75);
      const sw = Math.max(2, Math.round(throatW * wFrac));
      const half = sw >> 1;

      batch.rect(px - half - 1, py, sw + 2, 2, cEdge);
      batch.rect(px - half, py, sw, 2, cMid);
      batch.rect(px - half, py, Math.max(1, Math.round(sw * 0.62)), 2, cLit);

      const streakA = Math.sin(u * 18 - loopPhase * 10 + sp.seed * 0.7);
      const streakB = Math.sin(u * 28 - loopPhase * 16 + sp.seed * 1.9);
      if (streakA > 0.05) {
        const hiW = Math.max(1, Math.round(sw * (streakA > 0.55 ? 0.48 : 0.28)));
        const offX = Math.round(Math.sin(u * 8 + sp.seed) * Math.max(0, half - 1)) - (sw > 4 ? 1 : 0);
        batch.rect(px - (hiW >> 1) + offX, py, hiW, 2, streakA > 0.52 ? cHi : cFoam);
      }
      if (u > 0.52 && streakB > 0.60) {
        batch.rect(px + (streakB > 0.80 ? -1 : 1) * (half + 1), py, 1, 2, cFoam);
      }
    }

    const crownW = Math.round((3.8 + Math.sin(loopPhase * 6 + sp.seed) * 0.8) * sp.scale * flow);
    batch.rect(sx - crownW - 1, sy, crownW * 2 + 2, 2, cMid);
    batch.rect(sx - crownW, sy - 1, crownW * 2, 2, cLit);
    for (let p = -1; p <= 1; p++) {
      const puffPhase = Math.sin(loopPhase * 8 + p * 2.2 + sp.seed);
      const px = sx + p * Math.round(crownW * 0.58);
      const py = sy - 1 - Math.round((1.2 + puffPhase * 0.8) * sp.scale);
      const pr = Math.max(1, Math.round((2.0 + (p === 0 ? 0.9 : 0.1) + puffPhase * 0.45) * sp.scale));
      batch.circle(px, py, pr, cFoam);
      if (pr >= 2) batch.circle(px - 1, py - 1, pr - 1, cHi);
    }

    for (let d = 0; d < 6; d++) {
      const ph = cycle(t, T, 4, (d / 6) + hash2(sp.seed, d, 31) * 0.2);
      const side = (d % 2 === 0 ? 1 : -1) * (0.45 + (d % 3) * 0.35);
      batch.rect(Math.round(sx + side * ph * 12 * sp.scale * flow), Math.round(sy - 1 - Math.sin(ph * Math.PI) * (7.0 + sp.boost * 3) * sp.scale), 1, 1, ph < 0.55 ? cHi : cFoam);
    }

    fx.style({ blend: 'add', lit: false, gain: 1.0, z: zSpout - 0.002 });
    for (let k = 0; k < 3; k++) {
      const ph = cycle(t, T, 3, k / 3 + hash2(sp.seed, k, 71) * 0.15);
      fx.ring(sx, sy + 1, (4 + ph * 15) * sp.scale * Math.sqrt(flow), 1, isNight ? 0x5cccd4 : (k === 0 ? 0xe8ffff : 0x76f3ec), (1 - ph) * (isNight ? 0.36 : 0.52), 0.30);
    }

    const glintPulse = Math.sin(loopPhase * 4 + sp.seed * 1.3);
    if (glintPulse > 0.60) {
      fx.style({ blend: 'add', lit: false, gain: 1.35, z: zSpout - 0.004 });
      fx.star(sx + Math.round(Math.sin(sp.seed) * 2), sy - 3, 3.0 * sp.scale, isNight ? 0xc2f6ff : 0xffffff, (glintPulse - 0.60) * 2.0, 0.5);
    }
  };

  const drawLantern = (r, ln, t, isNight) => {
    liveFromLayer(TMP_P, ln.lx, ln.ly, ln.parallax, r.camera);
    const wx = Math.round(TMP_P.x), wy = Math.round(TMP_P.y);
    const loopPhase = (t / T) * Math.PI * 2;
    const flicker = 0.90 + 0.07 * Math.sin(loopPhase * 6 + ln.seed) + 0.03 * Math.sin(loopPhase * 14 + ln.seed * 2.3);

    r.addLight({
      x: wx, y: wy,
      color: LANTERN_LIN,
      intensity: (isNight ? 1.95 : 0.45) * ln.scale * flicker,
      radius: (isNight ? 68 : 28) * ln.scale,
      kind: isNight ? 'point' : 'glow',
      soft: true,
      gi: isNight ? 0.88 : 0.25,
    });

    r.fx.style({ blend: 'add', lit: false, gain: isNight ? 1.35 : 1.0, z: ln.z - 0.004 });
    r.fx.ellipse(wx, wy, isNight ? 10 : 5, isNight ? 9 : 4, 0xff6a18, (isNight ? 0.38 : 0.14) * flicker);

    if (ln.waterY > 0) {
      liveFromLayer(TMP_P, ln.lx, ln.waterY, ln.parallax, r.camera);
      const ry0 = Math.round(TMP_P.y) + 2;
      const rows = isNight ? 9 : 4;
      for (let i = 0; i < rows; i++) {
        const f = i / rows;
        const sway = Math.round(Math.sin(loopPhase * 4 + i * 1.4 + ln.seed) * (1.2 + f * 2.4));
        const rw = Math.max(2, Math.round((isNight ? 10 : 5) * (1 - f * 0.55)));
        const a = (1 - f * 0.72) * (isNight ? 0.56 : 0.18) * flicker;
        r.fx.rect(wx - (rw >> 1) + sway, ry0 + i * 2, rw, 1, i < 2 ? 0xffc858 : 0xff6a18, a);
      }
    }
  };

  return {
    getMode: () => mode,
    getCameraDeltaX: () => camera.x - CAM_CENTER_X,
    setMode(nextMode) {
      if (nextMode !== mode) buildForMode(nextMode);
    },
    boostSpoutAt(vx, vy) {
      for (const sp of spouts) {
        liveFromLayer(TMP_P, sp.lx, sp.ly, sp.parallax, camera);
        const sx = TMP_P.x - camera.x;
        const sy = TMP_P.y - camera.y;
        if (Math.hypot(vx - sx, vy - sy) < 30 * sp.scale) {
          sp.boost = 1.0;
        }
      }
    },
    renderFrame(dt, opts) {
      const stepDt = Math.min(0.05, Math.max(0.001, dt));
      timeSec += stepDt;
      const isNight = mode === 'night';
      const pMult = opts.parallaxMult ?? 1.0;
      const flowMult = opts.flowMult ?? 1.0;
      const desiredX = CAM_CENTER_X + (opts.scrollX * 0.45 + opts.mouseX * 26) * pMult;
      camera.x = clamp(desiredX, 4, WORLD_W - W - 4);
      camera.y = 0;

      for (const sp of spouts) {
        if (sp.boost > 0) sp.boost = Math.max(0, sp.boost - stepDt * 0.48);
      }
      lifeAccum += stepDt;
      if (life && lifeAccum >= 0.05) {
        life.update(lifeAccum, camera);
        lifeAccum = 0;
      }

      const loopNorm = (timeSec % T) / T;
      renderer.begin(camera, timeSec);

      if (life) {
        life.draw(renderer.batch, 0, camera);
        life.draw(renderer.batch, 1);
      }

      // Soft diagonal sunbeams / dusk afterglow shafts
      renderer.fx.style({ blend: 'add', lit: false, gain: 1.0, z: 0.72, air: true });
      const rays = [
        [52,  -10, 146, 168, 20, 38, isNight ? 0.045 : 0.068],
        [136, -10, 246, 184, 24, 48, isNight ? 0.055 : 0.082],
        [226, -10, 336, 180, 18, 36, isNight ? 0.040 : 0.058],
      ];
      for (let i = 0; i < rays.length; i++) {
        const [x0, y0, x1, y1, w0, w1, baseA] = rays[i];
        const pulse = 0.86 + 0.14 * Math.sin(loopNorm * Math.PI * 2 + i * 2.1);
        renderer.fx.band(camera.x + x0, y0, camera.x + x1, y1, w0, w1, isNight ? 0xff9874 : 0xfff8dc, baseA * pulse);
      }

      // Per-tier shimmer & sunlit/moonlit caustics
      for (let i = 0; i < waterBands.length; i++) {
        const wb = waterBands[i];
        renderer.fx.style({ z: wb.z - 0.008, air: true })
          .shimmerStyle({ row: 1, cell: 16 + i * 5, edge: 0.15, parallax: wb.parallax, seed: 50 + i })
          .shimmer(camera.x, wb.y0, W, wb.y1 - wb.y0, wb.shimmerAmp, (loopNorm * 2) % 1);

        renderer.fx.style({
          blend: 'add', lit: false, gain: 1.05, z: wb.z - 0.005,
          on: [wb.z - 0.015, wb.z + 0.015],
        })
          .causticStyle({ cell: wb.cell, width: 1, grain: 0.26, edge: 0.14, fade: [0.95, 0.78], parallax: wb.parallax, seed: 90 + i * 13 })
          .caustic(camera.x, wb.y0, W, wb.y1 - wb.y0, isNight ? 0x6ec0cc : 0xeafffe, wb.alpha, (loopNorm * 2) % 1);
      }

      // Floating tropical flowers
      const loopPhase = loopNorm * Math.PI * 2;
      for (const fl of floatFlowers) {
        liveFromLayer(TMP_P, fl.lx, fl.ly, fl.parallax, camera);
        const bx = Math.round(TMP_P.x + Math.sin(loopPhase + fl.seed) * 2.5);
        const by = Math.round(TMP_P.y + Math.sin(loopPhase * 2 + fl.seed * 1.7) * 0.7);
        const ramp = fl.kind === 'red' ? FLOWER_RED : fl.kind === 'blue' ? FLOWER_BLUE : PINE_GOLD;
        renderer.batch.style({ z: fl.z, occ: 0, emis: isNight ? 8 : 0, shade: 'flat' });
        renderer.batch.rect(bx - 2, by + 1, 5, 1, PALM_LEAF[1]);
        renderer.batch.rect(bx - 1, by, 3, 1, ramp[2]);
        renderer.batch.rect(bx, by - 1, 1, 1, ramp[3]);
        renderer.batch.rect(bx, by, 1, 1, PINE_GOLD[3]);
        renderer.fx.style({ blend: 'add', lit: false, gain: 1.0, z: fl.z - 0.002 });
        renderer.fx.rect(bx - 3, by + 1, 7, 1, isNight ? 0x5ab0b8 : 0xdcfffc, isNight ? 0.25 : 0.45);
      }

      // 6 monumental stone statue spouts + varied driftwood-rope lanterns
      for (const sp of spouts) drawSpout(renderer, sp, timeSec, isNight, flowMult);
      for (const ln of lanterns) drawLantern(renderer, ln, timeSec, isNight);

      // Sunlit glints (day) or floating warm fireflies/embers (night)
      renderer.fx.style({ blend: 'add', lit: false, gain: 1.35, z: 0.20 });
      for (let g = 0; g < 10; g++) {
        const gx = camera.x + Math.round(hash2(g, 1, SEED) * (W - 24) + 12 + (isNight ? Math.sin(loopPhase + g) * 6 : 0));
        const gy = Math.round((isNight ? 96 : 132) + hash2(g, 2, SEED) * 84);
        const gp = Math.sin(loopPhase * 2 + hash2(g, 3, SEED) * Math.PI * 2);
        if (gp > 0.78) {
          renderer.fx.star(gx, gy, isNight ? 2.2 : 2.4, isNight ? 0xffc864 : 0xffffff, (gp - 0.78) * 4.2, 0.5);
        }
      }

      renderer.end();
    },
    dispose() {
      try {
        renderer.dispose?.();
      } catch {
        // ignore WebGL cleanup edge cases on fast unmount
      }
    },
  };
}
