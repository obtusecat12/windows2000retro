export type PoolMoodId = 'noon' | 'sunset' | 'night';

export type PoolCameraPresetId = 'overview' | 'grotto' | 'fountains' | 'hut' | 'bar' | 'swim';

export type PoolBakePassId = 'combined' | 'lightmap' | 'optics';

export interface ZoneTransform {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface CameraPresetSpec {
  id: PoolCameraPresetId;
  labelZh: string;
  shortLabelZh: string;
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
  descriptionZh: string;
}

export interface WaterfallImpactPoint {
  id: string;
  x: number;
  z: number;
  strength: number;
  radius: number;
  zone: 'grotto' | 'slide' | 'fountain-jet' | 'fountain-fan' | 'bar-cascade' | 'spa-spill';
}

export interface PoolMoodSpec {
  id: PoolMoodId;
  labelZh: string;
  sunDir: [number, number, number];
  sunHex: number;
  sunIntensity: number;
  skyTopHex: number;
  skyHorizonHex: number;
  fogHex: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  waterShallowHex: number;
  waterDeepHex: number;
  causticTintHex: number;
  causticStrength: number;
  fireIntensity: number;
  torchIntensity: number;
  underwaterLightIntensity: number;
  architecturalLightIntensity: number;
  bloomStrength: number;
}

/**
 * Transforms a local (lx, ly, lz) point inside a Y-rotated zone to world space.
 * Matches Three.js Object3D rotation.y convention: x' = x*cos + z*sin, z' = -x*sin + z*cos.
 */
export function zoneLocalToWorld(
  zone: ZoneTransform,
  lx: number,
  ly: number,
  lz: number
): [number, number, number] {
  const c = Math.cos(zone.yaw);
  const s = Math.sin(zone.yaw);
  return [
    zone.x + lx * c + lz * s,
    zone.y + ly,
    zone.z - lx * s + lz * c,
  ];
}

/**
 * Unified 3-Zone Sanctuary Layout combining all three reference compositions into ONE continuous lagoon pool:
 * - grotto:    NW Volcanic Rock Tiki Grotto, Glowing Fire-Mouth Twin Waterfall & Curved Water Slide (Image 1)
 * - fountains: SE Twin Carved Wooden Tiki Fountains, 14-Stream Water Fan & Curved Brick Spa Rim (Image 2)
 * - hut:       NE Two-Story Cascading Thatch Tiki Hut, X-Braced Bamboo Balcony, Swim-Up Bar & Fire-Pit Island (Image 3)
 */
export const POOL_ZONES: Record<'grotto' | 'fountains' | 'hut', ZoneTransform> = {
  grotto: { x: -5.0, y: 0, z: -4.5, yaw: 0.68 },
  fountains: { x: 4.3, y: 0, z: 5.1, yaw: -2.42 },
  hut: { x: 5.0, y: 0, z: -4.4, yaw: -0.66 },
};

function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

/**
 * Signed distance to the freeform tropical lagoon shoreline (y = 0 plane).
 * Negative values are inside the pool water; 0 is the waterline wall; positive is deck/land.
 */
export function lagoonSDF(x: number, z: number): number {
  const d1 = Math.hypot(x + 3.1, z + 2.1) - 4.35;
  const d2 = Math.hypot(x - 3.0, z + 1.5) - 4.55;
  const d3 = Math.hypot(x - 0.5, z - 2.6) - 4.45;
  const d4 = Math.hypot(x + 2.4, z - 1.5) - 3.25;
  let d = smin(d1, d2, 2.4);
  d = smin(d, d3, 2.5);
  d = smin(d, d4, 2.2);
  return d;
}

/**
 * Returns positive underwater basin depth (meters below y = 0) at world (x, z).
 * Shallow turquoise tanning/bar shelf near Zone 3 (~0.75m), deeper emerald plunge beneath Zone 1 (~1.65m).
 */
export function getPoolDepthAt(x: number, z: number): number {
  const sdf = lagoonSDF(x, z);
  if (sdf >= 0) return 0;
  const edgeRamp = Math.min(1, Math.max(0, -sdf / 1.35));
  const smoothRamp = edgeRamp * edgeRamp * (3 - 2 * edgeRamp);

  const grottoDist = Math.hypot(x + 3.8, z + 2.6);
  const grottoDepth = Math.exp(-(grottoDist * grottoDist) / 14.0) * 0.62;

  const barDist = Math.hypot(x - 3.5, z + 2.4);
  const barShelf = Math.exp(-(barDist * barDist) / 11.5) * 0.32;

  return Math.max(0.28, (1.08 + grottoDepth - barShelf) * smoothRamp);
}

export const FIRE_PIT_ISLAND_WORLD = zoneLocalToWorld(POOL_ZONES.hut, -1.15, 0, 2.35);

export const BRICK_SPA_WORLD = zoneLocalToWorld(POOL_ZONES.fountains, -3.48, 0, 1.25);

/**
 * 16 synchronized world-space impact points across all waterfalls, slide exit, stepped left Tiki spout,
 * spa spillover, bar cascade, and the full 14-stream parabolic water fan landing arc!
 * Drives both high-energy choppy GLSL surface wave ripples AND crossed-plane PS1 splash crowns!
 */
export const WATERFALL_IMPACTS: WaterfallImpactPoint[] = (() => {
  const gLeft = zoneLocalToWorld(POOL_ZONES.grotto, -0.44, 0, 0.84);
  const gRight = zoneLocalToWorld(POOL_ZONES.grotto, 0.44, 0, 0.84);
  const gSlide = zoneLocalToWorld(POOL_ZONES.grotto, -1.82, 0, 0.92);
  const gCurtain = zoneLocalToWorld(POOL_ZONES.grotto, -1.72, 0, 0.52);

  // Multi-layered left wooden Tiki spout impact plume (primary forward jet + lower stepped under-cascade)
  const fJetCore = zoneLocalToWorld(POOL_ZONES.fountains, -1.06, 0, 1.36);
  const fJetSpread = zoneLocalToWorld(POOL_ZONES.fountains, -1.14, 0, 0.96);
  const spaSpill = zoneLocalToWorld(POOL_ZONES.fountains, -1.84, 0, 1.56);

  // 8 evenly distributed impact points tracking the exact landing parabola of the 14-stream fan!
  const fanImpacts: WaterfallImpactPoint[] = [];
  const fanSamples = 8;
  for (let i = 0; i < fanSamples; i++) {
    const frac = i / (fanSamples - 1);
    const fanAng = -0.72 + frac * (0.96 - -0.72);
    const reach = 2.15 + Math.sin(frac * Math.PI) * 1.25;
    const lx = 1.02 + Math.sin(fanAng) * reach;
    const lz = -0.46 + Math.cos(fanAng) * reach;
    const wp = zoneLocalToWorld(POOL_ZONES.fountains, lx, 0, lz);
    fanImpacts.push({
      id: `wood-tiki-fan-${i}`,
      x: wp[0],
      z: wp[2],
      strength: 0.92 + Math.sin(frac * Math.PI) * 0.28,
      radius: 1.1,
      zone: 'fountain-fan',
    });
  }

  const bCasc = zoneLocalToWorld(POOL_ZONES.hut, -0.35, 0, 0.45);

  return [
    { id: 'grotto-mouth-l', x: gLeft[0], z: gLeft[2], strength: 1.18, radius: 1.65, zone: 'grotto' },
    { id: 'grotto-mouth-r', x: gRight[0], z: gRight[2], strength: 1.18, radius: 1.65, zone: 'grotto' },
    { id: 'grotto-slide', x: gSlide[0], z: gSlide[2], strength: 1.1, radius: 1.5, zone: 'slide' },
    { id: 'grotto-curtain', x: gCurtain[0], z: gCurtain[2], strength: 0.65, radius: 1.1, zone: 'grotto' },
    { id: 'wood-tiki-jet-a', x: fJetCore[0], z: fJetCore[2], strength: 1.32, radius: 1.8, zone: 'fountain-jet' },
    { id: 'wood-tiki-jet-b', x: fJetSpread[0], z: fJetSpread[2], strength: 0.96, radius: 1.35, zone: 'fountain-jet' },
    { id: 'spa-spillover', x: spaSpill[0], z: spaSpill[2], strength: 0.78, radius: 1.15, zone: 'spa-spill' },
    ...fanImpacts,
    { id: 'bar-mini-cascade', x: bCasc[0], z: bCasc[2], strength: 0.72, radius: 1.05, zone: 'bar-cascade' },
  ];
})();

export const POOL_CAMERA_PRESETS: Record<PoolCameraPresetId, CameraPresetSpec> = {
  overview: {
    id: 'overview',
    labelZh: '全景鸟瞰',
    shortLabelZh: '全景',
    position: [-10.2, 7.2, 9.8],
    target: [0.4, 0.95, -0.5],
    fov: 40,
    descriptionZh: '提基泳池全景：火山瀑布、双木雕喷泉与双层茅草水上吧台',
  },
  grotto: {
    id: 'grotto',
    labelZh: '火山提基瀑布 [图1]',
    shortLabelZh: '火山瀑布',
    position: zoneLocalToWorld(POOL_ZONES.grotto, -0.45, 1.56, 4.72),
    target: zoneLocalToWorld(POOL_ZONES.grotto, -0.34, 1.38, -0.05),
    fov: 42,
    descriptionZh: '玄武岩巨型提基石像、口中火山火光双瀑布与弧形岩洞滑水道',
  },
  fountains: {
    id: 'fountains',
    labelZh: '双木雕喷泉 [图2]',
    shortLabelZh: '双木喷泉',
    position: zoneLocalToWorld(POOL_ZONES.fountains, -0.82, 1.56, 5.55),
    target: zoneLocalToWorld(POOL_ZONES.fountains, -0.08, 1.42, -0.35),
    fov: 48,
    descriptionZh: '双尊木雕图腾多层喷泉、弧形砖砌温泉池与14束PS1水花扇形水柱',
  },
  hut: {
    id: 'hut',
    labelZh: '茅草水上吧台 [图3]',
    shortLabelZh: '茅草吧台',
    position: zoneLocalToWorld(POOL_ZONES.hut, -0.85, 2.72, 8.95),
    target: zoneLocalToWorld(POOL_ZONES.hut, -0.25, 2.28, -0.72),
    fov: 48,
    descriptionZh: '一体式双层垂瀑茅草屋、竹艺交叉栏杆楼梯、水上沉降吧台与池中火盆岛',
  },
  bar: {
    id: 'bar',
    labelZh: '吧台陈设特写',
    shortLabelZh: '吧台特写',
    position: zoneLocalToWorld(POOL_ZONES.hut, 1.18, 1.38, 3.06),
    target: zoneLocalToWorld(POOL_ZONES.hut, 1.18, 1.12, 0.25),
    fov: 46,
    descriptionZh: '水上提基吧台近景：冲浪板、花环、TIKI木牌、陶瓷提基杯、蝎子碗、倒挂酒架与吧台独立烘焙光影',
  },
  swim: {
    id: 'swim',
    labelZh: '水面漫游视角',
    shortLabelZh: '水面视角',
    position: [-1.4, 0.85, 3.25],
    target: [0.8, 1.28, -2.6],
    fov: 48,
    descriptionZh: '贴近波光粼粼的PS2光斑水面，仰望瀑布与茅草屋檐',
  },
};

export const POOL_MOODS: Record<PoolMoodId, PoolMoodSpec> = {
  noon: {
    id: 'noon',
    labelZh: '正午热带',
    sunDir: [0.48, 0.78, 0.4],
    sunHex: 0xfff8e6,
    sunIntensity: 2.1,
    skyTopHex: 0x2d94e8,
    skyHorizonHex: 0xbef2ff,
    fogHex: 0x8cdaf0,
    hemiSkyHex: 0xd0f2ff,
    hemiGroundHex: 0x3b8c7c,
    hemiIntensity: 1.28,
    waterShallowHex: 0x2ee8f4,
    waterDeepHex: 0x0b7268,
    causticTintHex: 0xc4ffff,
    causticStrength: 1.0,
    fireIntensity: 1.12,
    torchIntensity: 0.45,
    underwaterLightIntensity: 0.35,
    architecturalLightIntensity: 0.25,
    bloomStrength: 0.14,
  },
  sunset: {
    id: 'sunset',
    labelZh: '金红落日',
    sunDir: [-0.68, 0.36, 0.38],
    sunHex: 0xffa65a,
    sunIntensity: 2.05,
    skyTopHex: 0x4b3b82,
    skyHorizonHex: 0xffa86a,
    fogHex: 0xd98468,
    hemiSkyHex: 0xffc49a,
    hemiGroundHex: 0x485e64,
    hemiIntensity: 1.05,
    waterShallowHex: 0x25c4c8,
    waterDeepHex: 0x104c5c,
    causticTintHex: 0xffdc9a,
    causticStrength: 0.88,
    fireIntensity: 2.0,
    torchIntensity: 1.65,
    underwaterLightIntensity: 1.05,
    architecturalLightIntensity: 1.15,
    bloomStrength: 0.22,
  },
  night: {
    id: 'night',
    labelZh: '夜火蓝月',
    sunDir: [0.32, 0.72, -0.45],
    sunHex: 0x84c2ff,
    sunIntensity: 0.82,
    skyTopHex: 0x0c1b3b,
    skyHorizonHex: 0x1e4c76,
    fogHex: 0x153252,
    hemiSkyHex: 0x4c82c8,
    hemiGroundHex: 0x226874,
    hemiIntensity: 0.86,
    waterShallowHex: 0x22d6e8,
    waterDeepHex: 0x0b425c,
    causticTintHex: 0x8af8ff,
    causticStrength: 1.0,
    fireIntensity: 3.1,
    torchIntensity: 2.85,
    underwaterLightIntensity: 2.25,
    architecturalLightIntensity: 2.65,
    bloomStrength: 0.28,
  },
};
