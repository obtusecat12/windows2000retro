import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import rainforestGlbUrl from '../assets/models/palm_bath_rainforest.glb?url';
import bathmatGlbUrl from '../assets/models/palm_bath_bathmat.glb?url';
import planterGlbUrl from '../assets/models/palm_bath_planter.glb?url';
import clutterGlbUrl from '../assets/models/palm_bath_clutter.glb?url';
import {
  BATH_ROOM_DIMS,
  PalmBathAtmosphere,
  PalmBathBakedMaps,
} from './palmBathRadiosityBaker';
import {
  createEmeraldLiquidMaterial,
  createLouverLightShaftMaterial,
  createRainforestLayerMaterial,
  createSurfaceFogMaterial,
  createVolumetricSteamMaterial,
  createWaterStreamMaterial,
} from './palmBathShaders';
import { PalmBathTextureSet } from './palmBathTextures';
import {
  PalmBathMaterialLibrary,
  ensureLightmapUvChannel,
  injectVolumeGi,
} from './palmBathMaterials';
import {
  bakeLocalPropLighting,
  buildArtisanSoapOnDish,
  buildDetailedBathCaddy,
  buildEssentialOilDropper,
  buildHandwashPumpBottle,
  buildSculptedRubberDucky,
  buildShellSinkBrassFaucet,
  createScallopedShellSinkGeometry,
} from './palmBathHeroProps';

export type PalmBathInteractiveId =
  | 'tub-faucet'
  | 'sink-faucet'
  | 'shutters'
  | 'ducky'
  | 'caddy'
  | 'monstera'
  | 'sconce';

export type PalmBathCameraPreset =
  | 'default'
  | 'tub-water'
  | 'vanity-sink'
  | 'caddy-ducky'
  | 'brass-faucet'
  | 'monstera'
  | 'window-rainforest';

export interface PalmBathRuntimeState {
  atmosphere: PalmBathAtmosphere;
  shutterOpenTarget: number; // 0 or 1
  tubFlowOn: boolean;
  sinkFlowOn: boolean;
  candleOn: boolean;
  sconceOn?: boolean;
  duckyPulse: number; // decays 1 -> 0 after click
  monsteraRustle: number; // decays 1 -> 0 after click
  hoveredId: PalmBathInteractiveId | null;
  giInspect: boolean;
}

interface HighlightableEntry {
  mat: THREE.MeshStandardMaterial;
  baseEmissive: THREE.Color;
  baseIntensity: number;
}

interface LouverShutterRig {
  leftPivot: THREE.Group;
  rightPivot: THREE.Group;
  slats: THREE.Mesh[];
}

export interface PalmBathSceneController {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  interactiveMeshes: THREE.Object3D[];
  applyBakedMaps: (maps: PalmBathBakedMaps) => void;
  setGiInspect: (enabled: boolean) => void;
  setCameraPreset: (preset: PalmBathCameraPreset) => void;
  getInteractiveAnchorWorld: (id: PalmBathInteractiveId) => THREE.Vector3;
  update: (dt: number, elapsed: number, state: PalmBathRuntimeState) => void;
  dispose: () => void;
}

/**
 * Ensures geometry has BOTH `uv1` (Three.js r152+ lightMap channel=1) and `uv2` attributes.
 */
function ensureUv2(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  if (geo.attributes.uv) {
    if (!geo.attributes.uv1) {
      geo.setAttribute('uv1', geo.attributes.uv.clone());
    }
    if (!geo.attributes.uv2) {
      geo.setAttribute('uv2', geo.attributes.uv.clone());
    }
  }
  return geo;
}

/**
 * Builds a single-quad wall segment whose `uv2` maps accurately into the full back-wall lightmap `[0..1] x [0..1]`,
 * and whose `uv` tiles ceramic/teak textures at physical meter scale.
 */
function createMappedWallRect(
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  totalHalfW: number,
  totalH: number,
  tileRepeatPerMeter = 1.15,
): THREE.BufferGeometry {
  const w = x1 - x0;
  const h = y1 - y0;
  const geo = new THREE.PlaneGeometry(w, h, 1, 1);
  // Tileable albedo UV scaled in world meters so grout joints stay uniform across all wall pieces
  const u0 = (x0 + totalHalfW) * tileRepeatPerMeter;
  const u1 = (x1 + totalHalfW) * tileRepeatPerMeter;
  const v0 = y0 * tileRepeatPerMeter;
  const v1 = y1 * tileRepeatPerMeter;
  geo.setAttribute(
    'uv',
    new THREE.Float32BufferAttribute([u0, v1, u1, v1, u0, v0, u1, v0], 2),
  );
  // Lightmap uv1 (Three.js r152+ channel=1) & uv2 mapped strictly into normalized full back-wall space
  const lu0 = (x0 + totalHalfW) / (totalHalfW * 2);
  const lu1 = (x1 + totalHalfW) / (totalHalfW * 2);
  const lv0 = y0 / totalH;
  const lv1 = y1 / totalH;
  const lmArr = [lu0, lv1, lu1, lv1, lu0, lv0, lu1, lv0];
  geo.setAttribute('uv1', new THREE.Float32BufferAttribute(lmArr, 2));
  geo.setAttribute('uv2', new THREE.Float32BufferAttribute(lmArr, 2));
  return geo;
}

/**
 * High-craft sculpted Victorian cast-iron enamel clawfoot bathtub hull (96x20):
 *  - Thick double-stepped rolled lip + recessed under-rim neck groove
 *  - Subtle asymmetric slipper-back headrest rise on the right (+X) & sturdy tap-end on the left (-X)
 *  - Lower cast-iron belly molding rib & gentle hand-cast organic micro-undulation (zero sterile CAD perfection!)
 */
function createVictorianTubHullGeometry(
  halfLen: number,
  halfWid: number,
  height: number,
): THREE.BufferGeometry {
  const segU = 96;
  // Cross-section profile: [radialScale, yNorm] from inner floor -> inner wall -> stepped rolled lip -> neck groove -> sculpted belly -> cast-iron lower rib -> base
  const profile: Array<[number, number]> = [
    [0.02, 0.078],
    [0.58, 0.084],
    [0.74, 0.118],
    [0.83, 0.215],
    [0.885, 0.365],
    [0.922, 0.515],
    [0.950, 0.625],
    [0.978, 0.674], // inner rolled rim shoulder
    [1.028, 0.692], // top crest of thick rolled cast-iron lip
    [1.076, 0.672], // outer rolled lip swell
    [1.072, 0.632], // underside of rolled lip
    [1.012, 0.604], // crisp recessed neck groove beneath rolled rim!
    [1.022, 0.562], // upper shoulder molding below groove
    [0.996, 0.435], // sculpted outer cast-iron wall
    [0.958, 0.285],
    [0.902, 0.175], // subtle cast-iron lower belly rib
    [0.848, 0.122],
    [0.715, 0.064],
    [0.420, 0.052],
    [0.02, 0.048],
  ];

  const rings = profile.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r < rings; r++) {
    const [radScale, py] = profile[r];
    const v = r / (rings - 1);
    const isOuterWall = r >= 10 && r <= 17;
    const isRim = r >= 7 && r <= 11;
    for (let i = 0; i <= segU; i++) {
      const u = i / segU;
      const th = u * Math.PI * 2;
      const c = Math.cos(th);
      const s = Math.sin(th);
      // Classic antique stadium-oval footprint with slightly fuller shoulders
      const superX = Math.sign(c) * Math.pow(Math.abs(c), 0.84);
      const superZ = Math.sign(s) * Math.pow(Math.abs(s), 0.90);

      // Graceful asymmetric slipper-back rise on +X headrest end & subtle shoulder flare
      const yFrac = Math.max(0, (py - 0.24) / 0.45);
      const headBackLift = c > 0 ? 1.0 + 0.088 * Math.pow(c, 1.35) * yFrac : 1.0;
      const sideSwell = 1.0 + 0.018 * Math.abs(s) * Math.sin(yFrac * Math.PI);

      // Subtle hand-cast cast-iron micro irregularity (breaks sterile mathematical perfection!)
      const wobbleAmp = isOuterWall ? 0.0042 : isRim ? 0.0022 : 0.0014;
      const castWobble =
        (Math.sin(th * 5.0 + py * 9.0) * 0.55 +
          Math.cos(th * 9.0 - py * 14.0) * 0.30 +
          Math.sin(th * 13.0 + py * 6.0) * 0.15) *
        wobbleAmp;

      const x = superX * halfLen * radScale + c * castWobble;
      const z = superZ * halfWid * radScale * sideSwell + s * castWobble;
      const y = (py / 0.692) * height * headBackLift + castWobble * 0.45;
      positions.push(x, y, z);
      uvs.push(u * 2.8, v * 1.6);
    }
  }

  const stride = segU + 1;
  for (let r = 0; r < rings - 1; r++) {
    for (let i = 0; i < segU; i++) {
      const a = r * stride + i;
      const b = a + 1;
      const c = (r + 1) * stride + i;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('uv1', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('uv2', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Smoothly curved 3D oval water surface conforming cleanly to the inside of the tub or vanity sink.
 */
function createOvalWaterGeometry(halfLen: number, halfWid: number, segs = 36): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(halfLen * 2, halfWid * 2, segs, Math.round(segs * 0.7));
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i) / halfLen; // -1..1
    const ny = pos.getY(i) / halfWid; // -1..1
    // Map square grid smoothly onto an ellipse/superellipse with zero pinched poles
    const ex = nx * Math.sqrt(Math.max(0, 1 - 0.5 * ny * ny));
    const ey = ny * Math.sqrt(Math.max(0, 1 - 0.5 * nx * nx));
    pos.setX(i, ex * halfLen);
    pos.setY(i, ey * halfWid);
    uv.setXY(i, ex * 0.5 + 0.5, ey * 0.5 + 0.5);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Curved 3D sculpted leaf blade geometry for realistic Monstera deliciosa leaves (never stiff flat billboards!).
 */
function createCurvedLeafGeometry(width: number, length: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, length, 8, 12);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  // Shift origin so stem attachment base sits at (0, 0, 0) and blade extends along +Y
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const yOrig = pos.getY(i) + length * 0.5; // 0..length
    const t = yOrig / length; // 0 at base, 1 at tip
    const nx = x / (width * 0.5); // -1..1
    // Graceful botanical arch drooping toward the tip + subtle V-trough cupping along central midrib
    const archZ = Math.sin(t * Math.PI) * 0.08 * length - t * t * 0.20 * length;
    const cupZ = Math.abs(nx) * 0.055 * width * Math.sin(t * Math.PI);
    pos.setXYZ(i, x, yOrig, archZ + cupZ);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Continuous elliptical airfoil cross-section for 3D louvered shutter slats (replaces flat sharp boxes).
 */
function createAirfoilSlatGeometry(slatW: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const rx = 0.032; // depth along Z
  const ry = 0.0085; // thickness along Y
  const segs = 16;
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const px = Math.cos(a) * rx;
    const py = Math.sin(a) * ry;
    if (i === 0) shape.moveTo(px, py);
    else shape.lineTo(px, py);
  }
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: slatW,
    bevelEnabled: false,
    curveSegments: 12,
  });
  geo.center();
  // Rotate so extrusion length aligns along X and airfoil depth aligns along Z
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Continuous classical Ogee (S-curve) chair-rail molding extruded along X with smooth specular highlights.
 */
function createOgeeMoldingGeometry(length: number, height = 0.064, depth = 0.056): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(depth * 0.48, 0);
  s.bezierCurveTo(depth * 0.72, height * 0.16, depth * 1.0, height * 0.34, depth * 0.96, height * 0.56);
  s.bezierCurveTo(depth * 0.92, height * 0.78, depth * 0.56, height * 0.92, depth * 0.34, height);
  s.lineTo(0, height);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: length,
    bevelEnabled: false,
    curveSegments: 10,
  });
  geo.translate(0, -height * 0.5, -length * 0.5);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Continuous lathe-turned Victorian baluster vanity leg with subtle waist tension & flared collar.
 */
function createTurnedVanityLegGeometry(height = 0.34): THREE.BufferGeometry {
  const pts: Array<[number, number]> = [
    [0.018, 0.0],
    [0.022, 0.03],
    [0.017, 0.06],
    [0.021, 0.11],
    [0.027, 0.17],
    [0.024, 0.23],
    [0.018, 0.27],
    [0.026, 0.305],
    [0.025, 0.34],
  ];
  const vecs = pts.map(([r, y]) => new THREE.Vector2(r, (y / 0.34) * height));
  const geo = new THREE.LatheGeometry(vecs, 20);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Beveled bullnose countertop slab with continuous rounded edges that catch realistic grazing speculars.
 */
function createBullnoseSlabGeometry(w: number, h: number, d: number): THREE.BufferGeometry {
  const r = 0.014;
  const hw = w * 0.5 - r;
  const hd = d * 0.5 - r;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hd - r);
  shape.lineTo(hw, -hd - r);
  shape.quadraticCurveTo(hw + r, -hd - r, hw + r, -hd);
  shape.lineTo(hw + r, hd);
  shape.quadraticCurveTo(hw + r, hd + r, hw, hd + r);
  shape.lineTo(-hw, hd + r);
  shape.quadraticCurveTo(-hw - r, hd + r, -hw - r, hd);
  shape.lineTo(-hw - r, -hd);
  shape.quadraticCurveTo(-hw - r, -hd - r, -hw, -hd - r);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.008, h - 0.012),
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 4,
    curveSegments: 8,
  });
  geo.center();
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Soft radial contact-AO shadow decal texture grounding furniture feet, tub belly, planter, and bath mat.
 */
function createContactAoTexture(): THREE.DataTexture {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x / (size - 1)) * 2 - 1;
      const ny = (y / (size - 1)) * 2 - 1;
      const r = Math.sqrt(nx * nx + ny * ny);
      const a = Math.max(0, 1 - r);
      const smooth = a * a * (3 - 2 * a);
      const idx = (y * size + x) * 4;
      data[idx] = 10;
      data[idx + 1] = 18;
      data[idx + 2] = 16;
      data[idx + 3] = Math.round(smooth * smooth * 215);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds an ornate carved antique Victorian brass faucet assembly + twin ribbed vintage handles
 * + optional tall swan-neck shower standpipe (faithful to both palm-bath.png icon & reference photo!).
 */
