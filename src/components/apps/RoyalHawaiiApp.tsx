import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { BeachTimeId } from '../../core/cocktailCatalog';
import {
  ROYAL_BAR_DRINKS,
  RoyalBarDrinkId,
  getRoyalBarDrink,
} from '../../core/royalHawaiiBarDrinks';
import { Ps1TextureSet, createPs1TextureSet } from '../../core/ps1Textures';
import {
  bakeGlassCausticTexture,
  bakeRetroStudioEnvMap,
} from '../../core/retroRadiosityBaker';
import { CocktailAudioEngine } from '../../core/retroAmbienceAudio';
import { Win2kIcon } from '../icons/Win2kIcons';
import { PixelCheckmark, PixelRadioDot } from '../icons/Win2kPixelGlyphs';

interface RoyalHawaiiAppProps {
  selectedDrinkId: RoyalBarDrinkId;
  systemVolume?: number;
  systemMuted?: boolean;
  onOpenMenu?: () => void;
  onUpdateTitle?: (title: string) => void;
  onClose: () => void;
}

const IS_SOFTWARE_GL = (() => {
  if (typeof document === 'undefined') return false;
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
})();

const TIKI_BAR_MODEL_URL = '/models/royal-hawaii/tiki_bar_table_ps2.glb';
/** Exact flat mahogany countertop height fraction of v2 tiki_bar_table_ps2.glb (0.6069 / 0.7416) */
const BAR_COUNTERTOP_HEIGHT_RATIO = 0.8184;
const BAR_TARGET_WIDTH = 4.95;

function applyVertexGradient(
  geometry: THREE.BufferGeometry,
  axis: 'x' | 'y' | 'z',
  lowHex: number,
  highHex: number
): void {
  const positions = geometry.attributes.position;
  if (!positions) return;

  const coordinateAt = (index: number) =>
    axis === 'x'
      ? positions.getX(index)
      : axis === 'y'
        ? positions.getY(index)
        : positions.getZ(index);
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < positions.count; i++) {
    const coordinate = coordinateAt(i);
    min = Math.min(min, coordinate);
    max = Math.max(max, coordinate);
  }

  const low = new THREE.Color(lowHex);
  const high = new THREE.Color(highHex);
  const color = new THREE.Color();
  const colors = new Float32Array(positions.count * 3);
  for (let i = 0; i < positions.count; i++) {
    const t = THREE.MathUtils.clamp((coordinateAt(i) - min) / Math.max(0.001, max - min), 0, 1);
    color.lerpColors(low, high, t);
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
}

function disposeLoadedModel(root: THREE.Object3D): void {
  root.traverse((object) => {
    if (!(object as THREE.Mesh).isMesh) return;
    const mesh = object as THREE.Mesh;
    mesh.geometry.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    materials.forEach((material) => {
      Object.values(material).forEach((value) => {
        if (value instanceof THREE.Texture) value.dispose();
      });
      material.dispose();
    });
  });
}

function createSoftShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 3, 32, 32, 30);
    grad.addColorStop(0, 'rgba(18, 9, 4, 0.56)');
    grad.addColorStop(0.55, 'rgba(22, 11, 5, 0.28)');
    grad.addColorStop(1, 'rgba(22, 11, 5, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const PS2_POST_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// PS2 Retro Post-Pass: Luminous radiosity lift + 4-tap highlight bloom + subtle 4x4 Bayer dithering
const PS2_POST_FRAG = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform vec2 uResolution;
  uniform vec2 uTexelSize;
  uniform float uBloomStrength;
  varying vec2 vUv;

  float bayer4x4(vec2 p) {
    int x = int(mod(p.x, 4.0));
    int y = int(mod(p.y, 4.0));
    int idx = y * 4 + x;
    if (idx == 0) return 0.0 / 16.0;
    if (idx == 1) return 8.0 / 16.0;
    if (idx == 2) return 2.0 / 16.0;
    if (idx == 3) return 10.0 / 16.0;
    if (idx == 4) return 12.0 / 16.0;
    if (idx == 5) return 4.0 / 16.0;
    if (idx == 6) return 14.0 / 16.0;
    if (idx == 7) return 6.0 / 16.0;
    if (idx == 8) return 3.0 / 16.0;
    if (idx == 9) return 11.0 / 16.0;
    if (idx == 10) return 1.0 / 16.0;
    if (idx == 11) return 9.0 / 16.0;
    if (idx == 12) return 15.0 / 16.0;
    if (idx == 13) return 7.0 / 16.0;
    if (idx == 14) return 13.0 / 16.0;
    return 5.0 / 16.0;
  }

  vec3 highlight(vec2 uv) {
    vec3 sampleColor = texture2D(tDiffuse, uv).rgb;
    float luminance = dot(sampleColor, vec3(0.2126, 0.7152, 0.0722));
    return sampleColor * smoothstep(0.72, 0.95, luminance);
  }

  void main() {
    vec4 col = texture2D(tDiffuse, vUv);
    vec2 blurStep = uTexelSize * 2.8;
    vec3 bloom = (
      highlight(vUv + vec2(blurStep.x, 0.0)) +
      highlight(vUv - vec2(blurStep.x, 0.0)) +
      highlight(vUv + vec2(0.0, blurStep.y)) +
      highlight(vUv - vec2(0.0, blurStep.y))
    ) * 0.25;
    vec3 lifted = pow(clamp(col.rgb, 0.0, 1.0), vec3(0.98));
    vec3 glow = lifted + bloom * uBloomStrength;
    vec2 px = floor(vUv * uResolution);
    float dither = (bayer4x4(px) - 0.5) / 56.0;
    vec3 quant = floor((glow + dither) * 56.0 + 0.5) / 56.0;
    gl_FragColor = vec4(clamp(quant, 0.0, 1.0), 1.0);
  }
`;

function createPs1PalmTree(textures: Ps1TextureSet, heightScale = 1, lean = 0.25): THREE.Group {
  const tree = new THREE.Group();
  const trunkMat = new THREE.MeshPhongMaterial({
    map: textures.palmBark,
    flatShading: true,
    shininess: 10,
  });

  const segs = 6;
  let curX = 0;
  let curY = 0;
  for (let i = 0; i < segs; i++) {
    const segH = 0.72 * heightScale;
    const rBot = (0.21 - i * 0.018) * heightScale;
    const rTop = (0.185 - i * 0.018) * heightScale;
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, segH, 6), trunkMat);
    const tilt = lean * (i / segs);
    cyl.position.set(curX + Math.sin(tilt) * segH * 0.5, curY + segH * 0.5, 0);
    cyl.rotation.z = -tilt;
    tree.add(cyl);
    curX += Math.sin(tilt) * segH;
    curY += Math.cos(tilt) * segH * 0.96;
  }

  const crown = new THREE.Group();
  crown.position.set(curX, curY, 0);

  const cocoMat = new THREE.MeshPhongMaterial({ color: 0x734420, flatShading: true });
  for (let c = 0; c < 3; c++) {
    const a = (c / 3) * Math.PI * 2;
    const coco = new THREE.Mesh(new THREE.IcosahedronGeometry(0.12 * heightScale, 0), cocoMat);
    coco.position.set(Math.cos(a) * 0.14, -0.06, Math.sin(a) * 0.14);
    crown.add(coco);
  }

  const frondMat = new THREE.MeshPhongMaterial({
    map: textures.palmFrond,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    flatShading: true,
    shininess: 16,
  });

  const frondGeo = new THREE.PlaneGeometry(0.76 * heightScale, 2.25 * heightScale, 1, 4);
  const fPos = frondGeo.attributes.position;
  for (let i = 0; i < fPos.count; i++) {
    const fy = fPos.getY(i);
    const t = (fy + 1.125 * heightScale) / (2.25 * heightScale);
    fPos.setZ(i, -t * t * 0.68 * heightScale);
    fPos.setX(i, fPos.getX(i) * (1 - t * 0.45));
  }
  frondGeo.translate(0, 1.1 * heightScale, 0);
  frondGeo.computeVertexNormals();

  const frondCount = 7;
  for (let f = 0; f < frondCount; f++) {
    const ang = (f / frondCount) * Math.PI * 2;
    const frond = new THREE.Mesh(frondGeo, frondMat);
    frond.rotation.y = ang;
    frond.rotation.x = 1.08 + (f % 2) * 0.16;
    crown.add(frond);
  }

  tree.add(crown);
  tree.userData.crown = crown;
  return tree;
}

function createFlameGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const context = canvas.getContext('2d');
  if (context) {
    const glow = context.createRadialGradient(16, 16, 1, 16, 16, 16);
    glow.addColorStop(0, 'rgba(255,239,170,0.92)');
    glow.addColorStop(0.3, 'rgba(255,137,42,0.58)');
    glow.addColorStop(1, 'rgba(255,92,18,0)');
    context.fillStyle = glow;
    context.fillRect(0, 0, 32, 32);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createRetroTikiTorch(
  textures: Ps1TextureSet,
  phase: number,
  glowTexture: THREE.Texture
) {
  const root = new THREE.Group();

  const poleMat = new THREE.MeshPhongMaterial({
    map: textures.rattanMat,
    color: 0xc99652,
    flatShading: true,
    shininess: 14,
  });
  const ironMat = new THREE.MeshPhongMaterial({
    color: 0x4e3c2e,
    flatShading: true,
    shininess: 26,
  });

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.8, 7), poleMat);
  pole.position.y = 1.9;
  root.add(pole);

  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.12, 0.34, 7), ironMat);
  cup.position.y = 3.92;
  root.add(cup);

  const flameGroup = new THREE.Group();
  flameGroup.position.y = 4.12;

  const outerFlameMat = new THREE.MeshBasicMaterial({
    color: 0xff7625,
    transparent: true,
    opacity: 0.84,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const innerFlameMat = new THREE.MeshBasicMaterial({
    color: 0xffc84c,
    transparent: true,
    opacity: 0.98,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const coreFlameMat = new THREE.MeshBasicMaterial({
    color: 0xfff4c5,
    transparent: true,
    opacity: 0.94,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const outerFlameGeo = new THREE.ConeGeometry(0.145, 0.5, 6, 2, true);
  const innerFlameGeo = new THREE.ConeGeometry(0.084, 0.34, 5, 2, true);
  const coreFlameGeo = new THREE.ConeGeometry(0.041, 0.18, 4, 1, true);
  const outerFlame = new THREE.Mesh(outerFlameGeo, outerFlameMat);
  outerFlame.position.y = 0.26;
  const innerFlame = new THREE.Mesh(innerFlameGeo, innerFlameMat);
  innerFlame.position.y = 0.2;
  const coreFlame = new THREE.Mesh(coreFlameGeo, coreFlameMat);
  coreFlame.position.y = 0.16;

  const glowMaterial = new THREE.SpriteMaterial({
    map: glowTexture,
    color: 0xff8c34,
    transparent: true,
    opacity: 0.45,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const glowSprite = new THREE.Sprite(glowMaterial);
  glowSprite.position.y = 0.28;
  glowSprite.scale.set(0.62, 0.9, 1);

  flameGroup.add(glowSprite, outerFlame, innerFlame, coreFlame);
  root.add(flameGroup);

  const jitter = (
    geometry: THREE.BufferGeometry,
    base: Float32Array,
    t: number,
    amplitude: number
  ) => {
    const positions = geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < positions.count; i++) {
      const offset = i * 3;
      const rise = THREE.MathUtils.clamp((base[offset + 1] + 0.25) / 0.5, 0, 1);
      positions.setXYZ(
        i,
        base[offset] + Math.sin(t + i * 1.71) * amplitude * rise,
        base[offset + 1] + Math.sin(t * 1.37 + i * 0.83) * amplitude * 0.35,
        base[offset + 2] + Math.cos(t * 0.91 + i * 1.23) * amplitude * rise
      );
    }
    positions.needsUpdate = true;
  };
  const outerBase = Float32Array.from(
    outerFlameGeo.attributes.position.array as ArrayLike<number>
  );
  const innerBase = Float32Array.from(
    innerFlameGeo.attributes.position.array as ArrayLike<number>
  );

  const update = (elapsed: number, scale = 1) => {
    const t = elapsed * 8.5 + phase;
    const hStretch = 0.91 + Math.sin(t) * 0.13 + Math.cos(t * 1.7) * 0.06;
    const swayX = Math.sin(t * 0.85) * 0.1;
    const swayZ = Math.cos(t * 0.72) * 0.08;
    flameGroup.scale.set(scale, scale * hStretch, scale);
    flameGroup.rotation.set(swayZ, elapsed * 1.6 + phase, swayX);
    jitter(outerFlameGeo, outerBase, t, 0.014);
    jitter(innerFlameGeo, innerBase, t + 0.7, 0.008);
    glowSprite.scale.set(0.58 + Math.sin(t) * 0.04, 0.86 + Math.cos(t * 1.4) * 0.06, 1);
    glowMaterial.opacity = 0.4 + Math.max(0, Math.sin(t * 1.3)) * 0.08;
  };

  return { root, update };
}

export const RoyalHawaiiApp: React.FC<RoyalHawaiiAppProps> = ({
  selectedDrinkId,
  systemVolume = 75,
  systemMuted = false,
  onOpenMenu,
  onUpdateTitle,
  onClose,
}) => {
  const [beachTime, setBeachTime] = useState<BeachTimeId>('noon');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [openMenu, setOpenMenu] = useState<'menu' | 'scene' | 'help' | null>(null);
  const [showAbout, setShowAbout] = useState<boolean>(false);

  const canvasMountRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<CocktailAudioEngine | null>(null);
  const onUpdateTitleRef = useRef(onUpdateTitle);
  onUpdateTitleRef.current = onUpdateTitle;
  const didMountDrinkRef = useRef(false);

  const activeDrink = useMemo(() => getRoyalBarDrink(selectedDrinkId), [selectedDrinkId]);

  const simRef = useRef({
    beachTime: 'noon' as BeachTimeId,
    shownDrinkId: selectedDrinkId,
    nextDrinkId: selectedDrinkId,
    swapPhase: 'idle' as 'idle' | 'exit' | 'enter',
    swapStartMs: 0,
    clinkPlayed: true,
  });
  simRef.current.beachTime = beachTime;

  const sceneHandlesRef = useRef<{
    updateBeachLighting: (mood: BeachTimeId) => void;
    serveDrink: (drinkId: RoyalBarDrinkId) => void;
  } | null>(null);

  useEffect(() => {
    onUpdateTitleRef.current?.(`Royal Hawaii - ${activeDrink.menuTitle}`);
  }, [activeDrink]);

  useEffect(() => {
    const engine = new CocktailAudioEngine();
    audioRef.current = engine;
    engine.syncVolume(systemVolume, systemMuted, soundEnabled);
    return () => {
      engine.dispose();
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    audioRef.current?.syncVolume(systemVolume, systemMuted, soundEnabled);
  }, [systemVolume, systemMuted, soundEnabled]);

  useEffect(() => {
    audioRef.current?.setBeachMood(beachTime);
    sceneHandlesRef.current?.updateBeachLighting(beachTime);
  }, [beachTime]);

  useEffect(() => {
    if (didMountDrinkRef.current) {
      sceneHandlesRef.current?.serveDrink(selectedDrinkId);
    } else {
      didMountDrinkRef.current = true;
    }
  }, [selectedDrinkId]);

  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    let disposed = false;
    const loadedModelRoots: THREE.Group[] = [];
    const animatedModelPalms: THREE.Group[] = [];
    const envAwareGlassMaterials: THREE.MeshStandardMaterial[] = [];
    const drinkAnchors = new Map<RoyalBarDrinkId, THREE.Group>();
    const drinkShadows = new Map<RoyalBarDrinkId, THREE.MeshBasicMaterial>();
    const drinkCaustics = new Map<RoyalBarDrinkId, THREE.Mesh>();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x52bcf0);
    scene.fog = new THREE.Fog(0x9be2fa, 18, 46);

    const width = Math.max(240, container.clientWidth || 640);
    const height = Math.max(180, container.clientHeight || 420);

    // Fixed slightly top-down PS2 bar perspective — table stays stationary while drinks swap on the right side
    const camera = new THREE.PerspectiveCamera(25.5, width / height, 0.1, 88);
    const fixedCamX = 0.04;
    const fixedCamY = 1.38;
    const fixedCamZ = 4.66;
    const fixedLookX = 0.04;
    const fixedLookY = 0.02;
    const fixedLookZ = 0.68;
    camera.position.set(fixedCamX, fixedCamY, fixedCamZ);
    camera.lookAt(fixedLookX, fixedLookY, fixedLookZ);

    const renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setPixelRatio(1);
    renderer.setSize(width, height);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.imageRendering = 'pixelated';

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // PS2 640px crisp offscreen RenderTarget -> subtle bloom + 4x4 Bayer dithering
    const ps2ResW = 640;
    const ps2ResH = Math.max(240, Math.min(480, Math.round((ps2ResW * height) / width)));
    const ps2Target = new THREE.WebGLRenderTarget(ps2ResW, ps2ResH, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      format: THREE.RGBAFormat,
    });
    ps2Target.texture.generateMipmaps = false;

    const postScene = new THREE.Scene();
    const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const postMat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: ps2Target.texture },
        uResolution: { value: new THREE.Vector2(ps2ResW, ps2ResH) },
        uTexelSize: { value: new THREE.Vector2(1 / ps2ResW, 1 / ps2ResH) },
        uBloomStrength: { value: 0.13 },
      },
      vertexShader: PS2_POST_VERT,
      fragmentShader: PS2_POST_FRAG,
      depthTest: false,
      depthWrite: false,
    });
    const postQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat);
    postScene.add(postQuad);

    const textures = createPs1TextureSet();
    const gltfLoader = new GLTFLoader();
    const causticTex = bakeGlassCausticTexture();
    const softShadowTex = createSoftShadowTexture();

    const studioEnvMaps: Partial<Record<BeachTimeId, THREE.CanvasTexture>> = {};
    const getStudioEnvMap = (m: BeachTimeId): THREE.CanvasTexture => {
      if (!studioEnvMaps[m]) {
        studioEnvMaps[m] = bakeRetroStudioEnvMap(m);
      }
      return studioEnvMaps[m]!;
    };

    const loadCoveProp = (
      url: string,
      parent: THREE.Object3D,
      position: [number, number, number],
      targetSize: number,
      rotationY = 0
    ): THREE.Group => {
      const anchor = new THREE.Group();
      anchor.position.set(...position);
      anchor.rotation.y = rotationY;
      parent.add(anchor);
      loadedModelRoots.push(anchor);

      gltfLoader.load(
        url,
        ({ scene: model }) => {
          if (disposed) {
            disposeLoadedModel(model);
            return;
          }
          model.updateMatrixWorld(true);
          const bounds = new THREE.Box3().setFromObject(model);
          const size = bounds.getSize(new THREE.Vector3());
          const maxSize = Math.max(size.x, size.y, size.z);
          if (maxSize > 0) model.scale.setScalar(targetSize / maxSize);
          model.updateMatrixWorld(true);
          const fittedBounds = new THREE.Box3().setFromObject(model);
          model.position.x -= (fittedBounds.min.x + fittedBounds.max.x) * 0.5;
          model.position.y -= fittedBounds.min.y;
          model.position.z -= (fittedBounds.min.z + fittedBounds.max.z) * 0.5;

          model.traverse((object) => {
            if (!(object as THREE.Mesh).isMesh) return;
            const mesh = object as THREE.Mesh;
            applyVertexGradient(mesh.geometry, 'y', 0xd6d6d6, 0xfff8e6);
            const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            materials.forEach((material) => {
              const std = material as THREE.MeshStandardMaterial;
              std.vertexColors = true;
              if (typeof std.metalness === 'number') std.metalness = Math.min(std.metalness, 0.15);
              if (typeof std.roughness === 'number') std.roughness = Math.max(std.roughness, 0.55);
              material.needsUpdate = true;
            });
          });
          anchor.add(model);
        },
        undefined,
        () => undefined
      );

      return anchor;
    };

    const tunePs2BakedModel = (model: THREE.Object3D, isBarTable: boolean) => {
      const curEnv = getStudioEnvMap(simRef.current.beachTime);
      model.traverse((object) => {
        if (!(object as THREE.Mesh).isMesh) return;
        const mesh = object as THREE.Mesh;
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        materials.forEach((rawMat) => {
          const mat = rawMat as THREE.MeshStandardMaterial;
          const nameLower = (mat.name || '').toLowerCase();
          const isAmberBottle = nameLower.includes('amberglass');
          const isClearGlass = !isAmberBottle && (nameLower.includes('glass') || mat.transparent);

          if (mat.map) {
            mat.map.colorSpace = THREE.SRGBColorSpace;
            mat.map.anisotropy = 1;
            mat.map.needsUpdate = true;
          }

          mat.flatShading = true;

          if (isClearGlass || isAmberBottle) {
            mat.transparent = true;
            mat.opacity = isAmberBottle ? 0.72 : isBarTable ? 0.4 : 0.36;
            mat.roughness = isAmberBottle ? 0.14 : 0.08;
            mat.metalness = 0.08;
            mat.envMap = curEnv;
            mat.envMapIntensity = isAmberBottle ? 1.2 : 1.45;
            mat.side = THREE.DoubleSide;
            mat.depthWrite = isAmberBottle;
            if (mat.map) {
              mat.emissiveMap = mat.map;
              mat.emissive = new THREE.Color(isAmberBottle ? 0xffe4be : 0xdff7ff);
              mat.emissiveIntensity = isAmberBottle ? 0.22 : 0.14;
            }
            mesh.renderOrder = isAmberBottle ? 3 : 4;
            envAwareGlassMaterials.push(mat);
          } else {
            mat.transparent = false;
            mat.opacity = 1.0;
            mat.roughness = isBarTable ? 0.76 : 0.64;
            mat.metalness = 0.0;
            if (mat.map) {
              mat.emissiveMap = mat.map;
              mat.emissive = new THREE.Color(0xffffff);
              // Showcase neutral baked Cycles GI/AO cleanly without washing out colors
              mat.emissiveIntensity = isBarTable ? 0.42 : 0.38;
            }
          }
          mat.needsUpdate = true;
        });
      });
    };

    // =========================================================================
    // 1. TROPICAL MULTI-BOUNCE LIGHTING RIG
    // =========================================================================
    const hemiLight = new THREE.HemisphereLight(0xe4f7ff, 0x9f6b3d, 1.35);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff5dc, 1.75);
    sunLight.position.set(4.4, 7.8, 4.5);
    scene.add(sunLight);

    const oceanRimLight = new THREE.DirectionalLight(0x7beeff, 0.92);
    oceanRimLight.position.set(-3.4, 3.6, -5.0);
    scene.add(oceanRimLight);

    const barKeyFill = new THREE.PointLight(0xfcfdff, 0.72, 11, 1.2);
    barKeyFill.position.set(-1.15, 1.45, 2.75);
    scene.add(barKeyFill);

    const barRightFill = new THREE.PointLight(0xf8fbff, 0.72, 11, 1.2);
    barRightFill.position.set(1.45, 1.45, 2.75);
    scene.add(barRightFill);

    // Clean front neutral fill aimed at the carved sunflower/vine frieze under the countertop overhang
    const barFriezeFill = new THREE.DirectionalLight(0xfcfdff, 0.95);
    barFriezeFill.position.set(0.0, 0.35, 4.6);
    scene.add(barFriezeFill);

    const leftTorchLight = new THREE.PointLight(0xff9230, 1.0, 12, 1.3);
    leftTorchLight.position.set(-2.95, 1.4, -1.25);
    scene.add(leftTorchLight);

    const rightTorchLight = new THREE.PointLight(0xff9230, 1.0, 12, 1.3);
    rightTorchLight.position.set(2.95, 1.4, -1.25);
    scene.add(rightTorchLight);

    const beachFireLight = new THREE.PointLight(0xff7b32, 0.35, 10, 1.5);
    beachFireLight.position.set(2.85, -1.5, -6.6);
    scene.add(beachFireLight);

    // =========================================================================
    // 2. NEW PS2 CARVED TIKI BAR TABLE + 3 PS2 COCKTAILS ON COUNTERTOP (Y = 0)
    // =========================================================================
    const barStage = new THREE.Group();
    scene.add(barStage);

    const barTableAnchor = new THREE.Group();
    barStage.add(barTableAnchor);
    loadedModelRoots.push(barTableAnchor);

    gltfLoader.load(
      TIKI_BAR_MODEL_URL,
      ({ scene: tableModel }) => {
        if (disposed) {
          disposeLoadedModel(tableModel);
          return;
        }
        tableModel.updateMatrixWorld(true);
        const rawBounds = new THREE.Box3().setFromObject(tableModel);
        const rawSize = rawBounds.getSize(new THREE.Vector3());
        if (rawSize.x > 0) {
          const scale = BAR_TARGET_WIDTH / rawSize.x;
          tableModel.scale.setScalar(scale);
        }
        tableModel.updateMatrixWorld(true);
        const fitted = new THREE.Box3().setFromObject(tableModel);
        const fittedSize = fitted.getSize(new THREE.Vector3());
        const centerX = (fitted.min.x + fitted.max.x) * 0.5;
        const centerZ = (fitted.min.z + fitted.max.z) * 0.5;
        // Align flat mahogany countertop surface precisely to Y = 0.0
        const countertopLocalY = fitted.min.y + fittedSize.y * BAR_COUNTERTOP_HEIGHT_RATIO;
        tableModel.position.set(-centerX, -countertopLocalY, -centerZ);

        tunePs2BakedModel(tableModel, true);
        barTableAnchor.add(tableModel);
      },
      undefined,
      () => undefined
    );

    // Preload all 3 PS2 cocktails; ONLY the active served cocktail is visible on the counter at a time
    const counterGroup = new THREE.Group();
    barStage.add(counterGroup);

    ROYAL_BAR_DRINKS.forEach((drink) => {
      const anchor = new THREE.Group();
      anchor.position.set(drink.counterOffsetX, 0.002, drink.counterOffsetZ);
      anchor.rotation.y = drink.rotationY;
      anchor.visible = drink.id === simRef.current.shownDrinkId;
      counterGroup.add(anchor);
      loadedModelRoots.push(anchor);
      drinkAnchors.set(drink.id, anchor);

      // Subtle grounded contact shadow beneath glass foot (fades softly as glass is lifted/served)
      const shadowMat = new THREE.MeshBasicMaterial({
        map: softShadowTex,
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
      });
      const shadowDisk = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), shadowMat);
      shadowDisk.rotation.x = -Math.PI / 2;
      shadowDisk.position.y = 0.003;
      shadowDisk.renderOrder = 1;
      anchor.add(shadowDisk);
      drinkShadows.set(drink.id, shadowMat);

      // Subtle refracted tropical glass caustic pool beside glass stem
      const causticMat = new THREE.MeshBasicMaterial({
        map: causticTex,
        color: drink.causticHex,
        transparent: true,
        opacity: 0.3,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const causticMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.54), causticMat);
      causticMesh.rotation.x = -Math.PI / 2;
      causticMesh.position.set(-0.11, 0.005, -0.05);
      causticMesh.renderOrder = 2;
      anchor.add(causticMesh);
      drinkCaustics.set(drink.id, causticMesh);

      gltfLoader.load(
        drink.modelUrl,
        ({ scene: drinkModel }) => {
          if (disposed) {
            disposeLoadedModel(drinkModel);
            return;
          }
          drinkModel.updateMatrixWorld(true);
          const bounds = new THREE.Box3().setFromObject(drinkModel);
          const size = bounds.getSize(new THREE.Vector3());
          if (size.y > 0) {
            drinkModel.scale.setScalar(drink.modelHeight / size.y);
          }
          drinkModel.updateMatrixWorld(true);
          const fitted = new THREE.Box3().setFromObject(drinkModel);
          drinkModel.position.x -= (fitted.min.x + fitted.max.x) * 0.5;
          drinkModel.position.y -= fitted.min.y;
          drinkModel.position.z -= (fitted.min.z + fitted.max.z) * 0.5;

          tunePs2BakedModel(drinkModel, false);
          anchor.add(drinkModel);
        },
        undefined,
        () => undefined
      );
    });

    // Flanking standing bamboo tiki torches behind the bar wings
    const fireGlowTexture = createFlameGlowTexture();
    const leftTorch = createRetroTikiTorch(textures, 0.4, fireGlowTexture);
    leftTorch.root.position.set(-2.95, -2.9, -1.55);
    barStage.add(leftTorch.root);

    const rightTorch = createRetroTikiTorch(textures, 3.6, fireGlowTexture);
    rightTorch.root.position.set(2.95, -2.9, -1.55);
    barStage.add(rightTorch.root);

    // =========================================================================
    // 3. TROPICAL HAWAII BEACH VISTA (OCEAN, SAND, PALMS, COVE PROPS)
    // =========================================================================
    const vistaGroup = new THREE.Group();

    const skyCylGeo = new THREE.CylinderGeometry(36, 36, 28, 20, 1, true);
    skyCylGeo.scale(-1, 1, 1);
    const skyCylMat = new THREE.MeshBasicMaterial({
      map: textures.skyNoon,
      fog: false,
    });
    const skyCyl = new THREE.Mesh(skyCylGeo, skyCylMat);
    skyCyl.position.set(0, 5.2, 0);
    skyCyl.rotation.y = Math.PI * 0.5;
    vistaGroup.add(skyCyl);

    const sandGeo = new THREE.PlaneGeometry(38, 9.0, 14, 4);
    sandGeo.rotateX(-Math.PI / 2);
    applyVertexGradient(sandGeo, 'z', 0xc9a882, 0xfff4d6);
    const sandMat = new THREE.MeshPhongMaterial({
      map: textures.sand,
      vertexColors: true,
      color: 0xfff5dc,
      flatShading: true,
      shininess: 10,
    });
    const sandBeach = new THREE.Mesh(sandGeo, sandMat);
    sandBeach.position.set(0, -2.95, -4.4);
    vistaGroup.add(sandBeach);

    const wetSandGeo = new THREE.PlaneGeometry(38, 1.1, 18, 2);
    wetSandGeo.rotateX(-Math.PI / 2);
    const wetSand = new THREE.Mesh(
      wetSandGeo,
      new THREE.MeshPhongMaterial({
        map: textures.wetSand,
        color: 0xdac6a3,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        flatShading: true,
        shininess: 38,
      })
    );
    wetSand.position.set(0, -2.91, -6.4);
    vistaGroup.add(wetSand);

    const oceanGeo = new THREE.PlaneGeometry(60, 44, 34, 24);
    oceanGeo.rotateX(-Math.PI / 2);
    applyVertexGradient(oceanGeo, 'z', 0x90a8b8, 0xdcf4eb);
    const oceanBaseY = new Float32Array(oceanGeo.attributes.position.count);
    const oceanPos = oceanGeo.attributes.position;
    for (let i = 0; i < oceanPos.count; i++) {
      oceanBaseY[i] = oceanPos.getY(i);
    }

    const oceanMat = new THREE.MeshPhongMaterial({
      map: textures.ocean,
      color: 0x3ce4fa,
      specular: 0xe6feff,
      shininess: 78,
      emissive: 0x092c38,
      emissiveIntensity: 0.45,
      vertexColors: true,
      flatShading: true,
    });
    const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
    oceanMesh.position.set(0, -2.96, -22.0);
    vistaGroup.add(oceanMesh);

    const foamGeo = new THREE.PlaneGeometry(36, 0.52, 22, 2);
    foamGeo.rotateX(-Math.PI / 2);
    const foamPos = foamGeo.attributes.position;
    const foamBaseZ = new Float32Array(foamPos.count);
    for (let i = 0; i < foamPos.count; i++) {
      foamBaseZ[i] = foamPos.getZ(i);
    }
    const foamMat = new THREE.MeshBasicMaterial({
      color: 0xeafcff,
      transparent: true,
      opacity: 0.36,
    });
    const foamRibbon = new THREE.Mesh(foamGeo, foamMat);
    foamRibbon.position.set(0, -2.88, -6.6);
    vistaGroup.add(foamRibbon);

    // Animated sun/moon ocean glints
    const glintCount = 48;
    const glintGeometry = new THREE.BufferGeometry();
    const glintPositions = new Float32Array(glintCount * 3);
    const glintColors = new Float32Array(glintCount * 3);
    const glintSeeds = new Float32Array(glintCount);
    const glintBaseX = new Float32Array(glintCount);
    const glintBaseZ = new Float32Array(glintCount);
    for (let i = 0; i < glintCount; i++) {
      const depth = i / (glintCount - 1);
      glintBaseX[i] = Math.sin(i * 12.9898) * (0.2 + depth * 1.3);
      glintBaseZ[i] = -7.6 - depth * 25;
      glintSeeds[i] = i * 2.39996;
      glintPositions[i * 3] = glintBaseX[i];
      glintPositions[i * 3 + 1] = -2.92;
      glintPositions[i * 3 + 2] = glintBaseZ[i];
    }
    glintGeometry.setAttribute('position', new THREE.BufferAttribute(glintPositions, 3));
    glintGeometry.setAttribute('color', new THREE.BufferAttribute(glintColors, 3));
    const glintPositionAttr = glintGeometry.attributes.position as THREE.BufferAttribute;
    const glintColorAttr = glintGeometry.attributes.color as THREE.BufferAttribute;
    const glintTint = new THREE.Color();
    glintGeometry.computeBoundingSphere();
    const sunGlints = new THREE.Points(
      glintGeometry,
      new THREE.PointsMaterial({
        color: 0xffffff,
        size: 0.16,
        sizeAttenuation: true,
        vertexColors: true,
        transparent: true,
        opacity: 0.94,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    sunGlints.frustumCulled = false;
    vistaGroup.add(sunGlints);

    // Swaying coastal palms + distant island cove props
    const palmLeft = createPs1PalmTree(textures, 1.24, 0.3);
    palmLeft.position.set(-4.1, -2.9, -7.8);
    palmLeft.rotation.y = 0.45;
    vistaGroup.add(palmLeft);

    const palmRight = createPs1PalmTree(textures, 1.26, -0.28);
    palmRight.position.set(4.2, -2.9, -8.0);
    palmRight.rotation.y = -0.35;
    vistaGroup.add(palmRight);

    const leftCovePalm = loadCoveProp(
      '/models/pirate/palm-bend.glb',
      vistaGroup,
      [-4.9, -2.92, -9.6],
      4.2,
      0.25
    );
    const rightCovePalm = loadCoveProp(
      '/models/pirate/palm-straight.glb',
      vistaGroup,
      [5.0, -2.92, -9.8],
      4.1,
      -0.25
    );
    animatedModelPalms.push(leftCovePalm, rightCovePalm);
    loadCoveProp('/models/pirate/rocks-sand-a.glb', vistaGroup, [-4.8, -2.94, -7.8], 1.75, 0.2);
    loadCoveProp('/models/pirate/rocks-sand-b.glb', vistaGroup, [4.9, -2.94, -8.0], 1.65, -0.3);
    loadCoveProp('/models/watercraft/boat-sail.glb', vistaGroup, [1.85, -2.62, -17.2], 2.2, 0.55);
    loadCoveProp('/models/graveyard/fire-basket.glb', vistaGroup, [2.85, -2.92, -6.6], 1.15, 0.2);

    const beachFireGlowMat = new THREE.SpriteMaterial({
      map: fireGlowTexture,
      color: 0xff8c30,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const beachFireGlow = new THREE.Sprite(beachFireGlowMat);
    beachFireGlow.position.set(2.85, -2.02, -6.6);
    beachFireGlow.scale.set(0.88, 1.08, 1);
    vistaGroup.add(beachFireGlow);

    scene.add(vistaGroup);

    const serveDrink = (drinkId: RoyalBarDrinkId) => {
      const sim = simRef.current;
      if (drinkId === sim.shownDrinkId && sim.swapPhase === 'idle') return;
      sim.nextDrinkId = drinkId;
      if (sim.swapPhase === 'idle') {
        sim.swapPhase = 'exit';
        sim.swapStartMs = performance.now();
        sim.clinkPlayed = false;
      } else if (sim.swapPhase === 'enter' && drinkId !== sim.shownDrinkId) {
        sim.swapPhase = 'exit';
        sim.swapStartMs = performance.now();
        sim.clinkPlayed = false;
      }
    };

    const updateBeachLighting = (mood: BeachTimeId) => {
      const env = getStudioEnvMap(mood);
      envAwareGlassMaterials.forEach((mat) => {
        mat.envMap = env;
        mat.needsUpdate = true;
      });

      if (mood === 'noon') {
        skyCylMat.map = textures.skyNoon;
        skyCylMat.color.setHex(0xffffff);
        scene.background = new THREE.Color(0x52bcf0);
        scene.fog = new THREE.Fog(0x9be2fa, 18, 46);
        hemiLight.color.setHex(0xf2faff);
        hemiLight.groundColor.setHex(0x99958d);
        hemiLight.intensity = 1.35;
        sunLight.color.setHex(0xffffff);
        sunLight.intensity = 1.48;
        sunLight.position.set(2.4, 6.8, 5.4);
        oceanRimLight.color.setHex(0xa8f2ff);
        oceanRimLight.intensity = 0.72;
        barKeyFill.color.setHex(0xfcfdff);
        barKeyFill.intensity = 0.72;
        barRightFill.color.setHex(0xf8fbff);
        barRightFill.intensity = 0.72;
        oceanMat.color.setHex(0x3ce4fa);
        oceanMat.specular.setHex(0xe6feff);
        oceanMat.emissive.setHex(0x092c38);
        oceanMat.emissiveIntensity = 0.45;
        sandMat.color.setHex(0xfff5dc);
        foamMat.color.setHex(0xf4feff);
      } else if (mood === 'sunset') {
        skyCylMat.map = textures.skySunset;
        skyCylMat.color.setHex(0xffe6d8);
        scene.background = new THREE.Color(0xcc6b52);
        scene.fog = new THREE.Fog(0xd88c72, 18, 46);
        hemiLight.color.setHex(0xffc9a6);
        hemiLight.groundColor.setHex(0x80543a);
        hemiLight.intensity = 1.22;
        sunLight.color.setHex(0xffb878);
        sunLight.intensity = 1.52;
        sunLight.position.set(-4.8, 3.8, 3.8);
        oceanRimLight.color.setHex(0xffa682);
        oceanRimLight.intensity = 0.8;
        barKeyFill.color.setHex(0xffc48e);
        barKeyFill.intensity = 0.92;
        barRightFill.color.setHex(0xffcc9a);
        barRightFill.intensity = 0.85;
        oceanMat.color.setHex(0x6eb8cc);
        oceanMat.specular.setHex(0xffcf87);
        oceanMat.emissive.setHex(0x3c798c);
        oceanMat.emissiveIntensity = 0.95;
        sandMat.color.setHex(0xffd4a8);
        foamMat.color.setHex(0xffe9d4);
      } else {
        skyCylMat.map = textures.skySunset;
        skyCylMat.color.setHex(0x5a7bc2);
        scene.background = new THREE.Color(0x1e305a);
        scene.fog = new THREE.Fog(0x364f78, 15, 44);
        hemiLight.color.setHex(0x98b8f2);
        hemiLight.groundColor.setHex(0x5e4a3b);
        hemiLight.intensity = 1.05;
        sunLight.color.setHex(0xc4dcff);
        sunLight.intensity = 1.02;
        sunLight.position.set(2.8, 5.4, 3.2);
        oceanRimLight.color.setHex(0x66b0f0);
        oceanRimLight.intensity = 0.82;
        barKeyFill.color.setHex(0xffbe78);
        barKeyFill.intensity = 1.25;
        barRightFill.color.setHex(0xffc88a);
        barRightFill.intensity = 1.15;
        oceanMat.color.setHex(0x5c9dc2);
        oceanMat.specular.setHex(0xffc782);
        oceanMat.emissive.setHex(0x285678);
        oceanMat.emissiveIntensity = 1.05;
        sandMat.color.setHex(0xb29a8c);
        foamMat.color.setHex(0xc4e6ff);
      }

      sandMat.map = mood === 'noon' ? textures.sand : textures.wetSand;
      sandMat.needsUpdate = true;
      beachFireLight.intensity = mood === 'torch' ? 1.85 : mood === 'sunset' ? 0.85 : 0.08;
      postMat.uniforms.uBloomStrength.value =
        mood === 'torch' ? 0.22 : mood === 'sunset' ? 0.16 : 0.08;
      skyCylMat.needsUpdate = true;
    };

    sceneHandlesRef.current = {
      updateBeachLighting,
      serveDrink,
    };

    updateBeachLighting(simRef.current.beachTime);

    const renderPs2Pass = () => {
      renderer.setRenderTarget(ps2Target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(postScene, postCam);
    };

    let lastW = width;
    let lastH = height;
    const resizeObs = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(200, Math.floor(entry.contentRect.width));
      const h = Math.max(150, Math.floor(entry.contentRect.height));
      if (w === lastW && h === lastH) return;
      lastW = w;
      lastH = h;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      const nextH = Math.max(240, Math.min(480, Math.round((ps2ResW * h) / w)));
      ps2Target.setSize(ps2ResW, nextH);
      postMat.uniforms.uResolution.value.set(ps2ResW, nextH);
      postMat.uniforms.uTexelSize.value.set(1 / ps2ResW, 1 / nextH);
      renderPs2Pass();
    });
    resizeObs.observe(container);

    const startMs = performance.now();
    let prevMs = startMs;
    let frameId = 0;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 85);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 85);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const nowMs = performance.now();
      const rawDt = Math.max(0.001, (nowMs - prevMs) / 1000);
      const dt = Math.min(0.08, rawDt);
      const elapsed = (nowMs - startMs) / 1000;
      prevMs = nowMs;

      const sim = simRef.current;

      // Stationary slightly top-down camera — bar counter remains completely still!
      camera.position.set(fixedCamX, fixedCamY, fixedCamZ);
      camera.lookAt(fixedLookX, fixedLookY, fixedLookZ);

      // Single-cocktail bartender clear-and-serve swap animation (continuous wall-clock timeline)
      const EXIT_MS = 260;
      const ENTER_MS = 340;
      if (sim.swapPhase !== 'idle') {
        const elapsedSwap = Math.max(0, nowMs - sim.swapStartMs);
        if (elapsedSwap < EXIT_MS) {
          const t = elapsedSwap / EXIT_MS;
          const easeIn = t * t * (2.2 - 1.2 * t);
          const curSpec = getRoyalBarDrink(sim.shownDrinkId);
          const curAnchor = drinkAnchors.get(sim.shownDrinkId);
          drinkAnchors.forEach((anchor, id) => {
            anchor.visible = id === sim.shownDrinkId;
          });
          if (curAnchor) {
            curAnchor.position.set(
              curSpec.counterOffsetX + easeIn * 1.85,
              0.002 + easeIn * 0.16,
              curSpec.counterOffsetZ + easeIn * 0.14
            );
            curAnchor.rotation.set(0, curSpec.rotationY - easeIn * 0.14, -easeIn * 0.06);
          }
          const sh = drinkShadows.get(sim.shownDrinkId);
          if (sh) sh.opacity = 0.58 * (1 - easeIn);
          const ca = drinkCaustics.get(sim.shownDrinkId);
          if (ca) (ca.material as THREE.MeshBasicMaterial).opacity = 0.3 * (1 - easeIn);
        } else if (elapsedSwap < EXIT_MS + ENTER_MS) {
          sim.shownDrinkId = sim.nextDrinkId;
          const t = (elapsedSwap - EXIT_MS) / ENTER_MS;
          const easeOut = 1 - Math.pow(1 - t, 3);
          const inv = 1 - easeOut;
          const nextSpec = getRoyalBarDrink(sim.shownDrinkId);
          const nextAnchor = drinkAnchors.get(sim.shownDrinkId);
          drinkAnchors.forEach((anchor, id) => {
            anchor.visible = id === sim.shownDrinkId;
          });
          if (nextAnchor) {
            nextAnchor.position.set(
              nextSpec.counterOffsetX + inv * 1.75,
              0.002 + inv * 0.16,
              nextSpec.counterOffsetZ + inv * 0.12
            );
            nextAnchor.rotation.set(0, nextSpec.rotationY + inv * 0.12, inv * 0.05);
          }
          const sh = drinkShadows.get(sim.shownDrinkId);
          if (sh) sh.opacity = 0.58 * easeOut;
          const ca = drinkCaustics.get(sim.shownDrinkId);
          if (ca) (ca.material as THREE.MeshBasicMaterial).opacity = 0.3 * easeOut;
          if (!sim.clinkPlayed && t >= 0.84) {
            sim.clinkPlayed = true;
            audioRef.current?.playIceClink(1);
          }
        } else {
          sim.shownDrinkId = sim.nextDrinkId;
          sim.swapPhase = 'idle';
          if (!sim.clinkPlayed) {
            sim.clinkPlayed = true;
            audioRef.current?.playIceClink(1);
          }
          drinkAnchors.forEach((anchor, id) => {
            const active = id === sim.shownDrinkId;
            anchor.visible = active;
            if (active) {
              const spec = getRoyalBarDrink(id);
              anchor.position.set(spec.counterOffsetX, 0.002, spec.counterOffsetZ);
              anchor.rotation.set(0, spec.rotationY, 0);
            }
          });
          const sh = drinkShadows.get(sim.shownDrinkId);
          if (sh) sh.opacity = 0.58;
          const ca = drinkCaustics.get(sim.shownDrinkId);
          if (ca) (ca.material as THREE.MeshBasicMaterial).opacity = 0.3;
        }
      } else {
        // Ensure strictly one cocktail rests cleanly at the serving spot
        drinkAnchors.forEach((anchor, id) => {
          const active = id === sim.shownDrinkId;
          anchor.visible = active;
          if (active) {
            const spec = getRoyalBarDrink(id);
            anchor.position.set(spec.counterOffsetX, 0.002, spec.counterOffsetZ);
            anchor.rotation.set(0, spec.rotationY, 0);
          }
        });
      }

      // Gentle caustic shimmer under the active served cocktail glass
      const activeCaustic = drinkCaustics.get(sim.shownDrinkId);
      if (activeCaustic) {
        const pulse = 0.94 + Math.sin(elapsed * 2.2) * 0.06;
        activeCaustic.scale.set(pulse, pulse, 1);
      }

      // Dynamic angular faceted PS2 ocean waves
      for (let i = 0; i < oceanPos.count; i++) {
        const vx = oceanPos.getX(i);
        const vz = oceanPos.getZ(i);
        const waveA = Math.sin(vx * 0.38 + vz * 0.46 + elapsed * 2.0) * 0.34;
        const waveB = Math.cos(vx * 0.62 - vz * 0.36 - elapsed * 1.5) * 0.22;
        const ridge = (1.0 - Math.abs(Math.sin(vz * 0.56 + elapsed * 1.4 + vx * 0.16))) * 0.28;
        oceanPos.setY(i, oceanBaseY[i] + waveA + waveB + ridge);
      }
      oceanPos.needsUpdate = true;
      oceanGeo.computeVertexNormals();
      textures.ocean.offset.x = (elapsed * 0.038) % 1;
      textures.ocean.offset.y = (elapsed * 0.062) % 1;

      const glintStrength =
        sim.beachTime === 'noon' ? 0.92 : sim.beachTime === 'sunset' ? 1.8 : 1.5;
      for (let i = 0; i < glintCount; i++) {
        glintTint.setHex(
          sim.beachTime === 'sunset'
            ? 0xffc57e
            : sim.beachTime === 'torch'
              ? i % 4 === 0
                ? 0xffac55
                : 0x8bc9eb
              : 0xfff4c6
        );
        const x = glintBaseX[i] + Math.sin(elapsed * 0.42 + glintSeeds[i]) * 0.12;
        const localZ = glintBaseZ[i] - oceanMesh.position.z;
        const waveA = Math.sin(x * 0.38 + localZ * 0.46 + elapsed * 2.0) * 0.34;
        const waveB = Math.cos(x * 0.62 - localZ * 0.36 - elapsed * 1.5) * 0.22;
        const ridge = (1.0 - Math.abs(Math.sin(localZ * 0.56 + elapsed * 1.4 + x * 0.16))) * 0.28;
        const twinkle = Math.max(0, Math.sin(elapsed * 3.2 + glintSeeds[i])) ** 7;
        const brightness = glintStrength * (0.48 + twinkle * 0.52);
        glintPositionAttr.setXYZ(
          i,
          x,
          oceanMesh.position.y + waveA + waveB + ridge + 0.045,
          glintBaseZ[i]
        );
        glintColorAttr.setXYZ(
          i,
          glintTint.r * brightness,
          glintTint.g * brightness,
          glintTint.b * brightness
        );
      }
      glintPositionAttr.needsUpdate = true;
      glintColorAttr.needsUpdate = true;

      for (let i = 0; i < foamPos.count; i++) {
        const fx = foamPos.getX(i);
        const wash = Math.sin(elapsed * 1.55 + fx * 0.32) * 0.42;
        foamPos.setZ(i, foamBaseZ[i] + wash);
      }
      foamPos.needsUpdate = true;

      const pLeftCrown = palmLeft.userData.crown as THREE.Group | undefined;
      const pRightCrown = palmRight.userData.crown as THREE.Group | undefined;
      if (pLeftCrown) pLeftCrown.rotation.z = Math.sin(elapsed * 1.2) * 0.06;
      if (pRightCrown) pRightCrown.rotation.z = Math.cos(elapsed * 1.15) * 0.06;
      animatedModelPalms.forEach((palm, index) => {
        palm.rotation.z = Math.sin(elapsed * 0.85 + index * 1.7) * 0.025;
      });

      const torchScale = sim.beachTime === 'torch' ? 0.94 : sim.beachTime === 'sunset' ? 0.86 : 0.72;
      leftTorch.update(elapsed, torchScale);
      rightTorch.update(elapsed, torchScale);

      const flickA = Math.sin(elapsed * 11) * 0.16 + Math.cos(elapsed * 17) * 0.08;
      const flickB = Math.cos(elapsed * 10) * 0.16 + Math.sin(elapsed * 18) * 0.08;
      const baseTorchI = sim.beachTime === 'torch' ? 3.0 : sim.beachTime === 'sunset' ? 1.25 : 0.04;
      leftTorchLight.intensity = baseTorchI + flickA * baseTorchI * 0.35;
      rightTorchLight.intensity = baseTorchI + flickB * baseTorchI * 0.35;
      const beachFireBase = sim.beachTime === 'torch' ? 2.15 : sim.beachTime === 'sunset' ? 0.95 : 0.28;
      beachFireLight.intensity = beachFireBase * (0.92 + flickA * 0.18);
      const fireGlowBaseOpacity =
        sim.beachTime === 'torch' ? 0.82 : sim.beachTime === 'sunset' ? 0.58 : 0.24;
      beachFireGlowMat.opacity = fireGlowBaseOpacity + Math.max(0, flickA) * 0.14;
      beachFireGlow.scale.set(0.82 + flickB * 0.12, 1.02 + flickA * 0.18, 1);

      renderPs2Pass();

      if (IS_SOFTWARE_GL) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    renderPs2Pass();
    if (IS_SOFTWARE_GL) {
      afterDraw(tick);
    } else {
      frameId = window.requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      if (IS_SOFTWARE_GL) {
        window.clearTimeout(frameId);
      } else {
        window.cancelAnimationFrame(frameId);
      }
      resizeObs.disconnect();
      loadedModelRoots.forEach(disposeLoadedModel);
      [leftTorch.root, rightTorch.root].forEach((torchRoot) =>
        torchRoot.traverse((object) => {
          if (object instanceof THREE.Mesh) {
            object.geometry.dispose();
            const materials = Array.isArray(object.material) ? object.material : [object.material];
            materials.forEach((material) => material.dispose());
          } else if (object instanceof THREE.Sprite) {
            object.material.dispose();
          }
        })
      );
      fireGlowTexture.dispose();
      beachFireGlowMat.dispose();
      Object.values(studioEnvMaps).forEach((t) => t?.dispose());
      causticTex.dispose();
      softShadowTex.dispose();
      sceneHandlesRef.current = null;
      ps2Target.dispose();
      postMat.dispose();
      postQuad.geometry.dispose();
      glintGeometry.dispose();
      (sunGlints.material as THREE.Material).dispose();
      textures.dispose();
      renderer.dispose();
    };
  }, []);

  const moodLabel = beachTime === 'noon' ? '正午' : beachTime === 'sunset' ? '落日' : '夜火把';

  return (
    <div
      className="flex flex-col w-full h-full bg-[#D4D0C8] select-none relative text-[11px]"
      onClick={() => openMenu && setOpenMenu(null)}
    >
      {/* Classic Win2K Menu Bar (no drink-switching or sip controls inside main window) */}
      <div className="h-[20px] flex items-center px-1 border-b border-[#808080] bg-[#D4D0C8] gap-0.5 shrink-0 z-20">
        <div className="relative">
          <button
            type="button"
            className={`px-2 py-0.5 ${
              openMenu === 'menu' ? 'bg-[#0A246A] text-white' : 'hover:bg-[#0A246A] hover:text-white'
            }`}
            onClick={(e) => {
              e.stopPropagation();
              setOpenMenu(openMenu === 'menu' ? null : 'menu');
            }}
          >
            酒单(<u>M</u>)
          </button>
          {openMenu === 'menu' && (
            <div className="absolute left-0 top-full w-[188px] win2k-raised bg-[#D4D0C8] py-0.5 z-50">
              <button
                type="button"
                className="w-full text-left px-3 py-1 hover:bg-[#0A246A] hover:text-white"
                onClick={() => {
                  onOpenMenu?.();
                  setOpenMenu(null);
                }}
              >
                打开 Exotic Drinks 酒单(O)
              </button>
              <div className="my-0.5 border-t border-[#808080] border-b border-white" />
              <button
                type="button"
                className="w-full text-left px-3 py-1 hover:bg-[#0A246A] hover:text-white"
                onClick={onClose}
              >
                退出(X)
              </button>
            </div>
          )}
        </div>

        <div className="relative">
          <button
            type="button"
            className={`px-2 py-0.5 ${
              openMenu === 'scene'
                ? 'bg-[#0A246A] text-white'
                : 'hover:bg-[#0A246A] hover:text-white'
            }`}
            onClick={(e) => {
              e.stopPropagation();
              setOpenMenu(openMenu === 'scene' ? null : 'scene');
            }}
          >
            场景(<u>V</u>)
          </button>
          {openMenu === 'scene' && (
            <div className="absolute left-0 top-full w-[172px] win2k-raised bg-[#D4D0C8] py-0.5 z-50">
              {(['noon', 'sunset', 'torch'] as BeachTimeId[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  className="w-full text-left px-2 py-1 hover:bg-[#0A246A] hover:text-white flex items-center gap-1.5"
                  onClick={() => {
                    setBeachTime(m);
                    setOpenMenu(null);
                  }}
                >
                  <span className="w-3 inline-flex items-center justify-center">
                    {beachTime === m && <PixelRadioDot />}
                  </span>
                  <span>{m === 'noon' ? '正午' : m === 'sunset' ? '落日' : '夜火把'}</span>
                </button>
              ))}
              <div className="my-0.5 border-t border-[#808080] border-b border-white" />
              <button
                type="button"
                className="w-full text-left px-2 py-1 hover:bg-[#0A246A] hover:text-white flex items-center gap-1.5"
                onClick={() => {
                  setSoundEnabled((v) => !v);
                  setOpenMenu(null);
                }}
              >
                <span className="w-3 inline-flex items-center justify-center">
                  {soundEnabled && <PixelCheckmark />}
                </span>
                <span>音效</span>
              </button>
            </div>
          )}
        </div>

        <div className="relative">
          <button
            type="button"
            className={`px-2 py-0.5 ${
              openMenu === 'help'
                ? 'bg-[#0A246A] text-white'
                : 'hover:bg-[#0A246A] hover:text-white'
            }`}
            onClick={(e) => {
              e.stopPropagation();
              setOpenMenu(openMenu === 'help' ? null : 'help');
            }}
          >
            帮助(<u>H</u>)
          </button>
          {openMenu === 'help' && (
            <div className="absolute left-0 top-full w-[164px] win2k-raised bg-[#D4D0C8] py-0.5 z-50">
              <button
                type="button"
                className="w-full text-left px-3 py-1 hover:bg-[#0A246A] hover:text-white"
                onClick={() => {
                  setShowAbout(true);
                  setOpenMenu(null);
                }}
              >
                关于 Royal Hawaii...
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Main PS2 3D Bar Counter Viewport */}
      <div className="flex-1 min-h-0 p-1 flex flex-col">
        <div
          ref={canvasMountRef}
          data-testid="royal-hawaii-canvas"
          className="flex-1 min-h-[220px] win2k-sunken bg-[#10263A] relative overflow-hidden"
        />
      </div>

      {/* Minimal Classic Win2K Sunken Status Bar */}
      <div className="h-[20px] flex items-center gap-1 px-1 pb-0.5 bg-[#D4D0C8] shrink-0">
        <div className="win2k-sunken px-1.5 h-[17px] flex items-center flex-1 truncate">
          {activeDrink.menuTitle} · {activeDrink.nameZh}
        </div>
        <div className="win2k-sunken px-1.5 h-[17px] flex items-center w-[56px] shrink-0 justify-center">
          ${activeDrink.price}
        </div>
        <div className="win2k-sunken px-1.5 h-[17px] flex items-center w-[68px] shrink-0 truncate">
          {moodLabel}
        </div>
      </div>

      {showAbout && (
        <div
          className="absolute inset-0 z-50 flex items-center justify-center bg-black/25"
          onClick={() => setShowAbout(false)}
        >
          <div
            className="win2k-window bg-[#D4D0C8] w-[268px] p-1"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="win2k-titlebar-active h-[20px] px-1.5 flex items-center justify-between text-white font-bold">
              <span>关于 Royal Hawaii</span>
              <button
                type="button"
                className="win2k-raised bg-[#D4D0C8] text-black w-[15px] h-[14px] flex items-center justify-center text-[10px]"
                onClick={() => setShowAbout(false)}
              >
                ×
              </button>
            </div>
            <div className="p-3 flex gap-3 items-center">
              <Win2kIcon kind="royal-hawaii" size={32} />
              <div className="space-y-1">
                <div className="font-bold">Royal Hawaii Bar</div>
                <div className="text-[#404040]">PS2 Edition · 版本 2.0</div>
              </div>
            </div>
            <div className="px-3 pb-2.5 flex justify-end">
              <button
                type="button"
                className="win2k-raised bg-[#D4D0C8] px-5 py-1"
                onClick={() => setShowAbout(false)}
              >
                确定
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
