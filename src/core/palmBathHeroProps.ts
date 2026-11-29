import * as THREE from 'three';
import {
  SolvedPalmBathRadiosityField,
  evaluatePalmBathRadiosity,
} from './palmBathRadiosityBaker';
import { PalmBathMaterialLibrary } from './palmBathMaterials';
import { PalmBathTextureSet } from './palmBathTextures';

/**
 * High-craft sculpted hero props & local multi-bounce lighting baker for the Palm Bath sanctuary:
 *  1. Pixel-faithful Scalloped Seashell Celadon Ceramic Washbasin + Y-Body Brushed-Brass Cross-Handle Faucet
 *     (anchored directly to /home/antigravity/0b2ec76a9fc1dab2d040fc6a82dcbe5c.jpeg)
 *  2. Detailed Vanity Toiletries: Aesop-style Amber Apothecary Hand-Wash Pump Bottle + Embossed Artisanal Olive Soap
 *     on a Crackle Stoneware Fluted Dish + Amber Essential-Oil Dropper Bottle
 *  3. Continuous Sculpted Vintage Rubber Ducky with feathered wings, 2-part curved bill, meniscus ring & local GI bake
 *  4. Chamfered Honey-Teak Bath Caddy with hand-thrown stoneware candle, engraved apothecary bath-oil bottle,
 *     Archimedean-spiral rolled waffle-linen towel, organically sculpted sea sponge, embossed soap on dish & bath-salt jar
 *  5. Dedicated per-vertex local multi-bounce lighting + candle/emerald-water bounce + crevice Contact-AO baker
 */

export interface LocalBakeOptions {
  worldOrigin: THREE.Vector3;
  worldRotY?: number;
  /** Local Y plane of the resting surface (e.g. caddy top or marble counter) for grounded contact AO. */
  contactPlaneLocalY?: number;
  /** World-space position of the glowing caddy candle for local warm radiosity bounce. */
  candleWorldPos?: THREE.Vector3;
  candleStrength?: number;
  /** World-space Y height of the luminous emerald bathwater/sink water for upward jade caustic bounce. */
  waterWorldY?: number;
  waterBounceStrength?: number;
  /** Global ambient floor so no baked vertex crushes dark. */
  ambientFloor?: number;
}

/**
 * Bakes dedicated local multi-bounce lighting (12-bounce solved radiosity field + local candle bounce +
 * emerald water upward caustic bounce + resting-plane contact AO) into vertex colors on a sculpted hero prop group.
 * Automatically clones shared materials that need `vertexColors = true` while preserving all PBR maps.
 */
export function bakeLocalPropLighting(
  root: THREE.Object3D,
  field: SolvedPalmBathRadiosityField | null | undefined,
  opts: LocalBakeOptions,
): void {
  root.updateMatrixWorld(true);
  const rotY = opts.worldRotY ?? 0;
  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);
  const contactY = opts.contactPlaneLocalY ?? 0;
  const candleStrength = opts.candleStrength ?? 0;
  const waterStrength = opts.waterBounceStrength ?? 0.22;
  const floor = opts.ambientFloor ?? 0.52;

  const vLocal = new THREE.Vector3();
  const nLocal = new THREE.Vector3();
  const vGroup = new THREE.Vector3();
  const nGroup = new THREE.Vector3();
  const normalMat = new THREE.Matrix3();
  const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const relMat = new THREE.Matrix4();

  const clonedMats = new Map<THREE.Material, THREE.Material>();

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.userData?.skipLocalBake) return;
    const geo = obj.geometry;
    if (!geo || !geo.attributes.position) return;

    // Ensure geometry is unique before writing vertex colors
    const posAttr = geo.attributes.position as THREE.BufferAttribute;
    let normAttr = geo.attributes.normal as THREE.BufferAttribute | undefined;
    if (!normAttr) {
      geo.computeVertexNormals();
      normAttr = geo.attributes.normal as THREE.BufferAttribute;
    }

    relMat.multiplyMatrices(rootInv, obj.matrixWorld);
    normalMat.getNormalMatrix(relMat);

    const colors = new Float32Array(posAttr.count * 3);

    for (let i = 0; i < posAttr.count; i++) {
      vLocal.fromBufferAttribute(posAttr, i);
      nLocal.fromBufferAttribute(normAttr, i);

      vGroup.copy(vLocal).applyMatrix4(relMat);
      nGroup.copy(nLocal).applyMatrix3(normalMat).normalize();

      // Rotate & translate from group local frame to sanctuary world frame
      const wx = opts.worldOrigin.x + vGroup.x * cosR + vGroup.z * sinR;
      const wy = opts.worldOrigin.y + vGroup.y;
      const wz = opts.worldOrigin.z - vGroup.x * sinR + vGroup.z * cosR;

      const wnx = nGroup.x * cosR + nGroup.z * sinR;
      const wny = nGroup.y;
      const wnz = -nGroup.x * sinR + nGroup.z * cosR;

      // 1. Sample 12-bounce solved radiosity field at this world surface point
      let r = 0.72;
      let g = 0.76;
      let b = 0.78;
      if (field) {
        const irr = evaluatePalmBathRadiosity(field, wx, wy, wz, wnx, wny, wnz);
        r = floor + irr[0] * 0.62;
        g = floor + irr[1] * 0.62;
        b = floor + irr[2] * 0.62;
      }

      // 2. Resting-surface Contact AO & gentle downward cavity darkening
      const hAboveContact = Math.max(0, vGroup.y - contactY);
      const contactAo = 0.66 + 0.34 * Math.min(1, hAboveContact / 0.032);
      const hemiOcclusion = 0.84 + 0.16 * (wny * 0.5 + 0.5);
      const ao = contactAo * hemiOcclusion;
      r *= ao;
      g *= ao;
      b *= ao;

      // 3. Upward luminous emerald-jade caustic bounce from bathwater / sink water
      if (opts.waterWorldY !== undefined && waterStrength > 0) {
        const dyWater = Math.max(0.01, wy - opts.waterWorldY);
        const downFacing = Math.max(0, -wny * 0.72 + 0.28);
        const falloff = 1.0 / (1.0 + dyWater * dyWater * 14.0);
        const wb = downFacing * falloff * waterStrength;
        r += wb * 0.18;
        g += wb * 0.52;
        b += wb * 0.44;
      }

      // 4. Local warm golden bounce from the beeswax spa candle on the bath caddy
      if (opts.candleWorldPos && candleStrength > 0) {
        const dx = opts.candleWorldPos.x - wx;
        const dy = opts.candleWorldPos.y - wy;
        const dz = opts.candleWorldPos.z - wz;
        const dist2 = dx * dx + dy * dy + dz * dz;
        const dist = Math.sqrt(dist2) + 1e-4;
        const ndl = Math.max(0, (wnx * dx + wny * dy + wnz * dz) / dist);
        const atten = 1.0 / (1.0 + dist2 * 18.0);
        const cb = (0.28 + 0.72 * ndl) * atten * candleStrength;
        r += cb * 0.62;
        g += cb * 0.36;
        b += cb * 0.12;
      }

      // Clamp to well-behaved photographic multiplier range so PBR highlights never clip
      colors[i * 3] = Math.min(1.16, Math.max(0.46, r));
      colors[i * 3 + 1] = Math.min(1.16, Math.max(0.48, g));
      colors[i * 3 + 2] = Math.min(1.16, Math.max(0.48, b));
    }

    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));

    if (!Array.isArray(obj.material) && obj.material instanceof THREE.MeshStandardMaterial) {
      let cloned = clonedMats.get(obj.material);
      if (!cloned) {
        cloned = obj.material.clone();
        cloned.vertexColors = true;
        cloned.needsUpdate = true;
        clonedMats.set(obj.material, cloned);
      }
      obj.material = cloned;
    }
  });
}