function buildOrnateBrassFaucet(
  brassMat: THREE.MeshStandardMaterial,
  pewterMat: THREE.MeshStandardMaterial,
  includeShowerRiser: boolean,
): { group: THREE.Group; spoutTipLocal: THREE.Vector3; showerHeadLocal?: THREE.Vector3 } {
  const group = new THREE.Group();

  // Carved baroque filigree base escutcheon plate
  const plateGeo = new THREE.CylinderGeometry(0.065, 0.078, 0.022, 20);
  const plate = new THREE.Mesh(plateGeo, brassMat);
  plate.scale.set(1.85, 1, 0.95);
  plate.position.set(0, 0.011, 0);
  group.add(plate);

  // Twin vintage ribbed brass-with-pewter-collar valve knobs (directly matching reference photo!)
  for (const side of [-1, 1]) {
    const kx = side * 0.095;
    const knobGrp = new THREE.Group();
    knobGrp.position.set(kx, 0.015, 0.005);

    // Lower fluted pewter/chrome escutcheon collar
    const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 0.020, 18), pewterMat);
    baseRing.position.y = 0.01;
    knobGrp.add(baseRing);

    // Tapered burnished brass barrel body
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.052, 18), brassMat);
    barrel.position.y = 0.046;
    knobGrp.add(barrel);

    // Ribbed pewter crown collar
    const ribA = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.006, 10, 20), pewterMat);
    ribA.rotation.x = Math.PI / 2;
    ribA.position.y = 0.072;
    knobGrp.add(ribA);

    const ribB = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.005, 10, 20), pewterMat);
    ribB.rotation.x = Math.PI / 2;
    ribB.position.y = 0.082;
    knobGrp.add(ribB);

    // Domed antique golden brass cap
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.026, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
      brassMat,
    );
    cap.scale.set(1, 0.58, 1);
    cap.position.y = 0.082;
    knobGrp.add(cap);

    // Ornate carved Victorian cross-lever accents on the bathtub faucet for unmistakable silhouette
    if (includeShowerRiser) {
      const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.005, 0.082, 10), brassMat);
      spoke.rotation.z = Math.PI / 2;
      spoke.position.y = 0.068;
      knobGrp.add(spoke);
      for (const end of [-1, 1]) {
        const finial = new THREE.Mesh(new THREE.SphereGeometry(0.010, 12, 10), brassMat);
        finial.position.set(end * 0.044, 0.068, 0);
        knobGrp.add(finial);
      }
    }

    group.add(knobGrp);
  }

  // Central carved mixer body & ornate decorative rings
  const mixerBody = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.078, 20), brassMat);
  mixerBody.position.set(0, 0.042, 0);
  group.add(mixerBody);

  for (const ry of [0.024, 0.068]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.007, 10, 20), brassMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = ry;
    group.add(ring);
  }

  // Sculpted curved gooseneck spout arching forward (+Z)
  const spoutCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.072, 0.0),
    new THREE.Vector3(0, 0.145, 0.028),
    new THREE.Vector3(0, 0.175, 0.098),
    new THREE.Vector3(0, 0.142, 0.158),
    new THREE.Vector3(0, 0.105, 0.168),
  ]);
  const spoutMat = includeShowerRiser ? brassMat : pewterMat;
  const spout = new THREE.Mesh(new THREE.TubeGeometry(spoutCurve, 26, 0.0155, 14, false), spoutMat);
  group.add(spout);

  // Carved flared aerator bell on spout tip
  const tipBell = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, 0.024, 16), brassMat);
  tipBell.position.set(0, 0.098, 0.168);
  group.add(tipBell);

  let showerHeadLocal: THREE.Vector3 | undefined;

  if (includeShowerRiser) {
    // Tall iconic golden-brass standpipe + swan-neck overhead rain shower (matching palm-bath.png icon!)
    const riserCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.075, -0.018),
      new THREE.Vector3(0, 0.44, -0.022),
      new THREE.Vector3(0, 0.80, -0.014),
      new THREE.Vector3(0, 0.96, 0.065),
      new THREE.Vector3(0, 0.985, 0.195),
      new THREE.Vector3(0, 0.90, 0.285),
    ]);
    const riser = new THREE.Mesh(new THREE.TubeGeometry(riserCurve, 34, 0.014, 14, false), brassMat);
    group.add(riser);

    // Ornate carved brass decorative collars along the standpipe
    for (const cy of [0.24, 0.56, 0.78]) {
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.007, 10, 18), brassMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, cy, -0.020);
      group.add(collar);
    }

    // Sculpted vintage Victorian bell rain-showerhead
    const bellTop = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.036, 0.042, 20), brassMat);
    bellTop.position.set(0, 0.885, 0.285);
    bellTop.rotation.x = 0.22;
    group.add(bellTop);

    const bellHead = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.068, 0.046, 24), brassMat);
    bellHead.position.set(0, 0.848, 0.296);
    bellHead.rotation.x = 0.22;
    group.add(bellHead);

    const headRim = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.008, 10, 24), brassMat);
    headRim.rotation.x = Math.PI / 2 + 0.22;
    headRim.position.set(0, 0.826, 0.301);
    group.add(headRim);

    showerHeadLocal = new THREE.Vector3(0, 0.82, 0.30);
  }

  return {
    group,
    spoutTipLocal: new THREE.Vector3(0, 0.088, 0.168),
    showerHeadLocal,
  };
}

/**
 * Builds a lush 3D woody botanical branch drape with curved olive-sage twigs, dual-variant PBR foliage,
 * and delicate cream-white floral bud clusters embracing a faucet (faithful to /home/antigravity/image.png!).
 */
function buildFaucetFoliageDrape(
  mats: PalmBathMaterialLibrary,
  scale = 1.0,
): THREE.Group {
  const grp = new THREE.Group();
  const twigMat = mats.plain(
    { color: 0x4b4634, roughness: 0.78, metalness: 0.02 },
    0.58,
  );
  const budMat = mats.plain(
    { color: 0xd8ddce, roughness: 0.56, metalness: 0.0, clearcoat: 0.12 },
    0.65,
  );
  const leafMatA = mats.pbr('foliage', {
    transparent: false,
    alphaTest: 0.24,
    side: THREE.DoubleSide,
    normalStrength: 0.85,
    clearcoat: 0.22,
    clearcoatRoughness: 0.36,
    envMapIntensity: 0.65,
    giStrength: 0.65,
    translucency: 0.42,
  });
  const leafMatB = mats.pbr('foliageAlt', {
    transparent: false,
    alphaTest: 0.24,
    side: THREE.DoubleSide,
    normalStrength: 0.85,
    clearcoat: 0.22,
    clearcoatRoughness: 0.36,
    envMapIntensity: 0.65,
    giStrength: 0.65,
    translucency: 0.42,
  });

  // 3D curving woody twigs arching behind & spilling over the porcelain rim
  const twigPaths: Array<Array<[number, number, number]>> = [
    [
      [-0.24, 0.14, -0.06],
      [-0.12, 0.08, -0.02],
      [-0.02, 0.04, 0.05],
      [0.02, -0.02, 0.12],
    ],
    [
      [0.25, 0.15, -0.06],
      [0.14, 0.09, -0.02],
      [0.05, 0.06, 0.03],
    ],
    [
      [-0.16, 0.19, -0.07],
      [0.0, 0.12, -0.04],
      [0.18, 0.12, -0.01],
    ],
  ];
  for (const pts of twigPaths) {
    const curve = new THREE.CatmullRomCurve3(
      pts.map(([x, y, z]) => new THREE.Vector3(x * scale, y * scale, z * scale)),
    );
    const twig = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 14, 0.0042 * scale, 6, false),
      twigMat,
    );
    grp.add(twig);
  }

  // 9 organically arched & angled overlapping leafy branch clusters using both PBR variants
  const cards: Array<{
    pos: [number, number, number];
    rot: [number, number, number];
    sc: [number, number];
    alt?: boolean;
  }> = [
    { pos: [-0.15, 0.095, -0.025], rot: [-0.26, 0.24, 0.34], sc: [0.32, 0.26] },
    { pos: [0.16, 0.105, -0.025], rot: [-0.22, -0.26, -0.30], sc: [0.32, 0.26], alt: true },
    { pos: [-0.04, 0.13, -0.05], rot: [-0.36, 0.08, 0.14], sc: [0.28, 0.23], alt: true },
    { pos: [0.06, 0.072, 0.024], rot: [-0.52, -0.18, -0.44], sc: [0.23, 0.19] },
    { pos: [-0.18, 0.064, 0.042], rot: [-0.54, 0.34, 0.50], sc: [0.23, 0.19], alt: true },
    { pos: [-0.05, 0.042, 0.088], rot: [-0.72, 0.16, 0.28], sc: [0.18, 0.15] },
    { pos: [0.11, 0.058, 0.062], rot: [-0.62, -0.34, -0.38], sc: [0.19, 0.16], alt: true },
    { pos: [-0.22, 0.135, -0.04], rot: [-0.18, 0.42, 0.46], sc: [0.24, 0.20] },
    { pos: [0.22, 0.13, -0.035], rot: [-0.20, -0.40, -0.42], sc: [0.24, 0.20], alt: true },
  ];

  for (const c of cards) {
    const geo = new THREE.PlaneGeometry(c.sc[0] * scale, c.sc[1] * scale, 5, 5);
    const posAttr = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < posAttr.count; i++) {
      const px = posAttr.getX(i);
      const py = posAttr.getY(i);
      posAttr.setZ(i, -0.055 * (px * px + py * py) / Math.max(0.05, scale));
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, c.alt ? leafMatB : leafMatA);
    mesh.position.set(c.pos[0] * scale, c.pos[1] * scale, c.pos[2] * scale);
    mesh.rotation.set(c.rot[0], c.rot[1], c.rot[2]);
    grp.add(mesh);
  }

  // Delicate 3D cream-white floral bud panicles trailing gently near the spout & water edge
  const budGeo = new THREE.SphereGeometry(0.0046 * scale, 6, 5);
  const budOffsets: Array<[number, number, number]> = [
    [-0.03, 0.04, 0.08], [-0.015, 0.025, 0.105], [0.005, 0.01, 0.12],
    [0.055, 0.055, 0.06], [0.072, 0.042, 0.08], [0.088, 0.036, 0.068],
    [-0.10, 0.052, 0.055], [-0.118, 0.042, 0.072],
  ];
  for (const [bx, by, bz] of budOffsets) {
    const bud = new THREE.Mesh(budGeo, budMat);
    bud.position.set(bx * scale, by * scale, bz * scale);
    grp.add(bud);
  }

  return grp;
}

/**
 * Builds the cute sculpted glossy yellow rubber ducky floating in the emerald bathwater!
 */
function buildRubberDucky(mats: PalmBathMaterialLibrary): THREE.Group {
  const grp = new THREE.Group();
  const bodyMat = mats.pbr('ducky', {
    color: 0xf4cf3a,
    normalStrength: 0.45,
    clearcoat: 0.45,
    clearcoatRoughness: 0.22,
    envMapIntensity: 0.78,
    giStrength: 0.62,
  });
  const billMat = mats.plain(
    { color: 0xe66a22, roughness: 0.28, metalness: 0.02, clearcoat: 0.35, clearcoatRoughness: 0.25 },
    0.58,
  );
  const eyeMat = mats.plain(
    { color: 0x121216, roughness: 0.10, metalness: 0.05, clearcoat: 0.8 },
    0.4,
  );

  // Rounded ducky body
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.072, 24, 18), bodyMat);
  body.scale.set(1.24, 0.80, 0.94);
  body.position.set(0, 0.025, 0);
  grp.add(body);

  // Cute upturned tail
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.068, 16), bodyMat);
  tail.rotation.z = 0.92;
  tail.position.set(-0.082, 0.055, 0);
  grp.add(tail);

  // Sculpted side wings
  for (const s of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.SphereGeometry(0.044, 16, 12), bodyMat);
    wing.scale.set(1.28, 0.56, 0.35);
    wing.position.set(-0.008, 0.036, s * 0.062);
    wing.rotation.y = s * 0.14;
    grp.add(wing);
  }

  // Smooth round head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.049, 22, 18), bodyMat);
  head.position.set(0.058, 0.095, 0);
  grp.add(head);

  // Bright orange curved duck bill
  const bill = new THREE.Mesh(new THREE.SphereGeometry(0.028, 16, 12), billMat);
  bill.scale.set(1.32, 0.45, 0.78);
  bill.position.set(0.108, 0.088, 0);
  grp.add(bill);

  // Crisp glossy black eyes with tiny white specular catchlights
  const catchMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0082, 12, 10), eyeMat);
    eye.position.set(0.089, 0.109, s * 0.032);
    grp.add(eye);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.0030, 8, 8), catchMat);
    dot.position.set(0.095, 0.112, s * 0.035);
    grp.add(dot);
  }

  return grp;
}

/**
 * Builds the slatted wooden bath caddy tray ("搁板") spanning across the bathtub rim
 * complete with glowing ceramic candle, rolled waffle-linen towel, apothecary glass bottle, olive soap, and sea sponge.
 */
function buildWoodenBathCaddy(
  mats: PalmBathMaterialLibrary,
  textures: PalmBathTextureSet,
  brassMat: THREE.MeshPhysicalMaterial,
): { group: THREE.Group; candleFlame: THREE.Mesh; candleLight: THREE.PointLight } {
  const group = new THREE.Group();
  const woodMat = mats.pbr('caddy', {
    normalStrength: 0.75,
    clearcoat: 0.18,
    clearcoatRoughness: 0.42,
    envMapIntensity: 0.48,
    giStrength: 0.62,
  });

  // 4 slatted honey-teak planks spanning smoothly across the tub width (Z = -0.45..+0.45)
  const plankLen = 0.89;
  for (let i = 0; i < 4; i++) {
    const px = -0.098 + i * 0.065;
    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.020, plankLen), woodMat);
    plank.position.set(px, 0.010, 0);
    plank.castShadow = true;
    plank.receiveShadow = true;
    group.add(plank);
  }
  // Underside cross cleats resting neatly inside the porcelain tub rim
  for (const cz of [-0.33, 0.33]) {
    const cleat = new THREE.Mesh(new THREE.BoxGeometry(0.255, 0.022, 0.028), woodMat);
    cleat.position.set(0, -0.011, cz);
    group.add(cleat);
  }
  // Brass end-handles on the bath caddy
  for (const ez of [-0.43, 0.43]) {
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.005, 8, 16, Math.PI), brassMat);
    handle.position.set(0, 0.020, ez);
    group.add(handle);
  }

  // Warm speckled ceramic spa candle + glowing flame
  const cupMat = mats.plain(
    { color: 0xe6dfd0, roughness: 0.40, metalness: 0.02, clearcoat: 0.32, clearcoatRoughness: 0.30 },
    0.62,
  );
  const candleCup = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.032, 0.068, 20), cupMat);
  candleCup.position.set(-0.025, 0.054, 0.06);
  group.add(candleCup);

  const waxMat = mats.plain(
    {
      color: 0xfff0cc,
      emissive: 0xff9933,
      emissiveIntensity: 0.45,
      roughness: 0.65,
    },
    0.45,
  );
  const wax = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.012, 16), waxMat);
  wax.position.set(-0.025, 0.086, 0.06);
  group.add(wax);

  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffd274 });
  const candleFlame = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.038, 10), flameMat);
  candleFlame.position.set(-0.025, 0.112, 0.06);
  group.add(candleFlame);

  const candleLight = new THREE.PointLight(0xffb454, 1.15, 2.8, 1.8);
  candleLight.position.set(-0.025, 0.16, 0.06);
  group.add(candleLight);

  // Translucent emerald-glass herbal bath-oil apothecary bottle with brass stopper
  const bottleMat = mats.plain(
    {
      color: 0x2e9a72,
      roughness: 0.08,
      metalness: 0.04,
      clearcoat: 0.95,
      clearcoatRoughness: 0.06,
      ior: 1.52,
      transparent: true,
      opacity: 0.78,
      envMapIntensity: 1.25,
    },
    0.45,
  );
  const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.095, 18), bottleMat);
  bottle.position.set(0.055, 0.067, -0.07);
  group.add(bottle);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.016, 0.028, 14), bottleMat);
  neck.position.set(0.055, 0.126, -0.07);
  group.add(neck);
  const stopper = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 10), brassMat);
  stopper.position.set(0.055, 0.146, -0.07);
  group.add(stopper);

  // Rolled waffle-linen spa towel resting on the rear half of the caddy
  const towelMat = mats.pbr('towel', {
    color: 0xf2eee4,
    normalStrength: 0.85,
    sheen: 0.55,
    sheenRoughness: 0.85,
    sheenColor: new THREE.Color(0xf6f3ea),
    giStrength: 0.65,
  });
  const towel = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.19, 18), towelMat);
  towel.rotation.z = Math.PI / 2;
  towel.position.set(0.0, 0.056, -0.23);
  group.add(towel);

  // Handcrafted botanical olive soap bar & porous natural sea sponge
  const soapMat = mats.plain(
    {
      map: textures.oliveSoapAlbedo,
      roughness: 0.52,
      metalness: 0.0,
      clearcoat: 0.14,
      clearcoatRoughness: 0.45,
    },
    0.6,
  );
  const soap = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.024, 0.088), soapMat);
  soap.position.set(0.042, 0.032, 0.21);
  soap.rotation.y = 0.22;
  group.add(soap);

  const spongeMat = mats.pbr('sponge', {
    roughness: 0.92,
    metalness: 0.0,
    normalStrength: 1.15,
    giStrength: 0.62,
  });
  const sponge = new THREE.Mesh(new THREE.DodecahedronGeometry(0.034, 2), spongeMat);
  sponge.scale.set(1.15, 0.72, 1.0);
  sponge.position.set(-0.045, 0.042, 0.22);
  group.add(sponge);

  return { group, candleFlame, candleLight };
}

/**
 * Builds the sculptural 3D Monstera Deliciosa ("龟背竹") on the left side in a glazed ceramic planter.
 */
