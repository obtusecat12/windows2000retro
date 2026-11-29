import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import layer0SkyUrl from '../../assets/images/tiki_cascade/tc_layer0_sky.png';
import layer1FarPalmsUrl from '../../assets/images/tiki_cascade/tc_layer1_far_palms.png';
import layer2Pool1Url from '../../assets/images/tiki_cascade/tc_layer2_pool1.png';
import layer3Pool2HeroUrl from '../../assets/images/tiki_cascade/tc_layer3_pool2_hero.png';
import layer4Pool3Url from '../../assets/images/tiki_cascade/tc_layer4_pool3.png';
import layer5Pool4FrontUrl from '../../assets/images/tiki_cascade/tc_layer5_pool4_front.png';
import layerLayoutJson from '../../assets/images/tiki_cascade/layerLayout.json';
import mask2Url from '../../assets/images/tiki_cascade/tc_mask2.png';
import mask3Url from '../../assets/images/tiki_cascade/tc_mask3.png';
import mask4Url from '../../assets/images/tiki_cascade/tc_mask4.png';
import mask5Url from '../../assets/images/tiki_cascade/tc_mask5.png';

interface ShoreDef {
  x0: number;
  x1: number;
  y: number;
}

interface LayerDef {
  file: string;
  width: number;
  height: number;
  parallax: number;
  poolWater?: { y0: number; y1: number };
  shores?: ShoreDef[];
}

interface SpoutDef {
  id: string;
  layerIndex: number;
  x: number;
  y: number;
  splashY: number;
  scale: number;
  arcSpread: number;
}

interface SpillwayDef {
  x0: number;
  x1: number;
  cx: number;
}

interface LayoutData {
  virtualHeight: number;
  layers: LayerDef[];
  spouts: SpoutDef[];
  spillways: SpillwayDef[];
}

const LAYOUT = layerLayoutJson as LayoutData;
const LAYER_URLS = [
  layer0SkyUrl,
  layer1FarPalmsUrl,
  layer2Pool1Url,
  layer3Pool2HeroUrl,
  layer4Pool3Url,
  layer5Pool4FrontUrl,
];

const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

const MASK_URLS: Record<number, string> = {
  2: mask2Url,
  3: mask3Url,
  4: mask4Url,
  5: mask5Url,
};

// Per-tier sunlit caustic web (水光网纹) parameters: farther tiers get smaller cells & softer light
interface CausticTier {
  cell: number; // Voronoi cell size in layer pixels (horizontal)
  squash: number; // perspective foreshortening (cells look flatter lying on the water)
  speed: number; // cell-point wobble speed
  driftX: number; // slow horizontal drift (px/s)
  softA: number; // alpha of soft web halo
  hiA: number; // alpha of bright web core
}
const CAUSTIC_TIERS: Record<number, CausticTier> = {
  2: { cell: 9, squash: 2.6, speed: 0.9, driftX: 2.2, softA: 70, hiA: 150 },
  3: { cell: 12, squash: 2.4, speed: 1.0, driftX: -3.0, softA: 84, hiA: 175 },
  4: { cell: 15, squash: 2.3, speed: 1.1, driftX: 3.6, softA: 92, hiA: 190 },
  5: { cell: 19, squash: 2.1, speed: 1.2, driftX: -4.2, softA: 100, hiA: 205 },
};
const CAUSTIC_GRID_X = 64;
const CAUSTIC_GRID_Y = 16;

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

// Mint-turquoise pixel waterfall palette (matches restored lagoon palette)
const WF_DEEP: [number, number, number, number] = [30, 164, 176, 196];
const WF_MID: [number, number, number, number] = [70, 208, 204, 222];
const WF_LIGHT: [number, number, number, number] = [148, 238, 228, 234];
const WF_FOAM_C: [number, number, number, number] = [212, 252, 244, 244];
const WF_WHITE: [number, number, number, number] = [255, 255, 255, 252];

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

interface TikiCascadeAppProps {
  windowZIndex?: number;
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
  const [imagesReady, setImagesReady] = useState(false);