// =================================================================================================
// 1. PIXEL-FAITHFUL SCALLOPED SEASHELL CELADON WASHBASIN + Y-BODY ANTIQUE BRASS CROSS-HANDLE FAUCET
//    (Reference: /home/antigravity/0b2ec76a9fc1dab2d040fc6a82dcbe5c.jpeg)
// =================================================================================================

/**
 * Evaluates the exact scalloped seashell outline & flute-rib relief at angle `th`:
 *  - `th = -PI/2` (-Z in vanityGroup local coords): flat horizontal wall-side tap deck
 *  - `th = +PI/2` (+Z in vanityGroup local coords): center-front scallop petal jutting into room
 *  - 9 crisp scalloped clamshell petals sweeping from upper-left shoulder across the front to upper-right shoulder
 */
function evalScallopedShellPoint(
  th: number,
  rx: number,
  rz: number,
): { ox: number; oz: number; ix: number; iz: number; lobe: number; flute: number; backBlend: number } {
  const c = Math.cos(th);
  const s = Math.sin(th); // -1 at back wall (-Z), +1 at front rim (+Z)

  // Normalize angle around front arc: th in [-PI, PI], with front = +PI/2
  // Back flat deck spans th in [-0.82*PI, -0.18*PI] (where s < -0.53)
  let a = th;
  while (a < -Math.PI) a += Math.PI * 2;
  while (a > Math.PI) a -= Math.PI * 2;

  // Map the scalloped arc from a = -0.18*PI (right back shoulder) through +PI/2 (front) to +1.18*PI (left back shoulder)
  let aArc = a;
  if (aArc < -0.5 * Math.PI) aArc += Math.PI * 2; // wrap left-back quadrant to +PI..+1.5*PI
  const arcStart = -0.16 * Math.PI;
  const arcEnd = 1.16 * Math.PI;
  const uArc = Math.max(0, Math.min(1, (aArc - arcStart) / (arcEnd - arcStart)));

  // Smooth mask = 1 along the 9-lobe scalloped front/sides, 0 along the straight back tap deck
  const edgeFade =
    THREE.MathUtils.smoothstep(uArc, 0.0, 0.07) *
    (1.0 - THREE.MathUtils.smoothstep(uArc, 0.93, 1.0));
  const backBlend = 1.0 - edgeFade;

  // 9 distinct clamshell lobes with rounded petal tips & crisp pinched notches between lobes
  const rawWave = Math.abs(Math.sin(uArc * 9.0 * Math.PI));
  const lobe = Math.pow(rawWave, 0.68) * edgeFade;
  // Flute crease ridge value (high at notches between lobes, recessed in petal centers)
  const flute = (1.0 - Math.pow(rawWave, 0.55)) * edgeFade;

  // Outer shell silhouette: slightly wider across the middle-front, flat straight edge at the back deck
  const shellFlare = 1.0 + 0.075 * lobe + 0.03 * Math.max(0, s);
  let ox = c * rx * shellFlare;
  let oz = s * rz * (1.0 + 0.085 * lobe);

  // Sculpt the straight flat back ledge & graceful concave neck-inward shoulders of the shell deck
  const backDeckZ = -rz * 0.96;
  if (s < -0.25) {
    const tBack = THREE.MathUtils.smoothstep(-s, 0.25, 0.68);
    // Straighten the back edge and narrow the rear deck width slightly (matching reference photo!)
    const deckHalfW = rx * 0.66;
    const flatX = THREE.MathUtils.clamp((c / Math.max(0.35, Math.abs(s) * 0.72 + 0.42)) * deckHalfW, -deckHalfW, deckHalfW);
    ox = THREE.MathUtils.lerp(ox, flatX, tBack * 0.72);
    oz = THREE.MathUtils.lerp(oz, backDeckZ, tBack);
  }

  // Inner oval bowl outline shifted slightly forward (+Z) to leave generous flat back deck for the Y-faucet & soap pump!
  const innerRx = rx * 0.78;
  const innerRz = rz * 0.65;
  const innerOffsetZ = rz * 0.14;
  // Subtle gentle scallop echo on the inner bowl rim crest
  const ix = c * innerRx * (1.0 + 0.016 * lobe);
  const iz = innerOffsetZ + s * innerRz * (1.0 + 0.018 * lobe);

  return { ox, oz, ix, iz, lobe, flute, backBlend };
}

/**
 * Builds the continuous sculpted Scalloped Seashell Celadon Ceramic Washbasin geometry
 * with flat back tap-deck, 9 fluted scalloped petals, wide rolled rim, and deep oval bowl.
 */
