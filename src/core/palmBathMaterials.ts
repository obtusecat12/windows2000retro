import * as THREE from 'three';
import type { PalmBathTextureSet } from './palmBathTextures';
import type { PalmBathBakedMaps } from './palmBathRadiosityBaker';

/**
 * Palm Bath calibrated PBR material library.
 *
 * Every hero surface is a `MeshPhysicalMaterial` driven by three maps generated offline by
 * `scripts/generate_palm_bath_pbr.py`:
 *   - albedo (sRGB)
 *   - OpenGL tangent-space normal (linear)
 *   - packed ORM (linear): R = ambient occlusion, G = roughness, B = metalness
 *
 * Because the ORM green/blue channels already carry physical roughness/metalness, the scalar
 * `roughness` / `metalness` uniforms act purely as multipliers (1.0 = trust the texture).
 */

type TexKey = keyof PalmBathTextureSet;

export type PalmBathPbrFamily =
  | 'wallTile'
  | 'wainscot'
  | 'floorSlate'
  | 'ceiling'
  | 'porcelain'
  | 'shellSink'
  | 'brass'
  | 'brushedBrass'
  | 'pewter'
  | 'marble'
  | 'louver'
  | 'caddy'
  | 'planter'
  | 'monstera'
  | 'monsteraAlt'
  | 'foliage'
  | 'foliageAlt'
  | 'ducky'
  | 'towel'
  | 'sponge'
  | 'oliveSoap'
  | 'candleStoneware'
  | 'soapDish'
  | 'handwashLabel'
  | 'bathoilLabel'
  | 'rug'
  | 'soil';

const FAMILY_MAPS: Record<PalmBathPbrFamily, { map: TexKey; normal?: TexKey; orm?: TexKey }> = {
  wallTile: { map: 'wallTileAlbedo', normal: 'wallTileNormal', orm: 'wallTileOrm' },
  wainscot: { map: 'wallWainscotTeak', normal: 'wallWainscotNormal', orm: 'wallWainscotOrm' },
  floorSlate: { map: 'floorSlateAlbedo', normal: 'floorSlateNormal', orm: 'floorSlateOrm' },
  ceiling: { map: 'ceilingPlaster', normal: 'ceilingPlasterNormal', orm: 'ceilingPlasterOrm' },
  porcelain: { map: 'porcelainGlaze', normal: 'porcelainNormal', orm: 'porcelainOrm' },
  shellSink: { map: 'shellSinkAlbedo', normal: 'shellSinkNormal', orm: 'shellSinkOrm' },
  brass: { map: 'brassCarvedAlbedo', normal: 'brassCarvedNormal', orm: 'brassCarvedOrm' },
  brushedBrass: { map: 'brushedBrassAlbedo', normal: 'brushedBrassNormal', orm: 'brushedBrassOrm' },
  pewter: { map: 'pewterChrome', normal: 'pewterChromeNormal', orm: 'pewterChromeOrm' },
  marble: { map: 'marbleVanity', normal: 'marbleVanityNormal', orm: 'marbleVanityOrm' },
  louver: { map: 'louverWood', normal: 'louverWoodNormal', orm: 'louverWoodOrm' },
  caddy: { map: 'caddyWood', normal: 'caddyWoodNormal', orm: 'caddyWoodOrm' },
  planter: { map: 'ceramicPlanter', normal: 'ceramicPlanterNormal', orm: 'ceramicPlanterOrm' },
  monstera: { map: 'monsteraLeaf', normal: 'monsteraLeafNormal', orm: 'monsteraLeafOrm' },
  monsteraAlt: { map: 'monsteraLeafAlt', normal: 'monsteraLeafNormal', orm: 'monsteraLeafOrm' },
  foliage: { map: 'foliageBranch', normal: 'foliageBranchNormal', orm: 'foliageBranchOrm' },
  foliageAlt: { map: 'foliageBranchAlt', normal: 'foliageBranchNormal', orm: 'foliageBranchOrm' },
  ducky: { map: 'duckyAlbedo', normal: 'duckyNormal', orm: 'duckyOrm' },
  towel: { map: 'linenTowelAlbedo', normal: 'linenTowelNormal', orm: 'linenTowelOrm' },
  sponge: { map: 'seaSpongeAlbedo', normal: 'seaSpongeNormal', orm: 'seaSpongeOrm' },
  oliveSoap: { map: 'oliveSoapAlbedo', normal: 'oliveSoapNormal', orm: 'oliveSoapOrm' },
  candleStoneware: { map: 'candleStonewareAlbedo', normal: 'candleStonewareNormal', orm: 'candleStonewareOrm' },
  soapDish: { map: 'soapDishAlbedo', normal: 'soapDishNormal', orm: 'soapDishOrm' },
  handwashLabel: { map: 'handwashLabelAlbedo', normal: 'handwashLabelNormal', orm: 'handwashLabelOrm' },
  bathoilLabel: { map: 'bathoilLabelAlbedo', normal: 'bathoilLabelNormal', orm: 'bathoilLabelOrm' },
  rug: { map: 'rugAlbedo', normal: 'rugNormal', orm: 'rugOrm' },
  soil: { map: 'pottingSoilAlbedo', normal: 'pottingSoilNormal' },
};