  const imgsRef = useRef<HTMLImageElement[]>([]);
  const masksRef = useRef<Record<number, { w: number; h: number; data: Uint8Array }>>({});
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

  const simRef = useRef({
    scrollX: 0,
    scrollVel: 0,
    mouseNormX: 0,
    mouseNormY: 0,
    smoothMouseX: 0,
    smoothMouseY: 0,
    isDraggingPan: false,
    dragLastClientX: 0,
    spoutBoosts: {} as Record<string, number>,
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
  });

  useEffect(() => {
    if (typeof document === 'undefined') return;
    setPortalTarget(document.body);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loaded: HTMLImageElement[] = [];
    let count = 0;
    const maskEntries = Object.entries(MASK_URLS);
    const total = LAYER_URLS.length + maskEntries.length;
    const done = () => {
      count += 1;
      if (count === total && !cancelled) {
        imgsRef.current = loaded;
        setImagesReady(true);
      }
    };
    LAYER_URLS.forEach((url, idx) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        if (cancelled) return;
        loaded[idx] = img;
        done();
      };
      img.src = url;
    });
    maskEntries.forEach(([key, url]) => {
      const img = new Image();
      img.onload = () => {
        if (cancelled) return;
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        const cctx = c.getContext('2d');
        if (cctx) {
          cctx.drawImage(img, 0, 0);
          const src = cctx.getImageData(0, 0, img.width, img.height).data;
          const data = new Uint8Array(img.width * img.height);
          for (let i = 0; i < data.length; i++) data[i] = src[i * 4] > 127 ? 1 : 0;
          masksRef.current[Number(key)] = { w: img.width, h: img.height, data };
        }
        done();
      };
      img.onerror = () => done();
      img.src = url;
    });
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