export function createScallopedShellSinkGeometry(
  rx = 0.36,
  rz = 0.27,
  bowlHeight = 0.145,
): THREE.BufferGeometry {
  const segU = 144; // High angular resolution so every single scallop notch & flute ridge is crisp and continuous!

  // Cross-section profile: [mixInnerToOuter (0=bowl center, 0.48=inner rim, 0.78=outer rim, 1=outer base), yNorm, isRim]
  // Runs inner floor -> up concave inner wall -> across sculpted scalloped rim -> rolled outer lip -> tapered belly
  const profile: Array<{ tRad: number; y: number; rimRelief: number; bowlFactor: number }> = [
    { tRad: 0.04, y: 0.04, rimRelief: 0.0, bowlFactor: 1.0 }, // center drain floor
    { tRad: 0.36, y: 0.06, rimRelief: 0.0, bowlFactor: 1.0 },
    { tRad: 0.68, y: 0.14, rimRelief: 0.0, bowlFactor: 1.0 },
    { tRad: 0.86, y: 0.34, rimRelief: 0.08, bowlFactor: 1.0 },
    { tRad: 0.96, y: 0.62, rimRelief: 0.20, bowlFactor: 1.0 },
    { tRad: 1.00, y: 0.86, rimRelief: 0.42, bowlFactor: 1.0 }, // inner rim lip
    // Wide sculpted scalloped shell flange / flat back deck (interpolates from inner rim to outer scalloped edge!)
    { tRad: 0.25, y: 0.94, rimRelief: 0.75, bowlFactor: 0.0 },
    { tRad: 0.62, y: 0.99, rimRelief: 1.00, bowlFactor: 0.0 },
    { tRad: 0.94, y: 1.00, rimRelief: 0.88, bowlFactor: 0.0 }, // outer scallop crest
    { tRad: 1.03, y: 0.93, rimRelief: 0.55, bowlFactor: 0.0 }, // rolled outer shell edge
    { tRad: 1.01, y: 0.80, rimRelief: 0.32, bowlFactor: 0.0 },
    { tRad: 0.95, y: 0.58, rimRelief: 0.20, bowlFactor: 0.0 },
    { tRad: 0.86, y: 0.32, rimRelief: 0.08, bowlFactor: 0.0 },
    { tRad: 0.72, y: 0.10, rimRelief: 0.0, bowlFactor: 0.0 },
    { tRad: 0.52, y: 0.0, rimRelief: 0.0, bowlFactor: 0.0 },
  ];

  const rings = profile.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r < rings; r++) {
    const p = profile[r];
    for (let i = 0; i <= segU; i++) {
      const u = i / segU;
      const th = -Math.PI + u * Math.PI * 2;
      const sh = evalScallopedShellPoint(th, rx, rz);

      let x: number;
      let z: number;
      if (p.bowlFactor > 0.5) {
        // Inside the recessed oval bowl
        const centerZ = rz * 0.14;
        x = sh.ix * p.tRad;
        z = centerZ + (sh.iz - centerZ) * p.tRad;
      } else {
        // Across the wide scalloped flange or outer shell skirt
        if (r <= 8) {
          x = THREE.MathUtils.lerp(sh.ix, sh.ox, p.tRad);
          z = THREE.MathUtils.lerp(sh.iz, sh.oz, p.tRad);
        } else {
          // Outer shell skirt tapering gracefully beneath the scalloped rim down onto the marble counter
          const centerZ = rz * 0.04;
          x = sh.ox * p.tRad;
          z = centerZ + (sh.oz - centerZ) * p.tRad;
        }
      }

      // Sculpted 3D seashell petal concavity & raised inter-lobe ribs on the rim!
      const fluteWave = (sh.flute * 0.0085 - sh.lobe * 0.0045) * p.rimRelief;
      // Back tap-deck stays level & slightly proud like the photo
      const backLift = sh.backBlend * 0.008 * p.rimRelief;
      const y = p.y * bowlHeight + fluteWave + backLift;

      positions.push(x, y, z);
      // Planar top-down projection UVs so mottled celadon glaze swirls flow naturally across the entire ceramic shell!
      uvs.push(x / (rx * 2.2) + 0.5, z / (rz * 2.2) + 0.5);
    }
  }

  const stride = segU + 1;
  for (let r = 0; r < rings - 1; r++) {
    for (let i = 0; i < segU; i++) {
      const a = r * stride + i;
      const b = a + 1;
      const c = (r + 1) * stride + i;
      const d = c + 1;
      // Verified outward-facing winding matching createVictorianTubHullGeometry
      indices.push(a, b, c, b, d, c);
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
 * Builds the pixel-faithful antique brushed-brass Y-body cross-handle mixer faucet
 * sitting on the back deck of the scalloped seashell sink (matching /home/antigravity/0b2ec76a9fc1dab2d040fc6a82dcbe5c.jpeg).
 */
export function buildShellSinkBrassFaucet(
  brushedBrassMat: THREE.MeshPhysicalMaterial,
  mats: PalmBathMaterialLibrary,
): { group: THREE.Group; spoutTipLocal: THREE.Vector3 } {
  const group = new THREE.Group();

  const ceramicCapMat = mats.plain(
    { color: 0xf4f2ec, roughness: 0.14, metalness: 0.02, clearcoat: 0.85, clearcoatRoughness: 0.08 },
    0.55,
  );
  const darkSealMat = mats.plain({ color: 0x262420, roughness: 0.72, metalness: 0.1 }, 0.4);

  // Flared sculpted monobloc base collar seated cleanly on the celadon shell deck
  const baseProfile = [
    new THREE.Vector2(0.038, 0.0),
    new THREE.Vector2(0.036, 0.012),
    new THREE.Vector2(0.031, 0.026),
    new THREE.Vector2(0.034, 0.058),
    new THREE.Vector2(0.030, 0.082),
    new THREE.Vector2(0.020, 0.094),
    new THREE.Vector2(0.0, 0.096),
  ];
  const baseBody = new THREE.Mesh(new THREE.LatheGeometry(baseProfile, 24), brushedBrassMat);
  group.add(baseBody);

  // Thin dark gasket ring beneath base
  const gasket = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.040, 0.004, 24), darkSealMat);
  gasket.position.y = 0.002;
  group.add(gasket);

  // Sculpted thick downward-curving waterfall brass spout projecting forward (+Z) over the shell basin!
  const spoutCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.072, 0.008),
    new THREE.Vector3(0, 0.096, 0.056),
    new THREE.Vector3(0, 0.092, 0.112),
    new THREE.Vector3(0, 0.068, 0.144),
    new THREE.Vector3(0, 0.048, 0.152),
  ]);
  const spoutGeo = new THREE.TubeGeometry(spoutCurve, 28, 0.0175, 16, false);
  // Gently flatten the spout cross-section vertically for that classic European arched bridge profile
  const sPos = spoutGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < sPos.count; i++) {
    sPos.setX(i, sPos.getX(i) * 1.18);
  }
  spoutGeo.computeVertexNormals();
  const spout = new THREE.Mesh(spoutGeo, brushedBrassMat);
  spout.castShadow = true;
  group.add(spout);

  // Flared brass aerator ring at spout tip
  const tipRing = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.019, 0.014, 18), brushedBrassMat);
  tipRing.position.set(0, 0.044, 0.152);
  tipRing.rotation.x = 0.24;
  group.add(tipRing);

  // Twin 42° splayed Victorian cross-handles projecting left & right upward from the central Y-mixer body!
  const valveProfile = [
    new THREE.Vector2(0.020, 0.0),
    new THREE.Vector2(0.022, 0.016),
    new THREE.Vector2(0.018, 0.030),
    new THREE.Vector2(0.021, 0.040),
    new THREE.Vector2(0.015, 0.052),
    new THREE.Vector2(0.017, 0.064),
    new THREE.Vector2(0.014, 0.074),
  ];
  const valveGeo = new THREE.LatheGeometry(valveProfile, 16);

  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.022, 0.062, -0.004);
    // Angle 42° outward and upward in the exact Y-shape of the reference photo!
    arm.rotation.z = -side * 0.82;
    arm.rotation.y = -side * 0.14;

    const sleeve = new THREE.Mesh(valveGeo, brushedBrassMat);
    arm.add(sleeve);

    // Fluted collar rings along valve stem
    for (const cy of [0.026, 0.046]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.0038, 8, 16), brushedBrassMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = cy;
      arm.add(ring);
    }

    // Central cross-handle hub + white glazed porcelain H/C index cap on top
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.013, 0.020, 16), brushedBrassMat);
    hub.position.y = 0.080;
    arm.add(hub);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.0105, 0.011, 0.005, 16), ceramicCapMat);
    cap.position.y = 0.091;
    arm.add(cap);

    // 4 turned brass cross spokes with spherical ball-tip finials!
    for (let k = 0; k < 4; k++) {
      const ang = (k * Math.PI) / 2 + Math.PI / 4;
      const spokeGrp = new THREE.Group();
      spokeGrp.position.y = 0.081;
      spokeGrp.rotation.y = ang;

      const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0034, 0.036, 10), brushedBrassMat);
      spoke.rotation.z = Math.PI / 2;
      spoke.position.x = 0.024;
      spokeGrp.add(spoke);

      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.0068, 12, 10), brushedBrassMat);
      finial.position.x = 0.043;
      spokeGrp.add(finial);
      arm.add(spokeGrp);
    }

    group.add(arm);
  }

  return {
    group,
    spoutTipLocal: new THREE.Vector3(0, 0.036, 0.154),
  };
}