export interface PalmBathPbrOptions extends THREE.MeshPhysicalMaterialParameters {
  /** Optional UV repeat. When set, the maps are cloned (GPU source is shared) so tiling stays per-material. */
  repeat?: [number, number];
  /** Tangent normal intensity (default 1). */
  normalStrength?: number;
  /** Receive the world-space 12-bounce irradiance volume (3D props). Default true. */
  volumeGi?: boolean;
  /** Irradiance volume multiplier. */
  giStrength?: number;
  /** Botanical back-lit translucency (leaves). */
  translucency?: number;
}

/** Shared uniforms so a single `applyBakedMaps` call re-points every material at the new 12-bounce volume. */
export interface PalmBathGiUniforms {
  uGiVolume: { value: THREE.Data3DTexture | null };
  uGiMin: { value: THREE.Vector3 };
  uGiMax: { value: THREE.Vector3 };
  uGiScale: { value: number };
}

export function createGiUniforms(maps: PalmBathBakedMaps): PalmBathGiUniforms {
  return {
    uGiVolume: { value: maps.irradianceVolume },
    uGiMin: { value: new THREE.Vector3(...maps.irradianceBoundsMin) },
    uGiMax: { value: new THREE.Vector3(...maps.irradianceBoundsMax) },
    uGiScale: { value: 1.0 },
  };
}

export function updateGiUniforms(gi: PalmBathGiUniforms, maps: PalmBathBakedMaps): void {
  gi.uGiVolume.value = maps.irradianceVolume;
  gi.uGiMin.value.set(...maps.irradianceBoundsMin);
  gi.uGiMax.value.set(...maps.irradianceBoundsMax);
}

function prepTex(tex: THREE.Texture, repeat?: [number, number]): THREE.Texture {
  if (!repeat) return tex;
  const c = tex.clone();
  c.wrapS = THREE.RepeatWrapping;
  c.wrapT = THREE.RepeatWrapping;
  c.repeat.set(repeat[0], repeat[1]);
  c.needsUpdate = true;
  return c;
}

/**
 * Injects (a) world-space irradiance volume sampling and (b) optional thin-leaf translucency into a
 * physical material. Uses shared uniform objects so baked map swaps never require recompiling.
 */