function buildMonsteraPlant(
  mats: PalmBathMaterialLibrary,
): { group: THREE.Group; foliageGroup: THREE.Group } {
  const group = new THREE.Group();

  // Blender 4.2.23 LTS wheel-thrown handmade ceramic planter + 3D dripping glaze collar + saucer + bumpy soil & pebbles!
  const potMat = mats.pbr('planter', {
    normalStrength: 1.15,
    clearcoat: 0.06,
    clearcoatRoughness: 0.44,
    envMapIntensity: 0.42,
    giStrength: 0.62,
    vertexColors: true,
  });
  const glazeDripMat = mats.pbr('shellSink', {
    color: 0x9acbc0,
    normalStrength: 0.65,
    clearcoat: 0.44,
    clearcoatRoughness: 0.18,
    envMapIntensity: 0.66,
    giStrength: 0.54,
    vertexColors: true,
  });
  const soilMat = mats.pbr('soil', {
    roughness: 0.94,
    metalness: 0.0,
    normalStrength: 1.25,
    giStrength: 0.55,
    vertexColors: true,
  });
  const pebbleMat = mats.plain(
    { color: 0x5c645e, roughness: 0.48, metalness: 0.02, envMapIntensity: 0.48, vertexColors: true },
    0.52,
  );

  const planterLoader = new GLTFLoader();
  planterLoader.load(
    planterGlbUrl,
    (gltf) => {
      const root = gltf.scene;
      root.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        obj.castShadow = true;
        obj.receiveShadow = true;
        const n = obj.name.toLowerCase();
        if (n.includes('glaze')) {
          obj.material = glazeDripMat;
        } else if (n.includes('soil')) {
          obj.material = soilMat;
        } else if (n.includes('pebble')) {
          obj.material = pebbleMat;
        } else {
          obj.material = potMat;
        }
      });
      group.add(root);
      ensureLightmapUvChannel(root);
    },
    undefined,
    (err) => {
      console.warn('[PalmBath] Failed to load Blender ceramic planter GLB:', err);
    },
  );

  // 16 curved 3D fenestrated Monstera leaves arching gracefully out in all directions!
  const foliageGroup = new THREE.Group();
  foliageGroup.position.y = 0.45;
  group.add(foliageGroup);

  const stemMat = mats.plain(
    { color: 0x264f2c, roughness: 0.54, metalness: 0.01, clearcoat: 0.04, clearcoatRoughness: 0.48 },
    0.58,
  );
  const leafMatA = mats.pbr('monstera', {
    transparent: false,
    alphaTest: 0.24,
    side: THREE.DoubleSide,
    normalStrength: 0.95,
    clearcoat: 0.08,
    clearcoatRoughness: 0.42,
    envMapIntensity: 0.44,
    giStrength: 0.66,
    translucency: 0.48,
  });
  const leafMatB = mats.pbr('monsteraAlt', {
    transparent: false,
    alphaTest: 0.24,
    side: THREE.DoubleSide,
    normalStrength: 0.95,
    clearcoat: 0.08,
    clearcoatRoughness: 0.42,
    envMapIntensity: 0.44,
    giStrength: 0.66,
    translucency: 0.48,
  });

  // Curated sculptural fan composition leaning naturally toward room center & back window light
  const leafSpecs: Array<{
    yaw: number;
    reach: number;
    height: number;
    bladeW: number;
    bladeL: number;
    pitch: number;
    roll: number;
    alt?: boolean;
  }> = [
    { yaw: -0.15, reach: 0.44, height: 1.08, bladeW: 0.52, bladeL: 0.58, pitch: 0.62, roll: 0.08 },
    { yaw: 0.42, reach: 0.48, height: 0.96, bladeW: 0.54, bladeL: 0.60, pitch: 0.78, roll: -0.15, alt: true },
    { yaw: -0.72, reach: 0.38, height: 0.92, bladeW: 0.48, bladeL: 0.54, pitch: 0.72, roll: 0.18 },
    { yaw: 0.95, reach: 0.46, height: 0.74, bladeW: 0.50, bladeL: 0.55, pitch: 0.95, roll: -0.22, alt: true },
    { yaw: 0.18, reach: 0.52, height: 0.64, bladeW: 0.52, bladeL: 0.56, pitch: 1.05, roll: 0.06 },
    { yaw: -1.25, reach: 0.32, height: 0.76, bladeW: 0.44, bladeL: 0.48, pitch: 0.88, roll: 0.24, alt: true },
    { yaw: 1.48, reach: 0.40, height: 0.58, bladeW: 0.46, bladeL: 0.50, pitch: 1.08, roll: -0.18 },
    { yaw: -0.45, reach: 0.45, height: 0.48, bladeW: 0.46, bladeL: 0.50, pitch: 1.16, roll: 0.12, alt: true },
    { yaw: 0.68, reach: 0.38, height: 0.42, bladeW: 0.44, bladeL: 0.48, pitch: 1.22, roll: -0.10 },
    { yaw: -1.85, reach: 0.28, height: 0.62, bladeW: 0.42, bladeL: 0.46, pitch: 0.92, roll: 0.14, alt: true },
    { yaw: 2.15, reach: 0.34, height: 0.82, bladeW: 0.48, bladeL: 0.52, pitch: 0.80, roll: -0.12 },
    { yaw: 0.02, reach: 0.26, height: 1.18, bladeW: 0.44, bladeL: 0.48, pitch: 0.46, roll: 0.04, alt: true },
    { yaw: 1.22, reach: 0.34, height: 0.94, bladeW: 0.46, bladeL: 0.50, pitch: 0.68, roll: -0.14 },
    { yaw: -0.95, reach: 0.46, height: 0.56, bladeW: 0.42, bladeL: 0.46, pitch: 1.12, roll: 0.16 },
    { yaw: 0.62, reach: 0.28, height: 1.06, bladeW: 0.40, bladeL: 0.44, pitch: 0.58, roll: -0.08, alt: true },
    { yaw: -0.32, reach: 0.24, height: 0.72, bladeW: 0.38, bladeL: 0.42, pitch: 0.96, roll: 0.10 },
  ];

  for (const ls of leafSpecs) {
    const ca = Math.cos(ls.yaw);
    const sa = Math.sin(ls.yaw);
    const endX = ca * ls.reach;
    const endZ = sa * ls.reach;
    const endY = ls.height;

    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ca * 0.04, 0.0, sa * 0.04),
      new THREE.Vector3(ca * ls.reach * 0.42, ls.height * 0.58, sa * ls.reach * 0.42),
      new THREE.Vector3(endX, endY, endZ),
    ]);
    const stem = new THREE.Mesh(new THREE.TubeGeometry(stemCurve, 12, 0.010, 7, false), stemMat);
    foliageGroup.add(stem);

    // Orient curved fenestrated Monstera blade naturally facing outward & upward toward camera/light
    const holder = new THREE.Group();
    holder.position.set(endX, endY, endZ);
    holder.rotation.y = Math.atan2(ca, sa);
    const leafGeo = createCurvedLeafGeometry(ls.bladeW, ls.bladeL);
    const leafMesh = new THREE.Mesh(leafGeo, ls.alt ? leafMatB : leafMatA);
    leafMesh.rotation.x = ls.pitch;
    leafMesh.rotation.z = ls.roll;
    leafMesh.castShadow = true;
    holder.add(leafMesh);
    foliageGroup.add(holder);
  }

  return { group, foliageGroup };
}

/**
 * Builds the Right-Hand Side-View Vintage Marble & Porcelain Vanity Sink ("右边的洗手台（侧面）")
 * rotated cleanly facing -X so the central camera sees its sculptural side profile, marble slab,
 * oval white porcelain basin filled with glowing frothy emerald-jade water, ornate brass/pewter faucet +
 * twin ribbed handles, draped wet leafy twigs, antique wall mirror, and warm brass wall sconce!
 */
function buildSideViewVanitySink(
  mats: PalmBathMaterialLibrary,
  textures: PalmBathTextureSet,
  brassMat: THREE.MeshPhysicalMaterial,
  brushedBrassMat: THREE.MeshPhysicalMaterial,
  woodMat: THREE.MeshPhysicalMaterial,
  initialBakedMaps: PalmBathBakedMaps,
): {
  vanityGroup: THREE.Group;
  sinkWater: THREE.Mesh;
  sinkStream: THREE.Mesh;
  sinkWaterMat: THREE.ShaderMaterial;
  sinkStreamMat: THREE.ShaderMaterial;
  sinkSteamMats: THREE.ShaderMaterial[];
  sinkSurfaceFogMats: THREE.ShaderMaterial[];
  faucetInteractGroup: THREE.Group;
  sconceInteractGroup: THREE.Group;
  sconceGlobeMat: THREE.MeshPhysicalMaterial;
  sconceLight: THREE.PointLight;
} {
  const vanityGroup = new THREE.Group();
  // Position flush against right wall (x = +2.22), centered at z = -0.12, rotated -PI/2 so local +Z faces -X (room center!)
  vanityGroup.position.set(BATH_ROOM_DIMS.halfW, 0, BATH_ROOM_DIMS.sinkCenterZ);
  vanityGroup.rotation.y = -Math.PI / 2;

  const cabW = 0.94;
  const cabD = 0.58;
  const counterY = 0.85;

  // 4 continuous lathe-turned Victorian baluster teak legs standing squarely on wet slate floor y = 0
  const turnedLegGeo = createTurnedVanityLegGeometry(0.34);
  for (const lx of [-0.41, 0.41]) {
    for (const lz of [0.06, 0.52]) {
      const leg = new THREE.Mesh(turnedLegGeo, woodMat);
      leg.position.set(lx, 0, lz);
      leg.castShadow = true;
      vanityGroup.add(leg);
      const footBrass = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.023, 0.042, 16), brassMat);
      footBrass.position.set(lx, 0.021, lz);
      vanityGroup.add(footBrass);
    }
  }

  // Lower slatted open towel shelf & carved vintage apron cabinet
  const lowerShelf = new THREE.Mesh(new THREE.BoxGeometry(cabW - 0.06, 0.026, cabD - 0.08), woodMat);
  lowerShelf.position.set(0, 0.24, cabD * 0.5);
  vanityGroup.add(lowerShelf);

  // Folded lush waffle-linen spa towels stacked neatly on lower vanity shelf
  const towelCream = mats.pbr('towel', {
    color: 0xeee9dc,
    normalStrength: 0.95,
    sheen: 0.58,
    sheenRoughness: 0.85,
    sheenColor: new THREE.Color(0xf6f3ea),
    giStrength: 0.62,
  });
  const towelSage = mats.pbr('towel', {
    color: 0x7da492,
    normalStrength: 0.95,
    sheen: 0.58,
    sheenRoughness: 0.85,
    sheenColor: new THREE.Color(0x98bcae),
    giStrength: 0.62,
  });
  const t1 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.068, 0.26), towelCream);
  t1.position.set(-0.14, 0.288, 0.28);
  vanityGroup.add(t1);
  const t2 = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.056, 0.24), towelSage);
  t2.position.set(-0.14, 0.350, 0.28);
  vanityGroup.add(t2);

  // Sculpted upper vanity cabinet apron box
  const apron = new THREE.Mesh(new THREE.BoxGeometry(cabW, 0.50, cabD - 0.04), woodMat);
  apron.position.set(0, 0.58, (cabD - 0.04) * 0.5);
  apron.castShadow = true;
  apron.receiveShadow = true;
  vanityGroup.add(apron);

  // Side recessed decorative panel molding + antique brass drawer pulls
  const trimMat = mats.pbr('wainscot', {
    color: 0xb99678,
    normalStrength: 0.75,
    clearcoat: 0.14,
    clearcoatRoughness: 0.45,
    giStrength: 0.60,
  });
  for (const sx of [-cabW * 0.5 - 0.008, cabW * 0.5 + 0.008]) {
    const sidePanel = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.34, 0.34), trimMat);
    sidePanel.position.set(sx, 0.58, 0.27);
    vanityGroup.add(sidePanel);
  }
  for (const px of [-0.22, 0.22]) {
    const pull = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0055, 8, 16), brassMat);
    pull.position.set(px, 0.64, cabD - 0.02);
    vanityGroup.add(pull);
  }

  // Veined Carrara marble countertop slab with calibrated PBR normal/ORM & beveled bullnose edges
  const marbleMat = mats.pbr('marble', {
    normalStrength: 0.72,
    clearcoat: 0.14,
    clearcoatRoughness: 0.32,
    envMapIntensity: 0.46,
    giStrength: 0.32,
  });
  const topThick = 0.036;
  const topW = cabW + 0.08;
  const topD = cabD + 0.04;
  const marbleSlab = new THREE.Mesh(createBullnoseSlabGeometry(topW, topThick, topD), marbleMat);
  marbleSlab.position.set(0, counterY - topThick * 0.5, topD * 0.5);
  marbleSlab.castShadow = true;
  marbleSlab.receiveShadow = true;
  vanityGroup.add(marbleSlab);

  // Marble backsplash against right wall
  const backsplash = new THREE.Mesh(new THREE.BoxGeometry(topW, 0.14, 0.026), marbleMat);
  backsplash.position.set(0, counterY + 0.07, 0.013);
  vanityGroup.add(backsplash);

  // ==================== PIXEL-FAITHFUL SCALLOPED SEASHELL CELADON WASHBASIN ====================
  // Anchored to /home/antigravity/0b2ec76a9fc1dab2d040fc6a82dcbe5c.jpeg:
  // 9 fluted scalloped petals, flat back tap-deck, kiln-fired mottled celadon glaze, slotted overflow & brass drain!
  const shellSinkMat = mats.pbr('shellSink', {
    color: 0xeaf4f0,
    normalStrength: 0.68,
    clearcoat: 0.38,
    clearcoatRoughness: 0.16,
    envMapIntensity: 0.62,
    giStrength: 0.36,
  });

  const basinCenterZ = 0.312;
  const basinRx = 0.325;
  const basinRz = 0.242;
  const basinH = 0.142;

  const shellSinkGroup = new THREE.Group();
  shellSinkGroup.position.set(0, counterY - 0.008, basinCenterZ);

  const basinGeo = createScallopedShellSinkGeometry(basinRx, basinRz, basinH);
  const basinMesh = new THREE.Mesh(basinGeo, shellSinkMat);
  basinMesh.castShadow = true;
  basinMesh.receiveShadow = true;
  shellSinkGroup.add(basinMesh);

  // Recessed dark oval overflow slot on the upper-left inner shell wall (exact match to photo!)
  const overflowMat = mats.plain({ color: 0x181c1a, roughness: 0.85, metalness: 0.05 }, 0.2);
  const overflowSlot = new THREE.Mesh(new THREE.CapsuleGeometry(0.0055, 0.026, 6, 10), overflowMat);
  overflowSlot.position.set(-0.168, 0.104, -0.078);
  overflowSlot.rotation.set(0.32, 0.42, Math.PI * 0.46);
  shellSinkGroup.add(overflowSlot);

  // Domed antique brushed-brass pop-up drain stopper centered on the basin floor
  const drainGasket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.033, 0.006, 24),
    overflowMat,
  );
  drainGasket.position.set(0, 0.011, basinRz * 0.14);
  shellSinkGroup.add(drainGasket);

  const drainDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.030, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.48),
    brushedBrassMat,
  );
  drainDome.scale.set(1.0, 0.48, 1.0);
  drainDome.position.set(0, 0.012, basinRz * 0.14);
  shellSinkGroup.add(drainDome);

  // Bake local 12-bounce GI + upward emerald water bounce + subtle bowl crevice AO onto the shell basin!
  bakeLocalPropLighting(shellSinkGroup, initialBakedMaps.field, {
    worldOrigin: new THREE.Vector3(BATH_ROOM_DIMS.halfW - basinCenterZ, counterY - 0.008, BATH_ROOM_DIMS.sinkCenterZ),
    worldRotY: -Math.PI / 2,
    contactPlaneLocalY: 0.006,
    waterWorldY: counterY + 0.088,
    waterBounceStrength: 0.24,
    ambientFloor: 0.68,
  });
  vanityGroup.add(shellSinkGroup);

  // Glowing, billowing emerald-jade swirling mineral liquid filling the scalloped shell basin (water unchanged!)
  const waterCenterZ = basinCenterZ + basinRz * 0.14;
  const sinkWaterGeo = createOvalWaterGeometry(basinRx * 0.74, basinRz * 0.61, 34);
  const sinkWaterMat = createEmeraldLiquidMaterial({
    swirlTex: textures.waterEmeraldSwirl,
    pourUV: [0.50, 0.78],
    isSink: true,
  });
  const sinkWater = new THREE.Mesh(sinkWaterGeo, sinkWaterMat);
  sinkWater.rotation.x = -Math.PI / 2;
  sinkWater.position.set(0, counterY + 0.090, waterCenterZ);
  vanityGroup.add(sinkWater);

  // Subtle low-lying milky cool surface mist hugging the sink water (matching /home/antigravity/image.png!)
  const sinkSurfaceFogMats: THREE.ShaderMaterial[] = [];
  const fmSink = createSurfaceFogMaterial(
    textures.steamVeilSoft,
    textures.steamWispy,
    2.4,
    0.20,
  );
  sinkSurfaceFogMats.push(fmSink);
  const fogMeshSink = new THREE.Mesh(
    new THREE.PlaneGeometry(basinRx * 1.48, basinRz * 1.24),
    fmSink,
  );
  fogMeshSink.rotation.x = -Math.PI / 2;
  fogMeshSink.position.set(0, counterY + 0.104, waterCenterZ - 0.01);
  vanityGroup.add(fogMeshSink);

  // Interactive Antique Brushed-Brass Y-Body Cross-Handle Mixer Faucet seated on the flat celadon shell deck!
  const faucetInteractGroup = new THREE.Group();
  vanityGroup.add(faucetInteractGroup);

  const sinkFaucetBuilt = buildShellSinkBrassFaucet(brushedBrassMat, mats);
  const faucetMountY = counterY + basinH - 0.006;
  const faucetMountZ = basinCenterZ - basinRz * 0.76; // right on the center of the flat rear shell deck!
  sinkFaucetBuilt.group.position.set(0, faucetMountY, faucetMountZ);
  sinkFaucetBuilt.group.scale.setScalar(1.06);
  faucetInteractGroup.add(sinkFaucetBuilt.group);

  // ==================== DETAILED VANITY TOILETRIES (HANDWASH BOTTLE, EMBOSSED SOAP & DROPPER) ====================
  const toiletriesGroup = new THREE.Group();

  // 1. Aesop-style dark amber apothecary hand-wash pump bottle standing cleanly beside the right shell shoulder!
  const handwashBottle = buildHandwashPumpBottle(mats);
  handwashBottle.position.set(0.375, counterY + 0.002, 0.185);
  handwashBottle.rotation.y = -0.34;
  toiletriesGroup.add(handwashBottle);

  // 2. Handcrafted embossed cold-process olive-oat bar soap resting on a crackle stoneware dish (left-front marble counter!)
  const vanitySoapDish = buildArtisanSoapOnDish(mats, 1.05);
  vanitySoapDish.position.set(-0.375, counterY + 0.001, 0.445);
  vanitySoapDish.rotation.y = 0.24;
  toiletriesGroup.add(vanitySoapDish);

  // 3. Small amber essential-oil dropper bottle tucked cleanly beside the left shell shoulder
  const oilDropper = buildEssentialOilDropper(mats);
  oilDropper.position.set(-0.375, counterY + 0.001, 0.185);
  oilDropper.rotation.y = 0.38;
  toiletriesGroup.add(oilDropper);

  // Dedicated local multi-bounce lighting + Contact-AO bake on all vanity toiletries!
  bakeLocalPropLighting(toiletriesGroup, initialBakedMaps.field, {
    worldOrigin: new THREE.Vector3(BATH_ROOM_DIMS.halfW, 0, BATH_ROOM_DIMS.sinkCenterZ),
    worldRotY: -Math.PI / 2,
    contactPlaneLocalY: counterY + 0.002,
    waterWorldY: counterY + 0.090,
    waterBounceStrength: 0.18,
    ambientFloor: 0.58,
  });
  vanityGroup.add(toiletriesGroup);

  // Lush 3D wet olive-emerald leafy twigs + tiny white blossoms framing behind the shell deck without hiding the scalloped rim!
  const sinkFoliage = buildFaucetFoliageDrape(mats, 0.96);
  sinkFoliage.position.set(0, counterY + 0.065, 0.052);
  vanityGroup.add(sinkFoliage);

  // Animated translucent aerated pouring water stream splashing from the brass waterfall spout into the emerald sink!
  const sinkStreamMat = createWaterStreamMaterial(textures.waterEmeraldSwirl);
  const streamTopY = faucetMountY + sinkFaucetBuilt.spoutTipLocal.y * 1.06;
  const streamBotY = counterY + 0.084;
  const streamH = Math.max(0.05, streamTopY - streamBotY);
  const sinkStream = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0085, 0.0135, streamH, 12, 8, true),
    sinkStreamMat,
  );
  sinkStream.position.set(
    0,
    streamBotY + streamH * 0.5,
    faucetMountZ + sinkFaucetBuilt.spoutTipLocal.z * 1.06,
  );
  vanityGroup.add(sinkStream);

  // Delicate silky rising volumetric steam wisps ("细腻拉丝体积雾") curling off the emerald sink liquid!
  const sinkSteamMats: THREE.ShaderMaterial[] = [];
  const steamSpecs: Array<[number, number, number, number, number, number]> = [
    [0.0, counterY + 0.26, waterCenterZ, 0.50, 0.44, 0.0],
    [-0.08, counterY + 0.30, waterCenterZ - 0.04, 0.46, 0.46, 0.62],
    [0.08, counterY + 0.28, waterCenterZ + 0.04, 0.44, 0.42, -0.68],
    [0.0, counterY + 0.33, 0.24, 0.50, 0.50, 1.48],
  ];
  steamSpecs.forEach(([sx, sy, sz, sw, sh, ry], idx) => {
    const tex = idx % 2 === 0 ? textures.steamWispy : textures.steamWispyAlt;
    const sm = createVolumetricSteamMaterial(tex, 3.1 + idx * 1.9, 0.22);
    sinkSteamMats.push(sm);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh, 6, 8), sm);
    mesh.position.set(sx, sy, sz);
    mesh.rotation.y = ry;
    vanityGroup.add(mesh);
  });

  // Antique carved-brass framed oval wall mirror above the vanity (with edge-condensation fog mask!)
  const mirrorFrame = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.026, 14, 40), brassMat);
  mirrorFrame.scale.set(0.86, 1.24, 0.55);
  mirrorFrame.position.set(0, 1.58, 0.022);
  vanityGroup.add(mirrorFrame);

  const mirrorMat = mats.plain(
    {
      color: 0xd0e2dc,
      roughness: 0.55,
      roughnessMap: textures.mirrorFogMask,
      metalness: 0.90,
      envMapIntensity: 1.35,
      clearcoat: 0.35,
      clearcoatRoughness: 0.14,
    },
    0.45,
  );
  const mirrorGlass = new THREE.Mesh(new THREE.CircleGeometry(0.31, 36), mirrorMat);
  mirrorGlass.scale.set(0.86, 1.24, 1);
  mirrorGlass.position.set(0, 1.58, 0.018);
  vanityGroup.add(mirrorGlass);

  // Warm antique brass frosted-glass wall sconce lantern above the mirror (INTERACTIVE #7)
  const sconceInteractGroup = new THREE.Group();
  vanityGroup.add(sconceInteractGroup);

  const sconceBack = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.060, 0.022, 18), brassMat);
  sconceBack.rotation.x = Math.PI / 2;
  sconceBack.position.set(0, 2.04, 0.012);
  sconceInteractGroup.add(sconceBack);

  const sconceArm = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.11, 10), brassMat);
  sconceArm.rotation.x = Math.PI / 2;
  sconceArm.position.set(0, 2.04, 0.062);
  sconceInteractGroup.add(sconceArm);

  const sconceGlobeMat = mats.plain(
    {
      color: 0xfff0cc,
      emissive: 0xffb858,
      emissiveIntensity: 1.65,
      roughness: 1.0,
      roughnessMap: textures.frostedGlassOrm,
      metalness: 0.0,
      clearcoat: 0.25,
      clearcoatRoughness: 0.22,
    },
    0.5,
  );
  const sconceGlobe = new THREE.Mesh(new THREE.SphereGeometry(0.062, 18, 16), sconceGlobeMat);
  sconceGlobe.scale.set(1.0, 1.18, 1.0);
  sconceGlobe.position.set(0, 2.00, 0.118);
  sconceInteractGroup.add(sconceGlobe);

  const sconceLight = new THREE.PointLight(0xffbc68, 2.05, 5.2, 1.65);
  sconceLight.position.set(0, 1.96, 0.24);
  vanityGroup.add(sconceLight);

  return {
    vanityGroup,
    sinkWater,
    sinkStream,
    sinkWaterMat,
    sinkStreamMat,
    sinkSteamMats,
    sinkSurfaceFogMats,
    faucetInteractGroup,
    sconceInteractGroup,
    sconceGlobeMat,
    sconceLight,
  };
}