// =================================================================================================
// 2. VANITY COUNTERTOP TOILETRIES: AESOP-STYLE HANDWASH PUMP BOTTLE + EMBOSSED SOAP ON CRACKLE DISH
// =================================================================================================

/**
 * Builds an Aesop-style dark amber apothecary glass hand-wash pump bottle with matte cotton paper label
 * & curved black pump dispenser (directly echoing the bottle on the back-right corner of the reference photo!).
 */
export function buildHandwashPumpBottle(mats: PalmBathMaterialLibrary): THREE.Group {
  const grp = new THREE.Group();

  const amberGlassMat = mats.plain(
    {
      color: 0x2a1409,
      roughness: 0.09,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.35,
    },
    0.48,
  );
  const blackPumpMat = mats.plain(
    { color: 0x1a1c1e, roughness: 0.42, metalness: 0.08, clearcoat: 0.22, clearcoatRoughness: 0.32 },
    0.45,
  );
  const labelMat = mats.pbr('handwashLabel', {
    normalStrength: 0.65,
    envMapIntensity: 0.25,
    giStrength: 0.58,
  });

  // Boston-round dark amber apothecary bottle (LatheGeometry with punt base & rounded shoulder)
  const bottleProfile = [
    new THREE.Vector2(0.0, 0.003),
    new THREE.Vector2(0.036, 0.0),
    new THREE.Vector2(0.041, 0.008),
    new THREE.Vector2(0.042, 0.118),
    new THREE.Vector2(0.040, 0.132),
    new THREE.Vector2(0.028, 0.148),
    new THREE.Vector2(0.015, 0.158),
    new THREE.Vector2(0.015, 0.172),
  ];
  const body = new THREE.Mesh(new THREE.LatheGeometry(bottleProfile, 28), amberGlassMat);
  body.castShadow = true;
  grp.add(body);

  // Wrap-around cream cotton paper label (open cylinder hugging the amber glass cleanly)
  const labelGeo = new THREE.CylinderGeometry(0.0428, 0.0428, 0.084, 32, 1, true, -Math.PI * 0.65, Math.PI * 1.3);
  const label = new THREE.Mesh(labelGeo, labelMat);
  label.position.y = 0.066;
  grp.add(label);

  // Ribbed matte-black threaded collar + vertical stem + sculpted curved pump dispenser nozzle
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.0175, 0.0180, 0.024, 22), blackPumpMat);
  collar.position.y = 0.174;
  grp.add(collar);
  for (const ry of [0.167, 0.174, 0.181]) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.0182, 0.0014, 6, 22), blackPumpMat);
    rib.rotation.x = Math.PI / 2;
    rib.position.y = ry;
    grp.add(rib);
  }
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0052, 0.0052, 0.026, 12), blackPumpMat);
  stem.position.y = 0.197;
  grp.add(stem);

  const headCap = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.014, 16), blackPumpMat);
  headCap.position.y = 0.214;
  grp.add(headCap);

  const nozzleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.215, 0.004),
    new THREE.Vector3(0, 0.214, 0.026),
    new THREE.Vector3(0, 0.206, 0.044),
    new THREE.Vector3(0, 0.197, 0.048),
  ]);
  const nozzle = new THREE.Mesh(new THREE.TubeGeometry(nozzleCurve, 14, 0.0042, 10, false), blackPumpMat);
  grp.add(nozzle);

  return grp;
}

/**
 * Builds an artisanal embossed cold-process olive-oat bar soap resting on a crackle-glazed fluted stoneware dish.
 */
