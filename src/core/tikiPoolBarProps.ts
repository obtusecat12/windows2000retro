import * as THREE from 'three';
import {
  assignBarLocalPlanarUv1,
  assignBarLocalWallUv1,
  ensureUv1Copy,
  TikiPoolCyclesBakeSet,
} from './tikiPoolCyclesBaker';
import { PoolMoodId } from './tikiPoolLayout';
import { TikiPoolTextureSet } from './tikiPoolTextures';

export interface TikiBarPropsHandles {
  applyMood: (mood: PoolMoodId, bakeSet: TikiPoolCyclesBakeSet) => void;
  setBakeViewMode: (mode: 'combined' | 'lightmap' | 'optics') => void;
  update: (elapsed: number) => void;
}

interface BarLmEntry {
  mat: THREE.MeshPhongMaterial;
  slot: 'planar' | 'wall';
  baseColor: THREE.Color;
  baseMap: THREE.Texture | null;
  baseEmissive: THREE.Color;
}

/**
 * Helper building a low-poly PS2 3D Pineapple (seamless skin + crossed leaf crown) for the back-bar shelf.
 */
function createCounterPineapple(textures: TikiPoolTextureSet, scale = 0.56): THREE.Group {
  const g = new THREE.Group();
  const skinMat = new THREE.MeshPhongMaterial({
    map: textures.pineappleSkin,
    color: 0xffefc6,
    emissive: 0x1a0e02,
    shininess: 20,
    flatShading: true,
  });
  const fruitGeo = new THREE.SphereGeometry(0.18 * scale, 9, 7);
  fruitGeo.scale(1, 1.36, 1);
  const fruit = new THREE.Mesh(fruitGeo, skinMat);
  fruit.position.y = 0.24 * scale;
  fruit.castShadow = true;
  g.add(fruit);

  const crownMat = new THREE.MeshPhongMaterial({
    map: textures.pineappleCrownCross,
    alphaTest: 0.34,
    side: THREE.DoubleSide,
    flatShading: true,
  });
  const cGeo = new THREE.PlaneGeometry(0.42 * scale, 0.48 * scale);
  cGeo.translate(0, 0.21 * scale, 0);
  for (let i = 0; i < 3; i++) {
    const p = new THREE.Mesh(cGeo, crownMat);
    p.position.y = 0.44 * scale;
    p.rotation.y = (i / 3) * Math.PI + 0.2;
    g.add(p);
  }
  return g;
}

/**
 * Helper building a curved low-poly PS2 liquor/rum bottle with unique label texture, shoulder taper & neck cap.
 */
function createPs2Bottle(
  labelTex: THREE.Texture,
  height: number,
  radius: number,
  capHex: number,
  barLmRegistry: BarLmEntry[],
  bakeSet: TikiPoolCyclesBakeSet,
  lx: number,
  ly: number,
  transparent = false
): THREE.Group {
  const g = new THREE.Group();
  const bodyH = height * 0.66;
  const shoulderH = height * 0.14;
  const neckH = height * 0.2;

  const bodyMat = new THREE.MeshPhongMaterial({
    map: labelTex,
    lightMap: bakeSet.barWallLightmap,
    lightMapIntensity: 1.55,
    color: 0xfaf6ee,
    specular: 0xdff6ff,
    shininess: 78,
    transparent,
    opacity: transparent ? 0.88 : 1.0,
    flatShading: true,
  });
  barLmRegistry.push({
    mat: bodyMat,
    slot: 'wall',
    baseColor: bodyMat.color.clone(),
    baseMap: labelTex,
    baseEmissive: bodyMat.emissive.clone(),
  });

  const bodyGeo = assignBarLocalWallUv1(new THREE.CylinderGeometry(radius, radius * 0.96, bodyH, 8), lx, ly + bodyH * 0.5);
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.position.y = bodyH * 0.5;
  body.rotation.y = Math.PI;
  body.castShadow = true;

  const shoulderMat = new THREE.MeshPhongMaterial({
    color: capHex,
    specular: 0xffffff,
    shininess: 85,
    transparent,
    opacity: transparent ? 0.82 : 1.0,
    flatShading: true,
  });
  const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.36, radius, shoulderH, 8), shoulderMat);
  shoulder.position.y = bodyH + shoulderH * 0.5;

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.34, radius * 0.36, neckH, 7), shoulderMat);
  neck.position.y = bodyH + shoulderH + neckH * 0.5;

  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.38, radius * 0.38, 0.025, 7),
    new THREE.MeshPhongMaterial({ color: capHex, shininess: 40, flatShading: true })
  );
  cap.position.y = height + 0.008;

  g.add(body, shoulder, neck, cap);
  return g;
}

/**
 * Helper adding fresh pineapple wedge + tall green leaf frond garnish protruding from ceramic Tiki mugs!
 */
function createMugGarnish(textures: TikiPoolTextureSet, withWedge = true, leafCount = 2): THREE.Group {
  const g = new THREE.Group();
  const leafMat = new THREE.MeshPhongMaterial({
    map: textures.pineappleCrownCross,
    color: 0xd8f8c8,
    alphaTest: 0.3,
    side: THREE.DoubleSide,
    flatShading: true,
  });
  for (let i = 0; i < leafCount; i++) {
    const lGeo = new THREE.PlaneGeometry(0.065, 0.24);
    lGeo.translate(0, 0.11, 0);
    const leaf = new THREE.Mesh(lGeo, leafMat);
    leaf.position.set((i - 0.5) * 0.022, 0, -0.015);
    leaf.rotation.set(-0.18 + i * 0.08, i * 0.85, (i === 0 ? -0.14 : 0.16));
    g.add(leaf);
  }
  if (withWedge) {
    const wedge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.056, 0.026, 6, 1, false, 0, Math.PI * 0.72),
      new THREE.MeshPhongMaterial({
        map: textures.pineappleSkin,
        color: 0xffe46b,
        shininess: 35,
        flatShading: true,
      })
    );
    wedge.rotation.z = Math.PI / 2;
    wedge.rotation.y = 0.45;
    wedge.position.set(-0.042, 0.022, 0.02);
    g.add(wedge);
  }
  return g;
}

/**
 * Constructs ALL handcrafted low-fi PS2 Swim-Up Tiki Bar decorative props replicating the user's
 * reference photo without altering any of the hut/roof/bar major architecture, wired to the dedicated
 * 128x128 Bar-Local 6-Bounce Cycles Lightmaps (barLocalLightmap & barWallLightmap)!
 */
