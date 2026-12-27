import * as THREE from 'three';
import type { PalmBathTextureSet } from './palmBathTextures';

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
export class PalmBathMaterialLibrary {
  readonly all: THREE.MeshPhysicalMaterial[] = [];
  private readonly textures: PalmBathTextureSet;

  constructor(textures: PalmBathTextureSet) {
    this.textures = textures;
  }

  pbr(family: PalmBathPbrFamily, opts: PalmBathPbrOptions = {}): THREE.MeshPhysicalMaterial {
    const { repeat, normalStrength = 1, ...params } = opts;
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
    this.all.push(mat);
    return mat;
  }

  /** Plain physical material  (for untextured micro-props). */
  plain(params: THREE.MeshPhysicalMaterialParameters, _legacyStrength = 0.5): THREE.MeshPhysicalMaterial {
    const mat = new THREE.MeshPhysicalMaterial(params);
    this.all.push(mat);
    return mat;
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