export function buildArtisanSoapOnDish(
  mats: PalmBathMaterialLibrary,
  scale = 1.0,
): THREE.Group {
  const grp = new THREE.Group();

  const dishMat = mats.pbr('soapDish', {
    normalStrength: 0.78,
    clearcoat: 0.52,
    clearcoatRoughness: 0.22,
    envMapIntensity: 0.72,
    giStrength: 0.56,
  });
  const soapMat = mats.pbr('oliveSoap', {
    normalStrength: 1.05,
    clearcoat: 0.16,
    clearcoatRoughness: 0.44,
    envMapIntensity: 0.42,
    giStrength: 0.60,
  });

  // Hand-thrown shallow oval crackle stoneware soap dish
  const dishProfile = [
    new THREE.Vector2(0.0, 0.004),
    new THREE.Vector2(0.042, 0.0),
    new THREE.Vector2(0.056, 0.004),
    new THREE.Vector2(0.068, 0.018),
    new THREE.Vector2(0.065, 0.022),
    new THREE.Vector2(0.054, 0.012),
    new THREE.Vector2(0.0, 0.008),
  ];
  const dishGeo = new THREE.LatheGeometry(dishProfile, 32);
  const dish = new THREE.Mesh(dishGeo, dishMat);
  dish.scale.set(1.24, 1.0, 0.90);
  dish.castShadow = true;
  dish.receiveShadow = true;
  grp.add(dish);

  // 3 tiny raised stoneware drainage ridges inside the dish
  for (const rz of [-0.018, 0.0, 0.018]) {
    const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0026, 0.072, 8), dishMat);
    ridge.rotation.z = Math.PI / 2;
    ridge.position.set(0, 0.010, rz);
    grp.add(ridge);
  }

  // Sculpted pillow-beveled hand-cut cold-process olive soap bar with centered embossed botanical leaf!
  const sw = 0.082;
  const sd = 0.056;
  const r = 0.011;
  const shape = new THREE.Shape();
  shape.moveTo(-sw * 0.5 + r, -sd * 0.5);
  shape.lineTo(sw * 0.5 - r, -sd * 0.5);
  shape.quadraticCurveTo(sw * 0.5, -sd * 0.5, sw * 0.5, -sd * 0.5 + r);
  shape.lineTo(sw * 0.5, sd * 0.5 - r);
  shape.quadraticCurveTo(sw * 0.5, sd * 0.5, sw * 0.5 - r, sd * 0.5);
  shape.lineTo(-sw * 0.5 + r, sd * 0.5);
  shape.quadraticCurveTo(-sw * 0.5, sd * 0.5, -sw * 0.5, sd * 0.5 - r);
  shape.lineTo(-sw * 0.5, -sd * 0.5 + r);
  shape.quadraticCurveTo(-sw * 0.5, -sd * 0.5, -sw * 0.5 + r, -sd * 0.5);

  const soapGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 4,
    curveSegments: 8,
  });
  soapGeo.center();
  soapGeo.rotateX(-Math.PI / 2);
  // Map clean planar top-down UVs [0..1] so the embossed leaf sits dead-center on the soap top!
  const sp = soapGeo.attributes.position as THREE.BufferAttribute;
  const suv = new Float32Array(sp.count * 2);
  for (let i = 0; i < sp.count; i++) {
    const px = sp.getX(i);
    const pz = sp.getZ(i);
    suv[i * 2] = THREE.MathUtils.clamp(px / (sw + 0.012) + 0.5, 0, 1);
    suv[i * 2 + 1] = THREE.MathUtils.clamp(1.0 - (pz / (sd + 0.012) + 0.5), 0, 1);
  }
  soapGeo.setAttribute('uv', new THREE.Float32BufferAttribute(suv, 2));
  soapGeo.computeVertexNormals();

  const soap = new THREE.Mesh(soapGeo, soapMat);
  soap.position.set(0.002, 0.024, 0.001);
  soap.rotation.y = 0.09;
  soap.castShadow = true;
  grp.add(soap);

  grp.scale.setScalar(scale);
  return grp;
}

/**
 * Builds a small amber glass essential-oil dropper bottle for the vanity corner.
 */
export function buildEssentialOilDropper(mats: PalmBathMaterialLibrary): THREE.Group {
  const grp = new THREE.Group();
  const amberMat = mats.plain(
    { color: 0x3b1c0a, roughness: 0.08, metalness: 0.03, clearcoat: 1.0, clearcoatRoughness: 0.05 },
    0.5,
  );
  const rubberMat = mats.plain({ color: 0x202224, roughness: 0.68, metalness: 0.02 }, 0.45);
  const labelMat = mats.pbr('bathoilLabel', { normalStrength: 0.5, giStrength: 0.55 });

  const prof = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.017, 0),
    new THREE.Vector2(0.019, 0.005),
    new THREE.Vector2(0.019, 0.056),
    new THREE.Vector2(0.013, 0.068),
    new THREE.Vector2(0.008, 0.074),
    new THREE.Vector2(0.008, 0.082),
  ];
  grp.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 20), amberMat));
  const lbl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0195, 0.0195, 0.036, 20, 1, true, -Math.PI * 0.6, Math.PI * 1.2),
    labelMat,
  );
  lbl.position.y = 0.030;
  grp.add(lbl);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.012, 14), rubberMat);
  cap.position.y = 0.084;
  grp.add(cap);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.0072, 12, 10), rubberMat);
  bulb.scale.set(1, 1.85, 1);
  bulb.position.y = 0.098;
  grp.add(bulb);
  return grp;
}

// =================================================================================================
// 3. CONTINUOUS SCULPTED VINTAGE RUBBER DUCKY (BATHTUB HERO PROP)
// =================================================================================================

/**
 * Builds a continuous organic lofted vintage rubber ducky hull (plump chest, sculpted upturned teardrop tail,
 * smooth neck transition, feathered side wings, 2-part curved orange bill, recessed glossy eyes, and water meniscus).
 */
