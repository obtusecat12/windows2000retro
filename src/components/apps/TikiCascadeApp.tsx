import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import layer5Pool4FrontUrl from '../../assets/images/tiki_cascade/tc_layer5_pool4_front.png';
import layerLayoutJson from '../../assets/images/tiki_cascade/layerLayout.json';
import mask5Url from '../../assets/images/tiki_cascade/tc_mask5.png';
import iconPineappleUrl from '../../assets/images/tiki_cascade/icon_pineapple.png';
import iconCoconutUrl from '../../assets/images/tiki_cascade/icon_coconut.png';
import pcSceneMetaJson from '../../assets/images/tiki_cascade/pcSceneMeta.json';
import pcDay0Url from '../../assets/images/tiki_cascade/pc_day_0.png';
import pcDay1Url from '../../assets/images/tiki_cascade/pc_day_1.png';
import pcDay2Url from '../../assets/images/tiki_cascade/pc_day_2.png';
import pcDay3Url from '../../assets/images/tiki_cascade/pc_day_3.png';
import pcDay4Url from '../../assets/images/tiki_cascade/pc_day_4.png';
import pcDay5Url from '../../assets/images/tiki_cascade/pc_day_5.png';
import pcNight0Url from '../../assets/images/tiki_cascade/pc_night_0.png';
import pcNight1Url from '../../assets/images/tiki_cascade/pc_night_1.png';
import pcNight2Url from '../../assets/images/tiki_cascade/pc_night_2.png';
import pcNight3Url from '../../assets/images/tiki_cascade/pc_night_3.png';
import pcNight4Url from '../../assets/images/tiki_cascade/pc_night_4.png';
import pcNight5Url from '../../assets/images/tiki_cascade/pc_night_5.png';

type TikiCascadeTimeMode = 'day' | 'night';

interface PcLayerMeta {
  name: string;
  width: number;
  height: number;
  parallax: number;
  z: number;
}

interface PcSpoutMeta {
  id: string;
  layer: string;
  parallax: number;
  z: number;
  lx: number;
  ly: number;
  lipW: number;
  splashLx: number;
  splashLy: number;
  scale: number;
  arcX: number;
  seed: number;
  boost: number;
}

interface PcLanternMeta {
  layer: string;
  parallax: number;
  z: number;
  lx: number;
  ly: number;
  waterY: number;
  scale: number;
  seed: number;
}

interface PcWaterBandMeta {
  layer: string;
  parallax: number;
  z: number;
  y0: number;
  y1: number;
  cell: [number, number];
  alpha: number;
  shimmerAmp: number;
}

interface PcFloatFlowerMeta {
  layer: string;
  parallax: number;
  z: number;
  lx: number;
  ly: number;
  kind: 'red' | 'blue' | 'gold';
  seed: number;
}

interface PcSceneMeta {
  viewWidth: number;
  viewHeight: number;
  worldWidth: number;
  camCenterX: number;
  layers: PcLayerMeta[];
  spouts: PcSpoutMeta[];
  lanterns: PcLanternMeta[];
  waterBands: PcWaterBandMeta[];
  floatFlowers: PcFloatFlowerMeta[];
}

const PC_META = pcSceneMetaJson as unknown as PcSceneMeta;
const TIKI_PC_WIDTH = PC_META.viewWidth || 384;
const TIKI_PC_HEIGHT = PC_META.viewHeight || 224;
const PC_WORLD_W = PC_META.worldWidth || 544;
const PC_CAM_CENTER_X = PC_META.camCenterX || 80;
const PC_DAY_LAYER_URLS = [pcDay0Url, pcDay1Url, pcDay2Url, pcDay3Url, pcDay4Url, pcDay5Url];
const PC_NIGHT_LAYER_URLS = [pcNight0Url, pcNight1Url, pcNight2Url, pcNight3Url, pcNight4Url, pcNight5Url];

const pcHash2 = (a: number, b: number, seed: number) => {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(seed | 0, 2246822519)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

interface SpillwayDef {
  x0: number;
  x1: number;
  cx: number;
}

interface LayoutData {
  virtualHeight: number;
  spillways: SpillwayDef[];
}

const LAYOUT = layerLayoutJson as LayoutData;

const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

const getRealTimeMode = (): TikiCascadeTimeMode => {
  const hour = new Date().getHours();
  return hour >= 6 && hour < 18 ? 'day' : 'night';
};

// ---------------------------------------------------------------------------
// Seamless (periodic) value-noise / fBM tiles for the organic pixel waterfall.
// Structure follows classic pixel-art waterfall anatomy (SLYNYRD Pixelblog 10):
// bright "mouth" at the lip -> irregular sagging, darkening "flow" streaks that
// break apart near the bottom -> boiling "splash" + mist at the impact.
// ---------------------------------------------------------------------------
const mulberry32 = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let r = Math.imul(a ^ (a >>> 15), 1 | a);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
};

interface NoiseTile {
  w: number;
  h: number;
  data: Float32Array;
}

const makeFbmTile = (
  w: number,
  h: number,
  octaves: Array<[number, number, number]>, // [cellsX, cellsY, weight]
  seed: number
): NoiseTile => {
  const data = new Float32Array(w * h);
  const rnd = mulberry32(seed);
  let total = 0;
  for (const [cx, cy, wgt] of octaves) {
    total += wgt;
    const lattice = new Float32Array(cx * cy);
    for (let i = 0; i < lattice.length; i++) lattice[i] = rnd();
    for (let y = 0; y < h; y++) {
      const gy = (y / h) * cy;
      const iy0 = Math.floor(gy);
      const fy = gy - iy0;
      const sy = fy * fy * (3 - 2 * fy);
      const r0 = (iy0 % cy) * cx;
      const r1 = ((iy0 + 1) % cy) * cx;
      for (let x = 0; x < w; x++) {
        const gx = (x / w) * cx;
        const ix0 = Math.floor(gx);
        const fx = gx - ix0;
        const sx = fx * fx * (3 - 2 * fx);
        const c0 = ix0 % cx;
        const c1 = (ix0 + 1) % cx;
        const a = lattice[r0 + c0] + (lattice[r0 + c1] - lattice[r0 + c0]) * sx;
        const b = lattice[r1 + c0] + (lattice[r1 + c1] - lattice[r1 + c0]) * sx;
        data[y * w + x] += (a + (b - a) * sy) * wgt;
      }
    }
  }
  // Normalize & stretch contrast to 0..1
  let mn = Infinity;
  let mx = -Infinity;
  for (let i = 0; i < data.length; i++) {
    data[i] /= total;
    if (data[i] < mn) mn = data[i];
    if (data[i] > mx) mx = data[i];
  }
  const span = Math.max(1e-6, mx - mn);
  for (let i = 0; i < data.length; i++) data[i] = (data[i] - mn) / span;
  return { w, h, data };
};

const sampleTile = (tile: NoiseTile, x: number, y: number): number => {
  const ix = ((Math.floor(x) % tile.w) + tile.w) % tile.w;
  const iy = ((Math.floor(y) % tile.h) + tile.h) % tile.h;
  return tile.data[iy * tile.w + ix];
};

// Body streaks: tall vertical cells -> irregular falling water streaks of varying width
const WF_BODY = makeFbmTile(96, 192, [[12, 4, 1.0], [24, 8, 0.55], [48, 16, 0.3]], 7101);
// Lacy foam clusters: rounder cells -> broken white-water lace
const WF_FOAM = makeFbmTile(96, 192, [[8, 12, 1.0], [16, 24, 0.6], [32, 48, 0.35], [64, 96, 0.2]], 7202);
// Rising boiling mist / spray
const WF_MIST = makeFbmTile(96, 64, [[6, 4, 1.0], [12, 8, 0.6], [24, 16, 0.35]], 7303);

// Daytime mint-turquoise pixel waterfall palette
const WF_DEEP: [number, number, number, number] = [30, 164, 176, 196];
const WF_MID: [number, number, number, number] = [70, 208, 204, 222];
const WF_LIGHT: [number, number, number, number] = [148, 238, 228, 234];
const WF_FOAM_C: [number, number, number, number] = [212, 252, 244, 244];
const WF_WHITE: [number, number, number, number] = [255, 255, 255, 252];

// Twilight / night-afterglow moonlit-teal pixel waterfall palette
const WF_N_DEEP: [number, number, number, number] = [16, 68, 90, 204];
const WF_N_MID: [number, number, number, number] = [34, 114, 134, 222];
const WF_N_LIGHT: [number, number, number, number] = [78, 172, 186, 232];
const WF_N_FOAM: [number, number, number, number] = [150, 226, 230, 240];
const WF_N_WHITE: [number, number, number, number] = [224, 248, 248, 248];

interface PixelDrop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  kind: 'fall' | 'spray' | 'glint';
  size: number;
  bright: boolean;
}

interface TaskbarDrip {
  x: number;
  y: number;
  vy: number;
  maxY: number;
  alpha: number;
}

interface PixelRipple {
  x: number;
  y: number;
  r: number;
  maxR: number;
}

interface TaskbarZone {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  kind: 'text-btn' | 'icon-btn';
}

export type CascadeFruitKind = 'pineapple' | 'coconut';

export interface LandedCascadeFruit {
  kind: CascadeFruitKind;
  x: number;
  y: number;
}

interface FloatingFruitSim {
  kind: CascadeFruitKind;
  stage: 'pool' | 'waterfall' | 'desktop' | 'done';
  // Coordinates in Layer 5 (880x224) space while floating in the frontmost pool
  poolX: number;
  driftSpeed: number;
  phase: number;
  // Coordinates in Pass 2 desktop overlay pixel space (1 unit = OVERFLOW_PIXEL_SCALE CSS px)
  ovX: number;
  ovY: number;
  vx: number;
  vy: number;
  rot: number;
  vRot: number;
  rollDir: -1 | 1;
}

interface TikiCascadeAppProps {
  windowZIndex?: number;
  landedFruits?: Partial<Record<CascadeFruitKind, LandedCascadeFruit>>;
  onFruitLanded?: (fruit: LandedCascadeFruit) => void;
  onClose?: () => void;
}

type FlowStrength = 'gentle' | 'rich' | 'surge';
type ParallaxDepth = 'standard' | 'deep';

const FLOW_MULT: Record<FlowStrength, number> = {
  gentle: 0.72,
  rich: 1.0,
  surge: 1.38,
};

const PARALLAX_MULT: Record<ParallaxDepth, number> = {
  standard: 1.0,
  deep: 1.55,
};

const OVERFLOW_PIXEL_SCALE = 2;

