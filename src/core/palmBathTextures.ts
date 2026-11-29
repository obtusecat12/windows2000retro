import * as THREE from 'three';

// === 22 Legacy Keys (upgraded to high-res PBR assets) ===
import wallTileAlbedoUrl from '../assets/images/palm_bath/bath_wall_tile_albedo.webp';
import wallTileBumpUrl from '../assets/images/palm_bath/bath_wall_tile_bump.png';
import wallWainscotTeakUrl from '../assets/images/palm_bath/bath_wall_wainscot_teak.webp';
import floorSlateAlbedoUrl from '../assets/images/palm_bath/bath_floor_slate_albedo.webp';
import floorSlateBumpUrl from '../assets/images/palm_bath/bath_floor_slate_bump.png';
import ceilingPlasterUrl from '../assets/images/palm_bath/bath_ceiling_plaster.webp';
import porcelainGlazeUrl from '../assets/images/palm_bath/bath_porcelain_glaze.webp';
import brassCarvedAlbedoUrl from '../assets/images/palm_bath/bath_brass_carved_albedo.webp';
import brassCarvedBumpUrl from '../assets/images/palm_bath/bath_brass_carved_bump.png';
import pewterChromeUrl from '../assets/images/palm_bath/bath_pewter_chrome.webp';
import marbleVanityUrl from '../assets/images/palm_bath/bath_marble_vanity.webp';
import louverWoodUrl from '../assets/images/palm_bath/bath_louver_wood.webp';
import caddyWoodUrl from '../assets/images/palm_bath/bath_caddy_wood.webp';
import monsteraLeafUrl from '../assets/images/palm_bath/bath_monstera_leaf.webp';
import foliageBranchUrl from '../assets/images/palm_bath/bath_foliage_branch.webp';
import ceramicPlanterUrl from '../assets/images/palm_bath/bath_ceramic_planter.webp';
import duckyAlbedoUrl from '../assets/images/palm_bath/bath_ducky_albedo.webp';
import waterEmeraldSwirlUrl from '../assets/images/palm_bath/bath_water_emerald_swirl.webp';
import steamWispyUrl from '../assets/images/palm_bath/bath_steam_wispy.webp';
import rainforestFarUrl from '../assets/images/palm_bath/bath_rainforest_far.webp';
import rainforestMidUrl from '../assets/images/palm_bath/bath_rainforest_mid.webp';
import rainforestNearUrl from '../assets/images/palm_bath/bath_rainforest_near.webp';

// === 45 New PBR Normal + ORM + Expanded Hero & Spa Prop Maps ===
import wallTileNormalUrl from '../assets/images/palm_bath/bath_wall_tile_normal.png';
import wallTileOrmUrl from '../assets/images/palm_bath/bath_wall_tile_orm.png';
import wallWainscotNormalUrl from '../assets/images/palm_bath/bath_wall_wainscot_normal.png';
import wallWainscotOrmUrl from '../assets/images/palm_bath/bath_wall_wainscot_orm.png';
import floorSlateNormalUrl from '../assets/images/palm_bath/bath_floor_slate_normal.png';
import floorSlateOrmUrl from '../assets/images/palm_bath/bath_floor_slate_orm.png';
import ceilingPlasterNormalUrl from '../assets/images/palm_bath/bath_ceiling_plaster_normal.png';
import ceilingPlasterOrmUrl from '../assets/images/palm_bath/bath_ceiling_plaster_orm.png';
import porcelainNormalUrl from '../assets/images/palm_bath/bath_porcelain_normal.png';
import porcelainOrmUrl from '../assets/images/palm_bath/bath_porcelain_orm.png';
import brassCarvedNormalUrl from '../assets/images/palm_bath/bath_brass_carved_normal.png';
import brassCarvedOrmUrl from '../assets/images/palm_bath/bath_brass_carved_orm.png';
import pewterChromeNormalUrl from '../assets/images/palm_bath/bath_pewter_chrome_normal.png';
import pewterChromeOrmUrl from '../assets/images/palm_bath/bath_pewter_chrome_orm.png';
import marbleVanityNormalUrl from '../assets/images/palm_bath/bath_marble_vanity_normal.png';
import marbleVanityOrmUrl from '../assets/images/palm_bath/bath_marble_vanity_orm.png';
import louverWoodNormalUrl from '../assets/images/palm_bath/bath_louver_wood_normal.png';
import louverWoodOrmUrl from '../assets/images/palm_bath/bath_louver_wood_orm.png';
import caddyWoodNormalUrl from '../assets/images/palm_bath/bath_caddy_wood_normal.png';
import caddyWoodOrmUrl from '../assets/images/palm_bath/bath_caddy_wood_orm.png';
import ceramicPlanterNormalUrl from '../assets/images/palm_bath/bath_ceramic_planter_normal.png';
import ceramicPlanterOrmUrl from '../assets/images/palm_bath/bath_ceramic_planter_orm.png';
import monsteraLeafAltUrl from '../assets/images/palm_bath/bath_monstera_leaf_alt.webp';
import monsteraLeafNormalUrl from '../assets/images/palm_bath/bath_monstera_leaf_normal.png';
import monsteraLeafOrmUrl from '../assets/images/palm_bath/bath_monstera_leaf_orm.png';
import foliageBranchAltUrl from '../assets/images/palm_bath/bath_foliage_branch_alt.webp';
import foliageBranchNormalUrl from '../assets/images/palm_bath/bath_foliage_branch_normal.png';
import foliageBranchOrmUrl from '../assets/images/palm_bath/bath_foliage_branch_orm.png';
import duckyNormalUrl from '../assets/images/palm_bath/bath_ducky_normal.png';
import duckyOrmUrl from '../assets/images/palm_bath/bath_ducky_orm.png';
import waterFoamWispsUrl from '../assets/images/palm_bath/bath_water_foam_wisps.png';
import waterRippleNormalUrl from '../assets/images/palm_bath/bath_water_ripple_normal.png';
import steamWispyAltUrl from '../assets/images/palm_bath/bath_steam_wispy_alt.webp';
import steamVeilSoftUrl from '../assets/images/palm_bath/bath_steam_veil_soft.webp';
import rainforestSillVinesUrl from '../assets/images/palm_bath/bath_rainforest_sill_vines.webp';
import linenTowelAlbedoUrl from '../assets/images/palm_bath/bath_linen_towel_albedo.webp';
import linenTowelNormalUrl from '../assets/images/palm_bath/bath_linen_towel_normal.png';
import linenTowelOrmUrl from '../assets/images/palm_bath/bath_linen_towel_orm.png';
import seaSpongeAlbedoUrl from '../assets/images/palm_bath/bath_sea_sponge_albedo.webp';
import seaSpongeNormalUrl from '../assets/images/palm_bath/bath_sea_sponge_normal.png';
import oliveSoapAlbedoUrl from '../assets/images/palm_bath/bath_olive_soap_albedo.webp';
import pottingSoilAlbedoUrl from '../assets/images/palm_bath/bath_potting_soil_albedo.webp';
import pottingSoilNormalUrl from '../assets/images/palm_bath/bath_potting_soil_normal.png';
import frostedGlassOrmUrl from '../assets/images/palm_bath/bath_frosted_glass_orm.png';
import mirrorFogMaskUrl from '../assets/images/palm_bath/bath_mirror_fog_mask.png';