export function buildSculptedRubberDucky(
  mats: PalmBathMaterialLibrary,
  field?: SolvedPalmBathRadiosityField | null,
  worldPos?: THREE.Vector3,
  candleWorldPos?: THREE.Vector3,
): THREE.Group {
  const grp = new THREE.Group();

  const bodyMat = mats.pbr('ducky', {
    color: 0xfad748,
    normalStrength: 0.62,
    clearcoat: 0.64,
    clearcoatRoughness: 0.16,
    envMapIntensity: 0.85,
    giStrength: 0.58,
  });
  const billMat = mats.plain(
    {
      color: 0xe86e24,
      roughness: 0.24,
      metalness: 0.02,
      clearcoat: 0.55,
      clearcoatRoughness: 0.18,
    },
    0.58,
  );
  const eyeMat = mats.plain(
    { color: 0x0e0f12, roughness: 0.06, metalness: 0.05, clearcoat: 1.0, clearcoatRoughness: 0.04 },
    0.35,
  );

  // 1. Continuous closed-manifold sculpted ducky hull (plump waterline belly, full chest, solid upturned tail)
  const bodyGeo = new THREE.SphereGeometry(0.072, 36, 26);
  const bp = bodyGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < bp.count; i++) {
    const ox = bp.getX(i); // -0.072..+0.072 (+X front chest, -X rear tail)
    const oy = bp.getY(i);
    const oz = bp.getZ(i);
    const nx = ox / 0.072; // -1..+1
    const ny = oy / 0.072; // -1..+1

    const tTail = THREE.MathUtils.smoothstep(-nx, 0.15, 1.0);
    const tChest = THREE.MathUtils.smoothstep(nx, 0.20, 1.0);

    // Elongate front-to-back, smoothly pinch tail width & vertical thickness into a solid upturned point
    const x = ox * (1.30 + 0.24 * tTail + 0.06 * tChest);
    const z = oz * (0.96 - 0.62 * tTail * tTail);
    const yHalfThick = 0.80 * (1.0 - 0.42 * tTail * tTail);
    const tailCenterLift = tTail * tTail * 0.048;
    const chestLift = tChest * tChest * 0.008;
    let y = 0.032 + oy * yHalfThick + tailCenterLift + chestLift;
    // Gently flatten waterline keel on bottom
    if (ny < -0.35 && y < -0.008) {
      y = -0.008 + (y + 0.008) * 0.35;
    }
    bp.setXYZ(i, x, y, z);
  }
  bodyGeo.computeVertexNormals();
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  grp.add(bodyMesh);

  // 2. Smooth sculpted neck & rounded head with slight cheek fullness
  const neckGeo = new THREE.CylinderGeometry(0.032, 0.042, 0.038, 24);
  const neck = new THREE.Mesh(neckGeo, bodyMat);
  neck.position.set(0.050, 0.068, 0);
  neck.rotation.z = -0.18;
  grp.add(neck);

  const headGeo = new THREE.SphereGeometry(0.050, 28, 22);
  const hp = headGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < hp.count; i++) {
    const px = hp.getX(i);
    const py = hp.getY(i);
    const pz = hp.getZ(i);
    // Slight cute plump cheeks + subtly elongated back crown
    const cheek = Math.exp(-Math.pow((py + 0.012) * 35, 2)) * 0.0045;
    hp.setXYZ(i, px * 1.06, py * 0.98, pz * (1.0 + cheek * 14));
  }
  headGeo.computeVertexNormals();
  const head = new THREE.Mesh(headGeo, bodyMat);
  head.position.set(0.062, 0.106, 0);
  head.castShadow = true;
  grp.add(head);

  // Smooth rounded baby-duck crown curl (two soft overlapping teardrops)
  const tuftA = new THREE.Mesh(new THREE.SphereGeometry(0.012, 14, 12), bodyMat);
  tuftA.scale.set(1.55, 0.72, 0.65);
  tuftA.position.set(0.052, 0.154, 0);
  tuftA.rotation.z = 0.45;
  grp.add(tuftA);

  // 3. Sculpted teardrop relief side wings with layered feather curves hugging the body
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0.044, 0.0);
  wingShape.bezierCurveTo(0.032, 0.024, -0.018, 0.024, -0.052, 0.004);
  wingShape.bezierCurveTo(-0.044, -0.006, -0.032, -0.014, -0.018, -0.016);
  wingShape.bezierCurveTo(0.010, -0.022, 0.044, -0.014, 0.044, 0.0);
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.008,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.005,
    bevelSegments: 3,
    curveSegments: 12,
  });
  wingGeo.center();
  wingGeo.computeVertexNormals();

  for (const s of [-1, 1]) {
    const wing = new THREE.Mesh(wingGeo, bodyMat);
    wing.position.set(-0.008, 0.044, s * 0.062);
    wing.rotation.y = s * 0.18;
    wing.rotation.x = -s * 0.16;
    wing.rotation.z = 0.08;
    grp.add(wing);
  }

  // 4. Contoured 2-part curved orange duck bill (upper arched bill + tucked lower mandible)
  const upperBillGeo = new THREE.SphereGeometry(0.029, 20, 14);
  const ubp = upperBillGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < ubp.count; i++) {
    const px = ubp.getX(i);
    const py = ubp.getY(i);
    const pz = ubp.getZ(i);
    const tipCurl = Math.max(0, px / 0.029) * 0.005;
    ubp.setXYZ(i, px * 1.38, py * 0.36 + tipCurl, pz * 0.88);
  }
  upperBillGeo.computeVertexNormals();
  const upperBill = new THREE.Mesh(upperBillGeo, billMat);
  upperBill.position.set(0.114, 0.098, 0);
  grp.add(upperBill);

  const lowerBill = new THREE.Mesh(new THREE.SphereGeometry(0.022, 16, 12), billMat);
  lowerBill.scale.set(1.22, 0.28, 0.76);
  lowerBill.position.set(0.109, 0.089, 0);
  grp.add(lowerBill);

  // 5. Recessed glossy dark eyes with crisp white catchlights
  const catchMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 14, 12), eyeMat);
    eye.position.set(0.095, 0.118, s * 0.032);
    grp.add(eye);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.0030, 8, 8), catchMat);
    dot.position.set(0.102, 0.121, s * 0.035);
    dot.userData.skipLocalBake = true;
    grp.add(dot);
  }

  // 6. Delicate translucent water-meniscus foam collar hugging the waterline
  const meniscusMat = new THREE.MeshBasicMaterial({
    color: 0xd8f0ec,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  const meniscus = new THREE.Mesh(new THREE.RingGeometry(0.074, 0.102, 32), meniscusMat);
  meniscus.rotation.x = -Math.PI / 2;
  meniscus.scale.set(1.22, 0.94, 1.0);
  meniscus.position.set(-0.006, 0.014, 0);
  meniscus.userData.skipLocalBake = true;
  grp.add(meniscus);

  if (worldPos) {
    bakeLocalPropLighting(grp, field, {
      worldOrigin: worldPos,
      worldRotY: -0.35,
      contactPlaneLocalY: 0.005,
      candleWorldPos,
      candleStrength: 0.24,
      waterWorldY: worldPos.y + 0.012,
      waterBounceStrength: 0.34,
      ambientFloor: 0.56,
    });
  }

  return grp;
}

// =================================================================================================
// 4. CHAMFERED HONEY-TEAK BATH CADDY + MUSEUM-GRADE SPA ITEMS + DEDICATED LOCAL GI & CANDLE BAKE
// =================================================================================================

function createBeveledPlankGeometry(w: number, h: number, d: number): THREE.BufferGeometry {
  const b = 0.003;
  const hw = w * 0.5 - b;
  const hh = h * 0.5 - b;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh - b);
  shape.lineTo(hw, -hh - b);
  shape.quadraticCurveTo(hw + b, -hh - b, hw + b, -hh);
  shape.lineTo(hw + b, hh);
  shape.quadraticCurveTo(hw + b, hh + b, hw, hh + b);
  shape.lineTo(-hw, hh + b);
  shape.quadraticCurveTo(-hw - b, hh + b, -hw - b, hh);
  shape.lineTo(-hw - b, -hh);
  shape.quadraticCurveTo(-hw - b, -hh - b, -hw, -hh - b);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, d - b * 2),
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 2,
    curveSegments: 4,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

/**
 * True Archimedean-spiral rolled cloth geometry so the spa towel visibly shows layered coiled towel folds!
 */