  const getLayerOffset = useCallback(
    (layerIdx: number, vw: number, baseScrollX: number, mouseX: number, mouseY: number) => {
      const def = LAYOUT.layers[layerIdx];
      const pMult = settingsRef.current.parallaxMult;
      const p = def.parallax * pMult;
      const maxTravel = Math.max(0, (def.width - vw) * 0.5);
      const desiredShift = (baseScrollX + mouseX * 36) * p;
      const clampedShift = Math.max(-maxTravel, Math.min(maxTravel, desiredShift));
      const drawX = (vw - def.width) * 0.5 - clampedShift;
      const drawY = -mouseY * 2.6 * def.parallax;
      return { drawX, drawY };
    },
    []
  );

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
      const vx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * canvas.width;
      const vy = ((e.clientY - rect.top) / Math.max(1, rect.height)) * canvas.height;
      for (const sp of LAYOUT.spouts) {
        const { drawX, drawY } = getLayerOffset(
          sp.layerIndex,
          canvas.width,
          sim.scrollX,
          sim.smoothMouseX,
          sim.smoothMouseY
        );
        const sx = drawX + sp.x;
        const sy = drawY + sp.y;
        if (Math.hypot(vx - sx, vy - sy) < 30 * sp.scale) {
          sim.spoutBoosts[sp.id] = 1.0;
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
      const scaleX = canvas.width / Math.max(1, rect.width);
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
    if (!imagesReady) return;
    let rafId = 0;
    let lastTs = performance.now();
    const VH = LAYOUT.virtualHeight;

    // ---- Live Voronoi caustic web (水光网纹) -----------------------------------
    // Each tier owns a periodic grid of wobbling feature points; per pixel we take
    // the classic cellular F2 - F1 distance: thin bright ridges = interconnected
    // sunlight caustic net. Two octaves (big net + finer secondary net) make it
    // look like real pool light rather than a repeating stamp.
    const cellHash = new Float32Array(CAUSTIC_GRID_X * CAUSTIC_GRID_Y * 4);
    {
      const rnd = mulberry32(90210);
      for (let i = 0; i < cellHash.length; i++) cellHash[i] = rnd();
    }
    const ptsA = new Float32Array(CAUSTIC_GRID_X * CAUSTIC_GRID_Y * 2);
    const ptsB = new Float32Array(CAUSTIC_GRID_X * CAUSTIC_GRID_Y * 2);
    const updatePoints = (pts: Float32Array, t: number, speed: number, salt: number) => {
      const n = CAUSTIC_GRID_X * CAUSTIC_GRID_Y;
      for (let i = 0; i < n; i++) {
        const h0 = cellHash[(i * 4 + salt) % cellHash.length];
        const h1 = cellHash[(i * 4 + 1 + salt) % cellHash.length];
        const h2 = cellHash[(i * 4 + 2 + salt) % cellHash.length];
        const sp = speed * (0.6 + h2 * 0.8);
        pts[i * 2] = 0.5 + 0.36 * Math.sin(t * sp + h0 * 6.283) + (h1 - 0.5) * 0.2;
        pts[i * 2 + 1] = 0.5 + 0.36 * Math.cos(t * sp * 0.83 + h1 * 6.283) + (h0 - 0.5) * 0.2;
      }
    };
    const voronoiRidge = (pts: Float32Array, wx: number, wy: number): number => {
      const ix = Math.floor(wx);
      const iy = Math.floor(wy);
      let f1 = 9;
      let f2 = 9;
      for (let oy = -1; oy <= 1; oy++) {
        const cy = iy + oy;
        const gy = ((cy % CAUSTIC_GRID_Y) + CAUSTIC_GRID_Y) % CAUSTIC_GRID_Y;
        for (let ox = -1; ox <= 1; ox++) {
          const cx = ix + ox;
          const gx = ((cx % CAUSTIC_GRID_X) + CAUSTIC_GRID_X) % CAUSTIC_GRID_X;
          const k = (gy * CAUSTIC_GRID_X + gx) * 2;
          const dx = cx + pts[k] - wx;
          const dy = cy + pts[k + 1] - wy;
          const d = dx * dx + dy * dy;
          if (d < f1) {
            f2 = f1;
            f1 = d;
          } else if (d < f2) {
            f2 = d;
          }
        }
      }
      return Math.sqrt(f2) - Math.sqrt(f1);
    };
    const causticCanvas = document.createElement('canvas');
    let causticData: ImageData | null = null;

    const drawCausticWeb = (
      ctx: CanvasRenderingContext2D,
      li: number,
      vw: number,
      drawX: number,
      drawY: number,
      y0: number,
      y1: number,
      t: number
    ) => {
      const tier = CAUSTIC_TIERS[li];
      const mask = masksRef.current[li];
      if (!tier || !mask) return;
      const sy0 = Math.max(0, Math.round(y0 + drawY));
      const sy1 = Math.min(VH, Math.round(y1 + drawY));
      const bh = sy1 - sy0;
      if (bh <= 0) return;
      if (causticCanvas.width !== vw || causticCanvas.height < 64) {
        causticCanvas.width = vw;
        causticCanvas.height = 64;
        causticData = null;
      }
      const cctx = causticCanvas.getContext('2d');
      if (!cctx) return;
      if (!causticData || causticData.width !== vw) causticData = cctx.createImageData(vw, 64);
      const buf = causticData.data;
      buf.fill(0);

      updatePoints(ptsA, t, tier.speed, li);
      updatePoints(ptsB, t * 1.3 + 17, tier.speed * 1.25, li + 2);
      const cellA = tier.cell;
      const cellB = tier.cell * 0.58;
      const driftA = t * tier.driftX;
      const driftB = -t * tier.driftX * 0.7 + 31;
      const rows = Math.min(64, bh);
      for (let r = 0; r < rows; r++) {
        const sy = sy0 + r;
        const ly = Math.round(sy - drawY);
        if (ly < 0 || ly >= mask.h) continue;
        // Fade in under the feathered shoreline & toward the far top edge of each tier
        const rowFade = Math.min(1, (ly - y0 + 1) / 4);
        if (rowFade <= 0) continue;
        const wyA = (ly * tier.squash) / cellA;
        const wyB = (ly * tier.squash) / cellB + 5.3;
        const rowOff = r * vw * 4;
        for (let sx = 0; sx < vw; sx++) {
          const lx = Math.round(sx - drawX);
          if (lx < 0 || lx >= mask.w || mask.data[ly * mask.w + lx] === 0) continue;
          // gentle domain wobble so the net breathes instead of sliding rigidly
          const wob = Math.sin(ly * 0.7 + t * 1.7 + lx * 0.05) * 0.6;
          const ra = voronoiRidge(ptsA, (lx + driftA + wob) / cellA, wyA);
          let a = 0;
          let hi = false;
          if (ra < 0.045) {
            a = tier.hiA;
            hi = true;
          } else if (ra < 0.1) {
            a = tier.softA;
          } else {
            const rb = voronoiRidge(ptsB, (lx + driftB - wob) / cellB, wyB);
            if (rb < 0.05) a = tier.softA * 0.75;
          }
          if (a <= 0) continue;
          const o = rowOff + sx * 4;
          buf[o] = hi ? 250 : 222;
          buf[o + 1] = 255;
          buf[o + 2] = hi ? 248 : 240;
          buf[o + 3] = Math.round(a * rowFade);
        }
      }
      cctx.putImageData(causticData, 0, 0, 0, 0, vw, rows);
      ctx.drawImage(causticCanvas, 0, 0, vw, rows, 0, sy0, vw, rows);
    };

    // Reusable pixel buffer for the organic desktop waterfall
    const fallCanvas = document.createElement('canvas');
    let fallData: ImageData | null = null;

    // Helper: draw a classic 16-bit 3-tone billowing pixel splash cloud puff (Metal Slug / Chrono Trigger style!)
    const drawPixelFoamPuff = (
      octx: CanvasRenderingContext2D,
      cx: number,
      cy: number,
      rx: number,
      ry: number,
      alphaScale: number
    ) => {
      const x0 = Math.round(cx - rx);
      const x1 = Math.round(cx + rx);
      const y0 = Math.round(cy - ry);
      const y1 = Math.round(cy + ry * 0.45);
      for (let py = y0; py <= y1; py++) {
        const ny = (py - cy) / Math.max(1, ry);
        for (let px = x0; px <= x1; px++) {
          const nx = (px - cx) / Math.max(1, rx);
          const d2 = nx * nx + ny * ny;
          if (d2 > 1.0) continue;
          // Crisp 3-tone shading: bright sunlit white dome top -> pale ice-cyan mid -> cool aqua underside
          if (ny < -0.22 || d2 < 0.32) {
            octx.fillStyle = `rgba(255, 255, 255, ${(0.95 * alphaScale).toFixed(2)})`;
          } else if (ny < 0.14) {
            octx.fillStyle = `rgba(204, 252, 244, ${(0.90 * alphaScale).toFixed(2)})`;
          } else {
            octx.fillStyle = `rgba(78, 210, 204, ${(0.84 * alphaScale).toFixed(2)})`;
          }
          octx.fillRect(px, py, 1, 1);
        }
      }
    };

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const t = now / 1000;

      const sim = simRef.current;
      const cfg = settingsRef.current;
      const imgs = imgsRef.current;
      const sceneCanvas = sceneCanvasRef.current;
      const wrapEl = viewportWrapRef.current;

      if (!sceneCanvas || !wrapEl || imgs.length < LAYOUT.layers.length) {
        rafId = requestAnimationFrame(renderFrame);
        return;
      }

      const wrapRect = wrapEl.getBoundingClientRect();
      const targetVW = Math.max(220, Math.min(480, Math.round((wrapRect.width / Math.max(1, wrapRect.height)) * VH)));
      if (sceneCanvas.width !== targetVW || sceneCanvas.height !== VH) {
        sceneCanvas.width = targetVW;
        sceneCanvas.height = VH;
      }
      const vw = sceneCanvas.width;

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

      for (const id of Object.keys(sim.spoutBoosts)) {
        sim.spoutBoosts[id] = Math.max(0, sim.spoutBoosts[id] - dt * 0.48);
      }

      // =====================================================================
      // PASS 1: 6-Layer Gradient-Separated 2D Pixel-Art Lagoons + 流光 + Ripples
      // =====================================================================
      const ctx = sceneCanvas.getContext('2d');
      if (ctx) {
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, vw, VH);

        for (let li = 0; li < LAYOUT.layers.length; li++) {
          const def = LAYOUT.layers[li];
          const img = imgs[li];
          const off = getLayerOffset(li, vw, sim.scrollX, sim.smoothMouseX, sim.smoothMouseY);
          const dx = Math.round(off.drawX);
          const dy = Math.round(off.drawY);

          ctx.drawImage(img, dx, dy);

          // A) Living sunlit Voronoi caustic web (水光网纹) confined to open water pixels
          if (def.poolWater) {
            drawCausticWeb(ctx, li, vw, dx, dy, def.poolWater.y0 - 3, def.poolWater.y1, t);
          }

          // B) Live Animated Shoreline Contact Ripples pulsing gently around every rock/statue island!
          if (def.shores) {
            for (const sh of def.shores) {
              const sx0 = Math.round(off.drawX + sh.x0);
              const sx1 = Math.round(off.drawX + sh.x1);
              if (sx1 < 0 || sx0 > vw) continue;
              const sy = Math.round(off.drawY + sh.y);
              const ripplePhase = (t * 0.85 + sh.x0 * 0.02) % 1;
              const dropOffset = 2 + Math.round(ripplePhase * 3);
              const alpha = Math.sin(ripplePhase * Math.PI) * 0.55;
              if (alpha > 0.08 && sy + dropOffset < VH) {
                ctx.fillStyle = `rgba(224, 255, 255, ${alpha.toFixed(2)})`;
                const step = 6;
                for (let x = Math.max(0, sx0 + 2); x < Math.min(vw, sx1 - 2); x += step) {
                  const segW = Math.min(3, sx1 - x);
                  if (((x + Math.floor(t * 4)) & 3) !== 0) {
                    ctx.fillRect(x, sy + dropOffset, segW, 1);
                  }
                }
              }
            }
          }

          // C) Front-facing spouting stone deities belonging to this tier!
          const layerSpouts = LAYOUT.spouts.filter((s) => s.layerIndex === li);
          for (const sp of layerSpouts) {
            const mx = Math.round(off.drawX + sp.x);
            const my = Math.round(off.drawY + sp.y);
            if (mx < -36 || mx > vw + 36) continue;

            const boost = sim.spoutBoosts[sp.id] ?? 0;
            const flow = cfg.flowMult * (1 + boost * 0.85);
            const targetSplashY = Math.round(off.drawY + sp.splashY + boost * 3);
            const jetH = Math.max(12, targetSplashY - my);
            const baseW = Math.max(2, Math.round(3.2 * sp.scale * Math.sqrt(flow)));
            const splashX = mx + Math.round(sp.arcSpread * 22);

            // Pixelated concentric foam splash rings
            for (let rIdx = 0; rIdx < 3; rIdx++) {
              const cycle = (t * (1.55 + boost * 0.7) + rIdx * 0.33 + sp.x * 0.01) % 1;
              const rx = Math.round((4 + cycle * 13) * sp.scale * Math.sqrt(flow));
              const ry = Math.max(1, Math.round(rx * 0.3));
              const alpha = (1 - cycle) * 0.78;
              ctx.fillStyle =
                rIdx === 0
                  ? `rgba(244, 255, 255, ${alpha.toFixed(2)})`
                  : `rgba(164, 248, 244, ${(alpha * 0.75).toFixed(2)})`;
              for (let a = 0; a < 16; a++) {
                const ang = (a / 16) * Math.PI * 2;
                ctx.fillRect(
                  Math.round(splashX + Math.cos(ang) * rx),
                  Math.round(targetSplashY + Math.sin(ang) * ry),
                  1,
                  1
                );
              }
            }

            // Frothy 3-tone pixel splash crown
            const crownR = Math.round((3.8 + Math.sin(t * 14 + sp.x) * 1.0) * sp.scale * flow);
            ctx.fillStyle = 'rgba(130, 236, 244, 0.88)';
            ctx.fillRect(splashX - crownR - 1, targetSplashY - 1, crownR * 2 + 2, 2);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
            ctx.fillRect(splashX - Math.max(1, crownR - 1), targetSplashY - 3, Math.max(2, (crownR - 1) * 2), 2);

            // Parabolic foreshortened pixel water jet
            const steps = Math.max(12, Math.round(jetH));
            for (let s = 0; s <= steps; s++) {
              const u = s / steps;
              const py = Math.round(my - Math.sin(u * Math.PI) * 2.4 * sp.scale * flow + u * u * jetH * 0.35 + u * jetH * 0.65);
              const px = Math.round(mx + sp.arcSpread * 22 * u + Math.sin(u * 9 - t * 18 + sp.x) * 0.55);
              const streamW = Math.max(2, Math.round(baseW * (0.72 + u * 0.88)));

              ctx.fillStyle = 'rgba(24, 158, 192, 0.84)';
              ctx.fillRect(px - Math.floor(streamW * 0.5) - 1, py, streamW + 2, 2);
              ctx.fillStyle = 'rgba(116, 236, 244, 0.92)';
              ctx.fillRect(px - Math.floor(streamW * 0.5), py, streamW, 2);

              const streakPulse = Math.sin(u * 14 - t * 24 + sp.x * 0.3);
              if (streakPulse > -0.15) {
                const hiW = Math.max(1, Math.floor(streamW * 0.45));
                ctx.fillStyle = streakPulse > 0.45 ? 'rgba(255, 255, 255, 0.96)' : 'rgba(218, 255, 254, 0.84)';
                ctx.fillRect(px - Math.floor(hiW * 0.5), py, hiW, 2);
              }
            }

            for (let d = 0; d < 6; d++) {
              const phase = (t * (2.6 + boost) + d * 0.17 + sp.x * 0.03) % 1;
              const side = (d % 2 === 0 ? 1 : -1) * (0.4 + (d % 3) * 0.35);
              const dxDrop = Math.round(splashX + side * phase * 11 * sp.scale * flow);
              const dyDrop = Math.round(targetSplashY - Math.sin(phase * Math.PI) * (6 + boost * 4) * sp.scale);
              ctx.fillStyle = phase < 0.5 ? 'rgba(255, 255, 255, 0.94)' : 'rgba(176, 252, 248, 0.68)';
              ctx.fillRect(dxDrop, dyDrop, 1, 1);
            }
          }

          // Outermost Pool (Layer 5): project natural open-water overflow channels between mossy rocks!
          if (li === LAYOUT.layers.length - 1) {
            const spillScreenList: Array<{ x0: number; x1: number; cx: number; y: number }> = [];
            const scaleToScreenX = wrapRect.width / Math.max(1, vw);
            const scaleToScreenY = wrapRect.height / VH;

            for (const sw of LAYOUT.spillways) {
              const sx0 = Math.round(off.drawX + sw.x0);
              const sx1 = Math.round(off.drawX + sw.x1);
              const clamped0 = Math.max(2, sx0);
              const clamped1 = Math.min(vw - 2, sx1);
              if (clamped1 - clamped0 < 10) continue;

              // Curved sunlit foam crest brimming right over the bottom edge
              const lipY = VH - 6;
              for (let x = clamped0; x < clamped1; x++) {
                const lx = x - Math.round(off.drawX);
                const edge = Math.min(x - clamped0, clamped1 - 1 - x);
                for (let ry = 0; ry < 6; ry++) {
                  const n = sampleTile(WF_FOAM, lx * 1.0, ry * 3 - t * 40);
                  // brighter, foamier as water accelerates toward the brink
                  const thr = 0.62 - ry * 0.06 + (edge < 3 ? -0.12 : 0);
                  if (n > thr + 0.18) ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
                  else if (n > thr) ctx.fillStyle = 'rgba(200, 252, 242, 0.82)';
                  else if (ry >= 3 && n > thr - 0.2) ctx.fillStyle = 'rgba(132, 236, 224, 0.6)';
                  else continue;
                  ctx.fillRect(x, lipY + ry, 1, 1);
                }
              }

              spillScreenList.push({
                x0: wrapRect.left + clamped0 * scaleToScreenX,
                x1: wrapRect.left + clamped1 * scaleToScreenX,
                cx: wrapRect.left + (clamped0 + clamped1) * 0.5 * scaleToScreenX,
                y: wrapRect.top + (VH - 2) * scaleToScreenY,
              });
            }
            sim.activeSpillways = spillScreenList;
          }
        }
      }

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

          // Measure live Windows 2000 taskbar & ALL interactive buttons/icons inside it!
          const taskbarEl = document.querySelector('footer[aria-label="任务栏"], .w2k-taskbar') as HTMLElement | null;
          const floorY = taskbarEl
            ? Math.round(taskbarEl.getBoundingClientRect().top / OVERFLOW_PIXEL_SCALE)
            : ph - 14;

          const zones: TaskbarZone[] = [];
          if (taskbarEl) {
            const items = taskbarEl.querySelectorAll('button, [role="button"], .w2k-tray');
            items.forEach((el) => {
              const r = el.getBoundingClientRect();
              if (r.width < 4 || r.height < 4) return;
              // Narrow square buttons (~18-28px wide) are Quick Launch / Tray icons; wider buttons carry text!
              const isIcon = r.width <= 30;
              zones.push({
                x0: Math.round(r.left / OVERFLOW_PIXEL_SCALE),
                y0: Math.round(r.top / OVERFLOW_PIXEL_SCALE),
                x1: Math.round(r.right / OVERFLOW_PIXEL_SCALE),
                y1: Math.round(r.bottom / OVERFLOW_PIXEL_SCALE),
                kind: isIcon ? 'icon-btn' : 'text-btn',
              });
            });
          }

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
                      fbuf[o] = 224;
                      fbuf[o + 1] = 254;
                      fbuf[o + 2] = 248;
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
                    if (foamLip > 0.44) col = WF_WHITE;
                    else if (foamLip > 0.26) col = WF_FOAM_C;
                    else col = WF_LIGHT;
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
                      col = WF_WHITE;
                    } else if (foamScore > 0.67 || (bodyN > 0.67 && fineN > 0.55)) {
                      col = WF_FOAM_C;
                    } else if (density > 0.52) {
                      col = WF_LIGHT;
                    } else if (density > 0.36) {
                      if (0.86 > bayer) col = WF_MID;
                    } else {
                      if (0.72 > bayer) col = WF_DEEP;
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
              drawPixelFoamPuff(octx, px, floorY - 1.8 - nB * 2.8, radX, radY, 0.96);
            }