// === 21 Standalone Hero Prop & Scalloped Seashell Sink PBR Maps ===
import shellSinkAlbedoUrl from '../assets/images/palm_bath/bath_shell_sink_albedo.webp';
import shellSinkNormalUrl from '../assets/images/palm_bath/bath_shell_sink_normal.png';
import shellSinkOrmUrl from '../assets/images/palm_bath/bath_shell_sink_orm.png';
import brushedBrassAlbedoUrl from '../assets/images/palm_bath/bath_brushed_brass_albedo.webp';
import brushedBrassNormalUrl from '../assets/images/palm_bath/bath_brushed_brass_normal.png';
import brushedBrassOrmUrl from '../assets/images/palm_bath/bath_brushed_brass_orm.png';
import handwashLabelAlbedoUrl from '../assets/images/palm_bath/bath_handwash_label_albedo.webp';
import handwashLabelNormalUrl from '../assets/images/palm_bath/bath_handwash_label_normal.png';
import handwashLabelOrmUrl from '../assets/images/palm_bath/bath_handwash_label_orm.png';
import bathoilLabelAlbedoUrl from '../assets/images/palm_bath/bath_bathoil_label_albedo.webp';
import bathoilLabelNormalUrl from '../assets/images/palm_bath/bath_bathoil_label_normal.png';
import bathoilLabelOrmUrl from '../assets/images/palm_bath/bath_bathoil_label_orm.png';
import oliveSoapNormalUrl from '../assets/images/palm_bath/bath_olive_soap_normal.png';
import oliveSoapOrmUrl from '../assets/images/palm_bath/bath_olive_soap_orm.png';
import candleStonewareAlbedoUrl from '../assets/images/palm_bath/bath_candle_stoneware_albedo.webp';
import candleStonewareNormalUrl from '../assets/images/palm_bath/bath_candle_stoneware_normal.png';
import candleStonewareOrmUrl from '../assets/images/palm_bath/bath_candle_stoneware_orm.png';
import soapDishAlbedoUrl from '../assets/images/palm_bath/bath_soap_dish_albedo.webp';
import soapDishNormalUrl from '../assets/images/palm_bath/bath_soap_dish_normal.png';
import soapDishOrmUrl from '../assets/images/palm_bath/bath_soap_dish_orm.png';
import seaSpongeOrmUrl from '../assets/images/palm_bath/bath_sea_sponge_orm.png';
import rugAlbedoUrl from '../assets/images/palm_bath/bath_rug_albedo.webp';
import rugNormalUrl from '../assets/images/palm_bath/bath_rug_normal.png';
import rugOrmUrl from '../assets/images/palm_bath/bath_rug_orm.png';
import windowFogUrl from '../assets/images/palm_bath/bath_window_fog.png';
import seamGrimeUrl from '../assets/images/palm_bath/bath_seam_grime.png';

export type PalmBathTextureKind = 'albedo' | 'normal' | 'orm' | 'alpha' | 'emissive' | 'effect';

export interface PalmBathTextureSpec {
  key: keyof PalmBathTextureSet;
  url: string;
  filename: string;
  kind: PalmBathTextureKind;
  /** Strictly true ONLY for albedo/emissive/effect; false for normal/orm/alpha. */
  srgb: boolean;
  repeat: [number, number];
  clamp: boolean;
  label?: string;
}