/**
 * Builds the Back-Wall Carved Teak Louvered Window Shutters ("背后墙壁的百叶窗") with 14 real 3D slats per leaf!
 */
function buildBackLouveredShutters(
  louverWoodMat: THREE.MeshStandardMaterial,
  brassMat: THREE.MeshStandardMaterial,
  windowFogTex: THREE.Texture,
): { group: THREE.Group; rig: LouverShutterRig } {
  const group = new THREE.Group();
  const { backZ, winHalfW, winMinY, winMaxY } = BATH_ROOM_DIMS;
  const winW = winHalfW * 2;
  const winH = winMaxY - winMinY;
  const winCy = (winMinY + winMaxY) * 0.5;
  const frameDepth = 0.24;
  const frameThick = 0.098;

  // Deep architectural teak window jambs, stepped architrave casing, header, and wet sloped sill
  const topFrame = new THREE.Mesh(new THREE.BoxGeometry(winW + frameThick * 2.2, frameThick, frameDepth), louverWoodMat);
  topFrame.position.set(0, winMaxY + frameThick * 0.5, backZ - frameDepth * 0.22);
  topFrame.castShadow = true;
  topFrame.receiveShadow = true;
  group.add(topFrame);

  // Inner stepped crown bead trim along header
  const headerTrim = new THREE.Mesh(new THREE.BoxGeometry(winW + frameThick * 2.5, 0.032, 0.048), louverWoodMat);
  headerTrim.position.set(0, winMaxY + frameThick + 0.014, backZ + 0.036);
  group.add(headerTrim);

  // Projecting weathered sill with rounded front bullnose & water-drip apron underneath
  const sill = new THREE.Mesh(new THREE.BoxGeometry(winW + frameThick * 2.7, 0.068, frameDepth + 0.13), louverWoodMat);
  sill.position.set(0, winMinY - 0.032, backZ - frameDepth * 0.12 + 0.048);
  sill.castShadow = true;
  sill.receiveShadow = true;
  group.add(sill);

  const sillApron = new THREE.Mesh(new THREE.BoxGeometry(winW + frameThick * 2.1, 0.046, 0.032), louverWoodMat);
  sillApron.position.set(0, winMinY - 0.082, backZ + 0.024);
  group.add(sillApron);

  for (const sx of [-1, 1]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(frameThick, winH + frameThick, frameDepth), louverWoodMat);
    jamb.position.set(sx * (winHalfW + frameThick * 0.5), winCy, backZ - frameDepth * 0.22);
    jamb.receiveShadow = true;
    group.add(jamb);
    // Stepped inner casing trim strip
    const casing = new THREE.Mesh(new THREE.BoxGeometry(0.034, winH + frameThick * 1.4, 0.032), louverWoodMat);
    casing.position.set(sx * (winHalfW + frameThick + 0.014), winCy, backZ + 0.032);
    group.add(casing);
  }

  // Translucent unevenly-fogged mirror-reflective window glass material (clear drip trails show crisp mirror reflection!)
  const mirrorFogGlassMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uFogMap: { value: windowFogTex },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform sampler2D uFogMap;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;

      void main() {
        vec4 fogSample = texture2D(uFogMap, vUv);
        float fogDensity = fogSample.a;

        // Grazing Fresnel mirror reflection (stronger on oblique open shutter angle & clear drip trails!)
        float ndotv = abs(dot(normalize(vNormalW), normalize(vViewDir)));
        float fresnel = pow(1.0 - ndotv, 2.35);
        float clearGlass = 1.0 - fogDensity * 0.72;

        // Reflected interior bathhouse ambiance: warm vanity sconce glow on right + emerald tub glow below + cool skylight above
        vec3 reflCol = mix(vec3(0.24, 0.44, 0.40), vec3(0.76, 0.88, 0.86), vUv.y * 0.75 + 0.15);
        float warmSconce = exp(-pow((vUv.x - 0.78) * 2.6, 2.0) - pow((vUv.y - 0.56) * 2.8, 2.0));
        float tubEmerald = exp(-pow((vUv.y - 0.18) * 3.4, 2.0)) * 0.55;
        reflCol += vec3(0.95, 0.76, 0.48) * warmSconce * 0.65;
        reflCol += vec3(0.22, 0.72, 0.62) * tubEmerald;

        // Uneven milky condensation mist tinted softly by rainforest light
        vec3 fogCol = vec3(0.74, 0.85, 0.83);
        float mirrorAmt = (0.14 + 0.58 * fresnel) * clearGlass;
        float mistAmt = fogDensity * 0.34;
        float alpha = clamp(mistAmt + mirrorAmt * 0.85, 0.06, 0.62);
        vec3 finalCol = mix(reflCol, fogCol, clamp(mistAmt / max(0.01, mistAmt + mirrorAmt), 0.0, 1.0));
        gl_FragColor = vec4(finalCol, alpha);
      }
    `,
  });

  // Left & Right hinged wooden louvered shutter leaves
  const leafW = winHalfW - 0.015;
  const leafH = winH - 0.025;
  const stileW = 0.072;
  const slats: THREE.Mesh[] = [];

  const buildShutterLeaf = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * (winHalfW - 0.008), winCy, backZ + 0.035);

    const leaf = new THREE.Group();
    leaf.position.set(-side * leafW * 0.5, 0, 0);
    pivot.add(leaf);

    // Outer mortised wooden stiles & chamfered inner rabbet beads
    for (const sx of [-leafW * 0.5 + stileW * 0.5, leafW * 0.5 - stileW * 0.5]) {
      const stile = new THREE.Mesh(new THREE.BoxGeometry(stileW, leafH, 0.048), louverWoodMat);
      stile.position.set(sx, 0, 0);
      stile.castShadow = true;
      stile.receiveShadow = true;
      leaf.add(stile);
      // Inner recessed molding bead strip
      const bead = new THREE.Mesh(new THREE.BoxGeometry(0.014, leafH - 0.14, 0.054), louverWoodMat);
      bead.position.set(sx + (sx < 0 ? stileW * 0.5 : -stileW * 0.5), 0, 0);
      leaf.add(bead);
    }
    // Top, middle lock rail, and wider bottom kick-rail (authentic vintage carpentry proportions!)
    const railSpecs: Array<[number, number]> = [
      [leafH * 0.5 - 0.048, 0.072],
      [0.0, 0.082],
      [-leafH * 0.5 + 0.062, 0.098],
    ];
    for (const [ry, rh] of railSpecs) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(leafW - stileW * 1.35, rh, 0.048), louverWoodMat);
      rail.position.set(0, ry, 0);
      rail.receiveShadow = true;
      leaf.add(rail);
    }

    // Translucent unevenly-fogged mirror-reflective glass pane inset into back sash rabbet of each shutter leaf!
    const glassW = leafW - stileW * 1.85;
    const glassH = leafH - 0.22;
    const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(glassW, glassH), mirrorFogGlassMat);
    glassPane.position.set(0, 0, -0.024);
    glassPane.renderOrder = 4;
    leaf.add(glassPane);

    // 14 continuous elliptical airfoil 3D tilting louver slats + brass tilt-rod staples!
    const slatW = leafW - stileW * 1.95;
    const slatGeo = createAirfoilSlatGeometry(slatW);
    const stapleGeo = new THREE.TorusGeometry(0.006, 0.0018, 6, 10);
    for (const section of [-1, 1]) {
      const secBase = section * (leafH * 0.24);
      for (let k = 0; k < 7; k++) {
        const sy = secBase + (k - 3) * 0.095;
        const slat = new THREE.Mesh(slatGeo, louverWoodMat);
        slat.position.set(0, sy, 0.002);
        slat.rotation.x = 0.22;
        leaf.add(slat);
        slats.push(slat);

        // Tiny antique brass staple linking each slat to the central tilt control rod
        const staple = new THREE.Mesh(stapleGeo, brassMat);
        staple.position.set(0, sy, 0.025);
        leaf.add(staple);
      }
    }

    // Central wooden tilt control rod with turned finial ends
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0095, leafH - 0.20, 10), louverWoodMat);
    rod.position.set(0, 0, 0.032);
    leaf.add(rod);

    // Antique brass shutter pull ring & backplate + sliding barrel latch bolt on center meeting stile
    const escutcheon = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.072, 0.008), brassMat);
    escutcheon.position.set(-side * (leafW * 0.5 - 0.042), -0.015, 0.028);
    leaf.add(escutcheon);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.015, 12, 10), brassMat);
    knob.position.set(-side * (leafW * 0.5 - 0.042), -0.015, 0.042);
    leaf.add(knob);
    if (side === -1) {
      // Sliding brass barrel bolt lock mounted across center lock rail
      const boltBar = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.085, 8), brassMat);
      boltBar.rotation.z = Math.PI / 2;
      boltBar.position.set(leafW * 0.5 - 0.032, 0.032, 0.032);
      leaf.add(boltBar);
    }

    // 3 weathered antique brass butterfly hinge plates with visible knuckle barrels & screw heads
    for (const hy of [-leafH * 0.37, 0.0, leafH * 0.37]) {
      const hingePin = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.076, 10), brassMat);
      hingePin.position.set(side * (leafW * 0.5 - 0.004), hy, 0.022);
      leaf.add(hingePin);
      const hingeLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.068, 0.005), brassMat);
      hingeLeaf.position.set(side * (leafW * 0.5 - 0.024), hy, 0.026);
      leaf.add(hingeLeaf);
      for (const sdy of [-0.020, 0.020]) {
        const screw = new THREE.Mesh(new THREE.SphereGeometry(0.0035, 6, 6), brassMat);
        screw.position.set(side * (leafW * 0.5 - 0.028), hy + sdy, 0.029);
        leaf.add(screw);
      }
    }

    return pivot;
  };

  const leftPivot = buildShutterLeaf(-1);
  const rightPivot = buildShutterLeaf(1);
  group.add(leftPivot, rightPivot);

  return { group, rig: { leftPivot, rightPivot, slats } };
}

/**
 * Builds the complete central one-point perspective Palm Bath 3D architectural sanctuary.
 */
export function buildPalmBathScene(
  textures: PalmBathTextureSet,
  initialBakedMaps: PalmBathBakedMaps,
): PalmBathSceneController {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x162b23);
  scene.fog = new THREE.FogExp2(0x3a524b, 0.044);
  scene.environment = initialBakedMaps.envMap;

  // Strict Central One-Point Perspective Camera ("正常中点透视", centered at x=0 looking straight along -Z!)
  const camera = new THREE.PerspectiveCamera(45, 1.5, 0.1, 30);
  const DEFAULT_CAM_POS = new THREE.Vector3(0, 1.62, 3.38);
  const DEFAULT_CAM_LOOK = new THREE.Vector3(0, 1.02, -1.65);
  camera.position.copy(DEFAULT_CAM_POS);
  camera.lookAt(DEFAULT_CAM_LOOK);

  const { halfW, height, backZ, frontZ, winHalfW, winMinY, winMaxY } = BATH_ROOM_DIMS;
  const depth = frontZ - backZ;
  const midZ = (backZ + frontZ) * 0.5;

  // Calibrated PBR Material Library (wires all 67 albedo + OpenGL normal + packed ORM maps + 12-bounce 3D GI)
  const mats = new PalmBathMaterialLibrary(textures, initialBakedMaps);

  // Worn antique cast-iron porcelain enamel (ZERO greasy clearcoat — ORM roughness 0.27..0.85 drives matte wear & grime!)
  const porcelainMat = mats.pbr('porcelain', {
    color: 0xdce6ee,
    normalStrength: 0.95,
    clearcoat: 0.06,
    clearcoatRoughness: 0.44,
    envMapIntensity: 0.46,
    lightMap: initialBakedMaps.propLightMap,
    lightMapIntensity: 0.34,
    giStrength: 0.34,
  });

  const brassMat = mats.pbr('brass', {
    normalStrength: 0.95,
    clearcoat: 0.06,
    clearcoatRoughness: 0.38,
    envMapIntensity: 1.15,
    giStrength: 0.45,
  });

  const brushedBrassMat = mats.pbr('brushedBrass', {
    normalStrength: 0.78,
    clearcoat: 0.06,
    clearcoatRoughness: 0.38,
    envMapIntensity: 1.18,
    giStrength: 0.42,
  });

  const pewterMat = mats.pbr('pewter', {
    normalStrength: 0.68,
    clearcoat: 0.08,
    clearcoatRoughness: 0.35,
    envMapIntensity: 1.12,
    giStrength: 0.45,
  });

  const louverWoodMat = mats.pbr('louver', {
    normalStrength: 0.90,
    clearcoat: 0.03,
    clearcoatRoughness: 0.56,
    envMapIntensity: 0.32,
    lightMap: initialBakedMaps.propLightMap,
    lightMapIntensity: 0.48,
    giStrength: 0.55,
  });

  const wainscotWoodMat = mats.pbr('wainscot', {
    normalStrength: 0.92,
    clearcoat: 0.04,
    clearcoatRoughness: 0.54,
    envMapIntensity: 0.34,
    lightMap: initialBakedMaps.propLightMap,
    lightMapIntensity: 0.48,
    giStrength: 0.55,
  });

  const lmScale = initialBakedMaps.lightMapScale ?? 1.15;

  // Track architectural materials for seamless live 12-bounce lightmap swapping & GI inspection toggle
  const lightmappedWalls: {
    back: THREE.MeshPhysicalMaterial;
    left: THREE.MeshPhysicalMaterial;
    right: THREE.MeshPhysicalMaterial;
    floor: THREE.MeshPhysicalMaterial;
    ceiling: THREE.MeshPhysicalMaterial;
    props: THREE.MeshPhysicalMaterial[];
  } = {
    back: mats.pbr('wallTile', {
      color: 0xeaf2f0,
      normalStrength: 0.96,
      clearcoat: 0.14,
      clearcoatRoughness: 0.28,
      envMapIntensity: 0.46,
      lightMap: initialBakedMaps.backWallLightMap,
      lightMapIntensity: lmScale * 1.12,
      volumeGi: false,
    }),
    left: mats.pbr('wallTile', {
      color: 0xeaf2f0,
      repeat: [2.4, 1.4],
      normalStrength: 0.96,
      clearcoat: 0.14,
      clearcoatRoughness: 0.28,
      envMapIntensity: 0.45,
      lightMap: initialBakedMaps.leftWallLightMap,
      lightMapIntensity: lmScale * 1.12,
      volumeGi: false,
    }),
    right: mats.pbr('wallTile', {
      color: 0xeaf2f0,
      repeat: [2.4, 1.4],
      normalStrength: 0.96,
      clearcoat: 0.14,
      clearcoatRoughness: 0.28,
      envMapIntensity: 0.46,
      lightMap: initialBakedMaps.rightWallLightMap,
      lightMapIntensity: lmScale * 1.12,
      volumeGi: false,
    }),
    floor: mats.pbr('floorSlate', {
      repeat: [2.4, 2.8],
      normalStrength: 1.18,
      clearcoat: 0.12,
      clearcoatRoughness: 0.28,
      envMapIntensity: 0.62,
      lightMap: initialBakedMaps.floorLightMap,
      lightMapIntensity: lmScale * 1.15,
      volumeGi: false,
    }),
    ceiling: mats.pbr('ceiling', {
      repeat: [2.2, 2.6],
      normalStrength: 0.78,
      envMapIntensity: 0.22,
      lightMap: initialBakedMaps.ceilingLightMap,
      lightMapIntensity: lmScale * 1.15,
      volumeGi: false,
    }),
    props: [porcelainMat, louverWoodMat, wainscotWoodMat],
  };

  // ==================== 1. ARCHITECTURAL ROOM SHELL (ONE-POINT PERSPECTIVE) ====================
  // Wet Basalt Slate Floor
  const floorGeo = ensureUv2(new THREE.PlaneGeometry(halfW * 2, depth));
  const floorMesh = new THREE.Mesh(floorGeo, lightmappedWalls.floor);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.set(0, 0, midZ);
  floorMesh.receiveShadow = true;
  scene.add(floorMesh);

  // Physical Contact-AO Floor Grounding Decals (anchors tub, clawfeet, planter, vanity, and bath mat solidly!)
  const contactAoTex = createContactAoTexture();
  const addContactAo = (x: number, z: number, rx: number, rz: number, opacity: number) => {
    const aoMat = new THREE.MeshBasicMaterial({
      map: contactAoTex,
      transparent: true,
      opacity,
      depthWrite: false,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(rx * 2, rz * 2), aoMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.0025, z);
    scene.add(m);
  };
  // Bathtub belly soft ambient occlusion + 4 crisp clawfoot contact shadows
  addContactAo(BATH_ROOM_DIMS.tubCenterX, BATH_ROOM_DIMS.tubCenterZ, 1.05, 0.54, 0.52);
  for (const [fx, fz] of [[-0.66, 0.25], [0.66, 0.25], [-0.66, -0.25], [0.66, -0.25]]) {
    addContactAo(BATH_ROOM_DIMS.tubCenterX + fx, BATH_ROOM_DIMS.tubCenterZ + fz, 0.14, 0.14, 0.65);
  }
  // Monstera stoneware planter base contact shadow
  addContactAo(BATH_ROOM_DIMS.monsteraX, BATH_ROOM_DIMS.monsteraZ, 0.34, 0.34, 0.62);
  // Right vanity cabinet underside + leg contact shadow
  addContactAo(BATH_ROOM_DIMS.halfW - 0.30, BATH_ROOM_DIMS.sinkCenterZ, 0.42, 0.58, 0.56);
  // Wooden spa bath mat grounding shadow
  addContactAo(BATH_ROOM_DIMS.tubCenterX + 0.04, BATH_ROOM_DIMS.tubCenterZ + 0.80, 0.50, 0.30, 0.38);

  // Coffered Lime-Plaster Ceiling + Converging Teak Perspective Ceiling Beams!
  const ceilGeo = ensureUv2(new THREE.PlaneGeometry(halfW * 2, depth));
  const ceilMesh = new THREE.Mesh(ceilGeo, lightmappedWalls.ceiling);
  ceilMesh.rotation.x = Math.PI / 2;
  ceilMesh.position.set(0, height, midZ);
  scene.add(ceilMesh);

  for (const bx of [-halfW + 0.10, -1.12, 1.12, halfW - 0.10]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, depth), wainscotWoodMat);
    beam.position.set(bx, height - 0.07, midZ);
    scene.add(beam);
  }
  // Cross tie beam above window header
  const backHeaderBeam = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2, 0.16, 0.16), wainscotWoodMat);
  backHeaderBeam.position.set(0, height - 0.08, backZ + 0.08);
  scene.add(backHeaderBeam);

  // Left & Right Side Walls (converging symmetrically to central vanishing point!)
  const leftWallGeo = ensureUv2(new THREE.PlaneGeometry(depth, height));
  const leftWall = new THREE.Mesh(leftWallGeo, lightmappedWalls.left);
  leftWall.rotation.y = Math.PI / 2;
  leftWall.position.set(-halfW, height * 0.5, midZ);
  leftWall.receiveShadow = true;
  scene.add(leftWall);

  const rightWallGeo = ensureUv2(new THREE.PlaneGeometry(depth, height));
  const rightWall = new THREE.Mesh(rightWallGeo, lightmappedWalls.right);
  rightWall.rotation.y = -Math.PI / 2;
  rightWall.position.set(halfW, height * 0.5, midZ);
  rightWall.receiveShadow = true;
  scene.add(rightWall);

  // Back Wall built from 4 crisp panels around the central louvered window opening (ZERO z-fighting!)
  const addBackWallPiece = (x0: number, x1: number, y0: number, y1: number) => {
    const geo = createMappedWallRect(x0, x1, y0, y1, halfW, height, 0.46);
    const mesh = new THREE.Mesh(geo, lightmappedWalls.back);
    mesh.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5, backZ);
    mesh.receiveShadow = true;
    scene.add(mesh);
  };
  addBackWallPiece(-halfW, -winHalfW, 0, height);
  addBackWallPiece(winHalfW, halfW, 0, height);
  addBackWallPiece(-winHalfW, winHalfW, 0, winMinY);
  addBackWallPiece(-winHalfW, winHalfW, winMaxY, height);

  // Source-Engine Dark Oiled Vertical Teak Wainscoting & Continuous Ogee Chair-Rail Moldings!
  const wainH = 0.86;
  const wainPanelMat = mats.pbr('wainscot', {
    repeat: [3.2, 1.0],
    normalStrength: 1.05,
    clearcoat: 0.16,
    clearcoatRoughness: 0.42,
    envMapIntensity: 0.44,
    lightMap: initialBakedMaps.propLightMap,
    lightMapIntensity: 0.46,
    giStrength: 0.52,
  });
  const backWain = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2, wainH, 0.032), wainPanelMat);
  backWain.position.set(0, wainH * 0.5, backZ + 0.016);
  scene.add(backWain);
  const backRail = new THREE.Mesh(createOgeeMoldingGeometry(halfW * 2, 0.064, 0.058), wainscotWoodMat);
  backRail.position.set(0, wainH + 0.022, backZ + 0.012);
  scene.add(backRail);

  for (const sx of [-1, 1]) {
    const sideWain = new THREE.Mesh(new THREE.BoxGeometry(0.032, wainH, depth), wainPanelMat);
    sideWain.position.set(sx * (halfW - 0.016), wainH * 0.5, midZ);
    scene.add(sideWain);
    const sideRail = new THREE.Mesh(createOgeeMoldingGeometry(depth, 0.064, 0.058), wainscotWoodMat);
    sideRail.rotation.y = sx < 0 ? Math.PI / 2 : -Math.PI / 2;
    sideRail.position.set(sx * (halfW - 0.012), wainH + 0.022, midZ);
    scene.add(sideRail);
    const baseBoard = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.12, depth), wainscotWoodMat);
    baseBoard.position.set(sx * (halfW - 0.026), 0.06, midZ);
    scene.add(baseBoard);
  }

  // ==================== 2. BLENDER 4.2 BOTANICAL 3D RAINFOREST & CLOUD-FOREST VISTA ====================
  // Strictly placed outside the outward-swinging louvered shutter sweep volume (hinge z = -1.865, max sweep z = -3.15)!
  const rainforestMats: THREE.ShaderMaterial[] = [];
  const winCy = (winMinY + winMaxY) * 0.5;

  // Photorealistic misty tropical cloud-forest mountain canopy vista (z = -5.75)
  const rfFarMat = createRainforestLayerMaterial(textures.rainforestFar, 0.005, true);
  rainforestMats.push(rfFarMat);
  const rfFar = new THREE.Mesh(new THREE.PlaneGeometry(10.6, 6.2, 8, 6), rfFarMat);
  rfFar.position.set(0, winCy + 0.10, -5.75);
  scene.add(rfFar);

  // Blender 4.2.23 LTS 3D Botanical Rainforest Diorama (curved ringed palm trunks, mossy banyan branch,
  // aerial lianas, arched pinnate palm crowns, Alocasia elephant ears & Cyathea tree-fern rosettes,
  // with Blender-baked overcast canopy GI & understory AO in COLOR_0!)
  const exteriorFernColliders: Array<{
    mesh: THREE.Group;
    baseX: number;
    baseZ: number;
    radius: number;
  }> = [];

  const rainforest3DGroup = new THREE.Group();
  scene.add(rainforest3DGroup);

  const barkMat = new THREE.MeshStandardMaterial({
    color: 0x383e26,
    roughness: 0.88,
    metalness: 0.0,
    vertexColors: true,
    envMapIntensity: 0.32,
  });
  const palmFrondMat = new THREE.MeshStandardMaterial({
    map: textures.rainforestMid,
    alphaTest: 0.34,
    side: THREE.DoubleSide,
    roughness: 0.52,
    metalness: 0.0,
    vertexColors: true,
    envMapIntensity: 0.42,
  });
  const understoryMat = new THREE.MeshStandardMaterial({
    map: textures.rainforestNear,
    alphaTest: 0.34,
    side: THREE.DoubleSide,
    roughness: 0.48,
    metalness: 0.0,
    vertexColors: true,
    envMapIntensity: 0.44,
  });

  const rfLoader = new GLTFLoader();
  rfLoader.load(
    rainforestGlbUrl,
    (gltf) => {
      const root = gltf.scene;
      root.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const n = obj.name.toLowerCase();
        if (n.includes('trunk')) {
          obj.material = barkMat;
        } else if (n.includes('palm')) {
          obj.material = palmFrondMat;
        } else {
          obj.material = understoryMat;
        }
      });
      rainforest3DGroup.add(root);
      ensureLightmapUvChannel(root);
    },
    undefined,
    (err) => {
      console.warn('[PalmBath] Failed to load Blender botanical rainforest GLB:', err);
    },
  );

  // Blender 3D rainforest vertices sit strictly at z <= -3.65 (outside shutter sweep z = -3.15);
  // keep exteriorFernColliders ready for any future close-sill foliage colliders.

  // Multi-depth GPU Procedural Tropical Rain Curtains + 3-Layer Drifting Blender Cycles Volumetric Valley Mist
  // (Strictly outside the outward-swinging shutter collision arc: z <= -3.36!)
  const exteriorRainMats: THREE.ShaderMaterial[] = [];
  const exteriorRainMeshes: THREE.Mesh[] = [];
  const rainLayerSpecs: Array<{
    z: number;
    w: number;
    h: number;
    cols: number;
    speed: number;
    slant: number;
    opacity: number;
    seed: number;
  }> = [
    { z: -3.36, w: 4.5, h: 2.9, cols: 44.0, speed: 3.15, slant: 0.14, opacity: 0.68, seed: 11.3 },
    { z: -3.98, w: 5.8, h: 3.4, cols: 72.0, speed: 2.45, slant: 0.12, opacity: 0.52, seed: 37.7 },
    { z: -4.72, w: 7.4, h: 4.2, cols: 104.0, speed: 1.85, slant: 0.10, opacity: 0.36, seed: 73.1 },
  ];

  for (const rl of rainLayerSpecs) {
    const rMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 1.0 },
        uCols: { value: rl.cols },
        uSpeed: { value: rl.speed },
        uSlant: { value: rl.slant },
        uOpacity: { value: rl.opacity },
        uSeed: { value: rl.seed },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uIntensity;
        uniform float uCols;
        uniform float uSpeed;
        uniform float uSlant;
        uniform float uOpacity;
        uniform float uSeed;
        varying vec2 vUv;

        float hash11(float p) {
          p = fract(p * 0.1031);
          p *= p + 33.33;
          p *= p + p;
          return fract(p);
        }

        void main() {
          // Wind-slanted raindrop coordinate space
          vec2 uv = vUv;
          uv.x += (1.0 - uv.y) * uSlant;

          float colId = floor(uv.x * uCols);
          float colX = fract(uv.x * uCols);
          float rnd1 = hash11(colId + uSeed);
          float rnd2 = hash11(colId * 1.73 + uSeed * 2.1);

          // Staggered drop speed & vertical streak density per column
          float dropSpeed = uSpeed * (0.78 + rnd1 * 0.44);
          float yScroll = uv.y * (2.6 + rnd2 * 1.4) + uTime * dropSpeed + rnd1 * 17.0;
          float cellId = floor(yScroll);
          float cellY = fract(yScroll);
          float cellRnd = hash11(colId * 19.3 + cellId * 7.1 + uSeed);

          // ~50% of cells carry an active raindrop for natural organic spacing
          float dropOn = step(0.50, cellRnd);

          // Soft tapered horizontal core + motion-blurred vertical droplet tail
          float centerX = 0.25 + 0.50 * hash11(colId * 5.7 + cellId * 11.3);
          float dx = abs(colX - centerX) * 9.5;
          float coreX = exp(-dx * dx);

          // Bright droplet head near bottom of cell (cellY ~ 0.15), wispy fading tail upward
          float head = smoothstep(0.04, 0.16, cellY) * smoothstep(0.84, 0.14, cellY);
          float sparkle = exp(-pow((cellY - 0.15) * 16.0, 2.0)) * 0.80;
          float streak = dropOn * coreX * (head * 0.78 + sparkle);

          // Soft atmospheric vertical/edge vignette so rain curtain blends naturally
          float edgeFade = smoothstep(0.0, 0.10, vUv.x) * smoothstep(1.0, 0.90, vUv.x)
                         * smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.90, vUv.y);
          float alpha = streak * uOpacity * uIntensity * edgeFade;
          if (alpha < 0.004) discard;

          // Silver-emerald rainforest backlit raindrop tint
          vec3 col = mix(vec3(0.74, 0.90, 0.88), vec3(0.96, 1.0, 0.99), sparkle);
          gl_FragColor = vec4(col * alpha, alpha);
        }
      `,
    });
    const rMesh = new THREE.Mesh(new THREE.PlaneGeometry(rl.w, rl.h), rMat);
    rMesh.position.set(0, winCy + 0.04, rl.z);
    rMesh.renderOrder = 3;
    scene.add(rMesh);
    exteriorRainMats.push(rMat);
    exteriorRainMeshes.push(rMesh);
  }

  // 3-Layer Drifting Blender Cycles 3D Principled Volume Rainforest Valley Mist (z = -3.48, -4.22, -5.08)
  const exteriorMistMats: THREE.ShaderMaterial[] = [];
  const mistLayerSpecs: Array<{
    z: number;
    y: number;
    w: number;
    h: number;
    driftA: number;
    driftB: number;
    opacity: number;
  }> = [
    { z: -3.48, y: winMinY + 0.56, w: 5.2, h: 2.25, driftA: 0.018, driftB: -0.011, opacity: 0.18 },
    { z: -4.22, y: winMinY + 0.84, w: 6.8, h: 2.85, driftA: -0.014, driftB: 0.009, opacity: 0.24 },
    { z: -5.08, y: winMinY + 1.08, w: 8.8, h: 3.75, driftA: 0.009, driftB: -0.006, opacity: 0.28 },
  ];
  for (const ml of mistLayerSpecs) {
    const mMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uMistMap: { value: textures.steamWispyAlt },
        uTime: { value: 0 },
        uSunBoost: { value: 0 },
        uDriftA: { value: ml.driftA },
        uDriftB: { value: ml.driftB },
        uOpacity: { value: ml.opacity },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D uMistMap;
        uniform float uTime;
        uniform float uSunBoost;
        uniform float uDriftA;
        uniform float uDriftB;
        uniform float uOpacity;
        varying vec2 vUv;

        void main() {
          vec2 uvA = vec2(fract(vUv.x * 1.15 + uTime * uDriftA), vUv.y);
          vec2 uvB = vec2(fract(vUv.x * 1.65 + uTime * uDriftB + 0.37), clamp(vUv.y * 0.92 + 0.04, 0.0, 1.0));
          vec4 sA = texture2D(uMistMap, uvA);
          vec4 sB = texture2D(uMistMap, uvB);
          float dA = max(sA.a, (sA.r + sA.g + sA.b) * 0.333);
          float dB = max(sB.a, (sB.r + sB.g + sB.b) * 0.333);
          float density = dA * 0.62 + dB * 0.48;

          // Soft valley fog profile: thicker near lower canopy, wispy feathering at top & sides
          float vertFade = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.28, vUv.y);
          float sideFade = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
          float rainBoost = mix(1.0, 0.42, uSunBoost);
          float alpha = clamp(density * vertFade * sideFade * uOpacity * rainBoost, 0.0, 0.72);
          if (alpha < 0.005) discard;

          vec3 rainMistCol = vec3(0.68, 0.84, 0.81);
          vec3 sunHazeCol = vec3(0.92, 0.95, 0.84);
          vec3 col = mix(rainMistCol, sunHazeCol, uSunBoost);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const mMesh = new THREE.Mesh(new THREE.PlaneGeometry(ml.w, ml.h), mMat);
    mMesh.position.set(0, ml.y, ml.z);
    mMesh.renderOrder = 2;
    scene.add(mMesh);
    exteriorMistMats.push(mMat);
  }

  // ==================== 3. BACK WALL WOODEN LOUVERED SHUTTERS (INTERACTIVE) ====================
  const { group: shuttersGroup, rig: shutterRig } = buildBackLouveredShutters(
    louverWoodMat,
    brassMat,
    textures.windowFog,
  );
  scene.add(shuttersGroup);

  // Volumetric louvered light shafts streaming from the rainforest window across the steamy bathhouse!
  const lightShaftMat = createLouverLightShaftMaterial(textures.steamWispy);
  const shaftGroup = new THREE.Group();
  for (let s = 0; s < 4; s++) {
    const sx = -0.82 + s * 0.55;
    const shaft = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 2.95, 2, 2), lightShaftMat);
    shaft.position.set(sx, 1.42, -0.78);
    shaft.rotation.set(0.58, (s - 1.5) * 0.08, -0.10);
    shaftGroup.add(shaft);
  }
  scene.add(shaftGroup);

  // ==================== 4. HERO CENTER HORIZONTAL CLAWFOOT BATHTUB ====================
  const tubGroup = new THREE.Group();
  tubGroup.position.set(BATH_ROOM_DIMS.tubCenterX, 0, BATH_ROOM_DIMS.tubCenterZ);
  scene.add(tubGroup);

  // Sculpted antique cast-iron Victorian clawfoot tub hull raised cleanly on brass feet (y base = 0.095)
  const tubHullGeo = createVictorianTubHullGeometry(BATH_ROOM_DIMS.tubHalfLen, BATH_ROOM_DIMS.tubHalfWid, 0.595);
  const tubHull = new THREE.Mesh(tubHullGeo, porcelainMat);
  tubHull.position.y = 0.095;
  tubHull.castShadow = true;
  tubHull.receiveShadow = true;
  tubGroup.add(tubHull);

  // 4 Sculpted Baroque S-Scroll Cast-Brass Lion-Paw Claw Feet clasping the cast-iron belly onto wet floor y = 0!
  const footOffsets: Array<[number, number]> = [
    [-0.66, 0.25],
    [0.66, 0.25],
    [-0.66, -0.25],
    [0.66, -0.25],
  ];
  for (const [fx, fz] of footOffsets) {
    const footGrp = new THREE.Group();
    footGrp.position.set(fx, 0, fz);
    const zSign = fz > 0 ? 1 : -1;
    const xSign = fx > 0 ? 1 : -1;

    // Ornate scalloped cast-brass acanthus mounting plate hugging the tub lower belly
    const plate = new THREE.Mesh(new THREE.SphereGeometry(0.062, 18, 12), brassMat);
    plate.scale.set(1.15, 1.38, 0.52);
    plate.position.set(0, 0.158, zSign * 0.004);
    plate.rotation.x = zSign * 0.34;
    plate.castShadow = true;
    footGrp.add(plate);

    // Sculpted Baroque S-scroll leg strut curving outward from tub belly to lion-paw ankle
    const scrollCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.172, zSign * 0.002),
      new THREE.Vector3(xSign * 0.012, 0.132, zSign * 0.036),
      new THREE.Vector3(xSign * 0.018, 0.082, zSign * 0.024),
      new THREE.Vector3(xSign * 0.022, 0.044, zSign * 0.044),
    ]);
    const scrollLeg = new THREE.Mesh(new THREE.TubeGeometry(scrollCurve, 16, 0.024, 12, false), brassMat);
    scrollLeg.castShadow = true;
    footGrp.add(scrollLeg);

    // Molded brass collar ring at the ankle joint
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.008, 10, 18), brassMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(xSign * 0.020, 0.056, zSign * 0.036);
    footGrp.add(collar);

    // Floor orb gripped firmly by the cast-brass lion talons at y = 0.0
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.038, 16, 12), brassMat);
    ball.scale.set(1.14, 0.78, 1.14);
    ball.position.set(xSign * 0.024, 0.029, zSign * 0.046);
    ball.castShadow = true;
    footGrp.add(ball);

    // 3 curved cast-brass lion-paw talons arching over the floor orb
    for (let t = -1; t <= 1; t++) {
      const talonCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(xSign * 0.020 + t * 0.014, 0.054, zSign * 0.040),
        new THREE.Vector3(xSign * 0.024 + t * 0.024, 0.040, zSign * 0.068),
        new THREE.Vector3(xSign * 0.026 + t * 0.026, 0.016, zSign * 0.076),
      ]);
      const talon = new THREE.Mesh(new THREE.TubeGeometry(talonCurve, 10, 0.0095, 8, false), brassMat);
      footGrp.add(talon);
    }
    tubGroup.add(footGrp);
  }

  // 3D Embossed Brass Overflow Rosette & Beaded Plug Chain inside left wall of the tub!
  const overflowGroup = new THREE.Group();
  const ovX = -BATH_ROOM_DIMS.tubHalfLen + 0.068;
  const ovY = 0.565;
  const rosette = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.033, 0.012, 20), brassMat);
  rosette.rotation.z = Math.PI / 2;
  rosette.position.set(ovX, ovY, 0);
  overflowGroup.add(rosette);
  const rosetteRim = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.0045, 8, 20), brassMat);
  rosetteRim.rotation.y = Math.PI / 2;
  rosetteRim.position.set(ovX + 0.006, ovY, 0);
  overflowGroup.add(rosetteRim);
  const chainEye = new THREE.Mesh(new THREE.TorusGeometry(0.008, 0.0022, 6, 12), brassMat);
  chainEye.position.set(ovX + 0.012, ovY - 0.014, 0);
  overflowGroup.add(chainEye);
  // Subtle hanging beaded brass plug chain descending into the emerald bathwater
  for (let b = 0; b < 9; b++) {
    const t = b / 8;
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.0034, 6, 6), brassMat);
    bead.position.set(ovX + 0.014 + Math.sin(t * 2.2) * 0.004, ovY - 0.022 - t * 0.088, Math.sin(t * 3.1) * 0.003);
    overflowGroup.add(bead);
  }
  tubGroup.add(overflowGroup);

  // Luminous Emerald-Jade Swirling Bathwater Surface inside the horizontal clawfoot tub!
  const tubWaterGeo = createOvalWaterGeometry(BATH_ROOM_DIMS.tubHalfLen * 0.91, BATH_ROOM_DIMS.tubHalfWid * 0.89, 44);
  const tubWaterMat = createEmeraldLiquidMaterial({
    swirlTex: textures.waterEmeraldSwirl,
    pourUV: [0.16, 0.56], // right under the left brass faucet spout!
    duckyUV: [0.40, 0.48], // where the yellow rubber ducky floats!
    isSink: false,
  });
  const tubWater = new THREE.Mesh(tubWaterGeo, tubWaterMat);
  tubWater.rotation.x = -Math.PI / 2;
  tubWater.position.set(0, BATH_ROOM_DIMS.tubWaterY, 0);
  tubGroup.add(tubWater);

  // Ornate Carved Golden-Brass Faucet + Tall Overhead Rain-Shower Arch at left tub rim (INTERACTIVE)
  const tubFaucetInteract = new THREE.Group();
  const tubFaucetBuilt = buildOrnateBrassFaucet(brassMat, pewterMat, true);
  // Mount at the left-back end of the horizontal bathtub, angled gracefully into the emerald water!
  tubFaucetBuilt.group.position.set(-BATH_ROOM_DIMS.tubHalfLen + 0.06, 0.67, -0.07);
  tubFaucetBuilt.group.rotation.y = Math.PI * 0.44;
  tubFaucetBuilt.group.scale.setScalar(1.08);
  tubFaucetInteract.add(tubFaucetBuilt.group);

  // Glossy 3D wet botanical branches & tiny cream blossoms draped gracefully around the tub brass faucet!
  const tubFaucetFoliage = buildFaucetFoliageDrape(mats, 1.12);
  tubFaucetFoliage.position.set(-BATH_ROOM_DIMS.tubHalfLen + 0.03, 0.69, -0.10);
  tubFaucetFoliage.rotation.y = Math.PI * 0.36;
  tubGroup.add(tubFaucetFoliage);
  tubGroup.add(tubFaucetInteract);

  // Animated translucent water stream pouring from the carved brass tub gooseneck spout!
  const tubStreamMat = createWaterStreamMaterial(textures.waterEmeraldSwirl);
  const tubSpoutWorldLocal = tubFaucetBuilt.spoutTipLocal
    .clone()
    .multiplyScalar(1.08)
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI * 0.44)
    .add(tubFaucetBuilt.group.position);
  const tubStreamH = Math.max(0.08, tubSpoutWorldLocal.y - BATH_ROOM_DIMS.tubWaterY + 0.02);
  const tubStream = new THREE.Mesh(
    new THREE.CylinderGeometry(0.011, 0.018, tubStreamH, 12, 10, true),
    tubStreamMat,
  );
  tubStream.position.set(
    tubSpoutWorldLocal.x,
    BATH_ROOM_DIMS.tubWaterY - 0.01 + tubStreamH * 0.5,
    tubSpoutWorldLocal.z,
  );
  tubGroup.add(tubStream);

  // Delicate individual sparkling water threads falling softly from the vintage overhead brass rain showerhead!
  const showerStreamMat = createWaterStreamMaterial(textures.waterEmeraldSwirl);
  const showerSprayGroup = new THREE.Group();
  if (tubFaucetBuilt.showerHeadLocal) {
    const shPos = tubFaucetBuilt.showerHeadLocal
      .clone()
      .multiplyScalar(1.08)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI * 0.44)
      .add(tubFaucetBuilt.group.position);
    const shH = Math.max(0.3, shPos.y - BATH_ROOM_DIMS.tubWaterY);
    const threadGeo = new THREE.CylinderGeometry(0.0024, 0.0038, shH, 6, 8, true);
    for (let k = 0; k < 7; k++) {
      const ang = (k / 6) * Math.PI * 2;
      const rad = k === 0 ? 0 : 0.032;
      const thread = new THREE.Mesh(threadGeo, showerStreamMat);
      thread.position.set(
        shPos.x + Math.cos(ang) * rad,
        BATH_ROOM_DIMS.tubWaterY + shH * 0.5,
        shPos.z + Math.sin(ang) * rad,
      );
      thread.rotation.z = -Math.cos(ang) * 0.035;
      thread.rotation.x = Math.sin(ang) * 0.035;
      showerSprayGroup.add(thread);
    }
    tubGroup.add(showerSprayGroup);
  }

  // Continuous Sculpted Vintage Rubber Ducky + Dedicated Local GI & Emerald-Water Bounce Bake (INTERACTIVE!)
  const caddyWorldPos = new THREE.Vector3(
    BATH_ROOM_DIMS.tubCenterX + 0.36,
    0.688,
    BATH_ROOM_DIMS.tubCenterZ,
  );
  const candleWorldPos = caddyWorldPos.clone().add(new THREE.Vector3(-0.032, 0.135, 0.065));
  const duckyWorldPos = new THREE.Vector3(
    BATH_ROOM_DIMS.tubCenterX - 0.22,
    BATH_ROOM_DIMS.tubWaterY - 0.012,
    BATH_ROOM_DIMS.tubCenterZ + 0.03,
  );

  const duckyGroup = buildSculptedRubberDucky(
    mats,
    initialBakedMaps.field,
    duckyWorldPos,
    candleWorldPos,
    (loadedRoot) => {
      ensureLightmapUvChannel(loadedRoot);
      registerInteractive('ducky', loadedRoot);
    },
  );
  duckyGroup.position.set(-0.22, BATH_ROOM_DIMS.tubWaterY - 0.012, 0.03);
  duckyGroup.rotation.y = -0.35;
  duckyGroup.scale.setScalar(1.22);
  tubGroup.add(duckyGroup);

  // Chamfered Honey-Teak Bath Caddy ("搁板") + Museum-Grade Spa Props & Dedicated Local GI + Candle Bounce Bake (INTERACTIVE!)
  const { group: caddyGroup, candleFlame, candleLight } = buildDetailedBathCaddy(
    mats,
    textures,
    brassMat,
    brushedBrassMat,
    initialBakedMaps.field,
    caddyWorldPos,
  );
  caddyGroup.position.set(0.36, 0.688, 0);
  tubGroup.add(caddyGroup);

  // Subtle low-lying milky cool surface mist blankets resting on the emerald bathwater
  const tubSurfaceFogMats: THREE.ShaderMaterial[] = [];
  for (let fi = 0; fi < 2; fi++) {
    const fm = createSurfaceFogMaterial(
      textures.steamVeilSoft,
      fi === 0 ? textures.steamWispy : textures.steamWispyAlt,
      fi * 2.1,
      fi === 0 ? 0.24 : 0.16,
    );
    tubSurfaceFogMats.push(fm);
    const fogMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(BATH_ROOM_DIMS.tubHalfLen * 1.85, BATH_ROOM_DIMS.tubHalfWid * 1.80),
      fm,
    );
    fogMesh.rotation.x = -Math.PI / 2;
    fogMesh.position.set(-0.04, BATH_ROOM_DIMS.tubWaterY + 0.020 + fi * 0.036, 0);
    tubGroup.add(fogMesh);
  }

  // Layered Silky Volumetric Steam Wisps ("细腻拉丝体积雾") rising organically off the bathtub emerald water!
  const tubSteamMats: THREE.ShaderMaterial[] = [];
  const tubSteamSpecs: Array<[number, number, number, number, number, number]> = [
    [-0.58, 0.96, 0.02, 1.02, 0.84, 0.08],
    [-0.14, 1.02, -0.05, 1.18, 0.90, -0.14],
    [0.32, 0.94, 0.04, 0.98, 0.78, 0.18],
    [-0.42, 1.10, -0.10, 0.92, 0.96, 0.44],
    [0.10, 1.14, 0.08, 1.06, 0.92, -0.40],
    [0.58, 0.90, -0.04, 0.82, 0.72, 0.25],
  ];
  tubSteamSpecs.forEach(([sx, sy, sz, sw, sh, ry], idx) => {
    const tex = idx % 2 === 0 ? textures.steamWispy : textures.steamWispyAlt;
    const sm = createVolumetricSteamMaterial(tex, idx * 1.37, 0.26);
    tubSteamMats.push(sm);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh, 6, 8), sm);
    mesh.position.set(sx, sy, sz);
    mesh.rotation.y = ry;
    tubGroup.add(mesh);
  });

  // ==================== 5. LEFT SCULPTURAL 3D MONSTERA DELICIOSA ("左边的龟背竹", INTERACTIVE) ====================
  const { group: monsteraGroup, foliageGroup: monsteraFoliage } = buildMonsteraPlant(mats);
  monsteraGroup.position.set(BATH_ROOM_DIMS.monsteraX, 0, BATH_ROOM_DIMS.monsteraZ);
  scene.add(monsteraGroup);

  // ==================== 6. RIGHT SIDE-VIEW SCALLOPED SEASHELL VANITY SINK ("右边的洗手台（侧面）", INTERACTIVE) ====================
  const {
    vanityGroup,
    sinkWater,
    sinkStream,
    sinkWaterMat,
    sinkStreamMat,
    sinkSteamMats,
    sinkSurfaceFogMats,
    faucetInteractGroup: sinkFaucetInteract,
    sconceInteractGroup,
    sconceGlobeMat,
    sconceLight,
  } = buildSideViewVanitySink(
    mats,
    textures,
    brassMat,
    brushedBrassMat,
    wainscotWoodMat,
    initialBakedMaps,
  );
  scene.add(vanityGroup);

  // ==================== 6B. BLENDER 4.2 SCULPTED WOVEN BATH RUG & LIVED-IN FLOOR CLUTTER ====================
  const rugMat = mats.pbr('rug', {
    color: 0xe4ddd0,
    normalStrength: 1.35,
    clearcoat: 0.0,
    sheen: 0.36,
    sheenRoughness: 0.92,
    sheenColor: new THREE.Color(0xf0eadc),
    envMapIntensity: 0.24,
    giStrength: 0.64,
    vertexColors: true,
  });
  const rugFringeMat = mats.plain(
    { color: 0xd8d0c0, roughness: 0.92, metalness: 0.0, vertexColors: true },
    0.62,
  );
  const rugLoader = new GLTFLoader();
  rugLoader.load(
    bathmatGlbUrl,
    (gltf) => {
      const root = gltf.scene;
      root.position.set(BATH_ROOM_DIMS.tubCenterX + 0.04, 0.002, BATH_ROOM_DIMS.tubCenterZ + 0.84);
      root.rotation.y = 0.035; // slight natural non-CAD lived-in angle!
      root.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        obj.castShadow = true;
        obj.receiveShadow = true;
        obj.material = obj.name.toLowerCase().includes('fringe') ? rugFringeMat : rugMat;
      });
      scene.add(root);
      ensureLightmapUvChannel(root);
    },
    undefined,
    (err) => {
      console.warn('[PalmBath] Failed to load Blender bath rug GLB:', err);
    },
  );

  // Blender 4.2 Grounded Lived-in Floor Clutter (askew vintage bath slippers, weathered wooden bath stool,
  // casually draped damp linen towel, hammered brass dipper bowl, volcanic pumice foot-stone & curled fallen leaves!)
  const slipperMat = mats.pbr('rug', {
    color: 0xc2b294,
    repeat: [2.2, 2.2],
    normalStrength: 1.15,
    clearcoat: 0.0,
    envMapIntensity: 0.26,
    giStrength: 0.62,
    vertexColors: true,
  });
  const stoolWoodMat = mats.pbr('louver', {
    color: 0x9b7958,
    normalStrength: 1.12,
    clearcoat: 0.04,
    clearcoatRoughness: 0.56,
    envMapIntensity: 0.32,
    giStrength: 0.60,
    vertexColors: true,
  });
  const drapedTowelMat = mats.pbr('towel', {
    color: 0xd6d2c5,
    repeat: [2.4, 2.4],
    normalStrength: 1.15,
    clearcoat: 0.0,
    sheen: 0.32,
    sheenRoughness: 0.90,
    envMapIntensity: 0.22,
    giStrength: 0.62,
    vertexColors: true,
  });
  const pumiceMat = mats.pbr('sponge', {
    color: 0x7a766c,
    normalStrength: 1.35,
    clearcoat: 0.0,
    envMapIntensity: 0.18,
    giStrength: 0.62,
    vertexColors: true,
  });
  const fallenLeafMat = mats.plain(
    { color: 0x4b5c2c, roughness: 0.68, metalness: 0.0, side: THREE.DoubleSide, vertexColors: true },
    0.58,
  );
  const clutterLoader = new GLTFLoader();
  clutterLoader.load(
    clutterGlbUrl,
    (gltf) => {
      const root = gltf.scene;
      root.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        obj.castShadow = true;
        obj.receiveShadow = true;
        const n = obj.name.toLowerCase();
        if (n.includes('slipper')) {
          obj.material = slipperMat;
        } else if (n.includes('stool')) {
          obj.material = stoolWoodMat;
        } else if (n.includes('towel')) {
          obj.material = drapedTowelMat;
        } else if (n.includes('brass') || n.includes('bowl')) {
          obj.material = brassMat;
        } else if (n.includes('pumice')) {
          obj.material = pumiceMat;
        } else {
          obj.material = fallenLeafMat;
        }
      });
      scene.add(root);
      ensureLightmapUvChannel(root);
    },
    undefined,
    (err) => {
      console.warn('[PalmBath] Failed to load Blender floor clutter GLB:', err);
    },
  );

  // ==================== 6C. ARCHITECTURAL IMPERFECTIONS (SEAM GRIME, DAMP CORNERS, WATER STREAKS & WET PUDDLES) ====================
  const grimeMat = new THREE.MeshBasicMaterial({
    map: textures.seamGrime,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const addGrimeDecal = (
    pos: [number, number, number],
    rot: [number, number, number],
    size: [number, number],
    opacity = 0.42,
  ) => {
    const m = opacity === 0.42 ? grimeMat : grimeMat.clone();
    if (opacity !== 0.42) m.opacity = opacity;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size[0], size[1]), m);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.rotation.set(rot[0], rot[1], rot[2]);
    mesh.renderOrder = 1;
    scene.add(mesh);
  };

  // Back wall damp corner seams & rain-drip water streaks below window sill & along chair-rail
  addGrimeDecal([-halfW + 0.34, 1.32, backZ + 0.008], [0, 0, 0], [0.68, 1.55], 0.44);
  addGrimeDecal([halfW - 0.34, 1.36, backZ + 0.008], [0, 0, 0], [0.68, 1.50], 0.40);
  addGrimeDecal([-0.55, 0.56, backZ + 0.042], [0, 0, 0], [1.15, 0.62], 0.36);
  addGrimeDecal([0.58, 0.54, backZ + 0.042], [0, 0, 0], [1.12, 0.60], 0.34);
  // Left & right tile-to-wainscot seam moisture stains + corner mildew
  addGrimeDecal([-halfW + 0.008, 1.24, -1.25], [0, Math.PI / 2, 0], [1.25, 1.15], 0.38);
  addGrimeDecal([halfW - 0.008, 1.28, -0.35], [0, -Math.PI / 2, 0], [1.35, 1.10], 0.36);
  addGrimeDecal([-halfW + 0.008, 0.42, 0.35], [0, Math.PI / 2, 0], [1.45, 0.72], 0.34);
  // Floor corner dust & baseboard damp grime strips
  addGrimeDecal([-halfW + 0.42, 0.004, backZ + 0.42], [-Math.PI / 2, 0, 0], [0.85, 0.85], 0.46);
  addGrimeDecal([halfW - 0.42, 0.004, backZ + 0.42], [-Math.PI / 2, 0, 0], [0.85, 0.85], 0.42);
  addGrimeDecal([BATH_ROOM_DIMS.tubCenterX - 0.68, 0.004, BATH_ROOM_DIMS.tubCenterZ + 0.34], [-Math.PI / 2, 0, 0.4], [0.88, 0.66], 0.36);
  addGrimeDecal([BATH_ROOM_DIMS.monsteraX + 0.14, 0.004, BATH_ROOM_DIMS.monsteraZ + 0.16], [-Math.PI / 2, 0, 1.1], [0.78, 0.72], 0.38);

  // Subtle wet floor specular puddles around bathtub shower splash zone & bath rug
  const puddleMat = new THREE.MeshPhysicalMaterial({
    color: 0x263834,
    roughness: 0.08,
    metalness: 0.02,
    clearcoat: 0.92,
    clearcoatRoughness: 0.06,
    transparent: true,
    opacity: 0.24,
    envMapIntensity: 1.35,
    depthWrite: false,
  });
  for (const [px, pz, rx, rz, rot] of [
    [-0.68, -0.14, 0.32, 0.22, 0.35],
    [0.52, -0.02, 0.24, 0.17, -0.55],
    [-0.22, 0.56, 0.26, 0.16, 0.18],
  ]) {
    const puddle = new THREE.Mesh(new THREE.CircleGeometry(1, 24), puddleMat);
    puddle.rotation.x = -Math.PI / 2;
    puddle.rotation.z = rot;
    puddle.scale.set(rx, rz, 1);
    puddle.position.set(px, 0.0032, pz);
    scene.add(puddle);
  }

  // ==================== 7. LIGHTING RIG (BALANCED WITH 12-BOUNCE LINEAR HDR LIGHTMAPS) ====================
  const hemiLight = new THREE.HemisphereLight(0xa6cbd2, 0x3b4d44, 0.68);
  scene.add(hemiLight);

  // Primary directional rainforest window key light (cool overcast daylight in rain, warm sun in sunny)
  const windowSunLight = new THREE.DirectionalLight(0xc8e4ec, 1.35);
  windowSunLight.position.set(0.45, 2.65, -3.2);
  windowSunLight.target.position.set(-0.08, 0.55, 0.25);
  windowSunLight.castShadow = true;
  windowSunLight.shadow.mapSize.set(1024, 1024);
  windowSunLight.shadow.camera.near = 0.5;
  windowSunLight.shadow.camera.far = 9.0;
  windowSunLight.shadow.camera.left = -2.8;
  windowSunLight.shadow.camera.right = 2.8;
  windowSunLight.shadow.camera.top = 2.8;
  windowSunLight.shadow.camera.bottom = -1.6;
  windowSunLight.shadow.bias = -0.0008;
  windowSunLight.shadow.radius = 4;
  scene.add(windowSunLight, windowSunLight.target);

  // Soft upward seafoam-jade caustic bounce lights from BOTH bathtub & side vanity sink
  const tubCausticLight = new THREE.PointLight(0x52c2a4, 0.92, 4.2, 1.75);
  tubCausticLight.position.set(BATH_ROOM_DIMS.tubCenterX, 0.92, BATH_ROOM_DIMS.tubCenterZ);
  scene.add(tubCausticLight);

  const sinkCausticLight = new THREE.PointLight(0x58c6a8, 0.72, 2.8, 1.80);
  sinkCausticLight.position.set(BATH_ROOM_DIMS.sinkCenterX - 0.08, 1.12, BATH_ROOM_DIMS.sinkCenterZ);
  scene.add(sinkCausticLight);

  // Soft cool-white frontal bounce fill keeping porcelain & dark slate floor lifted without harsh CG blacks
  const frontFillLight = new THREE.PointLight(0xbcd4dc, 0.64, 7.5, 1.35);
  frontFillLight.position.set(-0.25, 1.88, 2.55);
  scene.add(frontFillLight);

  // ==================== 8. WORDLESS VISUAL HOVER-HIGHLIGHT REGISTRY (7 TARGETS) ====================
  const interactiveMeshes: THREE.Object3D[] = [];
  const interactiveRoots: Record<PalmBathInteractiveId, THREE.Object3D> = {
    'tub-faucet': tubFaucetInteract,
    'sink-faucet': sinkFaucetInteract,
    shutters: shuttersGroup,
    ducky: duckyGroup,
    caddy: caddyGroup,
    monstera: monsteraGroup,
    sconce: sconceInteractGroup,
  };
  const highlightRegistry: Record<PalmBathInteractiveId, HighlightableEntry[]> = {
    'tub-faucet': [],
    'sink-faucet': [],
    shutters: [],
    ducky: [],
    caddy: [],
    monstera: [],
    sconce: [],
  };
  const highlightAmount: Record<PalmBathInteractiveId, number> = {
    'tub-faucet': 0,
    'sink-faucet': 0,
    shutters: 0,
    ducky: 0,
    caddy: 0,
    monstera: 0,
    sconce: 0,
  };
  const highlightGlowColor: Record<PalmBathInteractiveId, THREE.Color> = {
    'tub-faucet': new THREE.Color(0xffe092),
    'sink-faucet': new THREE.Color(0x88e8cf),
    shutters: new THREE.Color(0x98d8b4),
    ducky: new THREE.Color(0xfff08a),
    caddy: new THREE.Color(0xffd078),
    monstera: new THREE.Color(0x76d69e),
    sconce: new THREE.Color(0xffdca0),
  };

  const registerInteractive = (id: PalmBathInteractiveId, root: THREE.Object3D) => {
    const clonedMap = new Map<THREE.Material, THREE.MeshStandardMaterial>();
    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      obj.userData.interactiveId = id;
      interactiveMeshes.push(obj);
      if (obj.material instanceof THREE.MeshStandardMaterial) {
        let isolated = clonedMap.get(obj.material);
        if (!isolated) {
          isolated = obj.material.clone();
          // Preserve shared 12-bounce irradianceVolume injection on cloned MeshPhysicalMaterials
          if (isolated instanceof THREE.MeshPhysicalMaterial) {
            const origStrength = (obj.material.userData?.giStrength as { value: number } | undefined)?.value;
            if (typeof origStrength === 'number' && origStrength > 0) {
              injectVolumeGi(isolated, mats.gi, origStrength);
            }
          }
          clonedMap.set(obj.material, isolated);
          highlightRegistry[id].push({
            mat: isolated,
            baseEmissive: isolated.emissive.clone(),
            baseIntensity: isolated.emissiveIntensity,
          });
        }
        obj.material = isolated;
      }
    });
  };

  registerInteractive('tub-faucet', tubFaucetInteract);
  registerInteractive('sink-faucet', sinkFaucetInteract);
  registerInteractive('shutters', shuttersGroup);
  registerInteractive('ducky', duckyGroup);
  registerInteractive('caddy', caddyGroup);
  registerInteractive('monstera', monsteraGroup);
  registerInteractive('sconce', sconceInteractGroup);
  // Also allow clicking directly on the sink water basin to toggle sink flow cleanly
  sinkWater.userData.interactiveId = 'sink-faucet';
  interactiveMeshes.push(sinkWater);

  // Guarantee every mesh in the scene has uv1 populated for Three.js r152+ lightMap.channel = 1
  ensureLightmapUvChannel(scene);

  // ==================== 9. 12-BOUNCE GI LIGHTMAP SWAPPER & GI INSPECT MODE ====================
  const savedAlbedos = new Map<THREE.MeshStandardMaterial, { map: THREE.Texture | null; color: THREE.Color }>();
  const allWallMats = [
    lightmappedWalls.back,
    lightmappedWalls.left,
    lightmappedWalls.right,
    lightmappedWalls.floor,
    lightmappedWalls.ceiling,
    ...lightmappedWalls.props,
  ];
  for (const m of allWallMats) {
    savedAlbedos.set(m, { map: m.map, color: m.color.clone() });
  }

  let giInspectActive = false;
  const setGiInspect = (enabled: boolean) => {
    if (giInspectActive === enabled) return;
    giInspectActive = enabled;
    for (const m of allWallMats) {
      const orig = savedAlbedos.get(m);
      if (!orig) continue;
      if (enabled) {
        m.map = null;
        m.color.setHex(0xe8ecea);
        m.lightMapIntensity = 1.36;
      } else {
        m.map = orig.map;
        m.color.copy(orig.color);
        m.lightMapIntensity =
          m === lightmappedWalls.floor || m === lightmappedWalls.ceiling
            ? lmScale * 1.15
            : m === lightmappedWalls.back || m === lightmappedWalls.left || m === lightmappedWalls.right
              ? lmScale * 1.12
              : 0.50;
      }
      m.needsUpdate = true;
    }
  };

  const applyBakedMaps = (maps: PalmBathBakedMaps) => {
    scene.environment = maps.envMap;
    mats.applyBakedMaps(maps);
    lightmappedWalls.back.lightMap = maps.backWallLightMap;
    lightmappedWalls.left.lightMap = maps.leftWallLightMap;
    lightmappedWalls.right.lightMap = maps.rightWallLightMap;
    lightmappedWalls.floor.lightMap = maps.floorLightMap;
    lightmappedWalls.ceiling.lightMap = maps.ceilingLightMap;
    for (const p of lightmappedWalls.props) {
      p.lightMap = maps.propLightMap;
      p.needsUpdate = true;
    }
    lightmappedWalls.back.needsUpdate = true;
    lightmappedWalls.left.needsUpdate = true;
    lightmappedWalls.right.needsUpdate = true;
    lightmappedWalls.floor.needsUpdate = true;
    lightmappedWalls.ceiling.needsUpdate = true;
  };

  // ==================== 9B. CAMERA PRESETS & INTERACTIVE ANCHORS ====================
  const CAMERA_PRESETS: Record<PalmBathCameraPreset, { pos: [number, number, number]; look: [number, number, number]; fov: number }> = {
    default: { pos: [0, 1.62, 3.38], look: [0, 1.02, -1.65], fov: 45 },
    'tub-water': { pos: [-0.25, 1.24, 0.72], look: [-0.24, 0.60, -0.66], fov: 42 },
    'vanity-sink': { pos: [1.14, 1.54, -0.10], look: [1.94, 0.90, -0.12], fov: 40 },
    'caddy-ducky': { pos: [-0.04, 1.18, 0.42], look: [0.02, 0.68, -0.66], fov: 36 },
    'brass-faucet': { pos: [-0.28, 1.32, 0.56], look: [-1.02, 1.05, -0.72], fov: 38 },
    monstera: { pos: [-0.35, 1.25, 1.22], look: [-1.62, 1.02, -0.58], fov: 42 },
    'window-rainforest': { pos: [0.0, 1.72, 1.40], look: [0.0, 1.72, -2.40], fov: 42 },
  };

  const setCameraPreset = (preset: PalmBathCameraPreset) => {
    const cfg = CAMERA_PRESETS[preset] ?? CAMERA_PRESETS.default;
    camera.fov = cfg.fov;
    camera.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
    camera.lookAt(cfg.look[0], cfg.look[1], cfg.look[2]);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
  };

  const getInteractiveAnchorWorld = (id: PalmBathInteractiveId): THREE.Vector3 => {
    const root = interactiveRoots[id];
    const box = new THREE.Box3().setFromObject(root);
    const center = new THREE.Vector3();
    if (!box.isEmpty()) {
      box.getCenter(center);
      return center;
    }
    return root.getWorldPosition(center);
  };

  // ==================== 10. REAL-TIME ANIMATION LOOP ====================
  let shutterOpenCurr = 1.0;
  let sunBoostCurr = 0.0;
  let tubFlowCurr = 1.0;
  let sinkFlowCurr = 1.0;

  const update = (dt: number, elapsed: number, state: PalmBathRuntimeState) => {
    const safeDt = Math.min(0.12, Math.max(0.008, dt));
    const lerpSpeed = Math.min(1, safeDt * 9.0);

    shutterOpenCurr += (state.shutterOpenTarget - shutterOpenCurr) * Math.min(1, safeDt * 7.5);
    const sunTarget = state.atmosphere === 'sunny' ? 1.0 : 0.0;
    sunBoostCurr += (sunTarget - sunBoostCurr) * Math.min(1, safeDt * 7.5);
    tubFlowCurr += ((state.tubFlowOn ? 1.0 : 0.0) - tubFlowCurr) * lerpSpeed;
    sinkFlowCurr += ((state.sinkFlowOn ? 1.0 : 0.0) - sinkFlowCurr) * lerpSpeed;
    const sconceActive = state.sconceOn !== false;

    // 1. Animate back wooden louvered shutters & tilting 3D slats smoothly!
    const leafSwing = shutterOpenCurr * 0.96;
    shutterRig.leftPivot.rotation.y = leafSwing;
    shutterRig.rightPivot.rotation.y = -leafSwing;
    const slatAngle = 0.14 + (1 - shutterOpenCurr) * 0.92;
    for (let i = 0; i < shutterRig.slats.length; i++) {
      shutterRig.slats[i].rotation.x = slatAngle;
    }

    // 1B. Real-time shutter-leaf collision volume solver vs exterior tropical ferns (ZERO clipping during swing!)
    const leafW = winHalfW - 0.015;
    const hingeZ = backZ + 0.035;
    const lx0 = -winHalfW + 0.008;
    const lx1 = lx0 + leafW * Math.cos(leafSwing);
    const lz1 = hingeZ - leafW * Math.sin(leafSwing);
    const rx0 = winHalfW - 0.008;
    const rx1 = rx0 - leafW * Math.cos(leafSwing);
    const rz1 = hingeZ - leafW * Math.sin(leafSwing);

    const pointToSegDist2D = (
      px: number,
      pz: number,
      ax: number,
      az: number,
      bx: number,
      bz: number,
    ): number => {
      const abx = bx - ax;
      const abz = bz - az;
      const lenSq = abx * abx + abz * abz;
      const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / lenSq)) : 0;
      const cx = ax + abx * t;
      const cz = az + abz * t;
      return Math.hypot(px - cx, pz - cz);
    };

    for (let i = 0; i < exteriorFernColliders.length; i++) {
      const col = exteriorFernColliders[i];
      const dLeft = pointToSegDist2D(col.baseX, col.baseZ, lx0, hingeZ, lx1, lz1);
      const dRight = pointToSegDist2D(col.baseX, col.baseZ, rx0, hingeZ, rx1, rz1);
      const minDist = Math.min(dLeft, dRight);
      const clearance = col.radius + 0.16; // bush radius + shutter thickness + air gap
      const pen = Math.max(0, clearance - minDist);
      const pushZ = -pen * 1.15;
      const pushX = Math.sign(col.baseX || 1) * pen * 0.35;
      const sway = Math.sin(elapsed * 1.15 + i * 1.7) * 0.025;
      col.mesh.position.x = col.baseX + pushX;
      col.mesh.position.z = col.baseZ + pushZ;
      col.mesh.rotation.x = -pen * 0.42 + sway * 0.6;
      col.mesh.rotation.z = sway;
    }

    // 2. Dynamic lighting, mist color, & volumetric rainforest light shafts
    const openGlow = 0.34 + 0.66 * shutterOpenCurr;
    windowSunLight.intensity = (0.85 + 1.15 * sunBoostCurr) * openGlow;
    windowSunLight.color.setRGB(
      0.74 + 0.24 * sunBoostCurr,
      0.88 + 0.08 * sunBoostCurr,
      0.94 - 0.14 * sunBoostCurr,
    );
    hemiLight.intensity = (0.44 + 0.22 * sunBoostCurr) * (0.72 + 0.28 * shutterOpenCurr);
    frontFillLight.intensity = 0.34 + 0.08 * sunBoostCurr;
    tubCausticLight.intensity = (0.46 + 0.22 * tubFlowCurr) * (0.94 + 0.06 * Math.sin(elapsed * 2.8));
    sinkCausticLight.intensity = (0.34 + 0.16 * sinkFlowCurr) * (0.94 + 0.06 * Math.cos(elapsed * 3.2));

    // Flickering warm spa candle on the wooden bath caddy & interactive brass sconce
    const candleFlicker = state.candleOn
      ? 0.90 + 0.14 * Math.sin(elapsed * 8.4) + 0.08 * Math.sin(elapsed * 14.7)
      : 0;
    candleFlame.visible = state.candleOn;
    candleFlame.scale.set(1, 0.85 + 0.25 * Math.sin(elapsed * 11.2), 1);
    candleLight.intensity = 0.55 * candleFlicker;
    sconceLight.intensity = sconceActive ? 0.82 + 0.05 * Math.sin(elapsed * 2.1) : 0.0;
    sconceGlobeMat.emissiveIntensity = sconceActive ? 1.15 : 0.05;

    // Soft humid fog breathing between cool misty overcast & warm sunlit haze
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.setRGB(
        0.22 + 0.16 * sunBoostCurr,
        0.31 + 0.14 * sunBoostCurr,
        0.30 + 0.06 * sunBoostCurr,
      );
      scene.fog.density = 0.044 - 0.010 * sunBoostCurr + 0.010 * (1 - shutterOpenCurr);
    }

    // 3. Update emerald-jade churning liquid shaders (BOTH bathtub AND right side-view sink!)
    tubWaterMat.uniforms.uTime.value = elapsed;
    tubWaterMat.uniforms.uFlow.value = tubFlowCurr;
    tubWaterMat.uniforms.uDuckyPulse.value = state.duckyPulse;
    tubWaterMat.uniforms.uSunBoost.value = sunBoostCurr;
    tubWaterMat.uniforms.uShutterOpen.value = shutterOpenCurr;
    tubWaterMat.uniforms.uCandleGlow.value = state.candleOn ? 1.0 : 0.0;

    sinkWaterMat.uniforms.uTime.value = elapsed + 1.3;
    sinkWaterMat.uniforms.uFlow.value = sinkFlowCurr;
    sinkWaterMat.uniforms.uSunBoost.value = sunBoostCurr;
    sinkWaterMat.uniforms.uShutterOpen.value = shutterOpenCurr;
    sinkWaterMat.uniforms.uCandleGlow.value = sconceActive ? 1.0 : 0.2;
    sinkWaterMat.uniforms.uHighlight.value = highlightAmount['sink-faucet'] * 0.35;

    // 4. Pouring water streams & delicate sparkling rain-shower threads
    tubStreamMat.uniforms.uTime.value = elapsed;
    tubStreamMat.uniforms.uFlow.value = tubFlowCurr;
    tubStream.visible = tubFlowCurr > 0.02;

    showerStreamMat.uniforms.uTime.value = elapsed * 1.25;
    showerStreamMat.uniforms.uFlow.value = tubFlowCurr * 0.72;
    showerSprayGroup.visible = tubFlowCurr > 0.02;

    sinkStreamMat.uniforms.uTime.value = elapsed * 1.1;
    sinkStreamMat.uniforms.uFlow.value = sinkFlowCurr;
    sinkStream.visible = sinkFlowCurr > 0.02;

    // 5. Low-lying surface mist blankets + delicate silky rising steam wisps + louver light shafts!
    for (const fm of tubSurfaceFogMats) {
      fm.uniforms.uTime.value = elapsed;
      fm.uniforms.uDensity.value = 0.85 + 0.35 * tubFlowCurr;
      fm.uniforms.uSunBoost.value = sunBoostCurr;
    }
    for (const fm of sinkSurfaceFogMats) {
      fm.uniforms.uTime.value = elapsed + 1.1;
      fm.uniforms.uDensity.value = 0.88 + 0.38 * sinkFlowCurr;
      fm.uniforms.uSunBoost.value = sunBoostCurr;
    }
    for (const sm of tubSteamMats) {
      sm.uniforms.uTime.value = elapsed;
      sm.uniforms.uDensityBoost.value = 0.78 + 0.38 * tubFlowCurr;
      sm.uniforms.uSunBoost.value = sunBoostCurr;
      sm.uniforms.uShutterOpen.value = shutterOpenCurr;
    }
    for (const sm of sinkSteamMats) {
      sm.uniforms.uTime.value = elapsed + 0.9;
      sm.uniforms.uDensityBoost.value = 0.82 + 0.40 * sinkFlowCurr;
      sm.uniforms.uSunBoost.value = sunBoostCurr;
      sm.uniforms.uShutterOpen.value = shutterOpenCurr;
    }
    lightShaftMat.uniforms.uTime.value = elapsed;
    lightShaftMat.uniforms.uShutterOpen.value = shutterOpenCurr;
    lightShaftMat.uniforms.uSunBoost.value = sunBoostCurr;

    // 6. Swaying deep emerald rainforest canopy + tropical rainfall streaks outside window
    for (const rm of rainforestMats) {
      rm.uniforms.uTime.value = elapsed;
      rm.uniforms.uSunBoost.value = sunBoostCurr;
    }
    const rainIntensity = Math.max(0, 1 - sunBoostCurr);
    const rainVisible = rainIntensity > 0.02;
    for (let i = 0; i < exteriorRainMats.length; i++) {
      exteriorRainMeshes[i].visible = rainVisible;
      if (rainVisible) {
        exteriorRainMats[i].uniforms.uTime.value = elapsed;
        exteriorRainMats[i].uniforms.uIntensity.value = rainIntensity;
      }
    }
    for (let i = 0; i < exteriorMistMats.length; i++) {
      exteriorMistMats[i].uniforms.uTime.value = elapsed;
      exteriorMistMats[i].uniforms.uSunBoost.value = sunBoostCurr;
    }

    // 7. Gentle yellow ducky bobbing + joyful click bounce & Monstera humid breeze sway!
    const bounceY = Math.sin(state.duckyPulse * Math.PI * 3.0) * 0.034 * state.duckyPulse;
    duckyGroup.position.y =
      BATH_ROOM_DIMS.tubWaterY - 0.012 + Math.sin(elapsed * 2.1) * 0.008 + bounceY;
    duckyGroup.rotation.z =
      Math.sin(elapsed * 1.7) * 0.07 + Math.sin(state.duckyPulse * Math.PI * 4.0) * 0.24 * state.duckyPulse;
    duckyGroup.rotation.y = -0.35 + Math.sin(elapsed * 0.52) * 0.18 + state.duckyPulse * 0.55;

    const rustle = Math.sin(elapsed * 11.0) * 0.065 * state.monsteraRustle;
    monsteraFoliage.rotation.z = Math.sin(elapsed * 0.9) * 0.022 + rustle;
    monsteraFoliage.rotation.x = Math.cos(elapsed * 0.72) * 0.016 + rustle * 0.5;

    // 8. Smooth, refined wordless visual hover-highlight glow on interactive 3D targets ONLY (zero text!)
    (Object.keys(highlightRegistry) as PalmBathInteractiveId[]).forEach((id) => {
      const target = state.hoveredId === id ? 1.0 : 0.0;
      highlightAmount[id] += (target - highlightAmount[id]) * Math.min(1, safeDt * 14.0);
      const amt = highlightAmount[id];
      const glow = highlightGlowColor[id];
      for (const entry of highlightRegistry[id]) {
        if (amt > 0.005) {
          entry.mat.emissive.copy(entry.baseEmissive).lerp(glow, amt * 0.56);
          entry.mat.emissiveIntensity = entry.baseIntensity + amt * 0.20;
        } else {
          entry.mat.emissive.copy(entry.baseEmissive);
          entry.mat.emissiveIntensity = entry.baseIntensity;
        }
      }
    });
  };

  const dispose = () => {
    contactAoTex.dispose();
    mats.dispose();
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
        obj.geometry?.dispose();
        const ms = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of ms) {
          m?.dispose();
        }
      }
    });
  };

  return {
    scene,
    camera,
    interactiveMeshes,
    applyBakedMaps,
    setGiInspect,
    setCameraPreset,
    getInteractiveAnchorWorld,
    update,
    dispose,
  };
}