export function buildTikiBarProps(
  hutGroup: THREE.Group,
  textures: TikiPoolTextureSet,
  bakeSet: TikiPoolCyclesBakeSet,
  initialMood: PoolMoodId,
  barCenter: THREE.Vector3
): TikiBarPropsHandles {
  const barPropsRoot = new THREE.Group();
  hutGroup.add(barPropsRoot);

  const barLmEntries: BarLmEntry[] = [];
  const fairyBulbMats: THREE.MeshBasicMaterial[] = [];
  const fairySprites: Array<{ sprite: THREE.Sprite; phase: number; baseScale: number }> = [];
  const emissiveAccents: Array<{ mat: THREE.MeshPhongMaterial; noon: number; sunset: number; night: number }> = [];

  const registerBarMat = (
    mat: THREE.MeshPhongMaterial,
    slot: 'planar' | 'wall'
  ): THREE.MeshPhongMaterial => {
    barLmEntries.push({
      mat,
      slot,
      baseColor: mat.color.clone(),
      baseMap: mat.map ?? null,
      baseEmissive: mat.emissive.clone(),
    });
    return mat;
  };

  const counterY = 0.635;
  const backShelfY = 0.83;

  // Dedicated Bar-Local Warm Orb Lamp Accent Light (short range, right inside the bar behind the Surfboard!)
  const barOrbPointLight = new THREE.PointLight(0xffbe56, 1.35, 3.8, 1.45);
  barOrbPointLight.position.set(0.76, 0.96, 0.44);
  barPropsRoot.add(barOrbPointLight);

  // =========================================================================
  // 1. COZY BACK-BAR BAMBOO WALL, LEFT BURLAP-WRAPPED POST & WOVEN REED MATS
  // =========================================================================
  const backWallMat = registerBarMat(
    new THREE.MeshPhongMaterial({
      map: textures.bambooTrellis,
      lightMap: bakeSet.barWallLightmap,
      lightMapIntensity: 1.75,
      color: 0xe6c496,
      emissive: 0x160e06,
      flatShading: true,
      shininess: 12,
    }),
    'wall'
  );
  // Tucked cleanly inside the lower thatch roof right behind the existing back-bar credenza!
  const backWallGeo = assignBarLocalWallUv1(new THREE.BoxGeometry(2.38, 1.96, 0.08), 1.34, 1.24);
  const backWall = new THREE.Mesh(backWallGeo, backWallMat);
  backWall.position.set(1.34, 1.24, -1.16);
  backWall.receiveShadow = true;
  barPropsRoot.add(backWall);

  // Upper narrow bamboo shelf on the back-bar wall holding the Miniature Model Tiki Hut!
  const bambooMat = registerBarMat(
    new THREE.MeshPhongMaterial({
      map: textures.bambooPoles,
      lightMap: bakeSet.barWallLightmap,
      lightMapIntensity: 1.68,
      color: 0xefd098,
      emissive: 0x160e04,
      flatShading: true,
      shininess: 18,
    }),
    'wall'
  );
  const upperShelfGeo = assignBarLocalWallUv1(new THREE.BoxGeometry(1.92, 0.06, 0.28), 1.42, 1.82);
  const upperShelf = new THREE.Mesh(upperShelfGeo, bambooMat);
  upperShelf.position.set(1.42, 1.82, -1.02);
  upperShelf.castShadow = true;
  upperShelf.receiveShadow = true;
  barPropsRoot.add(upperShelf);

  // Left-End Bar Framing Bamboo Pillar with Coarse Woven Burlap Base Wrap & Diagonal Brace (far-left of ref!)
  const leftPostX = 0.06;
  const leftPostZ = 0.42;
  const leftBarPostGeo = assignBarLocalWallUv1(new THREE.CylinderGeometry(0.085, 0.095, 1.78, 8), leftPostX, 1.52);
  const leftBarPost = new THREE.Mesh(leftBarPostGeo, bambooMat);
  leftBarPost.position.set(leftPostX, 1.52, leftPostZ);
  leftBarPost.castShadow = true;
  barPropsRoot.add(leftBarPost);

  // Diagonal bamboo brace leaning left out of the burlap wrap (exact far-left detail!)
  const diagBraceGeo = assignBarLocalWallUv1(new THREE.CylinderGeometry(0.068, 0.078, 1.15, 7), leftPostX - 0.22, 1.2);
  const diagBrace = new THREE.Mesh(diagBraceGeo, bambooMat);
  diagBrace.position.set(leftPostX - 0.22, 1.2, leftPostZ + 0.04);
  diagBrace.rotation.z = 0.42;
  barPropsRoot.add(diagBrace);

  // Coarse Woven Burlap/Jute Wrap around the left bamboo post base (unique texture!)
  const burlapMat = registerBarMat(
    new THREE.MeshPhongMaterial({
      map: textures.barBurlapWrap,
      lightMap: bakeSet.barLocalLightmap,
      lightMapIntensity: 1.65,
      color: 0xe6dac8,
      flatShading: true,
      shininess: 6,
    }),
    'planar'
  );
  const burlapGeo = assignBarLocalPlanarUv1(new THREE.CylinderGeometry(0.118, 0.132, 0.36, 9), leftPostX, leftPostZ);
  const burlapWrap = new THREE.Mesh(burlapGeo, burlapMat);
  burlapWrap.position.set(leftPostX, counterY + 0.18, leftPostZ);
  barPropsRoot.add(burlapWrap);

  // Tropical Turquoise & Hibiscus Hawaiian Aloha Cushion peeking behind the left counter!
  const cushionMat = registerBarMat(
    new THREE.MeshPhongMaterial({
      map: textures.barHawaiianFabric,
      lightMap: bakeSet.barWallLightmap,
      lightMapIntensity: 1.55,
      color: 0xf4e8e8,
      flatShading: true,
      shininess: 8,
    }),
    'wall'
  );
  const cushionGeo = assignBarLocalWallUv1(new THREE.BoxGeometry(0.36, 0.34, 0.14), -0.18, 0.9);
  const cushion = new THREE.Mesh(cushionGeo, cushionMat);
  cushion.position.set(-0.18, 0.9, -0.02);
  cushion.rotation.set(-0.18, 0.48, 0.08);
  barPropsRoot.add(cushion);

  // Curved Woven Reed Bar Runner Mats laid flush across the wet granite counter (receives baked contact AO!)
  const reedMat = registerBarMat(
    new THREE.MeshPhongMaterial({
      map: textures.barReedMat,
      lightMap: bakeSet.barLocalLightmap,
      lightMapIntensity: 1.78,
      color: 0xf4e4ca,
      emissive: 0x160e04,
      side: THREE.DoubleSide,
      flatShading: true,
      shininess: 10,
    }),
    'planar'
  );
  const reedArcs: Array<[number, number]> = [
    [0.14 * Math.PI, 0.36 * Math.PI],
    [0.52 * Math.PI, 0.34 * Math.PI],
  ];
  reedArcs.forEach(([startA, lenA]) => {
    const rShape = new THREE.Shape();
    rShape.absarc(0, 0, 1.44, startA, startA + lenA, false);
    rShape.absarc(0, 0, 0.9, startA + lenA, startA, true);
    rShape.closePath();
    const rGeo = new THREE.ShapeGeometry(rShape, 14);
    rGeo.rotateX(Math.PI / 2);
    // Flip normals upward (+Y) so direct light & barLocalLightmap illuminate the woven reed runner crisply!
    const norm = rGeo.attributes.normal;
    if (norm) {
      for (let i = 0; i < norm.count; i++) norm.setXYZ(i, 0, 1, 0);
    }
    const pos = rGeo.attributes.position;
    const uv = rGeo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, pos.getX(i) * 1.4, pos.getZ(i) * 1.4);
    }
    assignBarLocalPlanarUv1(rGeo, barCenter.x, barCenter.z);
    const rMesh = new THREE.Mesh(rGeo, reedMat);
    rMesh.position.set(barCenter.x, counterY + 0.008, barCenter.z);
    rMesh.receiveShadow = true;
    barPropsRoot.add(rMesh);
  });

  // =========================================================================
  // 2. OVERHEAD CANOPY PROPS: CARVED "TIKI" SIGN, PINK HIBISCUS SIGN,
  //    3 HANGING HAWAIIAN FLOWER LEIS, GREEN NEON SIGN & FAIRY LIGHTS!
  // =========================================================================
  // 2a. Hero Carved Dark Wooden "TIKI" Mask Signboard (top-right under thatch eave!)
  const tikiSignMat = registerBarMat(
    new THREE.MeshPhongMaterial({
      map: textures.barSignTikiMask,
      lightMap: bakeSet.barWallLightmap,
      lightMapIntensity: 1.72,
      color: 0xf8f2ea,
      emissive: 0x1c120c,
      shininess: 16,
      flatShading: true,
    }),
    'wall'
  );
  const signWoodSideMat = registerBarMat(
    new THREE.MeshPhongMaterial({
      map: textures.woodTikiBark,
      lightMap: bakeSet.barWallLightmap,
      lightMapIntensity: 1.5,
      color: 0x6b4b32,
      flatShading: true,
    }),
    'wall'
  );
  const tikiSignGeo = assignBarLocalWallUv1(new THREE.BoxGeometry(0.92, 0.42, 0.065), 1.94, 1.92);
  const tikiSign = new THREE.Mesh(tikiSignGeo, [
    signWoodSideMat,
    signWoodSideMat,
    signWoodSideMat,
    signWoodSideMat,
    tikiSignMat,
    signWoodSideMat,
  ]);
  tikiSign.position.set(1.94, 1.92, 0.62);
  tikiSign.rotation.y = -0.22;
  tikiSign.castShadow = true;
  barPropsRoot.add(tikiSign);

  // 2b. Coral-Pink Hibiscus Welcome Sign angled on the top-left bamboo post!
  const pinkSignMat = registerBarMat(
    new THREE.MeshPhongMaterial({
      map: textures.barSignHibiscusPink,
      lightMap: bakeSet.barWallLightmap,
      lightMapIntensity: 1.65,
      color: 0xfff0f0,
      emissive: 0x1c0c10,
      flatShading: true,
      shininess: 12,
    }),
    'wall'
  );
  const pinkSignGeo = assignBarLocalWallUv1(new THREE.BoxGeometry(0.46, 0.28, 0.036), 0.22, 2.02);
  const pinkSign = new THREE.Mesh(pinkSignGeo, [
    signWoodSideMat,
    signWoodSideMat,
    signWoodSideMat,
    signWoodSideMat,
    pinkSignMat,
    pinkSignMat,
  ]);
  pinkSign.position.set(0.22, 2.02, 0.56);
  pinkSign.rotation.set(0.08, 0.28, -0.22);
  barPropsRoot.add(pinkSign);

  // 2c. Lush Crossed-Plane (十字法) Hanging Multi-Color Hawaiian Flower Leis!
  const leiMat = new THREE.MeshPhongMaterial({
    map: textures.barLeiGarland,
    color: 0xfff8f4,
    emissive: 0x1e1214,
    alphaTest: 0.32,
    side: THREE.DoubleSide,
    flatShading: true,
    shininess: 14,
  });
  const leiSpecs: Array<[number, number, number, number, number, number]> = [
    [0.08, 1.56, 0.54, 0.28, 0.62, 0.08], // Draped along left burlap post
    [0.44, 1.72, 0.52, 0.26, 0.66, -0.05], // Hanging left-mid eave
    [0.72, 1.8, 0.36, 0.22, 0.54, 0.04],   // Hanging behind left-mid
    [1.06, 2.02, 0.72, 0.38, 0.36, 0.24],  // Festive front-center overhead garland cluster!
    [2.26, 1.78, -0.82, 0.22, 0.42, -0.06], // Back-right festive lei
  ];
  leiSpecs.forEach(([lx, ly, lz, w, h, tiltZ]) => {
    const lg = new THREE.Group();
    const g = new THREE.PlaneGeometry(w, h);
    for (let p = 0; p < 2; p++) {
      const m = new THREE.Mesh(g, leiMat);
      m.rotation.y = (p / 2) * Math.PI + 0.35;
      lg.add(m);
    }
    lg.position.set(lx, ly, lz);
    lg.rotation.z = tiltZ;
    barPropsRoot.add(lg);
  });

  // 2d. Glowing Electric Lime-Green Retro Bar Neon Wall Plaque (left inner post!)
  const neonMat = new THREE.MeshPhongMaterial({
    map: textures.barNeonGreen,
    emissiveMap: textures.barNeonGreen,
    emissive: new THREE.Color(0x52ff7c),
    emissiveIntensity: 0.85,
    color: 0xd8ffe0,
    flatShading: true,
  });
  emissiveAccents.push({ mat: neonMat, noon: 0.65, sunset: 1.35, night: 2.15 });
  const neonBox = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.032), neonMat);
  neonBox.position.set(0.24, 1.54, -0.18);
  neonBox.rotation.y = 0.55;
  barPropsRoot.add(neonBox);

  // 2e. Glowing Warm Golden Fairy String Lights Draped Along Upper Rafters & Back-Bar!
  const fairyCurvePoints: Array<[number, number, number]> = [
    [0.14, 1.98, 0.35],
    [0.34, 1.92, 0.08],
    [0.54, 1.96, -0.22],
    [0.72, 1.66, -0.35],
    [0.74, 1.42, -0.32],
    [0.82, 1.96, -0.58],
    [1.12, 2.02, -0.84],
    [1.42, 2.04, -0.92],
    [1.72, 2.01, -0.86],
    [2.02, 1.96, -0.74],
    [2.3, 1.92, -0.42],
    [2.44, 1.88, -0.05],
    [1.04, 2.06, 0.12],
    [1.38, 2.06, 0.16],
    [1.7, 2.04, 0.14],
  ];
  const bulbGeo = new THREE.SphereGeometry(0.022, 5, 4);
  fairyCurvePoints.forEach(([fx, fy, fz], idx) => {
    const bMat = new THREE.MeshBasicMaterial({ color: 0xffe49a });
    fairyBulbMats.push(bMat);
    const bulb = new THREE.Mesh(bulbGeo, bMat);
    bulb.position.set(fx, fy, fz);
    barPropsRoot.add(bulb);

    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.glowSprite,
        color: 0xffc864,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo.position.set(fx, fy, fz);
    halo.scale.set(0.16, 0.16, 1);
    barPropsRoot.add(halo);
    fairySprites.push({ sprite: halo, phase: idx * 0.9, baseScale: 0.16 });
  });

  // =========================================================================
  // 3. DEAD-CENTER HERO UPRIGHT TWO-TONE SURFBOARD + GLOWING GOLDEN ORB LAMP
  // =========================================================================
  // Subtle wooden center counter bridge supporting the Upright Surfboard & Glowing Orb Lamp
  const centerLedgeMat = registerBarMat(
    new THREE.MeshPhongMaterial({
      map: textures.woodPlanksDeck,
      lightMap: bakeSet.barLocalLightmap,
      lightMapIntensity: 1.65,
      color: 0xc28a56,
      flatShading: true,
    }),
    'planar'
  );
  const centerLedgeGeo = assignBarLocalPlanarUv1(new THREE.BoxGeometry(0.92, 0.08, 0.64), 0.9, 0.44);
  const centerLedge = new THREE.Mesh(centerLedgeGeo, centerLedgeMat);
  centerLedge.position.set(0.9, counterY - 0.04, 0.44);
  centerLedge.receiveShadow = true;
  barPropsRoot.add(centerLedge);

  // Sculpted 3D Pointed Upright Two-Tone Surfboard (ivory nose/rails + cobalt-blue panel + side wooden handle!)
  const surfShape = new THREE.Shape();
  surfShape.moveTo(0, 1.44); // Pointed classic surfboard nose tip!
  surfShape.quadraticCurveTo(0.24, 1.02, 0.25, 0.46);
  surfShape.quadraticCurveTo(0.24, 0.14, 0.18, 0.0);
  surfShape.lineTo(-0.18, 0.0);
  surfShape.quadraticCurveTo(-0.24, 0.14, -0.25, 0.46);
  surfShape.quadraticCurveTo(-0.24, 1.02, 0, 1.44);
  const surfGeo = new THREE.ExtrudeGeometry(surfShape, {
    depth: 0.068,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.018,
    bevelSegments: 2,
    curveSegments: 14,
  });
  // Normalize UVs [0..1] across the upright surfboard face so our bespoke texture aligns nose-to-tail!
  const sPos = surfGeo.attributes.position;
  const sUv = surfGeo.attributes.uv;
  for (let i = 0; i < sPos.count; i++) {
    const sx = sPos.getX(i);
    const sy = sPos.getY(i);
    sUv.setXY(i, THREE.MathUtils.clamp((sx + 0.26) / 0.52, 0, 1), THREE.MathUtils.clamp(sy / 1.45, 0, 1));
  }
  assignBarLocalWallUv1(surfGeo, 1.16, counterY);
  const surfMat = registerBarMat(
    new THREE.MeshPhongMaterial({
      map: textures.barSurfboard,
      lightMap: bakeSet.barWallLightmap,
      lightMapIntensity: 1.72,
      color: 0xffffff,
      specular: 0xdcf4ff,
      shininess: 72,
      flatShading: true,
    }),
    'wall'
  );
  const surfboard = new THREE.Mesh(surfGeo, surfMat);
  surfboard.position.set(1.08, counterY, 0.48);
  surfboard.rotation.y = -0.08;
  surfboard.castShadow = true;
  surfboard.receiveShadow = true;
  barPropsRoot.add(surfboard);

  // Small wooden side latch / handle protruding from the surfboard's left rail (exact ref detail!)
  const surfLatch = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.048, 0.042),
    new THREE.MeshPhongMaterial({ map: textures.woodTikiBark, color: 0xb68452, flatShading: true })
  );
  surfLatch.position.set(0.84, counterY + 0.56, 0.56);
  barPropsRoot.add(surfLatch);

  // Intense Glowing Golden Shell Orb Table Lamp resting right behind the left side of the Surfboard!
  const orbMat = new THREE.MeshPhongMaterial({
    map: textures.barOrbLamp,
    emissiveMap: textures.barOrbLamp,
    emissive: new THREE.Color(0xffbe46),
    emissiveIntensity: 0.95,
    color: 0xfff4c6,
    flatShading: true,
  });
  emissiveAccents.push({ mat: orbMat, noon: 0.72, sunset: 1.48, night: 2.35 });
  const orbLamp = new THREE.Mesh(new THREE.SphereGeometry(0.145, 9, 7), orbMat);
  orbLamp.scale.set(1.05, 0.92, 1.05);
  orbLamp.position.set(0.72, counterY + 0.13, 0.42);
  barPropsRoot.add(orbLamp);

  const orbHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.glowSprite,
      color: 0xffc652,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  orbHalo.position.set(0.72, counterY + 0.16, 0.44);
  orbHalo.scale.set(0.62, 0.62, 1);
  barPropsRoot.add(orbHalo);
  fairySprites.push({ sprite: orbHalo, phase: 0.3, baseScale: 0.58 });

  // Tall Red & Gold Bar Canister + Pink/White Striped Straw Jar next to the Orb Lamp!
  const redTinMat = registerBarMat(
    new THREE.MeshPhongMaterial({
      map: textures.barRedTin,
      lightMap: bakeSet.barLocalLightmap,
      lightMapIntensity: 1.58,
      color: 0xfff2f0,
      specular: 0xffd2b8,
      shininess: 60,
      flatShading: true,
    }),
    'planar'
  );
  const redTinGeo = assignBarLocalPlanarUv1(new THREE.CylinderGeometry(0.056, 0.056, 0.28, 9), 0.46, 0.36);
  const redTin = new THREE.Mesh(redTinGeo, redTinMat);
  redTin.position.set(0.46, counterY + 0.14, 0.36);
  redTin.rotation.y = Math.PI;
  redTin.castShadow = true;
  barPropsRoot.add(redTin);

  // Clear Straw Cup with Bundle of Pink & White Straws!
  const strawJar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.044, 0.17, 8),
    new THREE.MeshPhongMaterial({ color: 0xe6f4f8, transparent: true, opacity: 0.48, shininess: 95, flatShading: true })
  );
  strawJar.position.set(0.58, counterY + 0.085, 0.44);
  barPropsRoot.add(strawJar);
  for (let s = 0; s < 6; s++) {
    const straw = new THREE.Mesh(
      new THREE.CylinderGeometry(0.006, 0.006, 0.24, 5),
      new THREE.MeshBasicMaterial({ color: s % 2 === 0 ? 0xff70a6 : 0xffffff })
    );
    straw.position.set(0.58 + (s - 2.5) * 0.011, counterY + 0.125, 0.44 + ((s % 2) - 0.5) * 0.016);
    straw.rotation.z = (s - 2.5) * 0.09;
    barPropsRoot.add(straw);
  }

  // =========================================================================
  // 4. BACK-BAR PROPS: GREEN BLENDER, 4-BOTTLE INVERTED OPTICS RACK,
  //    MINIATURE TIKI HUT, POSTERS, LIMES, PINEAPPLE, WATER & 6 RUM BOTTLES!
  // =========================================================================
  // 4a. Retro Metallic Lime-Green Espresso / Bar Blender Machine (clearly visible right of Surfboard!)
  const blenderMat = registerBarMat(
    new THREE.MeshPhongMaterial({
      map: textures.barGreenBlender,
      lightMap: bakeSet.barWallLightmap,
      lightMapIntensity: 1.65,
      color: 0xf4ffe4,
      specular: 0xe2ffc4,
      shininess: 75,
      flatShading: true,
    }),
    'wall'
  );
  const blenderSideMat = registerBarMat(
    new THREE.MeshPhongMaterial({
      color: 0x7ea624,
      lightMap: bakeSet.barWallLightmap,
      lightMapIntensity: 1.55,
      specular: 0xd4ff9c,
      shininess: 68,
      flatShading: true,
    }),
    'wall'
  );
  const blenderGeo = assignBarLocalWallUv1(new THREE.BoxGeometry(0.26, 0.36, 0.22), 1.48, backShelfY + 0.18);
  const blender = new THREE.Mesh(blenderGeo, [
    blenderSideMat,
    blenderSideMat,
    blenderSideMat,
    blenderSideMat,
    blenderMat,
    blenderSideMat,
  ]);
  blender.position.set(1.48, backShelfY + 0.18, -0.92);
  blender.castShadow = true;
  barPropsRoot.add(blender);

  // 4b. Fresh 3D Seamless-Skin Pineapple + Clear Red-Triangle Water Bottle right in front of the Green Blender!
  const shelfPineapple = createCounterPineapple(textures, 0.62);
  shelfPineapple.position.set(1.42, backShelfY, -0.62);
  barPropsRoot.add(shelfPineapple);

  const waterBottle = createPs2Bottle(
    textures.barWaterBottle,
    0.26,
    0.044,
    0x3882d6,
    barLmEntries,
    bakeSet,
    1.62,
    backShelfY,
    true
  );
  waterBottle.position.set(1.62, backShelfY, -0.62);
  barPropsRoot.add(waterBottle);

  // 4c. 4-Bottle Inverted Wall-Mounted Liquor Dispenser Rack + 2 Tall White Taper Candles!
  const opticsMat = registerBarMat(
    new THREE.MeshPhongMaterial({
      map: textures.barOpticsRack,
      lightMap: bakeSet.barWallLightmap,
      lightMapIntensity: 1.65,
      color: 0xf0f8e8,
      flatShading: true,
      shininess: 22,
    }),
    'wall'
  );
  const opticsGeo = assignBarLocalWallUv1(new THREE.BoxGeometry(0.86, 0.14, 0.08), 1.9, 1.38);
  const opticsRack = new THREE.Mesh(opticsGeo, opticsMat);
  opticsRack.position.set(1.9, 1.38, -1.08);
  opticsRack.castShadow = true;
  barPropsRoot.add(opticsRack);

  const invertedSpecs: Array<[number, THREE.Texture, number]> = [
    [1.58, textures.barBottleCoconut, 0xeef8ff],
    [1.79, textures.barBottleSpiced, 0xd87c24],
    [2.0, textures.barBottleAmberRed, 0xc82c24],
    [2.21, textures.barWaterBottle, 0x62a8f6],
  ];
  invertedSpecs.forEach(([ix, tex, liquidHex]) => {
    const invBottle = createPs2Bottle(tex, 0.28, 0.042, liquidHex, barLmEntries, bakeSet, ix, 1.56, true);
    invBottle.rotation.z = Math.PI; // Upside-down mounted in liquor optic dispenser!
    invBottle.position.set(ix, 1.72, -1.04);
    barPropsRoot.add(invBottle);

    // Chrome push-pour optic nozzle underneath each inverted bottle
    const nozzle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.012, 0.1, 6),
      new THREE.MeshPhongMaterial({ color: 0xcfd6dc, specular: 0xffffff, shininess: 100, flatShading: true })
    );
    nozzle.position.set(ix, 1.32, -1.03);
    barPropsRoot.add(nozzle);
  });

  // Two tall white taper candles flanking the optic rack (exact ref detail!)
  for (const cx of [1.69, 1.9]) {
    const candle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.016, 0.24, 6),
      new THREE.MeshPhongMaterial({ color: 0xf8f6ee, emissive: 0x241a0c, flatShading: true })
    );
    candle.position.set(cx, 1.5, -1.03);
    barPropsRoot.add(candle);
  }

  // 4d. Miniature Model Tiki Shack Perched High on Upper Back-Bar Shelf!
  const miniHutMat = registerBarMat(
    new THREE.MeshPhongMaterial({
      map: textures.barMiniHut,
      lightMap: bakeSet.barWallLightmap,
      lightMapIntensity: 1.65,
      color: 0xfaf2e4,
      flatShading: true,
    }),
    'wall'
  );
  const miniHutBaseGeo = assignBarLocalWallUv1(new THREE.BoxGeometry(0.28, 0.18, 0.22), 1.42, 1.94);
  const miniHutBase = new THREE.Mesh(miniHutBaseGeo, miniHutMat);
  miniHutBase.position.set(1.42, 1.94, -1.0);
  const miniHutRoof = new THREE.Mesh(
    new THREE.ConeGeometry(0.24, 0.15, 4),
    new THREE.MeshPhongMaterial({ map: textures.thatchRoof, color: 0xe6c896, flatShading: true })
  );
  miniHutRoof.rotation.y = Math.PI / 4;
  miniHutRoof.position.set(1.42, 2.09, -1.0);
  barPropsRoot.add(miniHutBase, miniHutRoof);

  // 4e. Framed Vintage Cocktail Poster + Retro Hot-Rod Flyer + Hanging Coconut Cups!
  const vintagePosterMat = registerBarMat(
    new THREE.MeshPhongMaterial({
      map: textures.barPosterVintage,
      lightMap: bakeSet.barWallLightmap,
      lightMapIntensity: 1.68,
      color: 0xf8f0e4,
      flatShading: true,
    }),
    'wall'
  );
  const vintagePosterGeo = assignBarLocalWallUv1(new THREE.BoxGeometry(0.32, 0.44, 0.024), 1.0, 1.48);
  const vintagePoster = new THREE.Mesh(vintagePosterGeo, vintagePosterMat);
  vintagePoster.position.set(1.0, 1.48, -1.11);
  barPropsRoot.add(vintagePoster);

  const hotrodMat = registerBarMat(
    new THREE.MeshPhongMaterial({
      map: textures.barPosterHotrod,
      lightMap: bakeSet.barWallLightmap,
      lightMapIntensity: 1.65,
      color: 0xf8f4ec,
      flatShading: true,
    }),
    'wall'
  );
  const hotrodGeo = assignBarLocalWallUv1(new THREE.BoxGeometry(0.26, 0.26, 0.02), 2.34, 1.24);
  const hotrodFlyer = new THREE.Mesh(hotrodGeo, hotrodMat);
  hotrodFlyer.position.set(2.34, 1.24, -1.11);
  hotrodFlyer.rotation.z = -0.09;
  barPropsRoot.add(hotrodFlyer);

  // Hanging carved brown coconut shell cups upper right
  for (const [hx, hy] of [
    [2.24, 1.76],
    [2.38, 1.72],
  ]) {
    const coco = new THREE.Mesh(
      new THREE.SphereGeometry(0.068, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.55),
      new THREE.MeshPhongMaterial({ map: textures.woodTikiBark, color: 0xb67642, flatShading: true })
    );
    coco.position.set(hx, hy, -0.94);
    coco.rotation.x = Math.PI + 0.3;
    barPropsRoot.add(coco);
  }

  // 4f. Pile of Fresh Bright Green Limes + 6 Assorted Uniquely Labeled Back-Bar Rum Bottles!
  const limeMat = new THREE.MeshPhongMaterial({ color: 0x56b828, shininess: 48, flatShading: true });
  for (let i = 0; i < 8; i++) {
    const a = (i / 6) * Math.PI * 2;
    const r = i < 6 ? 0.058 : 0.02;
    const ly = i < 6 ? backShelfY + 0.032 : backShelfY + 0.072;
    const lime = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 5), limeMat);
    lime.scale.set(1.18, 0.9, 0.95);
    lime.position.set(1.86 + Math.cos(a) * r, ly, -0.78 + Math.sin(a) * r);
    barPropsRoot.add(lime);
  }

  const backBottleSpecs: Array<[number, number, THREE.Texture, number, number]> = [
    [1.64, -0.94, textures.barBottleAmberRed, 0.3, 0xb83824],
    [1.76, -0.96, textures.barBottleDarkrum, 0.32, 0x243828],
    [1.88, -0.98, textures.barBottleCoconut, 0.29, 0xf2eee6],
    [2.02, -0.95, textures.barBottleSpiced, 0.31, 0xc86420],
    [2.16, -0.94, textures.barBottleDarkrum, 0.3, 0x1e3424],
    [2.32, -0.88, textures.barBottleSpiced, 0.32, 0x9c481c],
  ];
  backBottleSpecs.forEach(([bx, bz, tex, h, capHex]) => {
    const b = createPs2Bottle(tex, h, 0.04, capHex, barLmEntries, bakeSet, bx, backShelfY, false);
    b.position.set(bx, backShelfY, bz);
    barPropsRoot.add(b);
  });

  // =========================================================================
  // 5. FOREGROUND COUNTER HERO DRINKWARE & CERAMIC TIKI SCULPTURES (LEFT -> RIGHT!)
  // =========================================================================
  const counterPos = (deg: number, rad: number): [number, number] => {
    const a = (deg * Math.PI) / 180;
    return [barCenter.x + Math.cos(a) * rad, barCenter.z + Math.sin(a) * rad];
  };

  // 5a. Far-Left: Clear Lime-Green "DRINK" Rocks Glass + Muddled Lime & Pineapple Wedge!
  const [drinkX, drinkZ] = counterPos(139, 1.24);
  const drinkGlassMat = new THREE.MeshPhongMaterial({
    map: textures.barGlassDrink,
    color: 0xffffff,
    transparent: true,
    opacity: 0.92,
    specular: 0xffffff,
    shininess: 110,
    side: THREE.DoubleSide,
    flatShading: true,
  });
  const drinkGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.056, 0.165, 9), drinkGlassMat);
  drinkGlass.position.set(drinkX, counterY + 0.085, drinkZ);
  drinkGlass.rotation.y = Math.PI + 0.35;
  drinkGlass.castShadow = true;
  const drinkGarnish = createMugGarnish(textures, true, 0);
  drinkGarnish.position.set(drinkX + 0.045, counterY + 0.16, drinkZ - 0.01);
  barPropsRoot.add(drinkGlass, drinkGarnish);

  // 5b. Behind Left: Sky-Blue Carved Tiki Tumbler with Pink-and-White Striped Umbrella Lid & Pink Straw!
  const [blueX, blueZ] = counterPos(148, 0.98);
  const blueCupMat = registerBarMat(
    new THREE.MeshPhongMaterial({
      map: textures.barCupBlueUmbrella,
      lightMap: bakeSet.barLocalLightmap,
      lightMapIntensity: 1.55,
      color: 0xf4fcff,
      specular: 0xcff4ff,
      shininess: 68,
      flatShading: true,
    }),
    'planar'
  );
  const blueCupGeo = assignBarLocalPlanarUv1(new THREE.CylinderGeometry(0.062, 0.054, 0.18, 9), blueX, blueZ);
  const blueCup = new THREE.Mesh(blueCupGeo, blueCupMat);
  blueCup.position.set(blueX, counterY + 0.09, blueZ);
  blueCup.rotation.y = Math.PI + 0.3;
  const umbrellaCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.115, 0.075, 10),
    new THREE.MeshPhongMaterial({ map: textures.barCupBlueUmbrella, color: 0xfff4f8, shininess: 35, flatShading: true })
  );
  // Map top stripe region of texture cleanly to cone
  const uUv = umbrellaCone.geometry.attributes.uv;
  for (let i = 0; i < uUv.count; i++) {
    uUv.setY(i, 0.72 + uUv.getY(i) * 0.28);
  }
  umbrellaCone.position.set(blueX, counterY + 0.215, blueZ);
  const pinkStraw = new THREE.Mesh(
    new THREE.CylinderGeometry(0.007, 0.007, 0.16, 5),
    new THREE.MeshBasicMaterial({ color: 0xff6ea8 })
  );
  pinkStraw.position.set(blueX - 0.015, counterY + 0.26, blueZ);
  pinkStraw.rotation.z = 0.28;
  barPropsRoot.add(blueCup, umbrellaCone, pinkStraw);

  // 5c. Dark Mahogany Cigar/Coaster Box + Stemmed Frosted Rum-Punch Goblet + Large Clear Tulip Glass!
  const [boxX, boxZ] = counterPos(130, 1.04);
  const woodTrayMat = registerBarMat(
    new THREE.MeshPhongMaterial({
      map: textures.barWoodenTray,
      lightMap: bakeSet.barLocalLightmap,
      lightMapIntensity: 1.62,
      color: 0x7c5438,
      specular: 0x8a6444,
      shininess: 38,
      flatShading: true,
    }),
    'planar'
  );
  const cigarBoxGeo = assignBarLocalPlanarUv1(new THREE.BoxGeometry(0.24, 0.09, 0.18), boxX, boxZ);
  const cigarBox = new THREE.Mesh(cigarBoxGeo, woodTrayMat);
  cigarBox.position.set(boxX, counterY + 0.048, boxZ);
  cigarBox.rotation.y = 0.4;
  cigarBox.castShadow = true;
  barPropsRoot.add(cigarBox);

  const [gobX, gobZ] = counterPos(128, 1.28);
  const clearGlassMat = new THREE.MeshPhongMaterial({
    color: 0xeaf6f4,
    specular: 0xffffff,
    shininess: 120,
    transparent: true,
    opacity: 0.48,
    flatShading: true,
  });
  const gobletGroup = new THREE.Group();
  gobletGroup.position.set(gobX, counterY, gobZ);
  const gFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.056, 0.014, 9), clearGlassMat);
  gFoot.position.y = 0.008;
  const gStem = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.068, 6), clearGlassMat);
  gStem.position.y = 0.046;
  const gBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.052, 0.125, 9), clearGlassMat);
  gBowl.position.y = 0.135;
  const gRum = new THREE.Mesh(
    new THREE.CylinderGeometry(0.056, 0.048, 0.048, 9),
    new THREE.MeshPhongMaterial({ color: 0xe6ad5c, transparent: true, opacity: 0.78, shininess: 65, flatShading: true })
  );
  gRum.position.y = 0.1;
  gobletGroup.add(gFoot, gStem, gBowl, gRum);
  barPropsRoot.add(gobletGroup);

  // Larger Hurricane Glass slightly behind-right of goblet
  const [hurX, hurZ] = counterPos(115, 1.0);
  const hurGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.048, 0.21, 9), clearGlassMat);
  hurGlass.position.set(hurX, counterY + 0.125, hurZ);
  const hurFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.052, 0.03, 8), clearGlassMat);
  hurFoot.position.set(hurX, counterY + 0.018, hurZ);
  barPropsRoot.add(hurGlass, hurFoot);

  // 5d. Stacked Pastel Aqua & Ribbed Lavender Ceramic Snack Bowls + Two Hot-Pink Stirrer Spoons!
  const [bowlX, bowlZ] = counterPos(114, 1.32);
  const pastelBowlMat = registerBarMat(
    new THREE.MeshPhongMaterial({
      map: textures.barBowlsPastel,
      lightMap: bakeSet.barLocalLightmap,
      lightMapIntensity: 1.55,
      color: 0xffffff,
      specular: 0xeefcff,
      shininess: 64,
      flatShading: true,
    }),
    'planar'
  );
  // Bottom ribbed pale-lavender bowl (UV bottom half)
  const lavBowlGeo = assignBarLocalPlanarUv1(new THREE.CylinderGeometry(0.095, 0.062, 0.092, 11), bowlX, bowlZ);
  const lUv = lavBowlGeo.attributes.uv;
  for (let i = 0; i < lUv.count; i++) lUv.setY(i, lUv.getY(i) * 0.46);
  const lavBowl = new THREE.Mesh(lavBowlGeo, pastelBowlMat);
  lavBowl.position.set(bowlX, counterY + 0.05, bowlZ);
  lavBowl.castShadow = true;

  // Nested upper bright pastel-aqua bowl (UV top half)
  const aquaBowlGeo = assignBarLocalPlanarUv1(new THREE.CylinderGeometry(0.094, 0.072, 0.078, 11), bowlX, bowlZ);
  const aUv = aquaBowlGeo.attributes.uv;
  for (let i = 0; i < aUv.count; i++) aUv.setY(i, 0.54 + aUv.getY(i) * 0.45);
  const aquaBowl = new THREE.Mesh(aquaBowlGeo, pastelBowlMat);
  aquaBowl.position.set(bowlX, counterY + 0.105, bowlZ);
  aquaBowl.castShadow = true;

  // Two hot-pink stirrer spoons angled out of the aqua bowl!
  const spoonMat = new THREE.MeshPhongMaterial({ color: 0xe648b8, shininess: 75, flatShading: true });
  for (let sp = 0; sp < 2; sp++) {
    const spoon = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.006, 0.16, 5), spoonMat);
    spoon.position.set(bowlX + 0.042 + sp * 0.018, counterY + 0.155, bowlZ - 0.01);
    spoon.rotation.z = -0.58 - sp * 0.12;
    barPropsRoot.add(spoon);
  }
  barPropsRoot.add(lavBowl, aquaBowl);

  // 5e. Tall Clear Mint Highball Glass + Red-Labeled Amber Rum Bottle right beside it!
  const [hbX, hbZ] = counterPos(101, 1.3);
  const hbMat = new THREE.MeshPhongMaterial({
    map: textures.barHighballMint,
    color: 0xffffff,
    transparent: true,
    opacity: 0.9,
    specular: 0xffffff,
    shininess: 110,
    side: THREE.DoubleSide,
    flatShading: true,
  });
  const highball = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.044, 0.25, 9), hbMat);
  highball.position.set(hbX, counterY + 0.13, hbZ);
  highball.rotation.y = Math.PI;
  highball.castShadow = true;
  barPropsRoot.add(highball);

  const [ambX, ambZ] = counterPos(104, 1.04);
  const counterAmberBottle = createPs2Bottle(
    textures.barBottleAmberRed,
    0.29,
    0.044,
    0xd6b248,
    barLmEntries,
    bakeSet,
    ambX,
    ambZ,
    false
  );
  counterAmberBottle.position.set(ambX, counterY, ambZ);
  barPropsRoot.add(counterAmberBottle);

  // 5f. Weathered Driftwood Serving Tray + TWO Retro Cream-and-Espresso Mosaic Ceramic Tumblers!
  const [trayX, trayZ] = counterPos(84, 1.12);
  const servingTrayMat = registerBarMat(
    new THREE.MeshPhongMaterial({
      map: textures.barWoodenTray,
      lightMap: bakeSet.barLocalLightmap,
      lightMapIntensity: 1.62,
      color: 0xe6dcd0,
      flatShading: true,
    }),
    'planar'
  );
  const servingTrayGeo = assignBarLocalPlanarUv1(new THREE.BoxGeometry(0.46, 0.028, 0.3), trayX, trayZ);
  const servingTray = new THREE.Mesh(servingTrayGeo, servingTrayMat);
  servingTray.position.set(trayX, counterY + 0.02, trayZ);
  servingTray.rotation.y = 0.08;
  servingTray.receiveShadow = true;
  barPropsRoot.add(servingTray);

  const mosaicMat = registerBarMat(
    new THREE.MeshPhongMaterial({
      map: textures.barMugMosaic,
      lightMap: bakeSet.barLocalLightmap,
      lightMapIntensity: 1.62,
      color: 0xfef8ee,
      specular: 0xffe4be,
      shininess: 54,
      flatShading: true,
    }),
    'planar'
  );
  const [mos1X, mos1Z] = counterPos(87, 1.14);
  const [mos2X, mos2Z] = counterPos(78, 1.24);
  for (const [mx, mz, baseY] of [
    [mos1X, mos1Z, counterY + 0.035],
    [mos2X, mos2Z, counterY + 0.012],
  ]) {
    const mGeo = assignBarLocalPlanarUv1(new THREE.CylinderGeometry(0.072, 0.052, 0.165, 10), mx, mz);
    const mMesh = new THREE.Mesh(mGeo, mosaicMat);
    mMesh.position.set(mx, baseY + 0.082, mz);
    mMesh.castShadow = true;
    barPropsRoot.add(mMesh);
  }

  // 5g. Hero Center-Front: Carved Mossy-Olive Ceramic Tiki Warrior Ashtray / Tip-Bowl Figurine!
  const [ashX, ashZ] = counterPos(91, 1.36);
  const ashtrayMat = registerBarMat(
    new THREE.MeshPhongMaterial({
      map: textures.barTikiAshtray,
      lightMap: bakeSet.barLocalLightmap,
      lightMapIntensity: 1.62,
      color: 0xeae8ce,
      shininess: 32,
      flatShading: true,
    }),
    'planar'
  );
  const ashGroup = new THREE.Group();
  ashGroup.position.set(ashX, counterY + 0.008, ashZ);
  // Sculpted sitting Tiki warrior figure on left (rotated Math.PI so carved face looks forward!)
  const ashFigGeo = assignBarLocalPlanarUv1(new THREE.CylinderGeometry(0.05, 0.056, 0.21, 8), ashX - 0.06, ashZ);
  const ashFig = new THREE.Mesh(ashFigGeo, ashtrayMat);
  ashFig.position.set(-0.065, 0.105, -0.01);
  ashFig.rotation.y = Math.PI;
  ashFig.castShadow = true;
  // Round stone ashtray bowl held right beside the Tiki warrior
  const ashDishGeo = assignBarLocalPlanarUv1(new THREE.CylinderGeometry(0.088, 0.074, 0.082, 10), ashX + 0.04, ashZ + 0.02);
  const ashDish = new THREE.Mesh(ashDishGeo, ashtrayMat);
  ashDish.position.set(0.045, 0.042, 0.02);
  ashDish.castShadow = true;
  const ashInside = new THREE.Mesh(
    new THREE.CircleGeometry(0.072, 9),
    new THREE.MeshPhongMaterial({ color: 0x5c5852, flatShading: true })
  );
  ashInside.rotation.x = -Math.PI / 2;
  ashInside.position.set(0.045, 0.084, 0.02);
  // Tiny white paper bar tag & pebbles inside dish (exact ref detail!)
  const ashTag = new THREE.Mesh(
    new THREE.BoxGeometry(0.046, 0.028, 0.006),
    new THREE.MeshBasicMaterial({ color: 0xf6f6f2 })
  );
  ashTag.position.set(-0.1, 0.12, 0.045);
  ashTag.rotation.z = 0.45;
  ashGroup.add(ashFig, ashDish, ashInside, ashTag);
  barPropsRoot.add(ashGroup);

  // 5h. Hero Right-Center: Tan Sculpted Hula-Girl Ceramic Tiki Mug + Tall Fresh Pineapple Frond Leaves!
  const [hulaX, hulaZ] = counterPos(69, 1.28);
  const hulaMat = registerBarMat(
    new THREE.MeshPhongMaterial({
      map: textures.barMugHulaTan,
      lightMap: bakeSet.barLocalLightmap,
      lightMapIntensity: 1.65,
      color: 0xfff8ee,
      specular: 0xffe6c4,
      shininess: 56,
      flatShading: true,
    }),
    'planar'
  );
  const hulaGeo = assignBarLocalPlanarUv1(new THREE.CylinderGeometry(0.076, 0.066, 0.245, 10), hulaX, hulaZ);
  const hulaMug = new THREE.Mesh(hulaGeo, hulaMat);
  hulaMug.position.set(hulaX, counterY + 0.128, hulaZ);
  hulaMug.rotation.y = Math.PI - 0.15;
  hulaMug.castShadow = true;
  const hulaGarnish = createMugGarnish(textures, true, 2);
  hulaGarnish.position.set(hulaX, counterY + 0.245, hulaZ);
  barPropsRoot.add(hulaMug, hulaGarnish);

  // 5i. Hero Right: Glossy Mahogany-Brown Carved Tiki Mug with Bright Red Rim + Pineapple Wedge & Leaf Spear!
  const [brX, brZ] = counterPos(56, 1.26);
  const brownMugMat = registerBarMat(
    new THREE.MeshPhongMaterial({
      map: textures.barMugBrownRedRim,
      lightMap: bakeSet.barLocalLightmap,
      lightMapIntensity: 1.68,
      color: 0xffffff,
      specular: 0xffd8bc,
      shininess: 82,
      flatShading: true,
    }),
    'planar'
  );
  const brownMugGeo = assignBarLocalPlanarUv1(new THREE.CylinderGeometry(0.074, 0.068, 0.25, 10), brX, brZ);
  const brownMug = new THREE.Mesh(brownMugGeo, brownMugMat);
  brownMug.position.set(brX, counterY + 0.13, brZ);
  brownMug.rotation.y = Math.PI - 0.28;
  brownMug.castShadow = true;
  const brownGarnish = createMugGarnish(textures, true, 2);
  brownGarnish.position.set(brX, counterY + 0.248, brZ);
  barPropsRoot.add(brownMug, brownGarnish);

  // Lime-green ceramic mixing bowl tucked right behind the Hula & Brown Tiki mugs (exact ref touch!)
  const [lgX, lgZ] = counterPos(58, 0.96);
  const limeBowl = new THREE.Mesh(
    ensureUv1Copy(new THREE.CylinderGeometry(0.115, 0.082, 0.105, 10)),
    new THREE.MeshPhongMaterial({ color: 0x98cc34, shininess: 65, flatShading: true })
  );
  limeBowl.position.set(lgX, counterY + 0.056, lgZ);
  barPropsRoot.add(limeBowl);

  // 5j. Far-Right Hero: Iconic White-and-Green Vintage Ceramic Scorpion Volcano Bowl on Pedestal Foot!
  const [scorpX, scorpZ] = counterPos(41, 1.24);
  const scorpMat = registerBarMat(
    new THREE.MeshPhongMaterial({
      map: textures.barScorpionBowl,
      lightMap: bakeSet.barLocalLightmap,
      lightMapIntensity: 1.68,
      color: 0xfffef8,
      specular: 0xeeffea,
      shininess: 76,
      flatShading: true,
    }),
    'planar'
  );
  const scorpGroup = new THREE.Group();
  scorpGroup.position.set(scorpX, counterY + 0.01, scorpZ);
  // Sculpted LatheGeometry profile for authentic scalloped communal Scorpion Volcano Bowl!
  const scorpProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.135, 0.0),
    new THREE.Vector2(0.115, 0.045),
    new THREE.Vector2(0.088, 0.072),
    new THREE.Vector2(0.165, 0.125),
    new THREE.Vector2(0.195, 0.195),
    new THREE.Vector2(0.185, 0.232),
    new THREE.Vector2(0.162, 0.232),
    new THREE.Vector2(0.145, 0.145),
    new THREE.Vector2(0.06, 0.135),
    new THREE.Vector2(0.05, 0.205), // Central volcano crater cone!
    new THREE.Vector2(0.024, 0.205),
    new THREE.Vector2(0.02, 0.14),
    new THREE.Vector2(0.0, 0.14),
  ];
  const scorpGeo = assignBarLocalPlanarUv1(new THREE.LatheGeometry(scorpProfile, 14), scorpX, scorpZ);
  const scorpMesh = new THREE.Mesh(scorpGeo, scorpMat);
  scorpMesh.castShadow = true;
  scorpMesh.receiveShadow = true;
  scorpGroup.add(scorpMesh);
  barPropsRoot.add(scorpGroup);

  // =========================================================================
  // 6. DEDICATED BAR-LOCAL MOOD SYNC, GI BAKE VIEW TOGGLE & FAIRY ANIMATION
  // =========================================================================
  let currentMood: PoolMoodId = initialMood;
  let currentBakeMode: 'combined' | 'lightmap' | 'optics' = 'combined';

  const getBarLmGain = (mood: PoolMoodId): number => {
    if (mood === 'night') return 2.15;
    if (mood === 'sunset') return 1.85;
    return 1.62;
  };

  const applyMood = (mood: PoolMoodId, nextBake: TikiPoolCyclesBakeSet) => {
    currentMood = mood;
    const isLm = currentBakeMode === 'lightmap';

    barOrbPointLight.intensity = (mood === 'noon' ? 0.65 : mood === 'sunset' ? 1.55 : 2.35) * (isLm ? 0.12 : 1.0);

    emissiveAccents.forEach((ea) => {
      ea.mat.emissiveIntensity = mood === 'noon' ? ea.noon : mood === 'sunset' ? ea.sunset : ea.night;
    });

    fairySprites.forEach((fs) => {
      const spMat = fs.sprite.material as THREE.SpriteMaterial;
      spMat.opacity = mood === 'noon' ? 0.32 : mood === 'sunset' ? 0.68 : 0.88;
    });

    barLmEntries.forEach((entry) => {
      entry.mat.lightMap = entry.slot === 'planar' ? nextBake.barLocalLightmap : nextBake.barWallLightmap;
      if (!isLm) {
        entry.mat.lightMapIntensity = getBarLmGain(mood);
      }
      entry.mat.needsUpdate = true;
    });
  };

  const setBakeViewMode = (mode: 'combined' | 'lightmap' | 'optics') => {
    currentBakeMode = mode;
    const isLm = mode === 'lightmap';
    barOrbPointLight.intensity =
      (currentMood === 'noon' ? 0.65 : currentMood === 'sunset' ? 1.55 : 2.35) * (isLm ? 0.12 : 1.0);

    barLmEntries.forEach((entry) => {
      if (isLm) {
        entry.mat.map = null;
        entry.mat.color.setHex(0xf2f4f6);
        entry.mat.emissive.setHex(0x000000);
        entry.mat.lightMapIntensity = 1.68;
      } else {
        entry.mat.map = entry.baseMap;
        entry.mat.color.copy(entry.baseColor);
        entry.mat.emissive.copy(entry.baseEmissive);
        entry.mat.lightMapIntensity = getBarLmGain(currentMood);
      }
      entry.mat.needsUpdate = true;
    });
  };

  const update = (elapsed: number) => {
    // Cozy organic twinkling on the bar fairy string lights & warm shell orb lamp!
    const moodMul = currentMood === 'noon' ? 0.45 : currentMood === 'sunset' ? 0.85 : 1.08;
    fairySprites.forEach((fs) => {
      const pulse = 0.88 + Math.sin(elapsed * 3.8 + fs.phase) * 0.14;
      const sc = fs.baseScale * pulse * (0.85 + moodMul * 0.25);
      fs.sprite.scale.set(sc, sc, 1);
    });
    if (currentBakeMode !== 'lightmap') {
      const base = currentMood === 'noon' ? 0.65 : currentMood === 'sunset' ? 1.55 : 2.35;
      barOrbPointLight.intensity = base * (0.94 + Math.sin(elapsed * 4.5) * 0.06);
    }
  };

  applyMood(initialMood, bakeSet);

  return {
    applyMood,
    setBakeViewMode,
    update,
  };
}