export interface PalmBathTextureSet {
  // === Preserved legacy keys (all pointing to upgraded high-res PBR assets) ===
  wallTileAlbedo: THREE.Texture;
  wallTileBump: THREE.Texture;
  wallWainscotTeak: THREE.Texture;
  floorSlateAlbedo: THREE.Texture;
  floorSlateBump: THREE.Texture;
  ceilingPlaster: THREE.Texture;
  porcelainGlaze: THREE.Texture;
  brassCarvedAlbedo: THREE.Texture;
  brassCarvedBump: THREE.Texture;
  pewterChrome: THREE.Texture;
  marbleVanity: THREE.Texture;
  louverWood: THREE.Texture;
  caddyWood: THREE.Texture;
  monsteraLeaf: THREE.Texture;
  foliageBranch: THREE.Texture;
  ceramicPlanter: THREE.Texture;
  duckyAlbedo: THREE.Texture;
  waterEmeraldSwirl: THREE.Texture;
  steamWispy: THREE.Texture;
  rainforestFar: THREE.Texture;
  rainforestMid: THREE.Texture;
  rainforestNear: THREE.Texture;

  // === Full PBR Normal + ORM (R=AO, G=Roughness, B=Metalness) + Expanded Hero Maps ===
  wallTileNormal: THREE.Texture;
  wallTileOrm: THREE.Texture;
  wallWainscotNormal: THREE.Texture;
  wallWainscotOrm: THREE.Texture;
  floorSlateNormal: THREE.Texture;
  floorSlateOrm: THREE.Texture;
  ceilingPlasterNormal: THREE.Texture;
  ceilingPlasterOrm: THREE.Texture;
  porcelainNormal: THREE.Texture;
  porcelainOrm: THREE.Texture;
  brassCarvedNormal: THREE.Texture;
  brassCarvedOrm: THREE.Texture;
  pewterChromeNormal: THREE.Texture;
  pewterChromeOrm: THREE.Texture;
  marbleVanityNormal: THREE.Texture;
  marbleVanityOrm: THREE.Texture;
  louverWoodNormal: THREE.Texture;
  louverWoodOrm: THREE.Texture;
  caddyWoodNormal: THREE.Texture;
  caddyWoodOrm: THREE.Texture;
  ceramicPlanterNormal: THREE.Texture;
  ceramicPlanterOrm: THREE.Texture;
  monsteraLeafAlt: THREE.Texture;
  monsteraLeafNormal: THREE.Texture;
  monsteraLeafOrm: THREE.Texture;
  foliageBranchAlt: THREE.Texture;
  foliageBranchNormal: THREE.Texture;
  foliageBranchOrm: THREE.Texture;
  duckyNormal: THREE.Texture;
  duckyOrm: THREE.Texture;
  waterFoamWisps: THREE.Texture;
  waterRippleNormal: THREE.Texture;
  steamWispyAlt: THREE.Texture;
  steamVeilSoft: THREE.Texture;
  rainforestSillVines: THREE.Texture;
  linenTowelAlbedo: THREE.Texture;
  linenTowelNormal: THREE.Texture;
  linenTowelOrm: THREE.Texture;
  seaSpongeAlbedo: THREE.Texture;
  seaSpongeNormal: THREE.Texture;
  oliveSoapAlbedo: THREE.Texture;
  pottingSoilAlbedo: THREE.Texture;
  pottingSoilNormal: THREE.Texture;
  frostedGlassOrm: THREE.Texture;
  mirrorFogMask: THREE.Texture;

  // === 21 Standalone Hero Prop & Scalloped Seashell Sink PBR Maps ===
  shellSinkAlbedo: THREE.Texture;
  shellSinkNormal: THREE.Texture;
  shellSinkOrm: THREE.Texture;
  brushedBrassAlbedo: THREE.Texture;
  brushedBrassNormal: THREE.Texture;
  brushedBrassOrm: THREE.Texture;
  handwashLabelAlbedo: THREE.Texture;
  handwashLabelNormal: THREE.Texture;
  handwashLabelOrm: THREE.Texture;
  bathoilLabelAlbedo: THREE.Texture;
  bathoilLabelNormal: THREE.Texture;
  bathoilLabelOrm: THREE.Texture;
  oliveSoapNormal: THREE.Texture;
  oliveSoapOrm: THREE.Texture;
  candleStonewareAlbedo: THREE.Texture;
  candleStonewareNormal: THREE.Texture;
  candleStonewareOrm: THREE.Texture;
  soapDishAlbedo: THREE.Texture;
  soapDishNormal: THREE.Texture;
  soapDishOrm: THREE.Texture;
  seaSpongeOrm: THREE.Texture;
  rugAlbedo: THREE.Texture;
  rugNormal: THREE.Texture;
  rugOrm: THREE.Texture;
  windowFog: THREE.Texture;
  seamGrime: THREE.Texture;
}