function createSpiralTowelGeometry(length = 0.195, maxRad = 0.042): THREE.BufferGeometry {
  const turns = 2.65;
  const steps = 64;
  const thick = 0.0075;
  const shape = new THREE.Shape();
  const outerPts: Array<[number, number]> = [];
  const innerPts: Array<[number, number]> = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const ang = t * turns * Math.PI * 2;
    const r = 0.008 + t * (maxRad - 0.008);
    outerPts.push([Math.cos(ang) * (r + thick * 0.5), Math.sin(ang) * (r + thick * 0.5)]);
    innerPts.push([Math.cos(ang) * Math.max(0.003, r - thick * 0.5), Math.sin(ang) * Math.max(0.003, r - thick * 0.5)]);
  }
  shape.moveTo(outerPts[0][0], outerPts[0][1]);
  for (let i = 1; i <= steps; i++) shape.lineTo(outerPts[i][0], outerPts[i][1]);
  for (let i = steps; i >= 0; i--) shape.lineTo(innerPts[i][0], innerPts[i][1]);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: length,
    bevelEnabled: true,
    bevelThickness: 0.0025,
    bevelSize: 0.002,
    bevelSegments: 2,
    curveSegments: 6,
  });
  geo.center();
  geo.rotateY(Math.PI / 2); // Align rolled axis along X
  geo.computeVertexNormals();
  return geo;
}

/**
 * Organically displaced bulbous Mediterranean natural sea sponge geometry (replaces flat dodecahedron!).
 */
function createOrganicSeaSpongeGeometry(radius = 0.036): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, 4);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const len = Math.sqrt(x * x + y * y + z * z) + 1e-6;
    const nx = x / len;
    const ny = y / len;
    const nz = z / len;
    const bump =
      1.0 +
      0.16 * Math.sin(nx * 5.2 + ny * 3.8) * Math.cos(nz * 4.6) +
      0.09 * Math.cos(nx * 11.0 - nz * 9.5 + ny * 7.2) +
      0.045 * Math.sin(ny * 16.0 + nx * 14.0);
    // Flatten bottom gently where sponge rests on teak caddy
    const sx = x * bump * 1.18;
    let sy = y * bump * 0.74;
    if (sy < -radius * 0.45) sy = -radius * 0.45 + (sy + radius * 0.45) * 0.25;
    const sz = z * bump * 1.02;
    pos.setXYZ(i, sx, sy, sz);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the upgraded beveled honey-teak bath caddy ("搁板") with museum-grade individually textured &
 * locally GI-baked spa items: speckled stoneware candle, engraved bath-oil bottle, spiral waffle towel,
 * organic sea sponge, embossed olive soap on stoneware dish, and emerald bath-salt jar with wooden scoop!
 */