export const TikiCascadeApp: React.FC<TikiCascadeAppProps> = ({
  windowZIndex = 120,
  landedFruits,
  onFruitLanded,
  onClose,
}) => {
  const viewportWrapRef = useRef<HTMLDivElement | null>(null);
  const sceneCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);

  const [activeMenu, setActiveMenu] = useState<'scene' | 'water' | 'parallax' | 'help' | null>(null);
  const [showHelpDialog, setShowHelpDialog] = useState(false);

  const [autoDrift, setAutoDrift] = useState(true);
  const [mouseParallax, setMouseParallax] = useState(true);
  const [desktopOverflow, setDesktopOverflow] = useState(true);
  const [flowStrength, setFlowStrength] = useState<FlowStrength>('rich');
  const [parallaxDepth, setParallaxDepth] = useState<ParallaxDepth>('standard');
  const [timeMode, setTimeMode] = useState<TikiCascadeTimeMode>(() => getRealTimeMode());

  const timeModeRef = useRef<TikiCascadeTimeMode>(timeMode);
  const lastAutoModeRef = useRef<TikiCascadeTimeMode>(timeMode);
  const onFruitLandedRef = useRef(onFruitLanded);
  onFruitLandedRef.current = onFruitLanded;

  const bakedLayersRef = useRef<{
    day: Array<HTMLImageElement | null>;
    night: Array<HTMLImageElement | null>;
  }>({
    day: new Array(PC_DAY_LAYER_URLS.length).fill(null),
    night: new Array(PC_NIGHT_LAYER_URLS.length).fill(null),
  });

  const spoutsRef = useRef<PcSpoutMeta[]>(PC_META.spouts.map((s) => ({ ...s, boost: 0 })));
  const camXRef = useRef<number>(PC_CAM_CENTER_X);

  const frontRimRef = useRef<{
    w: number;
    h: number;
    day: HTMLCanvasElement;
    night: HTMLCanvasElement;
  } | null>(null);

  const fruitSpritesRef = useRef<
    Partial<Record<CascadeFruitKind, { day: HTMLCanvasElement; night: HTMLCanvasElement }>>
  >({});

  const settingsRef = useRef({
    autoDrift: true,
    mouseParallax: true,
    desktopOverflow: true,
    flowMult: 1.0,
    parallaxMult: 1.0,
  });

  useEffect(() => {
    settingsRef.current = {
      autoDrift,
      mouseParallax,
      desktopOverflow,
      flowMult: FLOW_MULT[flowStrength],
      parallaxMult: PARALLAX_MULT[parallaxDepth],
    };
  }, [autoDrift, mouseParallax, desktopOverflow, flowStrength, parallaxDepth]);

  useEffect(() => {
    timeModeRef.current = timeMode;
  }, [timeMode]);

  // Preload pre-baked high-quality PixelCore Day & Night PNG layers (< 15ms total, zero WebGL2 stalls!)
  useEffect(() => {
    let cancelled = false;
    const loadSet = (urls: string[], target: Array<HTMLImageElement | null>) => {
      urls.forEach((url, idx) => {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => {
          if (!cancelled) target[idx] = img;
        };
        img.src = url;
      });
    };
    loadSet(PC_DAY_LAYER_URLS, bakedLayersRef.current.day);
    loadSet(PC_NIGHT_LAYER_URLS, bakedLayersRef.current.night);
    return () => {
      cancelled = true;
    };
  }, []);

  // Auto-switch Day / Night Afterglow on local clock boundary (06:00 / 18:00),
  // plus one-key manual toggle via pressing 'N'.
  useEffect(() => {
    const syncClock = () => {
      const autoNow = getRealTimeMode();
      if (autoNow !== lastAutoModeRef.current) {
        lastAutoModeRef.current = autoNow;
        setTimeMode(autoNow);
      }
    };
    const timer = window.setInterval(syncClock, 60_000);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'n' || e.key === 'N') {
        setTimeMode((m) => (m === 'day' ? 'night' : 'day'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const simRef = useRef({
    scrollX: 0,
    scrollVel: 0,
    mouseNormX: 0,
    mouseNormY: 0,
    smoothMouseX: 0,
    smoothMouseY: 0,
    isDraggingPan: false,
    dragLastClientX: 0,
    prevWinLeft: 0,
    prevWinTop: 0,
    hasPrevRect: false,
    winVx: 0,
    winVy: 0,
    drops: [] as PixelDrop[],
    ripples: [] as PixelRipple[],
    drips: [] as TaskbarDrip[],
    wetCols: new Float32Array(0),
    puddleCols: new Float32Array(0),
    activeSpillways: [] as Array<{ x0: number; x1: number; cx: number; y: number }>,
    fruits: [
      {
        kind: 'pineapple',
        stage: landedFruits?.pineapple ? 'done' : 'pool',
        poolX: 496,
        driftSpeed: 18.0,
        phase: 0.4,
        ovX: 0,
        ovY: 0,
        vx: 0,
        vy: 0,
        rot: 0,
        vRot: 0,
        rollDir: -1,
      },
      {
        kind: 'coconut',
        stage: landedFruits?.coconut ? 'done' : 'pool',
        poolX: 434,
        driftSpeed: 16.0,
        phase: 2.3,
        ovX: 0,
        ovY: 0,
        vx: 0,
        vy: 0,
        rot: 0,
        vRot: 0,
        rollDir: 1,
      },
    ] as FloatingFruitSim[],
  });

  useEffect(() => {
    if (typeof document === 'undefined') return;
    setPortalTarget(document.body);
  }, []);

  // Preload PixelCore-lit realistic Pineapple & Coconut sprites (Day + Night Afterglow variants)
  useEffect(() => {
    let cancelled = false;
    const loadFruit = (kind: CascadeFruitKind, url: string) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        if (cancelled) return;
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (!w || !h) return;
        const dayCanvas = document.createElement('canvas');
        dayCanvas.width = w;
        dayCanvas.height = h;
        const dctx = dayCanvas.getContext('2d');
        if (!dctx) return;
        dctx.drawImage(img, 0, 0);

        const nightCanvas = document.createElement('canvas');
        nightCanvas.width = w;
        nightCanvas.height = h;
        const nctx = nightCanvas.getContext('2d');
        if (!nctx) return;
        const src = dctx.getImageData(0, 0, w, h);
        const dst = nctx.createImageData(w, h);
        for (let i = 0; i < src.data.length; i += 4) {
          const a = src.data[i + 3];
          if (a < 16) continue;
          const r = src.data[i];
          const g = src.data[i + 1];
          const b = src.data[i + 2];
          dst.data[i] = Math.min(255, Math.round(r * 0.72 + 18));
          dst.data[i + 1] = Math.min(255, Math.round(g * 0.66 + 12));
          dst.data[i + 2] = Math.min(255, Math.round(b * 0.78 + 26));
          dst.data[i + 3] = a;
        }
        nctx.putImageData(dst, 0, 0);
        fruitSpritesRef.current[kind] = { day: dayCanvas, night: nightCanvas };
      };
      img.src = url;
    };
    loadFruit('pineapple', iconPineappleUrl);
    loadFruit('coconut', iconCoconutUrl);
    return () => {
      cancelled = true;
    };
  }, []);

  // Load original bottom-most mossy rock rim (tc_layer5_pool4_front.png) and mask out
  // its open water using tc_mask5.png so PixelCore's Tier-4 water & caustics shine through.
  useEffect(() => {
    let cancelled = false;
    const rimImg = new Image();
    const maskImg = new Image();
    let loadedCount = 0;

    const buildMaskedRim = () => {
      loadedCount += 1;
      if (loadedCount < 2 || cancelled) return;
      const w = rimImg.naturalWidth || rimImg.width;
      const h = rimImg.naturalHeight || rimImg.height;
      if (!w || !h) return;

      const dayCanvas = document.createElement('canvas');
      dayCanvas.width = w;
      dayCanvas.height = h;
      const dctx = dayCanvas.getContext('2d');
      if (!dctx) return;
      dctx.drawImage(rimImg, 0, 0);
      const dayImgData = dctx.getImageData(0, 0, w, h);
      const dpx = dayImgData.data;

      const maskCanvas = document.createElement('canvas');
      maskCanvas.width = w;
      maskCanvas.height = h;
      const mctx = maskCanvas.getContext('2d');
      let mpx: Uint8ClampedArray | null = null;
      if (mctx && maskImg.naturalWidth > 0) {
        mctx.drawImage(maskImg, 0, 0, w, h);
        mpx = mctx.getImageData(0, 0, w, h).data;
      }

      const nightCanvas = document.createElement('canvas');
      nightCanvas.width = w;
      nightCanvas.height = h;
      const nctx = nightCanvas.getContext('2d');
      if (!nctx) return;
      const nightImgData = nctx.createImageData(w, h);
      const npx = nightImgData.data;

      for (let i = 0; i < dpx.length; i += 4) {
        const y = Math.floor((i >> 2) / w);
        const isOpenWater = mpx ? mpx[i] > 127 : false;
        if (y < 204 || isOpenWater || dpx[i + 3] < 20) {
          dpx[i + 3] = 0;
          npx[i + 3] = 0;
          continue;
        }
        const r = dpx[i];
        const g = dpx[i + 1];
        const b = dpx[i + 2];
        const a = dpx[i + 3];
        // Twilight / night-afterglow color grade for the mossy volcanic rock rim
        const lum = (r * 0.3 + g * 0.59 + b * 0.11) / 255;
        const warmTouch = Math.max(0, lum - 0.45) * 18;
        npx[i] = Math.min(255, Math.round(r * 0.40 + 10 + warmTouch));
        npx[i + 1] = Math.min(255, Math.round(g * 0.42 + 12 + warmTouch * 0.55));
        npx[i + 2] = Math.min(255, Math.round(b * 0.58 + 24));
        npx[i + 3] = a;
      }

      dctx.putImageData(dayImgData, 0, 0);
      nctx.putImageData(nightImgData, 0, 0);
      frontRimRef.current = { w, h, day: dayCanvas, night: nightCanvas };
    };

    rimImg.decoding = 'async';
    maskImg.decoding = 'async';
    rimImg.onload = buildMaskedRim;
    maskImg.onload = buildMaskedRim;
    maskImg.onerror = buildMaskedRim;
    rimImg.src = layer5Pool4FrontUrl;
    maskImg.src = mask5Url;

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!activeMenu) return;
    const onDown = () => setActiveMenu(null);
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [activeMenu]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    const sim = simRef.current;
    sim.isDraggingPan = true;
    sim.dragLastClientX = e.clientX;
    sim.scrollVel = 0;
    e.currentTarget.setPointerCapture(e.pointerId);

    const canvas = sceneCanvasRef.current;
    if (canvas) {
      const rect = canvas.getBoundingClientRect();
      const vx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * TIKI_PC_WIDTH;
      const vy = ((e.clientY - rect.top) / Math.max(1, rect.height)) * TIKI_PC_HEIGHT;
      const camX = camXRef.current;
      for (const sp of spoutsRef.current) {
        const sx = sp.lx - camX * sp.parallax;
        const sy = sp.ly;
        if (Math.hypot(vx - sx, vy - sy) < 30 * sp.scale) {
          sp.boost = 1.0;
        }
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = sceneCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sim = simRef.current;

    if (settingsRef.current.mouseParallax) {
      sim.mouseNormX = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1));
      sim.mouseNormY = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1));
    }

    if (sim.isDraggingPan) {
      const dx = e.clientX - sim.dragLastClientX;
      sim.dragLastClientX = e.clientX;
      const scaleX = TIKI_PC_WIDTH / Math.max(1, rect.width);
      const deltaVirtual = -dx * scaleX * 1.15;
      sim.scrollX = Math.max(-155, Math.min(155, sim.scrollX + deltaVirtual));
      sim.scrollVel = deltaVirtual * 14;
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    simRef.current.isDraggingPan = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handlePointerLeave = () => {
    if (!simRef.current.isDraggingPan) {
      simRef.current.mouseNormX = 0;
      simRef.current.mouseNormY = 0;
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    const sim = simRef.current;
    sim.scrollX = Math.max(-155, Math.min(155, sim.scrollX + delta * 0.22));
    sim.scrollVel = delta * 0.3;
  };

  useEffect(() => {
    if (!portalTarget) return;
    const sceneCanvas = sceneCanvasRef.current;
    if (!sceneCanvas) return;

    let rafId = 0;
    let lastTs = performance.now();
    const VW = TIKI_PC_WIDTH;
    const VH = TIKI_PC_HEIGHT;
    const LOOP_T = 6.0;

    if (sceneCanvas.width !== VW || sceneCanvas.height !== VH) {
      sceneCanvas.width = VW;
      sceneCanvas.height = VH;
    }

    // Reusable pixel buffer for the organic desktop waterfall
    const fallCanvas = document.createElement('canvas');
    let fallData: ImageData | null = null;
    const cachedTaskbarRef: { lastCheck: number; floorY: number; zones: TaskbarZone[] } = {
      lastCheck: -1000,
      floorY: 386,
      zones: [],
    };

    // Helper: draw a classic 16-bit 3-tone billowing pixel splash cloud puff (fast span-based)
    const drawPixelFoamPuff = (
      octx: CanvasRenderingContext2D,
      cx: number,
      cy: number,
      rx: number,
      ry: number,
      alphaScale: number,
      isNight: boolean
    ) => {
      const ix = Math.round(cx);
      const iy = Math.round(cy);
      const rxi = Math.max(1, Math.round(rx));
      const ryi = Math.max(1, Math.round(ry));
      // Cool aqua underside
      octx.fillStyle = isNight
        ? `rgba(42, 118, 138, ${(0.84 * alphaScale).toFixed(2)})`
        : `rgba(78, 210, 204, ${(0.84 * alphaScale).toFixed(2)})`;
      octx.fillRect(ix - rxi, iy - Math.round(ryi * 0.2), rxi * 2 + 1, Math.max(1, Math.round(ryi * 0.65)));
      // Pale cyan mid body
      octx.fillStyle = isNight
        ? `rgba(132, 214, 224, ${(0.88 * alphaScale).toFixed(2)})`
        : `rgba(204, 252, 244, ${(0.90 * alphaScale).toFixed(2)})`;
      octx.fillRect(ix - rxi + 1, iy - Math.round(ryi * 0.72), Math.max(1, rxi * 2 - 1), Math.max(1, Math.round(ryi * 0.85)));
      // Bright sunlit white / moonlit ice dome top
      octx.fillStyle = isNight
        ? `rgba(218, 244, 248, ${(0.92 * alphaScale).toFixed(2)})`
        : `rgba(255, 255, 255, ${(0.95 * alphaScale).toFixed(2)})`;
      const topW = Math.max(1, Math.round(rxi * 1.4));
      octx.fillRect(ix - (topW >> 1), iy - ryi, topW, Math.max(1, Math.round(ryi * 0.55)));
    };

    const drawPixelSpout = (
      ctx: CanvasRenderingContext2D,
      sp: PcSpoutMeta,
      camX: number,
      dy: number,
      t: number,
      isNight: boolean,
      flowMult: number
    ) => {
      const mx = Math.round(sp.lx - camX * sp.parallax);
      const my = Math.round(sp.ly + dy);
      const sx = Math.round(sp.splashLx - camX * sp.parallax);
      const sy = Math.round(sp.splashLy + dy + sp.boost * 2);
      if (mx < -44 || mx > VW + 44) return;

      const flow = flowMult * (1 + sp.boost * 0.65);
      const jetH = Math.max(12, sy - my);
      const loopPhase = (t / LOOP_T) * Math.PI * 2;
      const throatW = Math.max(3, Math.round(sp.lipW * 0.78 * Math.sqrt(Math.max(0.6, flow))));
      const halfThroat = throatW >> 1;

      const cEdge = isNight ? '#104a60' : '#129ab4';
      const cMid = isNight ? '#207a8e' : '#38d8da';
      const cLit = isNight ? '#4eb8c0' : '#94faf4';
      const cFoam = isNight ? '#8ee2e4' : '#dcfffc';
      const cHi = isNight ? '#d2f8f8' : '#ffffff';

      // Throat mouth foam
      const shimmerX = Math.round(Math.sin(loopPhase * 12 + sp.seed) * 0.5);
      ctx.fillStyle = cEdge;
      ctx.fillRect(mx - halfThroat, my - 2, throatW, 2);
      ctx.fillStyle = cLit;
      ctx.fillRect(mx - halfThroat, my - 1, throatW, 2);
      ctx.fillStyle = cHi;
      ctx.fillRect(mx - Math.max(1, halfThroat - 1) + shimmerX, my - 1, Math.max(2, throatW - 2), 1);

      // Side drips
      for (const side of [-1, 1]) {
        const dp = ((t / LOOP_T) * 3 + pcHash2(sp.seed, side + 5, 19)) % 1;
        ctx.fillStyle = dp < 0.45 ? cFoam : cMid;
        ctx.fillRect(
          mx + side * (halfThroat + 1),
          my + 1 + Math.round(dp * dp * Math.min(9, jetH * 0.32)),
          1,
          dp < 0.65 ? 2 : 1
        );
      }

      // Parabolic water column with animated white/cyan streaks
      const steps = Math.max(14, Math.round(jetH));
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const lift = Math.sin(u * Math.PI) * 2.4 * sp.scale * flow;
        const py = Math.round(my - lift + (u * 0.55 + u * u * 0.45) * jetH);
        const wobble = Math.sin(u * 9 - loopPhase * 6 + sp.seed) * (0.35 + u * 0.55);
        const px = Math.round(mx + sp.arcX * u + wobble);

        const wFrac =
          u < 0.25
            ? 0.95 + (0.7 - 0.95) * (u / 0.25)
            : 0.7 + (1.05 * Math.sqrt(flow) - 0.7) * ((u - 0.25) / 0.75);
        const sw = Math.max(2, Math.round(throatW * wFrac));
        const half = sw >> 1;

        ctx.fillStyle = cEdge;
        ctx.fillRect(px - half - 1, py, sw + 2, 2);
        ctx.fillStyle = cMid;
        ctx.fillRect(px - half, py, sw, 2);
        ctx.fillStyle = cLit;
        ctx.fillRect(px - half, py, Math.max(1, Math.round(sw * 0.62)), 2);

        const streakA = Math.sin(u * 18 - loopPhase * 10 + sp.seed * 0.7);
        const streakB = Math.sin(u * 28 - loopPhase * 16 + sp.seed * 1.9);
        if (streakA > 0.05) {
          const hiW = Math.max(1, Math.round(sw * (streakA > 0.55 ? 0.48 : 0.28)));
          const offX = Math.round(Math.sin(u * 8 + sp.seed) * Math.max(0, half - 1)) - (sw > 4 ? 1 : 0);
          ctx.fillStyle = streakA > 0.52 ? cHi : cFoam;
          ctx.fillRect(px - (hiW >> 1) + offX, py, hiW, 2);
        }
        if (u > 0.52 && streakB > 0.6) {
          ctx.fillStyle = cFoam;
          ctx.fillRect(px + (streakB > 0.8 ? -1 : 1) * (half + 1), py, 1, 2);
        }
      }

      // Frothy splash crown
      const crownW = Math.round((3.8 + Math.sin(loopPhase * 6 + sp.seed) * 0.8) * sp.scale * flow);
      ctx.fillStyle = cMid;
      ctx.fillRect(sx - crownW - 1, sy, crownW * 2 + 2, 2);
      ctx.fillStyle = cLit;
      ctx.fillRect(sx - crownW, sy - 1, crownW * 2, 2);
      for (let p = -1; p <= 1; p++) {
        const puffPhase = Math.sin(loopPhase * 8 + p * 2.2 + sp.seed);
        const px = sx + p * Math.round(crownW * 0.58);
        const py = sy - 1 - Math.round((1.2 + puffPhase * 0.8) * sp.scale);
        const pr = Math.max(1, Math.round((2.0 + (p === 0 ? 0.9 : 0.1) + puffPhase * 0.45) * sp.scale));
        ctx.fillStyle = cFoam;
        ctx.fillRect(px - pr, py - pr + 1, pr * 2 + 1, pr * 2 - 1);
        ctx.fillRect(px - pr + 1, py - pr, pr * 2 - 1, pr * 2 + 1);
        if (pr >= 2) {
          ctx.fillStyle = cHi;
          ctx.fillRect(px - pr + 1, py - pr, Math.max(1, pr), Math.max(1, pr));
        }
      }

      // Airborne spray droplets
      for (let d = 0; d < 6; d++) {
        const ph = ((t / LOOP_T) * 4 + d / 6 + pcHash2(sp.seed, d, 31) * 0.2) % 1;
        const side = (d % 2 === 0 ? 1 : -1) * (0.45 + (d % 3) * 0.35);
        ctx.fillStyle = ph < 0.55 ? cHi : cFoam;
        ctx.fillRect(
          Math.round(sx + side * ph * 12 * sp.scale * flow),
          Math.round(sy - 1 - Math.sin(ph * Math.PI) * (7.0 + sp.boost * 3) * sp.scale),
          1,
          1
        );
      }

      // 3 expanding concentric splash rings
      for (let k = 0; k < 3; k++) {
        const ph = ((t / LOOP_T) * 3 + k / 3 + pcHash2(sp.seed, k, 71) * 0.15) % 1;
        const rx = Math.round((4 + ph * 15) * sp.scale * Math.sqrt(flow));
        const ry = Math.max(1, Math.round(rx * 0.3));
        const alpha = (1 - ph) * (isNight ? 0.36 : 0.52);
        if (alpha <= 0.04) continue;
        ctx.fillStyle = isNight
          ? `rgba(92, 204, 212, ${alpha.toFixed(2)})`
          : k === 0
            ? `rgba(232, 255, 255, ${alpha.toFixed(2)})`
            : `rgba(118, 243, 236, ${alpha.toFixed(2)})`;
        ctx.fillRect(sx - rx, sy + 1, 2, 1);
        ctx.fillRect(sx + rx - 1, sy + 1, 2, 1);
        ctx.fillRect(sx - Math.round(rx * 0.65), sy + 1 + ry, Math.max(2, Math.round(rx * 1.3)), 1);
      }
    };

    const drawLanternFx = (
      ctx: CanvasRenderingContext2D,
      ln: PcLanternMeta,
      camX: number,
      dy: number,
      t: number,
      isNight: boolean
    ) => {
      const wx = Math.round(ln.lx - camX * ln.parallax);
      const wy = Math.round(ln.ly + dy);
      if (wx < -30 || wx > VW + 30) return;

      const loopPhase = (t / LOOP_T) * Math.PI * 2;
      const flicker =
        0.9 + 0.07 * Math.sin(loopPhase * 6 + ln.seed) + 0.03 * Math.sin(loopPhase * 14 + ln.seed * 2.3);

      // Soft flickering warm lantern glow halo
      const rad = (isNight ? 18 : 8) * ln.scale;
      const grad = ctx.createRadialGradient(wx, wy, 0.5, wx, wy, rad);
      if (isNight) {
        grad.addColorStop(0, `rgba(255, 232, 148, ${(0.52 * flicker).toFixed(2)})`);
        grad.addColorStop(0.35, `rgba(255, 126, 36, ${(0.34 * flicker).toFixed(2)})`);
        grad.addColorStop(1, 'rgba(255, 90, 20, 0)');
      } else {
        grad.addColorStop(0, `rgba(255, 218, 128, ${(0.22 * flicker).toFixed(2)})`);
        grad.addColorStop(1, 'rgba(255, 118, 30, 0)');
      }
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = grad;
      ctx.fillRect(Math.round(wx - rad), Math.round(wy - rad), Math.ceil(rad * 2), Math.ceil(rad * 2));

      // Shimmering horizontal orange-gold water reflection bars
      if (ln.waterY > 0) {
        const ry0 = Math.round(ln.waterY + dy) + 2;
        const rows = isNight ? 9 : 4;
        for (let i = 0; i < rows; i++) {
          const f = i / rows;
          const sway = Math.round(Math.sin(loopPhase * 4 + i * 1.4 + ln.seed) * (1.2 + f * 2.4));
          const rw = Math.max(2, Math.round((isNight ? 10 : 5) * (1 - f * 0.55)));
          const a = (1 - f * 0.72) * (isNight ? 0.56 : 0.18) * flicker;
          ctx.fillStyle =
            i < 2
              ? `rgba(255, 200, 88, ${a.toFixed(2)})`
              : `rgba(255, 106, 24, ${a.toFixed(2)})`;
          ctx.fillRect(wx - (rw >> 1) + sway, ry0 + i * 2, rw, 1);
        }
      }
      ctx.restore();
    };

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const t = now / 1000;

      const sim = simRef.current;
      const cfg = settingsRef.current;
      const wrapEl = viewportWrapRef.current;
      const isNight = timeModeRef.current === 'night';

      if (!wrapEl) {
        rafId = requestAnimationFrame(renderFrame);
        return;
      }

      const wrapRect = wrapEl.getBoundingClientRect();

      if (!sim.isDraggingPan) {
        if (Math.abs(sim.scrollVel) > 0.2) {
          sim.scrollX = Math.max(-155, Math.min(155, sim.scrollX + sim.scrollVel * dt));
          sim.scrollVel *= Math.pow(0.08, dt);
        } else {
          sim.scrollVel = 0;
          if (cfg.autoDrift) {
            const driftTarget = Math.sin(t * 0.26) * 62;
            sim.scrollX += (driftTarget - sim.scrollX) * Math.min(1, dt * 0.55);
          }
        }
      }

      const targetMX = cfg.mouseParallax ? sim.mouseNormX : 0;
      const targetMY = cfg.mouseParallax ? sim.mouseNormY : 0;
      sim.smoothMouseX += (targetMX - sim.smoothMouseX) * Math.min(1, dt * 6.5);
      sim.smoothMouseY += (targetMY - sim.smoothMouseY) * Math.min(1, dt * 6.5);

      const desiredCamX = PC_CAM_CENTER_X + (sim.scrollX * 0.45 + sim.smoothMouseX * 26) * cfg.parallaxMult;
      const camX = Math.max(4, Math.min(PC_WORLD_W - VW - 4, desiredCamX));
      camXRef.current = camX;
      const camDeltaX = camX - PC_CAM_CENTER_X;

      for (const sp of spoutsRef.current) {
        if (sp.boost > 0) sp.boost = Math.max(0, sp.boost - dt * 0.48);
      }

      // =====================================================================
      // PASS 1: Pure Instant 60fps Canvas2D Composite of Pre-Baked PixelCore
      // High-Quality Day/Night Layers + Live Caustics/Spouts/Lanterns/Fruits
      // + Reused Original Bottom Mossy Volcanic Rock Rim
      // =====================================================================
      const sctx = sceneCanvas.getContext('2d');
      const rim = frontRimRef.current;
      const rimW = rim ? rim.w : 880;
      const rimDrawX = Math.round((VW - rimW) * 0.5 - camDeltaX * 1.12);
      const rimDrawY = Math.round(-sim.smoothMouseY * 1.8);

      const spillScreenList: Array<{ x0: number; x1: number; cx: number; y: number }> = [];
      const scaleToScreenX = wrapRect.width / VW;
      const scaleToScreenY = wrapRect.height / VH;

      if (sctx) {
        sctx.imageSmoothingEnabled = false;
        sctx.fillStyle = isNight ? '#121933' : '#4ec4d2';
        sctx.fillRect(0, 0, VW, VH);

        const layerImgs = isNight ? bakedLayersRef.current.night : bakedLayersRef.current.day;
        const loopPhase = ((t % LOOP_T) / LOOP_T) * Math.PI * 2;

        for (let li = 0; li < PC_META.layers.length; li++) {
          const L = PC_META.layers[li];
          const dx = -Math.round(camX * L.parallax);
          const dy = Math.round(-sim.smoothMouseY * 1.8 * L.parallax);
          const img = layerImgs[li];
          if (img && img.complete && img.naturalWidth > 0) {
            sctx.drawImage(img, dx, dy);
          }

          // Diagonal sunbeams (Day) or warm dusk afterglow rays (Night) behind Tier 1
          if (li === 1) {
            sctx.save();
            sctx.globalCompositeOperation = 'lighter';
            const rays: Array<[number, number, number, number, number, number, number]> = [
              [52, -10, 146, 168, 20, 38, isNight ? 0.055 : 0.075],
              [136, -10, 246, 184, 24, 48, isNight ? 0.068 : 0.092],
              [226, -10, 336, 180, 18, 36, isNight ? 0.048 : 0.064],
            ];
            for (let ri = 0; ri < rays.length; ri++) {
              const [x0, y0, x1, y1, w0, w1, baseA] = rays[ri];
              const pulse = 0.86 + 0.14 * Math.sin(loopPhase + ri * 2.1);
              const g = sctx.createLinearGradient(x0, y0, x1, y1);
              if (isNight) {
                g.addColorStop(0, `rgba(255, 152, 116, ${(baseA * pulse).toFixed(3)})`);
                g.addColorStop(1, 'rgba(255, 152, 116, 0)');
              } else {
                g.addColorStop(0, `rgba(255, 248, 220, ${(baseA * pulse).toFixed(3)})`);
                g.addColorStop(1, 'rgba(255, 248, 220, 0)');
              }
              sctx.fillStyle = g;
              sctx.beginPath();
              sctx.moveTo(x0 - w0 * 0.5, y0);
              sctx.lineTo(x0 + w0 * 0.5, y0);
              sctx.lineTo(x1 + w1 * 0.5, y1);
              sctx.lineTo(x1 - w1 * 0.5, y1);
              sctx.closePath();
              sctx.fill();
            }
            sctx.restore();
          }

          // Lightweight animated pixel water caustics & shoreline shimmer for this tier
          for (const wb of PC_META.waterBands) {
            if (wb.layer !== L.name) continue;
            const yStart = Math.max(0, Math.round(wb.y0 + dy));
            const yEnd = Math.min(VH, Math.round(wb.y1 + dy));
            const cellX = wb.cell[0];
            const cellY = wb.cell[1];
            const baseAlpha = isNight ? wb.alpha * 0.28 : wb.alpha * 0.36;
            const scroll = t * (8 + wb.parallax * 10);
            sctx.fillStyle = isNight
              ? `rgba(110, 192, 204, ${baseAlpha.toFixed(2)})`
              : `rgba(234, 255, 254, ${baseAlpha.toFixed(2)})`;
            const stepX = Math.max(10, Math.round(cellX * 0.95));
            for (let wy = yStart; wy < yEnd; wy += 4) {
              const rowOff = Math.round((sampleTile(WF_MIST, wy * 0.9, scroll * 0.35) - 0.5) * 3);
              for (let wx = 0; wx < VW; wx += stepX) {
                const lx = wx + camX * wb.parallax;
                const v = sampleTile(WF_FOAM, lx * 0.55 + scroll * 0.6, (wy - dy) * (8 / cellY) - scroll * 0.25);
                if (v > 0.68) {
                  const len = Math.max(3, Math.round((v - 0.62) * cellX * 1.15));
                  sctx.fillRect(wx + rowOff, wy, len, 1);
                }
              }
            }
          }

          // Floating tropical flowers on this layer
          for (const fl of PC_META.floatFlowers) {
            if (fl.layer !== L.name) continue;
            const bx = Math.round(fl.lx - camX * fl.parallax + Math.sin(loopPhase + fl.seed) * 2.5);
            const by = Math.round(fl.ly + dy + Math.sin(loopPhase * 2 + fl.seed * 1.7) * 0.7);
            if (bx < -8 || bx > VW + 8) continue;
            const petal = fl.kind === 'red' ? '#f24a52' : fl.kind === 'blue' ? '#4692f2' : '#dda82e';
            const petalHi = fl.kind === 'red' ? '#ff9890' : fl.kind === 'blue' ? '#98d4ff' : '#ffe066';
            sctx.fillStyle = '#133c27';
            sctx.fillRect(bx - 2, by + 1, 5, 1);
            sctx.fillStyle = petal;
            sctx.fillRect(bx - 1, by, 3, 1);
            sctx.fillStyle = petalHi;
            sctx.fillRect(bx, by - 1, 1, 1);
            sctx.fillStyle = '#ffe066';
            sctx.fillRect(bx, by, 1, 1);
            sctx.fillStyle = isNight ? 'rgba(90, 176, 184, 0.28)' : 'rgba(220, 255, 252, 0.48)';
            sctx.fillRect(bx - 3, by + 2, 7, 1);
          }

          // Live flickering lanterns + water reflections on this layer
          for (const ln of PC_META.lanterns) {
            if (ln.layer !== L.name) continue;
            drawLanternFx(sctx, ln, camX, dy, t, isNight);
          }

          // Monumental stone deity water spouts on this layer
          for (const sp of spoutsRef.current) {
            if (sp.layer !== L.name) continue;
            drawPixelSpout(sctx, sp, camX, dy, t, isNight, cfg.flowMult);
          }
        }

        // Sunlit water glints (day) or drifting warm fireflies (night)
        for (let g = 0; g < 10; g++) {
          const gx = Math.round(pcHash2(g, 1, 1337) * (VW - 24) + 12 + (isNight ? Math.sin(loopPhase + g) * 6 : 0));
          const gy = Math.round((isNight ? 96 : 132) + pcHash2(g, 2, 1337) * 84);
          const gp = Math.sin(loopPhase * 2 + pcHash2(g, 3, 1337) * Math.PI * 2);
          if (gp > 0.78) {
            const a = Math.min(1, (gp - 0.78) * 4.2);
            sctx.fillStyle = isNight
              ? `rgba(255, 200, 100, ${a.toFixed(2)})`
              : `rgba(255, 255, 255, ${a.toFixed(2)})`;
            sctx.fillRect(gx - 1, gy, 3, 1);
            sctx.fillRect(gx, gy - 1, 1, 3);
          }
        }

        // 1) Accelerating spillway foam crest brimming over the bottom rock channel
        for (const sw of LAYOUT.spillways) {
          const sx0 = Math.round(rimDrawX + sw.x0);
          const sx1 = Math.round(rimDrawX + sw.x1);
          const clamped0 = Math.max(2, sx0);
          const clamped1 = Math.min(VW - 2, sx1);
          if (clamped1 - clamped0 < 10) continue;

          const lipY = VH - 6;
          for (let x = clamped0; x < clamped1; x++) {
            const lx = x - rimDrawX;
            const edge = Math.min(x - clamped0, clamped1 - 1 - x);
            for (let ry = 0; ry < 6; ry++) {
              const n = sampleTile(WF_FOAM, lx * 1.0, ry * 3 - t * 40);
              const thr = 0.62 - ry * 0.06 + (edge < 3 ? -0.12 : 0);
              if (n > thr + 0.18) {
                sctx.fillStyle = isNight ? 'rgba(218, 246, 248, 0.90)' : 'rgba(255, 255, 255, 0.94)';
              } else if (n > thr) {
                sctx.fillStyle = isNight ? 'rgba(138, 220, 228, 0.78)' : 'rgba(200, 252, 242, 0.82)';
              } else if (ry >= 3 && n > thr - 0.2) {
                sctx.fillStyle = isNight ? 'rgba(64, 158, 174, 0.56)' : 'rgba(132, 236, 224, 0.60)';
              } else {
                continue;
              }
              sctx.fillRect(x, lipY + ry, 1, 1);
            }
          }

          spillScreenList.push({
            x0: wrapRect.left + clamped0 * scaleToScreenX,
            x1: wrapRect.left + clamped1 * scaleToScreenX,
            cx: wrapRect.left + (clamped0 + clamped1) * 0.5 * scaleToScreenX,
            y: wrapRect.top + (VH - 2) * scaleToScreenY,
          });
        }

        // 1B) PixelCore Pineapple & Coconut floating in the frontmost Tier-4 lagoon water,
        //     gently bobbing and drifting toward the right-side spillway opening!
        const mainSpill = LAYOUT.spillways[0];
        for (const fr of sim.fruits) {
          if (fr.stage !== 'pool') continue;
          const sp = fruitSpritesRef.current[fr.kind];
          if (mainSpill) {
            fr.poolX += fr.driftSpeed * (0.75 + 0.25 * cfg.flowMult) * dt;
          }
          const fx = Math.round(rimDrawX + fr.poolX);
          const bob = Math.sin(t * 2.5 + fr.phase) * 1.4;
          const tilt = Math.sin(t * 1.85 + fr.phase) * 0.14;
          const waterLineY = Math.round(209 + rimDrawY + bob * 0.45);
          const drawSize = fr.kind === 'pineapple' ? 20 : 17;

          if (fx > -24 && fx < VW + 24) {
            const ripPhase = (t * 1.15 + fr.phase) % 1;
            const ripRx = Math.round(6 + ripPhase * 5);
            const ripAlpha = Math.sin(ripPhase * Math.PI) * 0.62;
            if (ripAlpha > 0.08) {
              sctx.fillStyle = isNight
                ? `rgba(148, 224, 232, ${ripAlpha.toFixed(2)})`
                : `rgba(232, 255, 252, ${ripAlpha.toFixed(2)})`;
              sctx.fillRect(fx - ripRx, waterLineY + 1, 3, 1);
              sctx.fillRect(fx + ripRx - 2, waterLineY + 1, 3, 1);
              sctx.fillRect(fx - Math.round(ripRx * 0.55), waterLineY + 2, Math.max(2, Math.round(ripRx * 1.1)), 1);
            }

            if (sp) {
              sctx.save();
              sctx.beginPath();
              sctx.rect(0, 0, VW, waterLineY + 1);
              sctx.clip();
              sctx.translate(fx, waterLineY - drawSize * 0.34 + bob * 0.55);
              sctx.rotate(tilt);
              sctx.imageSmoothingEnabled = false;
              sctx.drawImage(
                isNight ? sp.night : sp.day,
                -Math.round(drawSize * 0.5),
                -Math.round(drawSize * 0.5),
                drawSize,
                drawSize
              );
              sctx.restore();
            }

            sctx.fillStyle = isNight ? 'rgba(138, 218, 228, 0.72)' : 'rgba(246, 255, 254, 0.88)';
            sctx.fillRect(fx - 5, waterLineY, 10, 1);
          }

          if (mainSpill && fr.poolX >= mainSpill.cx - 4) {
            if (cfg.desktopOverflow && spillScreenList.length > 0) {
              const swScr = spillScreenList[0];
              fr.stage = 'waterfall';
              fr.ovX = swScr.cx / OVERFLOW_PIXEL_SCALE + (fr.kind === 'pineapple' ? -2 : 2);
              fr.ovY = swScr.y / OVERFLOW_PIXEL_SCALE - 4;
              fr.vx = 0;
              fr.vy = 16;
              fr.rot = tilt;
              fr.vRot = fr.rollDir * 1.1;
            } else if (cfg.desktopOverflow) {
              fr.poolX = mainSpill.cx - 6;
            } else {
              fr.poolX = 370;
            }
          }
        }

        // 2) Draw masked original bottom mossy volcanic rock rim cleanly on top
        if (rim) {
          sctx.drawImage(isNight ? rim.night : rim.day, rimDrawX, rimDrawY);
        }
      }
      sim.activeSpillways = spillScreenList;

      // =====================================================================
      // PASS 2: CLASSIC 16-BIT/32-BIT PIXEL WATERFALL & DOM-AWARE WET TASKBAR
      // (Metal Slug / Chrono Trigger 3-layer structured liquid + boiling pixel
      //  splash clouds + ZERO text-obscuring wet stains on taskbar buttons!)
      // =====================================================================
      const ovCanvas = overlayCanvasRef.current;
      if (ovCanvas && portalTarget) {
        const hostW = window.innerWidth;
        const hostH = window.innerHeight;
        const pw = Math.max(1, Math.ceil(hostW / OVERFLOW_PIXEL_SCALE));
        const ph = Math.max(1, Math.ceil(hostH / OVERFLOW_PIXEL_SCALE));
        if (ovCanvas.width !== pw || ovCanvas.height !== ph) {
          ovCanvas.width = pw;
          ovCanvas.height = ph;
          sim.wetCols = new Float32Array(pw);
          sim.puddleCols = new Float32Array(pw);
        }

        const octx = ovCanvas.getContext('2d');
        if (octx) {
          octx.imageSmoothingEnabled = false;
          octx.clearRect(0, 0, pw, ph);

          const curWinLeft = wrapRect.left / OVERFLOW_PIXEL_SCALE;
          const curWinTop = wrapRect.top / OVERFLOW_PIXEL_SCALE;
          if (sim.hasPrevRect) {
            const instVx = (curWinLeft - sim.prevWinLeft) / dt;
            const instVy = (curWinTop - sim.prevWinTop) / dt;
            sim.winVx += (Math.max(-450, Math.min(450, instVx)) - sim.winVx) * Math.min(1, dt * 14);
            sim.winVy += (Math.max(-350, Math.min(350, instVy)) - sim.winVy) * Math.min(1, dt * 14);
          }
          sim.prevWinLeft = curWinLeft;
          sim.prevWinTop = curWinTop;
          sim.hasPrevRect = true;

          // Cache taskbar & interactive button bounds every 500ms to prevent per-frame DOM layout thrashing
          if (now - cachedTaskbarRef.lastCheck > 500) {
            cachedTaskbarRef.lastCheck = now;
            const taskbarEl = document.querySelector('footer[aria-label="任务栏"], .w2k-taskbar') as HTMLElement | null;
            cachedTaskbarRef.floorY = taskbarEl
              ? Math.round(taskbarEl.getBoundingClientRect().top / OVERFLOW_PIXEL_SCALE)
              : ph - 14;
            const nextZones: TaskbarZone[] = [];
            if (taskbarEl) {
              const items = taskbarEl.querySelectorAll('button, [role="button"], .w2k-tray');
              items.forEach((el) => {
                const r = el.getBoundingClientRect();
                if (r.width < 4 || r.height < 4) return;
                const isIcon = r.width <= 30;
                nextZones.push({
                  x0: Math.round(r.left / OVERFLOW_PIXEL_SCALE),
                  y0: Math.round(r.top / OVERFLOW_PIXEL_SCALE),
                  x1: Math.round(r.right / OVERFLOW_PIXEL_SCALE),
                  y1: Math.round(r.bottom / OVERFLOW_PIXEL_SCALE),
                  kind: isIcon ? 'icon-btn' : 'text-btn',
                });
              });
            }
            cachedTaskbarRef.zones = nextZones;
          }
          const floorY = cachedTaskbarRef.floorY;
          const zones = cachedTaskbarRef.zones;

          const flow = cfg.flowMult;
          const localSpills = cfg.desktopOverflow
            ? sim.activeSpillways.map((sw) => ({
                x0: sw.x0 / OVERFLOW_PIXEL_SCALE,
                x1: sw.x1 / OVERFLOW_PIXEL_SCALE,
                cx: sw.cx / OVERFLOW_PIXEL_SCALE,
                y: Math.round(sw.y / OVERFLOW_PIXEL_SCALE),
              }))
            : [];

          // 1. Update Taskbar Wetness & Puddle Columns
          const wet = sim.wetCols;
          const pud = sim.puddleCols;
          for (let x = 0; x < pw; x++) {
            wet[x] = Math.max(0, wet[x] - dt * 0.068);
            pud[x] = Math.max(0, pud[x] - dt * 0.13);
          }
          for (let x = 1; x < pw - 1; x++) {
            const avgW = (wet[x - 1] + wet[x] * 4 + wet[x + 1]) / 6;
            if (avgW > wet[x]) wet[x] = Math.min(1, wet[x] + (avgW - wet[x]) * Math.min(1, dt * 9));
            const avgP = (pud[x - 1] + pud[x] * 4 + pud[x + 1]) / 6;
            if (avgP > pud[x]) pud[x] = Math.min(1, pud[x] + (avgP - pud[x]) * Math.min(1, dt * 7));
          }

          // 2. Render Organic Multi-Scale Pixel Waterfall (ZERO mechanical zebra stripes!)
          //    Mouth (foaming curl over bezel) -> domain-warped fBM falling veils + faster
          //    lacy white-water clusters breaking apart downward -> boiling mist & spray splash.
          const scrollBody = t * 56 * flow;
          const scrollFoam = t * 94 * flow;
          const scrollWarp = t * 26 * flow;

          for (let si = 0; si < localSpills.length; si++) {
            const sw = localSpills[si];
            const width = Math.max(14, sw.x1 - sw.x0);
            const dropH = Math.max(4, floorY - sw.y);
            if (dropH <= 4) continue;

            const fallTime = Math.sqrt((2 * dropH) / 480);
            const driftX = -sim.winVx * fallTime * 0.44;
            const impactX = Math.round(sw.cx + driftX);

            // Soak taskbar wetness & puddle map at impact zone
            const soakHalf = Math.round(width * 0.95 + 16);
            for (let x = Math.max(0, impactX - soakHalf); x <= Math.min(pw - 1, impactX + soakHalf); x++) {
              const dist = Math.abs(x - impactX) / Math.max(1, soakHalf);
              const strength = Math.max(0, 1 - dist * dist);
              wet[x] = Math.min(1, wet[x] + strength * dt * 2.4 * flow);
              pud[x] = Math.min(1, pud[x] + strength * dt * 2.0 * flow);
            }

            // Spawn slow trickling water drips down bare taskbar regions
            if (sim.drips.length < 36 && Math.random() < 0.24 * flow) {
              sim.drips.push({
                x: Math.round(impactX + (Math.random() - 0.5) * soakHalf * 1.4),
                y: floorY + 1,
                vy: 5 + Math.random() * 8,
                maxY: ph - 1,
                alpha: 0.82 + Math.random() * 0.16,
              });
            }

            const yStart = Math.max(0, sw.y - 1);
            const yEnd = Math.min(floorY + 1, sw.y + dropH + 1);
            const bh = yEnd - yStart;
            if (bh <= 2) continue;

            const minCenterX = Math.min(sw.cx, sw.cx + driftX);
            const maxCenterX = Math.max(sw.cx, sw.cx + driftX);
            const padX = Math.ceil(width * 0.95 + 12);
            const bx0 = Math.max(0, Math.floor(minCenterX - padX));
            const bx1 = Math.min(pw - 1, Math.ceil(maxCenterX + padX));
            const bw = bx1 - bx0 + 1;
            if (bw <= 2) continue;

            if (fallCanvas.width < bw || fallCanvas.height < bh) {
              fallCanvas.width = Math.max(fallCanvas.width, bw + 16);
              fallCanvas.height = Math.max(fallCanvas.height, bh + 16);
              fallData = null;
            }
            const fctx = fallCanvas.getContext('2d');
            if (fctx) {
              if (!fallData || fallData.width !== fallCanvas.width || fallData.height !== fallCanvas.height) {
                fallData = fctx.createImageData(fallCanvas.width, fallCanvas.height);
              }
              const fbuf = fallData.data;
              const stride = fallCanvas.width;
              const wfDeep = isNight ? WF_N_DEEP : WF_DEEP;
              const wfMid = isNight ? WF_N_MID : WF_MID;
              const wfLight = isNight ? WF_N_LIGHT : WF_LIGHT;
              const wfFoam = isNight ? WF_N_FOAM : WF_FOAM_C;
              const wfWhite = isNight ? WF_N_WHITE : WF_WHITE;

              // Clear active rectangle only
              for (let ry = 0; ry < bh; ry++) {
                fbuf.fill(0, ry * stride * 4, (ry * stride + bw) * 4);
              }

              for (let ry = 0; ry < bh; ry++) {
                const py = yStart + ry;
                const u = (py - yStart) / Math.max(1, dropH);
                // Gravity acceleration stretches streaks slightly as water falls faster
                const stretchY = py * (1.0 - 0.22 * u);
                const lag = driftX * (u * u);
                const organicSway = (sampleTile(WF_MIST, 12, py * 0.25 - scrollWarp * 0.5) - 0.5) * (1.2 + u * 2.2);
                const center = sw.cx + lag + organicSway;
                // Natural slight waist pinch in mid-air, widening into mist near impact
                const wProfile =
                  (1.0 - 0.14 * Math.sin(u * Math.PI)) * (0.94 + 0.08 * flow) +
                  (u > 0.78 ? (u - 0.78) * 1.45 : 0);
                const halfW = width * 0.5 * wProfile;
                const by = py & 3;
                const rowOff = ry * stride * 4;

                for (let rx = 0; rx < bw; rx++) {
                  const px = bx0 + rx;
                  const dx = px - center;
                  const normX = Math.abs(dx) / Math.max(1, halfW);
                  if (normX > 1.38) continue;

                  // Local stream coordinates anchored to waterfall center (moves with drag inertia)
                  const lx = dx + 48;
                  const warp = (sampleTile(WF_FOAM, lx * 0.65, stretchY * 0.35 - scrollWarp) - 0.5) * 9.5;
                  const bodyN = sampleTile(WF_BODY, lx * 0.95 + warp, stretchY * 0.78 - scrollBody);
                  const foamN = sampleTile(WF_FOAM, lx * 1.15 - warp * 0.5, stretchY * 1.05 - scrollFoam);
                  const fineN = sampleTile(WF_FOAM, lx * 2.1 + 19, stretchY * 1.65 - scrollFoam * 1.25);

                  // Organic ragged outer boundary: water breaks into fine wisps & droplets on the flanks
                  const edgeNoise = (bodyN * 0.55 + foamN * 0.45) * 0.38;
                  const distEdge = normX - (0.86 + edgeNoise - u * 0.06);
                  const bayer = BAYER4[by][px & 3] / 16.0;

                  if (distEdge > 0.14) continue;
                  // Stray peeling mist pixels just outside the liquid edge
                  if (distEdge > 0.0) {
                    if (fineN > 0.74 + distEdge * 1.4 && bayer < 0.55) {
                      const o = rowOff + rx * 4;
                      fbuf[o] = isNight ? 156 : 224;
                      fbuf[o + 1] = isNight ? 226 : 254;
                      fbuf[o + 2] = isNight ? 236 : 248;
                      fbuf[o + 3] = 178;
                    }
                    continue;
                  }

                  const o = rowOff + rx * 4;
                  let col: [number, number, number, number] | null = null;

                  // 1) Bright curling MOUTH right over the window bottom bezel (softly rounded corners!)
                  if (ry < 7) {
                    const lipFade = ry / 7;
                    const cornerCut = (1 - lipFade) * 0.24;
                    if (normX > 0.96 - cornerCut + (foamN - 0.5) * 0.12) continue;
                    const foamLip = foamN * 0.68 + bodyN * 0.32 - lipFade * 0.24;
                    if (foamLip > 0.44) col = wfWhite;
                    else if (foamLip > 0.26) col = wfFoam;
                    else col = wfLight;
                  } else {
                    // 2) Main organic falling body: combines slower liquid veils + faster breaking lace foam
                    const bottomBreak = u > 0.72 ? (u - 0.72) / 0.28 : 0;
                    const density = bodyN * 0.62 + foamN * 0.38;
                    // Thin transparent air-pockets near edges & lower fall where wallpaper peeks through
                    const pocketThr = 0.20 + normX * 0.22 + bottomBreak * 0.12;
                    if (density < pocketThr && density + 0.14 < pocketThr + bayer * 0.22) {
                      continue;
                    }

                    // Foam lace gets brighter at the upper drop & near the churning impact mist
                    const foamScore = foamN * 0.62 + fineN * 0.38 + (1 - u) * 0.08 + bottomBreak * 0.22;
                    if (foamScore > 0.79 || (bodyN > 0.77 && foamN > 0.63)) {
                      col = wfWhite;
                    } else if (foamScore > 0.67 || (bodyN > 0.67 && fineN > 0.55)) {
                      col = wfFoam;
                    } else if (density > 0.52) {
                      col = wfLight;
                    } else if (density > 0.36) {
                      if (0.86 > bayer) col = wfMid;
                    } else {
                      if (0.72 > bayer) col = wfDeep;
                    }
                  }

                  if (col) {
                    fbuf[o] = col[0];
                    fbuf[o + 1] = col[1];
                    fbuf[o + 2] = col[2];
                    fbuf[o + 3] = col[3];
                  }
                }
              }

              fctx.putImageData(fallData, 0, 0, 0, 0, bw, bh);
              octx.drawImage(fallCanvas, 0, 0, bw, bh, bx0, yStart, bw, bh);
            }

            // LAYER 3: Organic Boiling Pixel Mist & Asymmetric Splash Clouds at taskbar impact!
            const puffCount = Math.max(6, Math.round(width / 4.2));
            for (let pi = 0; pi < puffCount; pi++) {
              const frac = (pi / Math.max(1, puffCount - 1)) * 2 - 1;
              const nA = sampleTile(WF_MIST, pi * 13 + t * 18, 12 + si * 7);
              const nB = sampleTile(WF_MIST, pi * 19 - t * 22, 42 + si * 5);
              const px = impactX + frac * (width * 0.68) + (nA - 0.5) * 5.0;
              const centerBoost = 1 - Math.abs(frac) * 0.45;
              const radX = (3.4 + centerBoost * 3.4 + nB * 2.4) * Math.sqrt(flow);
              const radY = (3.0 + centerBoost * 2.2 + nA * 3.2) * Math.sqrt(flow);
              drawPixelFoamPuff(octx, px, floorY - 1.8 - nB * 2.8, radX, radY, 0.96, isNight);
            }

            // Subtle rising pixel mist halo around the impact zone
            const mistSpan = Math.round(width * 1.15);
            for (let mx = -mistSpan; mx <= mistSpan; mx += 2) {
              const mVal = sampleTile(WF_MIST, mx + 48, t * 28);
              if (mVal > 0.60) {
                const lift = Math.round((mVal - 0.60) * 30);
                const distFade = 1 - Math.abs(mx) / Math.max(1, mistSpan);
                if (distFade > 0.12) {
                  octx.fillStyle = isNight
                    ? mVal > 0.78
                      ? `rgba(218, 244, 248, ${(0.76 * distFade).toFixed(2)})`
                      : `rgba(126, 206, 220, ${(0.54 * distFade).toFixed(2)})`
                    : mVal > 0.78
                      ? `rgba(255, 255, 255, ${(0.80 * distFade).toFixed(2)})`
                      : `rgba(196, 252, 244, ${(0.58 * distFade).toFixed(2)})`;
                  octx.fillRect(impactX + mx, floorY - 4 - lift, 1, 1);
                }
              }
            }

            // Spawn rich parabolic splash-spray arcs & stray falling mist droplets!
            const spawnCount = Math.max(2, Math.round(3.0 * flow));
            for (let p = 0; p < spawnCount; p++) {
              if (sim.drops.length < 280) {
                if (p === 0) {
                  const side = Math.random() < 0.5 ? -1 : 1;
                  sim.drops.push({
                    x: impactX + side * (width * 0.34 + Math.random() * 5),
                    y: floorY - 3,
                    vx: side * (22 + Math.random() * 52) + sim.winVx * 0.18,
                    vy: -(58 + Math.random() * 84) * Math.sqrt(flow),
                    life: 0,
                    maxLife: 0.52 + Math.random() * 0.34,
                    kind: 'spray',
                    size: Math.random() > 0.68 ? 2 : 1,
                    bright: Math.random() > 0.28,
                  });
                } else {
                  sim.drops.push({
                    x: sw.x0 + Math.random() * width,
                    y: sw.y + Math.random() * 4,
                    vx: sim.winVx * 0.5 + (Math.random() - 0.5) * 16,
                    vy: Math.max(22, sim.winVy * 0.25 + 30 + Math.random() * 44),
                    life: 0,
                    maxLife: 1.4,
                    kind: Math.random() < 0.35 ? 'glint' : 'fall',
                    size: 1,
                    bright: Math.random() > 0.38,
                  });
                }
              }
            }
          }

          // 3. DOM-ELEMENT-AWARE TASKBAR WET STAINS (ZERO TEXT OBSCURING!)
          //    - Bare gray taskbar: rich darkened wet-slate stain + capillary tidemark rim
          //    - Text buttons (开始 / 提基石泉): crystal clear over text, wet darkened bevel grooves + rim droplets!
          //    - 16x16 Icons: glossy specular droplet lens glint + damp outer halo!
          const barH = Math.max(4, ph - floorY);
          const findZone = (x: number, y: number): TaskbarZone | null => {
            for (let zi = 0; zi < zones.length; zi++) {
              const z = zones[zi];
              if (x >= z.x0 && x <= z.x1 && y >= z.y0 && y <= z.y1) return z;
            }
            return null;
          };

          for (let x = 0; x < pw; x++) {
            const w = wet[x];
            if (w <= 0.03) continue;

            const waveDepth = 0.62 + 0.24 * Math.sin(x * 0.19) + 0.14 * Math.cos(x * 0.47 + 1.3);
            const stainDepth = Math.min(barH, Math.max(2, Math.round(w * barH * waveDepth * 1.15)));

            for (let dy = 0; dy < stainDepth; dy++) {
              const py = floorY + dy;
              if (py >= ph) break;
              const edgeFrac = dy / Math.max(1, stainDepth);
              const bayer = BAYER4[py & 3][x & 3] / 16.0;
              const z = findZone(x, py);

              if (z && z.kind === 'text-btn') {
                // TEXT-BEARING BUTTON (开始 / 提基石泉 / Clock):
                // Keep interior text 100% crisp & unobstructed; wet ONLY the recessed 3D bevel seams & rim beads!
                const onRim = py <= z.y0 + 1 || py >= z.y1 - 1 || x <= z.x0 + 1 || x >= z.x1 - 1;
                if (onRim) {
                  // Water pooling in the 3D button bevel groove + tiny bright water beads on top edge!
                  if (py === z.y0 && Math.sin(x * 0.65 + t * 4.5) > 0.55) {
                    octx.fillStyle = `rgba(218, 252, 255, ${(0.72 * w).toFixed(2)})`;
                  } else {
                    octx.fillStyle = `rgba(18, 66, 86, ${(0.34 * w).toFixed(2)})`;
                  }
                  octx.fillRect(x, py, 1, 1);
                } else if (dy === stainDepth - 1 && w > 0.24) {
                  // Ultra-delicate translucent cyan water-line shimmer that NEVER hides black text!
                  octx.fillStyle = `rgba(34, 152, 178, ${(0.14 * w).toFixed(2)})`;
                  octx.fillRect(x, py, 1, 1);
                } else if (0.28 * w > bayer) {
                  // Feather-light glossy glass-wet tint (8% opacity -> black text remains 100% sharp!)
                  octx.fillStyle = `rgba(42, 164, 192, ${(0.09 * w).toFixed(2)})`;
                  octx.fillRect(x, py, 1, 1);
                }
              } else if (z && z.kind === 'icon-btn') {
                // 16x16 QUICK LAUNCH / TRAY ICON:
                // Glossy bright water-droplet lens glint on upper-left of icon + subtle damp rim!
                const ix = x - z.x0;
                const iy = py - z.y0;
                if ((ix === 2 || ix === 3) && iy === 2 && w > 0.25) {
                  octx.fillStyle = `rgba(255, 255, 255, ${(0.88 * w).toFixed(2)})`;
                  octx.fillRect(x, py, 1, 1);
                } else if (ix <= 1 || py <= z.y0 + 1 || x >= z.x1 - 1) {
                  octx.fillStyle = `rgba(24, 118, 146, ${(0.28 * w).toFixed(2)})`;
                  octx.fillRect(x, py, 1, 1);
                } else if (0.22 * w > bayer) {
                  octx.fillStyle = `rgba(74, 210, 228, ${(0.14 * w).toFixed(2)})`;
                  octx.fillRect(x, py, 1, 1);
                }
              } else {
                // BARE GRAY TASKBAR SURFACE:
                // Rich realistic darkened wet-slate stain + darker capillary tidemark rim (水渍)!
                if (dy === stainDepth - 1 && w > 0.16) {
                  octx.fillStyle = `rgba(10, 36, 48, ${(0.44 * w).toFixed(2)})`;
                  octx.fillRect(x, py, 1, 1);
                } else if (dy <= 1 && w > 0.22) {
                  const shimmer = Math.sin(x * 0.35 + t * 5.0) > 0.35;
                  octx.fillStyle = shimmer
                    ? `rgba(222, 255, 255, ${(0.76 * w).toFixed(2)})`
                    : `rgba(38, 162, 186, ${(0.52 * w).toFixed(2)})`;
                  octx.fillRect(x, py, 1, 1);
                } else {
                  const wetStrength = w * (1 - edgeFrac * 0.40);
                  if (wetStrength + 0.16 > bayer * 0.85) {
                    octx.fillStyle =
                      edgeFrac < 0.45
                        ? `rgba(14, 48, 62, ${(0.36 * w).toFixed(2)})`
                        : `rgba(18, 46, 58, ${(0.26 * w).toFixed(2)})`;
                    octx.fillRect(x, py, 1, 1);
                  }
                }
              }
            }

            // Pixel-Art Turquoise Puddle sitting ON TOP of the taskbar seam (floorY - 4 .. floorY)
            const p = pud[x];
            if (p > 0.08) {
              const pudH = Math.max(1, Math.round(p * 3.8));
              for (let row = 0; row < pudH; row++) {
                const py = floorY - 1 - row;
                if (py < 0) break;
                const bayer = BAYER4[py & 3][x & 3] / 16.0;
                const isGlint = row === pudH - 1 && Math.sin(x * 0.42 - t * 6.5) > 0.62;
                if (isGlint) {
                  octx.fillStyle = `rgba(255, 255, 255, ${(0.92 * p).toFixed(2)})`;
                  octx.fillRect(x, py, 1, 1);
                } else if (row === 0) {
                  octx.fillStyle = `rgba(24, 152, 182, ${(0.82 * p).toFixed(2)})`;
                  octx.fillRect(x, py, 1, 1);
                } else if (p > bayer * 0.8) {
                  octx.fillStyle =
                    row === 1
                      ? `rgba(74, 214, 232, ${(0.84 * p).toFixed(2)})`
                      : `rgba(196, 252, 255, ${(0.84 * p).toFixed(2)})`;
                  octx.fillRect(x, py, 1, 1);
                }
              }
            }
          }

          // 4. Slow Glistening Pixel Water Drips Trickling Down Bare Taskbar Surface (skips text interior!)
          for (let i = sim.drips.length - 1; i >= 0; i--) {
            const dr = sim.drips[i];
            dr.y += dr.vy * dt;
            dr.vy = Math.min(24, dr.vy + 14 * dt);
            if (dr.y >= dr.maxY) {
              sim.drips.splice(i, 1);
              continue;
            }
            const rx = Math.round(dr.x);
            const ry = Math.round(dr.y);
            const z = findZone(rx, ry);
            if (z && z.kind === 'text-btn' && rx > z.x0 + 2 && rx < z.x1 - 2) {
              continue; // never drip across button text!
            }
            octx.fillStyle = 'rgba(14, 52, 68, 0.34)';
            octx.fillRect(rx, floorY + 1, 1, Math.max(1, ry - floorY - 1));
            octx.fillStyle = `rgba(176, 248, 252, ${dr.alpha.toFixed(2)})`;
            octx.fillRect(rx, ry, 1, 2);
            octx.fillStyle = 'rgba(255, 255, 255, 0.94)';
            octx.fillRect(rx, ry, 1, 1);
          }

          // 5. Crisp Pixel-Art Falling Droplets, Parabolic Splash Spray & Ripples
          for (let i = sim.drops.length - 1; i >= 0; i--) {
            const d = sim.drops[i];
            d.life += dt;
            if (d.life >= d.maxLife) {
              sim.drops.splice(i, 1);
              continue;
            }
            d.vy += (d.kind === 'spray' ? 320 : 480) * dt;
            d.vx *= Math.pow(0.86, dt);
            d.x += d.vx * dt;
            d.y += d.vy * dt;

            if (d.y >= floorY && d.kind !== 'spray') {
              const ix = Math.round(d.x);
              if (ix >= 0 && ix < pw) wet[ix] = Math.min(1, wet[ix] + 0.16);
              if (sim.ripples.length < 32 && Math.random() < 0.35) {
                sim.ripples.push({ x: d.x, y: floorY - 1, r: 2, maxR: 8 + Math.random() * 10 });
              }
              if (sim.drops.length < 280 && Math.random() < 0.55) {
                const side = (Math.random() - 0.5) * 2;
                sim.drops.push({
                  x: d.x,
                  y: floorY - 2,
                  vx: side * (18 + Math.random() * 44) + d.vx * 0.22,
                  vy: -(48 + Math.random() * 76) * Math.sqrt(flow),
                  life: 0,
                  maxLife: 0.48 + Math.random() * 0.32,
                  kind: 'spray',
                  size: 1,
                  bright: Math.random() > 0.35,
                });
              }
              sim.drops.splice(i, 1);
              continue;
            }

            if (d.y > ph + 4) {
              sim.drops.splice(i, 1);
              continue;
            }

            const fade = Math.max(0, 1 - d.life / d.maxLife);
            const rx = Math.round(d.x);
            const ry = Math.round(d.y);
            if (d.kind === 'glint') {
              octx.fillStyle = `rgba(250, 255, 255, ${fade.toFixed(2)})`;
              octx.fillRect(rx, ry, 1, 2);
            } else if (d.kind === 'spray') {
              octx.fillStyle = d.bright
                ? `rgba(248, 255, 255, ${fade.toFixed(2)})`
                : `rgba(116, 236, 246, ${fade.toFixed(2)})`;
              octx.fillRect(rx, ry, d.size, d.size);
            } else {
              octx.fillStyle = `rgba(54, 206, 226, ${(fade * 0.88).toFixed(2)})`;
              octx.fillRect(rx, ry, 1, 2);
              octx.fillStyle = `rgba(242, 255, 255, ${(fade * 0.86).toFixed(2)})`;
              octx.fillRect(rx, ry, 1, 1);
            }
          }

          for (let i = sim.ripples.length - 1; i >= 0; i--) {
            const rp = sim.ripples[i];
            rp.r += dt * 22;
            const alpha = Math.max(0, 1 - rp.r / rp.maxR) * 0.85;
            if (rp.r >= rp.maxR) {
              sim.ripples.splice(i, 1);
              continue;
            }
            octx.fillStyle = `rgba(236, 255, 255, ${alpha.toFixed(2)})`;
            const rx = Math.round(rp.x);
            const ry = Math.round(rp.y);
            const rad = Math.round(rp.r);
            octx.fillRect(rx - rad, ry, 2, 1);
            octx.fillRect(rx + rad - 1, ry, 2, 1);
            if (rad > 4) {
              octx.fillRect(rx - Math.round(rad * 0.5), ry - 1, 2, 1);
              octx.fillRect(rx + Math.round(rad * 0.5), ry - 1, 2, 1);
            }
          }

          // 6. PixelCore Pineapple & Coconut slowly flowing down the waterfall onto the desktop
          //    and rolling gently to a complete stop -> transforming seamlessly into desktop icons!
          const activeSpill0 = localSpills[0] ?? null;
          const restY = floorY - 12; // icon center sits cleanly on the desktop just above taskbar
          const iconOvSize = 18; // 18 * 2 = 36 CSS px (matches Win2K 32px desktop icon!)
          for (const fr of sim.fruits) {
            if (fr.stage !== 'waterfall' && fr.stage !== 'desktop') continue;
            const sp = fruitSpritesRef.current[fr.kind];

            if (fr.stage === 'waterfall') {
              // Pleasant, readable slow flow down the waterfall stream
              const targetVy = 46 * Math.sqrt(flow);
              fr.vy += (targetVy - fr.vy) * Math.min(1, dt * 2.8);
              fr.ovY += fr.vy * dt;

              // Gently follow the waterfall centerline & subtle organic sway
              if (activeSpill0) {
                const dropH = Math.max(20, floorY - activeSpill0.y);
                const u = Math.max(0, Math.min(1, (fr.ovY - activeSpill0.y) / dropH));
                const fallTime = Math.sqrt((2 * dropH) / 480);
                const driftX = -sim.winVx * fallTime * 0.44;
                const sway = Math.sin(t * 4.2 + fr.phase) * 2.2;
                const targetX = activeSpill0.cx + driftX * (u * u) + sway + (fr.kind === 'pineapple' ? -2.5 : 2.5);
                fr.ovX += (targetX - fr.ovX) * Math.min(1, dt * 5.0);
              }
              fr.rot = Math.sin(t * 3.8 + fr.phase) * 0.32;

              // Spawn trailing foam spray droplets as the fruit rides the waterfall
              if (sim.drops.length < 280 && Math.random() < 0.35) {
                sim.drops.push({
                  x: fr.ovX + (Math.random() - 0.5) * 10,
                  y: fr.ovY + 4,
                  vx: (Math.random() - 0.5) * 24,
                  vy: -12 - Math.random() * 20,
                  life: 0,
                  maxLife: 0.42,
                  kind: 'spray',
                  size: 1,
                  bright: true,
                });
              }

              // Reached the desktop surface above the taskbar!
              if (fr.ovY >= restY) {
                fr.ovY = restY;
                fr.stage = 'desktop';
                // Roll outward left (Pineapple) or right (Coconut) so they stop neatly spaced apart
                fr.vx = fr.rollDir * (56 + Math.random() * 14);
                fr.vy = -28;
                fr.vRot = fr.rollDir * 4.2;

                // Splash burst on landing
                for (let b = 0; b < 10; b++) {
                  if (sim.drops.length < 280) {
                    const side = b % 2 === 0 ? -1 : 1;
                    sim.drops.push({
                      x: fr.ovX + side * (2 + Math.random() * 5),
                      y: floorY - 3,
                      vx: side * (22 + Math.random() * 44),
                      vy: -(44 + Math.random() * 58),
                      life: 0,
                      maxLife: 0.55,
                      kind: 'spray',
                      size: b % 3 === 0 ? 2 : 1,
                      bright: true,
                    });
                  }
                }
              }
            } else if (fr.stage === 'desktop') {
              // Bounce gently & glide/roll horizontally with smooth friction until completely stopped
              fr.vy += 240 * dt;
              fr.ovY += fr.vy * dt;
              if (fr.ovY >= restY) {
                fr.ovY = restY;
                if (Math.abs(fr.vy) > 12) {
                  fr.vy = -fr.vy * 0.28;
                } else {
                  fr.vy = 0;
                }
              }

              fr.ovX += fr.vx * dt;
              // Keep safely away from left built-in desktop icons and right screen edge
              const minOvX = Math.max(58, Math.round(118 / OVERFLOW_PIXEL_SCALE));
              const maxOvX = Math.max(minOvX + 40, pw - 42);
              if (fr.ovX < minOvX) {
                fr.ovX = minOvX;
                fr.vx = Math.abs(fr.vx) * 0.35;
              } else if (fr.ovX > maxOvX) {
                fr.ovX = maxOvX;
                fr.vx = -Math.abs(fr.vx) * 0.35;
              }

              // Smooth rolling deceleration on the wet desktop surface
              fr.vx *= Math.pow(0.18, dt);
              fr.rot += fr.vRot * dt;
              fr.vRot *= Math.pow(0.12, dt);
              // Ease upright neatly as it slows to a stop so icon transition is seamless!
              if (Math.abs(fr.vx) < 18) {
                fr.rot += (0 - fr.rot) * Math.min(1, dt * 7.5);
              }

              // Wet trail on taskbar directly beneath rolling fruit
              const ix = Math.round(fr.ovX);
              if (ix >= 0 && ix < pw) {
                wet[ix] = Math.min(1, wet[ix] + dt * 1.4);
              }

              // Completely stopped -> transform seamlessly into the real Windows 2000 desktop icon!
              if (Math.abs(fr.vx) < 2.2 && fr.ovY >= restY - 0.5 && Math.abs(fr.vy) < 2) {
                fr.stage = 'done';
                const screenCenterX = Math.round(fr.ovX * OVERFLOW_PIXEL_SCALE);
                const screenTopY = Math.round((floorY - 26) * OVERFLOW_PIXEL_SCALE);
                onFruitLandedRef.current?.({
                  kind: fr.kind,
                  x: Math.max(96, Math.min(hostW - 84, screenCenterX - 37)),
                  y: Math.max(40, Math.min(hostH - 96, screenTopY)),
                });
                continue;
              }
            }

            // Draw the PixelCore fruit sprite on the desktop overlay canvas
            if (sp) {
              octx.save();
              octx.translate(Math.round(fr.ovX), Math.round(fr.ovY));
              octx.rotate(fr.rot);
              octx.imageSmoothingEnabled = false;
              octx.drawImage(
                isNight ? sp.night : sp.day,
                -Math.round(iconOvSize * 0.5),
                -Math.round(iconOvSize * 0.5),
                iconOvSize,
                iconOvSize
              );
              octx.restore();
            }
          }
        }
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [portalTarget]);

  return (
    <div
      className="flex flex-col h-full bg-[var(--w2k-face)] text-[var(--w2k-window-text)] select-none relative"
      onMouseDown={() => setActiveMenu(null)}
    >
      {/* Classic Windows 2000 Menu Bar */}
      <div
        className="flex items-center gap-0.5 px-1 py-[1px] border-b border-[var(--w2k-shadow)] bg-[var(--w2k-face)] text-[11px] shrink-0 relative z-20"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="relative">
          <button
            type="button"
            className={`px-1.5 py-[1px] cursor-default border-0 ${
              activeMenu === 'scene'
                ? 'bg-[var(--w2k-selection-bg)] text-[var(--w2k-selection-text)]'
                : 'bg-transparent hover:bg-[var(--w2k-selection-bg)] hover:text-[var(--w2k-selection-text)]'
            }`}
            onClick={() => setActiveMenu(activeMenu === 'scene' ? null : 'scene')}
          >
            场景(S)
          </button>
          {activeMenu === 'scene' && (
            <div className="w2k-menu-popup absolute left-0 top-full w-[156px] z-30">
              <button
                type="button"
                className="w-full text-left px-3 py-1 text-[11px] hover:bg-[var(--w2k-selection-bg)] hover:text-[var(--w2k-selection-text)] bg-transparent border-0"
                onClick={() => {
                  simRef.current.scrollX = 0;
                  simRef.current.scrollVel = 0;
                  setActiveMenu(null);
                }}
              >
                居中视角
              </button>
              <button
                type="button"
                className="w-full text-left px-3 py-1 text-[11px] hover:bg-[var(--w2k-selection-bg)] hover:text-[var(--w2k-selection-text)] bg-transparent border-0"
                onClick={() => {
                  setAutoDrift((v) => !v);
                  setActiveMenu(null);
                }}
              >
                {autoDrift ? '✓ ' : '　'}自动缓缓巡游
              </button>
              <div className="w2k-menu-sep" />
              <button
                type="button"
                className="w-full text-left px-3 py-1 text-[11px] hover:bg-[var(--w2k-selection-bg)] hover:text-[var(--w2k-selection-text)] bg-transparent border-0"
                onClick={() => {
                  setActiveMenu(null);
                  onClose?.();
                }}
              >
                退出(X)
              </button>
            </div>
          )}
        </div>

        <div className="relative">
          <button
            type="button"
            className={`px-1.5 py-[1px] cursor-default border-0 ${
              activeMenu === 'water'
                ? 'bg-[var(--w2k-selection-bg)] text-[var(--w2k-selection-text)]'
                : 'bg-transparent hover:bg-[var(--w2k-selection-bg)] hover:text-[var(--w2k-selection-text)]'
            }`}
            onClick={() => setActiveMenu(activeMenu === 'water' ? null : 'water')}
          >
            水流(W)
          </button>
          {activeMenu === 'water' && (
            <div className="w2k-menu-popup absolute left-0 top-full w-[176px] z-30">
              <button
                type="button"
                className="w-full text-left px-3 py-1 text-[11px] hover:bg-[var(--w2k-selection-bg)] hover:text-[var(--w2k-selection-text)] bg-transparent border-0"
                onClick={() => {
                  setDesktopOverflow((v) => !v);
                  setActiveMenu(null);
                }}
              >
                {desktopOverflow ? '✓ ' : '　'}池水溢出到桌面
              </button>
              <div className="w2k-menu-sep" />
              {(['gentle', 'rich', 'surge'] as FlowStrength[]).map((lv) => (
                <button
                  key={lv}
                  type="button"
                  className="w-full text-left px-3 py-1 text-[11px] hover:bg-[var(--w2k-selection-bg)] hover:text-[var(--w2k-selection-text)] bg-transparent border-0"
                  onClick={() => {
                    setFlowStrength(lv);
                    setActiveMenu(null);
                  }}
                >
                  {flowStrength === lv ? '● ' : '　'}
                  {lv === 'gentle' ? '微澜细流' : lv === 'rich' ? '丰沛清泉' : '奔涌飞瀑'}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="relative">
          <button
            type="button"
            className={`px-1.5 py-[1px] cursor-default border-0 ${
              activeMenu === 'parallax'
                ? 'bg-[var(--w2k-selection-bg)] text-[var(--w2k-selection-text)]'
                : 'bg-transparent hover:bg-[var(--w2k-selection-bg)] hover:text-[var(--w2k-selection-text)]'
            }`}
            onClick={() => setActiveMenu(activeMenu === 'parallax' ? null : 'parallax')}
          >
            视差(P)
          </button>
          {activeMenu === 'parallax' && (
            <div className="w2k-menu-popup absolute left-0 top-full w-[166px] z-30">
              <button
                type="button"
                className="w-full text-left px-3 py-1 text-[11px] hover:bg-[var(--w2k-selection-bg)] hover:text-[var(--w2k-selection-text)] bg-transparent border-0"
                onClick={() => {
                  setMouseParallax((v) => !v);
                  setActiveMenu(null);
                }}
              >
                {mouseParallax ? '✓ ' : '　'}鼠标景深跟随
              </button>
              <div className="w2k-menu-sep" />
              <button
                type="button"
                className="w-full text-left px-3 py-1 text-[11px] hover:bg-[var(--w2k-selection-bg)] hover:text-[var(--w2k-selection-text)] bg-transparent border-0"
                onClick={() => {
                  setParallaxDepth('standard');
                  setActiveMenu(null);
                }}
              >
                {parallaxDepth === 'standard' ? '● ' : '　'}标准 6 层视差
              </button>
              <button
                type="button"
                className="w-full text-left px-3 py-1 text-[11px] hover:bg-[var(--w2k-selection-bg)] hover:text-[var(--w2k-selection-text)] bg-transparent border-0"
                onClick={() => {
                  setParallaxDepth('deep');
                  setActiveMenu(null);
                }}
              >
                {parallaxDepth === 'deep' ? '● ' : '　'}增强 6 层景深
              </button>
            </div>
          )}
        </div>

        <div className="relative">
          <button
            type="button"
            className={`px-1.5 py-[1px] cursor-default border-0 ${
              activeMenu === 'help'
                ? 'bg-[var(--w2k-selection-bg)] text-[var(--w2k-selection-text)]'
                : 'bg-transparent hover:bg-[var(--w2k-selection-bg)] hover:text-[var(--w2k-selection-text)]'
            }`}
            onClick={() => setActiveMenu(activeMenu === 'help' ? null : 'help')}
          >
            帮助(H)
          </button>
          {activeMenu === 'help' && (
            <div className="w2k-menu-popup absolute left-0 top-full w-[148px] z-30">
              <button
                type="button"
                className="w-full text-left px-3 py-1 text-[11px] hover:bg-[var(--w2k-selection-bg)] hover:text-[var(--w2k-selection-text)] bg-transparent border-0"
                onClick={() => {
                  setShowHelpDialog(true);
                  setActiveMenu(null);
                }}
              >
                关于提基石泉...
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Pure Full-Bleed 2D PixelCore Deferred-Lit Viewport + Original Bottom Mossy Rock Rim */}
      <div className="flex-1 min-h-0 p-[3px] flex flex-col">
        <div
          ref={viewportWrapRef}
          className={`flex-1 min-h-[220px] win2k-sunken relative overflow-hidden ${
            timeMode === 'night' ? 'bg-[#121933]' : 'bg-[#4CC4CA]'
          }`}
        >
          <canvas
            ref={sceneCanvasRef}
            data-testid="tiki-cascade-canvas"
            className="w-full h-full block cursor-grab active:cursor-grabbing"
            style={{ imageRendering: 'pixelated' }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerLeave}
            onWheel={handleWheel}
          />
        </div>
      </div>

      {showHelpDialog && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/25">
          <div className="w2k-window-frame w-[310px] p-[2px] bg-[var(--w2k-face)]">
            <div className="w2k-titlebar flex items-center justify-between px-1.5 py-[2px] text-[11px] font-bold">
              <span>关于提基石泉</span>
              <button
                type="button"
                className="w2k-win-btn text-[10px]"
                onClick={() => setShowHelpDialog(false)}
              >
                ×
              </button>
            </div>
            <div className="p-3 text-[11px] space-y-2 leading-relaxed">
              <div className="font-bold">提基石泉 (Tiki Cascade) v2.0</div>
              <p>
                16/32-bit 2D 延迟光照像素视差景观：包含 6 尊精雕远古石像、动态水光焦散与 4 层水色分层泻湖、岩石漂木麻绳提基灯笼、原生前岸火山岩沿，以及桌面溢流像素瀑布与底栏智能水渍物理效果。
              </p>
              <p>
                · 在画面上左右拖动或滚动滚轮：平移多层视差画卷
                <br />
                · 点击任意石像：增强该石像正面喷泉水压
                <br />
                · 按 N 键：手动切换白天 / 夜晚余晖（默认随本地真实时间自动切换）
                <br />
                · 拖动窗口：溢流瀑布携带惯性跟随，并在原处留下逐渐风干的水渍
              </p>
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  className="w2k-btn px-4 py-0.5 text-[11px]"
                  onClick={() => setShowHelpDialog(false)}
                >
                  确定
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 100% Crisp 2D Realistic Pixel-Art Desktop Waterfall & DOM-Aware Wet-Taskbar Portal */}
      {portalTarget &&
        createPortal(
          <canvas
            ref={overlayCanvasRef}
            data-testid="tiki-cascade-desktop-overflow"
            className="pointer-events-none select-none"
            style={{
              position: 'fixed',
              inset: 0,
              width: '100%',
              height: '100%',
              imageRendering: 'pixelated',
              zIndex: windowZIndex + 1,
            }}
          />,
          portalTarget
        )}
    </div>
  );
};