export const PALM_BATH_TEXTURE_SPECS: readonly PalmBathTextureSpec[] = [
  // === 22 Legacy Keys ===
  { key: 'wallTileAlbedo', url: wallTileAlbedoUrl, filename: 'bath_wall_tile_albedo.webp', kind: 'albedo', srgb: true, repeat: [1, 1], clamp: false, label: '釉面青瓷墙砖' },
  { key: 'wallTileBump', url: wallTileBumpUrl, filename: 'bath_wall_tile_bump.png', kind: 'alpha', srgb: false, repeat: [1, 1], clamp: false, label: '墙砖高度浮雕' },
  { key: 'wallWainscotTeak', url: wallWainscotTeakUrl, filename: 'bath_wall_wainscot_teak.webp', kind: 'albedo', srgb: true, repeat: [1, 1], clamp: false, label: '热带柚木护墙' },
  { key: 'floorSlateAlbedo', url: floorSlateAlbedoUrl, filename: 'bath_floor_slate_albedo.webp', kind: 'albedo', srgb: true, repeat: [3.6, 4.2], clamp: false, label: '湿润玄武岩石砖' },
  { key: 'floorSlateBump', url: floorSlateBumpUrl, filename: 'bath_floor_slate_bump.png', kind: 'alpha', srgb: false, repeat: [3.6, 4.2], clamp: false, label: '石砖裂理高度' },
  { key: 'ceilingPlaster', url: ceilingPlasterUrl, filename: 'bath_ceiling_plaster.webp', kind: 'albedo', srgb: true, repeat: [2.4, 2.8], clamp: false, label: '石灰抹灰顶面' },
  { key: 'porcelainGlaze', url: porcelainGlazeUrl, filename: 'bath_porcelain_glaze.webp', kind: 'albedo', srgb: true, repeat: [1, 1], clamp: false, label: '古典白瓷釉面' },
  { key: 'brassCarvedAlbedo', url: brassCarvedAlbedoUrl, filename: 'bath_brass_carved_albedo.webp', kind: 'albedo', srgb: true, repeat: [1, 1], clamp: false, label: '雕花巴洛克古铜' },
  { key: 'brassCarvedBump', url: brassCarvedBumpUrl, filename: 'bath_brass_carved_bump.png', kind: 'alpha', srgb: false, repeat: [1, 1], clamp: false, label: '黄铜雕花高度' },
  { key: 'pewterChrome', url: pewterChromeUrl, filename: 'bath_pewter_chrome.webp', kind: 'albedo', srgb: true, repeat: [1, 1], clamp: false, label: '雾气水渍镀铬' },
  { key: 'marbleVanity', url: marbleVanityUrl, filename: 'bath_marble_vanity.webp', kind: 'albedo', srgb: true, repeat: [1, 1], clamp: false, label: '卡拉拉大理石台面' },
  { key: 'louverWood', url: louverWoodUrl, filename: 'bath_louver_wood.webp', kind: 'albedo', srgb: true, repeat: [1, 1], clamp: false, label: '百叶窗柚木叶片' },
  { key: 'caddyWood', url: caddyWoodUrl, filename: 'bath_caddy_wood.webp', kind: 'albedo', srgb: true, repeat: [1, 1], clamp: false, label: '蜂蜜柚木浴缸搁板' },
  { key: 'monsteraLeaf', url: monsteraLeafUrl, filename: 'bath_monstera_leaf.webp', kind: 'albedo', srgb: true, repeat: [1, 1], clamp: true, label: '翠绿龟背竹叶片' },
  { key: 'foliageBranch', url: foliageBranchUrl, filename: 'bath_foliage_branch.webp', kind: 'albedo', srgb: true, repeat: [1, 1], clamp: true, label: '湿润垂叶花枝' },
  { key: 'ceramicPlanter', url: ceramicPlanterUrl, filename: 'bath_ceramic_planter.webp', kind: 'albedo', srgb: true, repeat: [1, 1], clamp: false, label: '窑变青瓷花盆' },
  { key: 'duckyAlbedo', url: duckyAlbedoUrl, filename: 'bath_ducky_albedo.webp', kind: 'albedo', srgb: true, repeat: [1, 1], clamp: false, label: '经典橡皮小黄鸭' },
  { key: 'waterEmeraldSwirl', url: waterEmeraldSwirlUrl, filename: 'bath_water_emerald_swirl.webp', kind: 'effect', srgb: true, repeat: [1, 1], clamp: false, label: '翠绿涌泉水体涡流' },
  { key: 'steamWispy', url: steamWispyUrl, filename: 'bath_steam_wispy.webp', kind: 'effect', srgb: true, repeat: [1, 1], clamp: false, label: '细腻拉丝体积雾 A' },
  { key: 'rainforestFar', url: rainforestFarUrl, filename: 'bath_rainforest_far.webp', kind: 'albedo', srgb: true, repeat: [1, 1], clamp: true, label: '远景云雾雨林' },
  { key: 'rainforestMid', url: rainforestMidUrl, filename: 'bath_rainforest_mid.webp', kind: 'albedo', srgb: true, repeat: [1, 1], clamp: true, label: '中景深绿棕榈林' },
  { key: 'rainforestNear', url: rainforestNearUrl, filename: 'bath_rainforest_near.webp', kind: 'albedo', srgb: true, repeat: [1, 1], clamp: true, label: '近景湿润热带蕨叶' },

  // === 45 New PBR Maps ===
  { key: 'wallTileNormal', url: wallTileNormalUrl, filename: 'bath_wall_tile_normal.png', kind: 'normal', srgb: false, repeat: [1, 1], clamp: false, label: '墙砖切线法线' },
  { key: 'wallTileOrm', url: wallTileOrmUrl, filename: 'bath_wall_tile_orm.png', kind: 'orm', srgb: false, repeat: [1, 1], clamp: false, label: '墙砖水渍粗糙度' },
  { key: 'wallWainscotNormal', url: wallWainscotNormalUrl, filename: 'bath_wall_wainscot_normal.png', kind: 'normal', srgb: false, repeat: [1, 1], clamp: false, label: '护墙柚木法线' },
  { key: 'wallWainscotOrm', url: wallWainscotOrmUrl, filename: 'bath_wall_wainscot_orm.png', kind: 'orm', srgb: false, repeat: [1, 1], clamp: false, label: '护墙柚木粗糙度' },
  { key: 'floorSlateNormal', url: floorSlateNormalUrl, filename: 'bath_floor_slate_normal.png', kind: 'normal', srgb: false, repeat: [3.6, 4.2], clamp: false, label: '玄武岩切线法线' },
  { key: 'floorSlateOrm', url: floorSlateOrmUrl, filename: 'bath_floor_slate_orm.png', kind: 'orm', srgb: false, repeat: [3.6, 4.2], clamp: false, label: '石砖水洼粗糙度' },
  { key: 'ceilingPlasterNormal', url: ceilingPlasterNormalUrl, filename: 'bath_ceiling_plaster_normal.png', kind: 'normal', srgb: false, repeat: [2.4, 2.8], clamp: false, label: '顶面抹灰法线' },
  { key: 'ceilingPlasterOrm', url: ceilingPlasterOrmUrl, filename: 'bath_ceiling_plaster_orm.png', kind: 'orm', srgb: false, repeat: [2.4, 2.8], clamp: false, label: '顶面抹灰粗糙度' },
  { key: 'porcelainNormal', url: porcelainNormalUrl, filename: 'bath_porcelain_normal.png', kind: 'normal', srgb: false, repeat: [1, 1], clamp: false, label: '白瓷凝露法线' },
  { key: 'porcelainOrm', url: porcelainOrmUrl, filename: 'bath_porcelain_orm.png', kind: 'orm', srgb: false, repeat: [1, 1], clamp: false, label: '白瓷釉面粗糙度' },
  { key: 'brassCarvedNormal', url: brassCarvedNormalUrl, filename: 'bath_brass_carved_normal.png', kind: 'normal', srgb: false, repeat: [1, 1], clamp: false, label: '雕花古铜法线' },
  { key: 'brassCarvedOrm', url: brassCarvedOrmUrl, filename: 'bath_brass_carved_orm.png', kind: 'orm', srgb: false, repeat: [1, 1], clamp: false, label: '古铜金属氧化度' },
  { key: 'pewterChromeNormal', url: pewterChromeNormalUrl, filename: 'bath_pewter_chrome_normal.png', kind: 'normal', srgb: false, repeat: [1, 1], clamp: false, label: '镀铬凝珠法线' },
  { key: 'pewterChromeOrm', url: pewterChromeOrmUrl, filename: 'bath_pewter_chrome_orm.png', kind: 'orm', srgb: false, repeat: [1, 1], clamp: false, label: '镀铬水雾金属度' },
  { key: 'marbleVanityNormal', url: marbleVanityNormalUrl, filename: 'bath_marble_vanity_normal.png', kind: 'normal', srgb: false, repeat: [1, 1], clamp: false, label: '大理石肌理法线' },
  { key: 'marbleVanityOrm', url: marbleVanityOrmUrl, filename: 'bath_marble_vanity_orm.png', kind: 'orm', srgb: false, repeat: [1, 1], clamp: false, label: '大理石抛光粗糙度' },
  { key: 'louverWoodNormal', url: louverWoodNormalUrl, filename: 'bath_louver_wood_normal.png', kind: 'normal', srgb: false, repeat: [1, 1], clamp: false, label: '百叶窗木纹法线' },
  { key: 'louverWoodOrm', url: louverWoodOrmUrl, filename: 'bath_louver_wood_orm.png', kind: 'orm', srgb: false, repeat: [1, 1], clamp: false, label: '百叶窗木纹粗糙度' },
  { key: 'caddyWoodNormal', url: caddyWoodNormalUrl, filename: 'bath_caddy_wood_normal.png', kind: 'normal', srgb: false, repeat: [1, 1], clamp: false, label: '搁板木纹法线' },
  { key: 'caddyWoodOrm', url: caddyWoodOrmUrl, filename: 'bath_caddy_wood_orm.png', kind: 'orm', srgb: false, repeat: [1, 1], clamp: false, label: '搁板水渍粗糙度' },
  { key: 'ceramicPlanterNormal', url: ceramicPlanterNormalUrl, filename: 'bath_ceramic_planter_normal.png', kind: 'normal', srgb: false, repeat: [1, 1], clamp: false, label: '陶盆拉坯法线' },
  { key: 'ceramicPlanterOrm', url: ceramicPlanterOrmUrl, filename: 'bath_ceramic_planter_orm.png', kind: 'orm', srgb: false, repeat: [1, 1], clamp: false, label: '陶盆窑釉粗糙度' },
  { key: 'monsteraLeafAlt', url: monsteraLeafAltUrl, filename: 'bath_monstera_leaf_alt.webp', kind: 'albedo', srgb: true, repeat: [1, 1], clamp: true, label: '龟背竹叶片变体' },
  { key: 'monsteraLeafNormal', url: monsteraLeafNormalUrl, filename: 'bath_monstera_leaf_normal.png', kind: 'normal', srgb: false, repeat: [1, 1], clamp: true, label: '龟背竹叶脉法线' },
  { key: 'monsteraLeafOrm', url: monsteraLeafOrmUrl, filename: 'bath_monstera_leaf_orm.png', kind: 'orm', srgb: false, repeat: [1, 1], clamp: true, label: '龟背竹蜡质粗糙度' },
  { key: 'foliageBranchAlt', url: foliageBranchAltUrl, filename: 'bath_foliage_branch_alt.webp', kind: 'albedo', srgb: true, repeat: [1, 1], clamp: true, label: '垂叶白花枝变体' },
  { key: 'foliageBranchNormal', url: foliageBranchNormalUrl, filename: 'bath_foliage_branch_normal.png', kind: 'normal', srgb: false, repeat: [1, 1], clamp: true, label: '垂叶花枝法线' },
  { key: 'foliageBranchOrm', url: foliageBranchOrmUrl, filename: 'bath_foliage_branch_orm.png', kind: 'orm', srgb: false, repeat: [1, 1], clamp: true, label: '垂叶花枝粗糙度' },
  { key: 'duckyNormal', url: duckyNormalUrl, filename: 'bath_ducky_normal.png', kind: 'normal', srgb: false, repeat: [1, 1], clamp: false, label: '小黄鸭浮雕法线' },
  { key: 'duckyOrm', url: duckyOrmUrl, filename: 'bath_ducky_orm.png', kind: 'orm', srgb: false, repeat: [1, 1], clamp: false, label: '小黄鸭湿釉粗糙度' },
  { key: 'waterFoamWisps', url: waterFoamWispsUrl, filename: 'bath_water_foam_wisps.png', kind: 'effect', srgb: true, repeat: [1, 1], clamp: false, label: '水体奶青泡沫丝絮' },
  { key: 'waterRippleNormal', url: waterRippleNormalUrl, filename: 'bath_water_ripple_normal.png', kind: 'normal', srgb: false, repeat: [1, 1], clamp: false, label: '水面微涟漪法线' },
  { key: 'steamWispyAlt', url: steamWispyAltUrl, filename: 'bath_steam_wispy_alt.webp', kind: 'effect', srgb: true, repeat: [1, 1], clamp: false, label: '细腻拉丝体积雾 B' },
  { key: 'steamVeilSoft', url: steamVeilSoftUrl, filename: 'bath_steam_veil_soft.webp', kind: 'effect', srgb: true, repeat: [1, 1], clamp: true, label: '柔雾蒸汽面纱' },
  { key: 'rainforestSillVines', url: rainforestSillVinesUrl, filename: 'bath_rainforest_sill_vines.webp', kind: 'albedo', srgb: true, repeat: [1, 1], clamp: true, label: '窗台垂蔓蕨影' },
  { key: 'linenTowelAlbedo', url: linenTowelAlbedoUrl, filename: 'bath_linen_towel_albedo.webp', kind: 'albedo', srgb: true, repeat: [2, 2], clamp: false, label: '华夫格浴巾织物' },
  { key: 'linenTowelNormal', url: linenTowelNormalUrl, filename: 'bath_linen_towel_normal.png', kind: 'normal', srgb: false, repeat: [2, 2], clamp: false, label: '浴巾毛圈法线' },
  { key: 'linenTowelOrm', url: linenTowelOrmUrl, filename: 'bath_linen_towel_orm.png', kind: 'orm', srgb: false, repeat: [2, 2], clamp: false, label: '浴巾绒感粗糙度' },
  { key: 'seaSpongeAlbedo', url: seaSpongeAlbedoUrl, filename: 'bath_sea_sponge_albedo.webp', kind: 'albedo', srgb: true, repeat: [1, 1], clamp: false, label: '天然多孔海绵' },
  { key: 'seaSpongeNormal', url: seaSpongeNormalUrl, filename: 'bath_sea_sponge_normal.png', kind: 'normal', srgb: false, repeat: [1, 1], clamp: false, label: '海绵孔隙法线' },
  { key: 'oliveSoapAlbedo', url: oliveSoapAlbedoUrl, filename: 'bath_olive_soap_albedo.webp', kind: 'albedo', srgb: true, repeat: [1, 1], clamp: false, label: '手工橄榄香皂' },
  { key: 'pottingSoilAlbedo', url: pottingSoilAlbedoUrl, filename: 'bath_potting_soil_albedo.webp', kind: 'albedo', srgb: true, repeat: [1, 1], clamp: false, label: '湿润苔藓盆土' },
  { key: 'pottingSoilNormal', url: pottingSoilNormalUrl, filename: 'bath_potting_soil_normal.png', kind: 'normal', srgb: false, repeat: [1, 1], clamp: false, label: '盆土颗粒法线' },
  { key: 'frostedGlassOrm', url: frostedGlassOrmUrl, filename: 'bath_frosted_glass_orm.png', kind: 'orm', srgb: false, repeat: [1, 1], clamp: false, label: '磨砂乳白灯罩材质' },
  { key: 'mirrorFogMask', url: mirrorFogMaskUrl, filename: 'bath_mirror_fog_mask.png', kind: 'alpha', srgb: false, repeat: [1, 1], clamp: true, label: '复古铜镜水雾蒙版' },

  // === 26 Standalone Hero Prop, Seamless Rug & Architectural Imperfection PBR Maps ===
  { key: 'shellSinkAlbedo', url: shellSinkAlbedoUrl, filename: 'bath_shell_sink_albedo.webp', kind: 'albedo', srgb: true, repeat: [1, 1], clamp: false, label: '贝壳窑变青瓷釉面' },
  { key: 'shellSinkNormal', url: shellSinkNormalUrl, filename: 'bath_shell_sink_normal.png', kind: 'normal', srgb: false, repeat: [1, 1], clamp: false, label: '贝壳瓷盆釉面法线' },
  { key: 'shellSinkOrm', url: shellSinkOrmUrl, filename: 'bath_shell_sink_orm.png', kind: 'orm', srgb: false, repeat: [1, 1], clamp: false, label: '贝壳瓷盆釉面粗糙度' },
  { key: 'brushedBrassAlbedo', url: brushedBrassAlbedoUrl, filename: 'bath_brushed_brass_albedo.webp', kind: 'albedo', srgb: true, repeat: [1, 1], clamp: false, label: '拉丝复古香槟黄铜' },
  { key: 'brushedBrassNormal', url: brushedBrassNormalUrl, filename: 'bath_brushed_brass_normal.png', kind: 'normal', srgb: false, repeat: [1, 1], clamp: false, label: '拉丝黄铜纹理法线' },
  { key: 'brushedBrassOrm', url: brushedBrassOrmUrl, filename: 'bath_brushed_brass_orm.png', kind: 'orm', srgb: false, repeat: [1, 1], clamp: false, label: '拉丝黄铜粗糙金属度' },
  { key: 'handwashLabelAlbedo', url: handwashLabelAlbedoUrl, filename: 'bath_handwash_label_albedo.webp', kind: 'albedo', srgb: true, repeat: [1, 1], clamp: true, label: '洗手液棉纸标签' },
  { key: 'handwashLabelNormal', url: handwashLabelNormalUrl, filename: 'bath_handwash_label_normal.png', kind: 'normal', srgb: false, repeat: [1, 1], clamp: true, label: '洗手液纸纤维法线' },
  { key: 'handwashLabelOrm', url: handwashLabelOrmUrl, filename: 'bath_handwash_label_orm.png', kind: 'orm', srgb: false, repeat: [1, 1], clamp: true, label: '洗手液哑光纸粗糙度' },
  { key: 'bathoilLabelAlbedo', url: bathoilLabelAlbedoUrl, filename: 'bath_bathoil_label_albedo.webp', kind: 'albedo', srgb: true, repeat: [1, 1], clamp: true, label: '浴油复古雕版标签' },
  { key: 'bathoilLabelNormal', url: bathoilLabelNormalUrl, filename: 'bath_bathoil_label_normal.png', kind: 'normal', srgb: false, repeat: [1, 1], clamp: true, label: '浴油标签羊皮纸法线' },
  { key: 'bathoilLabelOrm', url: bathoilLabelOrmUrl, filename: 'bath_bathoil_label_orm.png', kind: 'orm', srgb: false, repeat: [1, 1], clamp: true, label: '浴油标签粗糙度' },
  { key: 'oliveSoapNormal', url: oliveSoapNormalUrl, filename: 'bath_olive_soap_normal.png', kind: 'normal', srgb: false, repeat: [1, 1], clamp: true, label: '手工香皂浮雕法线' },
  { key: 'oliveSoapOrm', url: oliveSoapOrmUrl, filename: 'bath_olive_soap_orm.png', kind: 'orm', srgb: false, repeat: [1, 1], clamp: true, label: '手工香皂蜡质粗糙度' },
  { key: 'candleStonewareAlbedo', url: candleStonewareAlbedoUrl, filename: 'bath_candle_stoneware_albedo.webp', kind: 'albedo', srgb: true, repeat: [1, 1], clamp: false, label: '粗陶拉坯香薰杯' },
  { key: 'candleStonewareNormal', url: candleStonewareNormalUrl, filename: 'bath_candle_stoneware_normal.png', kind: 'normal', srgb: false, repeat: [1, 1], clamp: false, label: '粗陶拉坯法线' },
  { key: 'candleStonewareOrm', url: candleStonewareOrmUrl, filename: 'bath_candle_stoneware_orm.png', kind: 'orm', srgb: false, repeat: [1, 1], clamp: false, label: '粗陶粗糙度' },
  { key: 'soapDishAlbedo', url: soapDishAlbedoUrl, filename: 'bath_soap_dish_albedo.webp', kind: 'albedo', srgb: true, repeat: [1, 1], clamp: false, label: '冰裂纹粗陶皂碟' },
  { key: 'soapDishNormal', url: soapDishNormalUrl, filename: 'bath_soap_dish_normal.png', kind: 'normal', srgb: false, repeat: [1, 1], clamp: false, label: '冰裂纹皂碟法线' },
  { key: 'soapDishOrm', url: soapDishOrmUrl, filename: 'bath_soap_dish_orm.png', kind: 'orm', srgb: false, repeat: [1, 1], clamp: false, label: '冰裂纹釉面粗糙度' },
  { key: 'seaSpongeOrm', url: seaSpongeOrmUrl, filename: 'bath_sea_sponge_orm.png', kind: 'orm', srgb: false, repeat: [1, 1], clamp: false, label: '天然海绵孔隙粗糙度' },
  { key: 'rugAlbedo', url: rugAlbedoUrl, filename: 'bath_rug_albedo.webp', kind: 'albedo', srgb: true, repeat: [1, 1], clamp: false, label: '复古编织棉麻地毯' },
  { key: 'rugNormal', url: rugNormalUrl, filename: 'bath_rug_normal.png', kind: 'normal', srgb: false, repeat: [1, 1], clamp: false, label: '地毯编织纱线法线' },
  { key: 'rugOrm', url: rugOrmUrl, filename: 'bath_rug_orm.png', kind: 'orm', srgb: false, repeat: [1, 1], clamp: false, label: '地毯哑光纤维粗糙度' },
  { key: 'windowFog', url: windowFogUrl, filename: 'bath_window_fog.png', kind: 'effect', srgb: true, repeat: [1, 1], clamp: true, label: '窗玻璃不均匀水雾凝露' },
  { key: 'seamGrime', url: seamGrimeUrl, filename: 'bath_seam_grime.png', kind: 'effect', srgb: true, repeat: [1, 1], clamp: true, label: '墙缝潮湿水渍灰尘贴花' },
] as const;