export function injectVolumeGi(
  mat: THREE.MeshPhysicalMaterial,
  gi: PalmBathGiUniforms,
  strength: number,
  translucency = 0,
): void {
  const uStrength = { value: strength };
  const uTrans = { value: translucency };
  mat.userData.giStrength = uStrength;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGiVolume = gi.uGiVolume;
    shader.uniforms.uGiMin = gi.uGiMin;
    shader.uniforms.uGiMax = gi.uGiMax;
    shader.uniforms.uGiScale = gi.uGiScale;
    shader.uniforms.uGiStrength = uStrength;
    shader.uniforms.uLeafTrans = uTrans;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGiWorld;')
      .replace(
        '#include <worldpos_vertex>',
        '#include <worldpos_vertex>\n  vGiWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        [
          '#include <common>',
          'precision highp sampler3D;',
          'uniform sampler3D uGiVolume;',
          'uniform vec3 uGiMin;',
          'uniform vec3 uGiMax;',
          'uniform float uGiScale;',
          'uniform float uGiStrength;',
          'uniform float uLeafTrans;',
          'varying vec3 vGiWorld;',
        ].join('\n'),
      )
      .replace(
        '#include <lights_fragment_maps>',
        [
          '#include <lights_fragment_maps>',
          '{',
          '  vec3 giUvw = clamp((vGiWorld - uGiMin) / max(uGiMax - uGiMin, vec3(1e-3)), 0.0, 1.0);',
          '  vec3 giIrr = texture(uGiVolume, giUvw).rgb * uGiScale;',
          '  irradiance += giIrr * uGiStrength;',
          '  // Thin botanical translucency: light passing through leaf blades from the window side',
          '  if (uLeafTrans > 0.0) {',
          '    vec3 giBack = texture(uGiVolume, clamp(giUvw + vec3(0.0, 0.02, -0.08), 0.0, 1.0)).rgb;',
          '    irradiance += giBack * uLeafTrans * vec3(0.78, 1.0, 0.52);',
          '  }',
          '}',
        ].join('\n'),
      );
  };
  mat.customProgramCacheKey = () => `palmbath-gi-${translucency > 0 ? 't' : 'o'}`;
}

/** Library of all calibrated physical materials created for the Palm Bath scene. */
export class PalmBathMaterialLibrary {
  readonly gi: PalmBathGiUniforms;
  readonly all: THREE.MeshPhysicalMaterial[] = [];
  private readonly textures: PalmBathTextureSet;

  constructor(textures: PalmBathTextureSet, maps: PalmBathBakedMaps) {
    this.textures = textures;
    this.gi = createGiUniforms(maps);
  }

  pbr(family: PalmBathPbrFamily, opts: PalmBathPbrOptions = {}): THREE.MeshPhysicalMaterial {
    const { repeat, normalStrength = 1, volumeGi = true, giStrength = 0.55, translucency = 0, ...params } = opts;
    const fm = FAMILY_MAPS[family];
    const t = this.textures;
    const mat = new THREE.MeshPhysicalMaterial({
      roughness: 1.0,
      metalness: fm.orm ? 1.0 : 0.0,
      ...params,
    });
    mat.map = prepTex(t[fm.map], repeat);
    if (fm.normal) {
      mat.normalMap = prepTex(t[fm.normal], repeat);
      mat.normalMapType = THREE.TangentSpaceNormalMap;
      mat.normalScale.set(normalStrength, normalStrength);
    }
    if (fm.orm) {
      const orm = prepTex(t[fm.orm], repeat);
      mat.aoMap = orm;
      mat.aoMapIntensity = params.aoMapIntensity ?? 0.85;
      mat.roughnessMap = orm;
      mat.metalnessMap = orm;
    }
    if (volumeGi) injectVolumeGi(mat, this.gi, giStrength, translucency);
    this.all.push(mat);
    return mat;
  }

  /** Plain physical material that still receives the volume GI (for untextured micro-props). */
  plain(params: THREE.MeshPhysicalMaterialParameters, giStrength = 0.5): THREE.MeshPhysicalMaterial {
    const mat = new THREE.MeshPhysicalMaterial(params);
    injectVolumeGi(mat, this.gi, giStrength);
    this.all.push(mat);
    return mat;
  }

  applyBakedMaps(maps: PalmBathBakedMaps): void {
    updateGiUniforms(this.gi, maps);
  }

  dispose(): void {
    for (const m of this.all) m.dispose();
    this.all.length = 0;
  }
}

/**
 * Three.js r152+ samples `lightMap.channel = 1` from the `uv1` attribute (legacy `uv2` is ignored).
 * Mirrors any `uv2` into `uv1` (or falls back to `uv`) so every baked lightmap lands on real coordinates.
 */
export function ensureLightmapUvChannel(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const g = mesh.geometry;
    if (g.attributes.uv1) return;
    const src = g.attributes.uv2 ?? g.attributes.uv;
    if (src) g.setAttribute('uv1', src);
  });
}