export function buildDetailedBathCaddy(
  mats: PalmBathMaterialLibrary,
  _textures: PalmBathTextureSet,
  brassMat: THREE.MeshPhysicalMaterial,
  brushedBrassMat: THREE.MeshPhysicalMaterial,
  field?: SolvedPalmBathRadiosityField | null,
  worldPos?: THREE.Vector3,
): { group: THREE.Group; candleFlame: THREE.Group; candleLight: THREE.PointLight } {
  const group = new THREE.Group();

  const woodMat = mats.pbr('caddy', {
    normalStrength: 0.85,
    clearcoat: 0.22,
    clearcoatRoughness: 0.38,
    envMapIntensity: 0.50,
    giStrength: 0.56,
  });

  // 1. 4 Continuous Chamfered Honey-Teak Planks spanning across the tub rim
  const plankLen = 0.89;
  const plankGeo = createBeveledPlankGeometry(0.058, 0.020, plankLen);
  for (let i = 0; i < 4; i++) {
    const px = -0.102 + i * 0.068;
    const plank = new THREE.Mesh(plankGeo, woodMat);
    plank.position.set(px, 0.010, 0);
    plank.castShadow = true;
    plank.receiveShadow = true;
    group.add(plank);
  }
  // Underside cross cleats + brass corner rivets
  const cleatGeo = createBeveledPlankGeometry(0.268, 0.022, 0.030);
  for (const cz of [-0.33, 0.33]) {
    const cleat = new THREE.Mesh(cleatGeo, woodMat);
    cleat.position.set(0, -0.011, cz);
    group.add(cleat);
    for (const rx of [-0.102, 0.102]) {
      const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0042, 0.003, 10), brushedBrassMat);
      rivet.position.set(rx, 0.021, cz);
      group.add(rivet);
    }
  }
  // Ornate brass end-handles with mount ferrules
  for (const ez of [-0.43, 0.43]) {
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.0052, 10, 18, Math.PI), brassMat);
    handle.position.set(0, 0.020, ez);
    group.add(handle);
    for (const hx of [-0.025, 0.025]) {
      const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.0075, 0.009, 0.008, 12), brassMat);
      ferrule.position.set(hx, 0.022, ez);
      group.add(ferrule);
    }
  }

  // 2. Hand-Thrown Speckled Stoneware Beeswax Candle (LatheGeometry + melted wax pool + braided wick + dual-layer flame)
  const candleGroup = new THREE.Group();
  candleGroup.position.set(-0.032, 0.020, 0.065);
  const stonewareMat = mats.pbr('candleStoneware', {
    normalStrength: 0.92,
    clearcoat: 0.28,
    clearcoatRoughness: 0.32,
    envMapIntensity: 0.52,
    giStrength: 0.56,
  });
  const cupProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.030, 0.0),
    new THREE.Vector2(0.033, 0.008),
    new THREE.Vector2(0.038, 0.034),
    new THREE.Vector2(0.039, 0.064),
    new THREE.Vector2(0.037, 0.072),
    new THREE.Vector2(0.033, 0.070),
    new THREE.Vector2(0.032, 0.056),
  ];
  const candleCup = new THREE.Mesh(new THREE.LatheGeometry(cupProfile, 26), stonewareMat);
  candleCup.castShadow = true;
  candleGroup.add(candleCup);

  const waxMat = mats.plain(
    {
      color: 0xf7e4b6,
      emissive: 0xff9b38,
      emissiveIntensity: 0.48,
      roughness: 0.42,
      clearcoat: 0.35,
      clearcoatRoughness: 0.28,
    },
    0.45,
  );
  const waxPool = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.032, 0.008, 22), waxMat);
  waxPool.position.y = 0.061;
  candleGroup.add(waxPool);

  const wickCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.064, 0),
    new THREE.Vector3(0.001, 0.072, 0.001),
    new THREE.Vector3(0.003, 0.077, 0.001),
  ]);
  const wickMat = mats.plain({ color: 0x261d16, roughness: 0.9 }, 0.3);
  candleGroup.add(new THREE.Mesh(new THREE.TubeGeometry(wickCurve, 8, 0.0014, 6, false), wickMat));

  const candleFlame = new THREE.Group();
  candleFlame.position.set(0.002, 0.078, 0.001);
  const flameProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.0075, 0.007),
    new THREE.Vector2(0.0092, 0.015),
    new THREE.Vector2(0.0055, 0.028),
    new THREE.Vector2(0.0, 0.039),
  ];
  const outerFlame = new THREE.Mesh(
    new THREE.LatheGeometry(flameProfile, 14),
    new THREE.MeshBasicMaterial({ color: 0xffcf6e, transparent: true, opacity: 0.90 }),
  );
  outerFlame.userData.skipLocalBake = true;
  const innerFlame = new THREE.Mesh(
    new THREE.LatheGeometry(flameProfile, 12),
    new THREE.MeshBasicMaterial({ color: 0xfff8dc }),
  );
  innerFlame.scale.set(0.54, 0.62, 0.54);
  innerFlame.position.y = 0.002;
  innerFlame.userData.skipLocalBake = true;
  candleFlame.add(outerFlame, innerFlame);
  candleGroup.add(candleFlame);

  const candleLight = new THREE.PointLight(0xffb454, 0.62, 2.8, 1.8);
  candleLight.position.set(0, 0.145, 0);
  candleGroup.add(candleLight);
  group.add(candleGroup);

  // 3. Sculpted Emerald-Glass Apothecary Bath-Oil Bottle with Engraved Parchment Label + Cork & Brass Stopper
  const oilGroup = new THREE.Group();
  oilGroup.position.set(0.056, 0.020, -0.068);
  const oilGlassMat = mats.plain(
    {
      color: 0x1d684a,
      roughness: 0.08,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.84,
      envMapIntensity: 1.35,
    },
    0.48,
  );
  const oilProfile = [
    new THREE.Vector2(0.0, 0.002),
    new THREE.Vector2(0.026, 0.0),
    new THREE.Vector2(0.030, 0.006),
    new THREE.Vector2(0.030, 0.084),
    new THREE.Vector2(0.027, 0.098),
    new THREE.Vector2(0.013, 0.112),
    new THREE.Vector2(0.012, 0.128),
    new THREE.Vector2(0.015, 0.132),
    new THREE.Vector2(0.011, 0.134),
  ];
  const oilBottle = new THREE.Mesh(new THREE.LatheGeometry(oilProfile, 24), oilGlassMat);
  oilBottle.castShadow = true;
  oilGroup.add(oilBottle);

  // Engraved Victorian "HERBAL BATH ELIXIR" paper label wrapped around bottle belly
  const oilLabelMat = mats.pbr('bathoilLabel', { normalStrength: 0.65, giStrength: 0.56 });
  const oilLabel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0306, 0.0306, 0.056, 26, 1, true, -Math.PI * 0.65, Math.PI * 1.3),
    oilLabelMat,
  );
  oilLabel.position.y = 0.046;
  oilLabel.rotation.y = Math.PI * 0.15;
  oilGroup.add(oilLabel);

  // Cork collar + turned brass finial stopper
  const corkMat = mats.plain({ color: 0xa47b52, roughness: 0.88, metalness: 0.0 }, 0.55);
  const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.0105, 0.0095, 0.014, 14), corkMat);
  cork.position.y = 0.137;
  oilGroup.add(cork);
  const stopperBall = new THREE.Mesh(new THREE.SphereGeometry(0.0135, 16, 14), brushedBrassMat);
  stopperBall.scale.set(1, 0.86, 1);
  stopperBall.position.y = 0.152;
  oilGroup.add(stopperBall);
  group.add(oilGroup);

  // 4. True Archimedean-Spiral Rolled Waffle-Linen Spa Towel + Woven Sage Ribbon Tie
  const towelMat = mats.pbr('towel', {
    color: 0xf4f0e6,
    repeat: [2.2, 2.2],
    normalStrength: 1.05,
    sheen: 0.65,
    sheenRoughness: 0.82,
    sheenColor: new THREE.Color(0xfaf6ee),
    giStrength: 0.60,
  });
  const towelRoll = new THREE.Mesh(createSpiralTowelGeometry(0.195, 0.041), towelMat);
  towelRoll.position.set(0.0, 0.060, -0.245);
  towelRoll.rotation.y = 0.04;
  towelRoll.castShadow = true;
  group.add(towelRoll);

  const ribbonMat = mats.plain({ color: 0x5c7264, roughness: 0.86, sheen: 0.4 }, 0.55);
  const ribbon = new THREE.Mesh(new THREE.TorusGeometry(0.043, 0.0042, 8, 28), ribbonMat);
  ribbon.rotation.y = Math.PI / 2;
  ribbon.position.set(0.0, 0.060, -0.245);
  group.add(ribbon);

  // 5. Handcrafted Embossed Herbal Soap Bar on Mini Crackle Stoneware Soap Dish
  const caddySoap = buildArtisanSoapOnDish(mats, 0.86);
  caddySoap.position.set(0.046, 0.020, 0.215);
  caddySoap.rotation.y = 0.24;
  group.add(caddySoap);

  // 6. Organically Sculpted Mediterranean Honeycomb Sea Sponge
  const spongeMat = mats.pbr('sponge', {
    normalStrength: 1.25,
    giStrength: 0.60,
  });
  const sponge = new THREE.Mesh(createOrganicSeaSpongeGeometry(0.036), spongeMat);
  sponge.position.set(-0.056, 0.043, 0.228);
  sponge.rotation.y = 0.6;
  sponge.castShadow = true;
  group.add(sponge);

  // 7. Miniature Bath-Salt Glass Jar with Sparkling Emerald Crystals & Carved Wooden Scoop
  const jarGroup = new THREE.Group();
  jarGroup.position.set(-0.052, 0.020, -0.095);
  const clearJarMat = mats.plain(
    { color: 0xdcece6, roughness: 0.08, clearcoat: 1.0, transparent: true, opacity: 0.45 },
    0.45,
  );
  const saltMat = mats.plain(
    { color: 0x76b89e, roughness: 0.52, clearcoat: 0.45, clearcoatRoughness: 0.30 },
    0.58,
  );
  const jarBody = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.048, 20), clearJarMat);
  jarBody.position.y = 0.024;
  jarGroup.add(jarBody);
  const saltFill = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.034, 18), saltMat);
  saltFill.position.y = 0.019;
  jarGroup.add(saltFill);
  const scoopHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.0024, 0.0032, 0.055, 8), woodMat);
  scoopHandle.position.set(0.008, 0.050, 0.0);
  scoopHandle.rotation.z = -0.58;
  jarGroup.add(scoopHandle);
  group.add(jarGroup);

  // Dedicated Local Multi-Bounce Lighting + Candle Radiance + Emerald Water Upward Bounce + Contact-AO Bake!
  if (worldPos) {
    const candleWorld = worldPos.clone().add(new THREE.Vector3(-0.032, 0.135, 0.065));
    bakeLocalPropLighting(group, field, {
      worldOrigin: worldPos,
      worldRotY: 0,
      contactPlaneLocalY: 0.020,
      candleWorldPos: candleWorld,
      candleStrength: 0.46,
      waterWorldY: worldPos.y - 0.108,
      waterBounceStrength: 0.26,
      ambientFloor: 0.54,
    });
  }

  return { group, candleFlame, candleLight };
}