export const PALM_BATH_TEXTURE_COUNT: number = PALM_BATH_TEXTURE_SPECS.length;

function createAbortError(): Error {
  if (typeof DOMException !== 'undefined') {
    return new DOMException('Palm bath texture loading aborted', 'AbortError');
  }
  const err = new Error('Palm bath texture loading aborted');
  err.name = 'AbortError';
  return err;
}

function decodeImage(
  url: string,
  filename: string,
  signal?: AbortSignal,
): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(createAbortError());
      return;
    }

    const img = new Image();
    img.decoding = 'async';
    img.crossOrigin = 'anonymous';

    let settled = false;
    const cleanup = () => {
      img.onload = null;
      img.onerror = null;
      signal?.removeEventListener('abort', onAbort);
    };

    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    const succeed = () => {
      if (settled) return;
      if (signal?.aborted) {
        fail(createAbortError());
        return;
      }
      if (img.naturalWidth <= 0 || img.naturalHeight <= 0) {
        fail(new Error(`Palm Bath texture decoded with zero dimensions: "${filename}"`));
        return;
      }
      settled = true;
      cleanup();
      resolve(img);
    };

    const onAbort = () => {
      img.src = '';
      fail(createAbortError());
    };

    signal?.addEventListener('abort', onAbort, { once: true });

    img.onload = () => {
      if (settled) return;
      if (signal?.aborted) {
        fail(createAbortError());
        return;
      }
      if (typeof img.decode === 'function') {
        img
          .decode()
          .then(succeed)
          .catch((decodeErr) => {
            if (signal?.aborted) {
              fail(createAbortError());
              return;
            }
            const detail = decodeErr instanceof Error ? decodeErr.message : String(decodeErr);
            fail(new Error(`Failed to decode Palm Bath texture "${filename}": ${detail}`));
          });
      } else {
        succeed();
      }
    };

    img.onerror = () => {
      if (signal?.aborted) {
        fail(createAbortError());
        return;
      }
      fail(new Error(`Failed to load Palm Bath texture "${filename}" from ${url}`));
    };

    img.src = url;
  });
}