            // Subtle rising pixel mist halo around the impact zone
            const mistSpan = Math.round(width * 1.15);
            for (let mx = -mistSpan; mx <= mistSpan; mx += 2) {
              const mVal = sampleTile(WF_MIST, mx + 48, t * 28);
              if (mVal > 0.60) {
                const lift = Math.round((mVal - 0.60) * 30);
                const distFade = 1 - Math.abs(mx) / Math.max(1, mistSpan);
                if (distFade > 0.12) {
                  octx.fillStyle =
                    mVal > 0.78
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
        }
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [imagesReady, portalTarget, getLayerOffset]);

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

      {/* Pure Full-Bleed 2D Realistic Pixel-Art 6-Layer Parallax Viewport */}
      <div className="flex-1 min-h-0 p-[3px] flex flex-col">
        <div
          ref={viewportWrapRef}
          className="flex-1 min-h-[220px] win2k-sunken bg-[#4CC4CA] relative overflow-hidden"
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
              <div className="font-bold">提基石泉 (Tiki Cascade) v1.0</div>
              <p>
                6 层 2D 写实像素视差景观：包含 5 种不同造型的远古石像、水面倒影与石岸涟漪、4 层水色自然渐变泻湖，以及经典街机像素三层结构瀑布与底栏智能水渍物理效果。
              </p>
              <p>
                · 在画面上左右拖动或滚动滚轮：平移 6 层视差画卷
                <br />
                · 点击任意石像：增强该石像正面喷泉水压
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