function computeTargetAnisotropy(spec: PalmBathTextureSpec, maxAnisotropy: number): number {
  const safeMax = Number.isFinite(maxAnisotropy) ? Math.max(1, Math.floor(maxAnisotropy)) : 1;
  if (
    (spec.kind === 'effect' && spec.clamp) ||
    spec.key === 'mirrorFogMask' ||
    spec.key === 'frostedGlassOrm'
  ) {
    return Math.min(2, safeMax);
  }
  return Math.min(8, safeMax);
}

function createConfiguredTexture(
  img: HTMLImageElement,
  spec: PalmBathTextureSpec,
  maxAnisotropy: number,
): THREE.Texture {
  const expectedSrgb =
    spec.kind === 'albedo' || spec.kind === 'emissive' || spec.kind === 'effect';
  if (spec.srgb !== expectedSrgb) {
    throw new Error(
      `Invalid colorSpace contract on Palm Bath texture "${spec.key}": kind="${spec.kind}" requires srgb=${expectedSrgb}`,
    );
  }

  const tex = new THREE.Texture(img);
  tex.name = spec.filename;
  tex.colorSpace = spec.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = spec.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = spec.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(spec.repeat[0], spec.repeat[1]);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.flipY = true;
  tex.channel = 0; // PBR maps ALWAYS sample uv (channel 0); radiosity lightMaps own uv1 (channel 1)
  tex.anisotropy = computeTargetAnisotropy(spec, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Asynchronously fetches, strictly decodes, configures, and optionally pre-uploads
 * ALL 67 Palm Bath PBR textures onto the WebGL2 GPU before returning.
 */
export async function loadPalmBathTextures(
  maxAnisotropy: number,
  onProgress?: (loaded: number, total: number, currentFile: string) => void,
  signal?: AbortSignal,
  renderer?: THREE.WebGLRenderer,
): Promise<PalmBathTextureSet> {
  if (signal?.aborted) {
    throw createAbortError();
  }

  const effectiveMaxAniso =
    maxAnisotropy > 0
      ? maxAnisotropy
      : renderer
        ? renderer.capabilities.getMaxAnisotropy()
        : 1;

  const total = PALM_BATH_TEXTURE_SPECS.length;
  let loaded = 0;
  let failed = false;
  const created: THREE.Texture[] = [];
  const result = {} as Record<keyof PalmBathTextureSet, THREE.Texture>;

  const disposeCreated = () => {
    for (const tex of created) {
      tex.dispose();
    }
    created.length = 0;
  };

  try {
    // Phase A: Parallel HTTP fetch + strict async img.decode() across all 67 assets
    await Promise.all(
      PALM_BATH_TEXTURE_SPECS.map(async (spec) => {
        const img = await decodeImage(spec.url, spec.filename, signal);
        if (signal?.aborted || failed) return;
        const tex = createConfiguredTexture(img, spec, effectiveMaxAniso);
        created.push(tex);
        result[spec.key] = tex;
        loaded += 1;
        onProgress?.(loaded, total, spec.label ?? spec.filename);
      }),
    );

    if (signal?.aborted) {
      throw createAbortError();
    }

    // Phase B: Eager GPU texture upload + mipmap generation BEFORE returning (zero frame-1 stall)
    if (renderer) {
      for (const spec of PALM_BATH_TEXTURE_SPECS) {
        if (signal?.aborted) {
          throw createAbortError();
        }
        renderer.initTexture(result[spec.key]);
      }
    }

    return result as PalmBathTextureSet;
  } catch (err) {
    failed = true;
    disposeCreated();
    throw err;
  }
}

export function disposePalmBathTextures(
  set: PalmBathTextureSet | null | undefined,
  extraClones?: Iterable<THREE.Texture | null | undefined>,
): void {
  const disposed = new Set<THREE.Texture>();
  if (set) {
    for (const tex of Object.values(set)) {
      if (tex && !disposed.has(tex)) {
        disposed.add(tex);
        tex.dispose();
      }
    }
  }
  if (extraClones) {
    for (const clone of extraClones) {
      if (clone && !disposed.has(clone)) {
        disposed.add(clone);
        clone.dispose();
      }
    }
  }
}
