import * as THREE from 'three';

import volcanicFaceUrl from '../assets/images/tiki_pool/tiki_pool_volcanic_face.png';
import volcanicFaceBumpUrl from '../assets/images/tiki_pool/tiki_pool_volcanic_face_bump.png';
import basaltRockUrl from '../assets/images/tiki_pool/tiki_pool_basalt_rock.png';
import basaltBumpUrl from '../assets/images/tiki_pool/tiki_pool_basalt_bump.png';
import woodTikiFrontUrl from '../assets/images/tiki_pool/tiki_pool_wood_tiki_front.png';
import woodTikiBarkUrl from '../assets/images/tiki_pool/tiki_pool_wood_tiki_bark.png';
import thatchRoofUrl from '../assets/images/tiki_pool/tiki_pool_thatch_roof.png';
import thatchFringeUrl from '../assets/images/tiki_pool/tiki_pool_thatch_fringe.png';
import bambooPolesUrl from '../assets/images/tiki_pool/tiki_pool_bamboo_poles.png';
import bambooTrellisUrl from '../assets/images/tiki_pool/tiki_pool_bamboo_trellis.png';
import bambooLashingCapUrl from '../assets/images/tiki_pool/tiki_pool_bamboo_lashing_cap.png';
import travertineCopingUrl from '../assets/images/tiki_pool/tiki_pool_travertine_coping.png';
import stackedStoneUrl from '../assets/images/tiki_pool/tiki_pool_stacked_stone.png';
import woodPlanksDeckUrl from '../assets/images/tiki_pool/tiki_pool_wood_planks_deck.png';
import barGraniteWetUrl from '../assets/images/tiki_pool/tiki_pool_bar_granite_wet.png';
import mossyPebblesUrl from '../assets/images/tiki_pool/tiki_pool_mossy_river_pebbles.png';
import lanternWarmUrl from '../assets/images/tiki_pool/tiki_pool_lantern_glass_warm.png';
import waterfallFoamUrl from '../assets/images/tiki_pool/tiki_pool_waterfall_foam.png';
import splashBurstPs1Url from '../assets/images/tiki_pool/tiki_pool_splash_burst_ps1.png';
import splashRingPs1Url from '../assets/images/tiki_pool/tiki_pool_splash_ring_ps1.png';
import waterCausticsUrl from '../assets/images/tiki_pool/tiki_pool_water_caustics.png';
import floorPlasterUrl from '../assets/images/tiki_pool/tiki_pool_floor_plaster.png';
import waterlineTileUrl from '../assets/images/tiki_pool/tiki_pool_waterline_tile.png';
import slideWetUrl from '../assets/images/tiki_pool/tiki_pool_slide_wet.png';
import mulchBedUrl from '../assets/images/tiki_pool/tiki_pool_mulch_bed.png';
import lavaEmbersUrl from '../assets/images/tiki_pool/tiki_pool_lava_embers.png';
import pineappleSkinUrl from '../assets/images/tiki_pool/tiki_pool_pineapple_skin.png';
import pineappleCrownCrossUrl from '../assets/images/tiki_pool/tiki_pool_pineapple_crown_cross.png';
import pineappleBaseCrossUrl from '../assets/images/tiki_pool/tiki_pool_pineapple_base_cross.png';
import plantBirdOfParadiseUrl from '../assets/images/tiki_pool/tiki_pool_plant_bird_of_paradise.png';
import plantBromeliadUrl from '../assets/images/tiki_pool/tiki_pool_plant_bromeliad.png';
import plantFernBushUrl from '../assets/images/tiki_pool/tiki_pool_plant_fern_bush.png';
import plantFlowerVineUrl from '../assets/images/tiki_pool/tiki_pool_plant_flower_vine.png';
import plantPalmFrondUrl from '../assets/images/tiki_pool/tiki_pool_plant_palm_frond.png';
import plantFanPalmUrl from '../assets/images/tiki_pool/tiki_pool_plant_fan_palm.png';
import plantDracaenaUrl from '../assets/images/tiki_pool/tiki_pool_plant_dracaena.png';
import plantMonsteraCrossUrl from '../assets/images/tiki_pool/tiki_pool_plant_monstera_cross.png';
import plantHibiscusRedUrl from '../assets/images/tiki_pool/tiki_pool_plant_hibiscus_red.png';
import plantAlocasiaCrossUrl from '../assets/images/tiki_pool/tiki_pool_plant_alocasia_cross.png';
import plantBananaLeafUrl from '../assets/images/tiki_pool/tiki_pool_plant_banana_leaf.png';
import plantGingerTorchUrl from '../assets/images/tiki_pool/tiki_pool_plant_ginger_torch.png';
import skyNoonUrl from '../assets/images/tiki_pool/tiki_pool_sky_noon.png';
import skySunsetUrl from '../assets/images/tiki_pool/tiki_pool_sky_sunset.png';
import skyNightUrl from '../assets/images/tiki_pool/tiki_pool_sky_night.png';

// 30 Dedicated Unique Low-Fi PS2 Bar Prop Textures
import barSignTikiMaskUrl from '../assets/images/tiki_pool/tiki_bar_sign_tiki_mask.png';
import barSignHibiscusPinkUrl from '../assets/images/tiki_pool/tiki_bar_sign_hibiscus_pink.png';
import barLeiGarlandUrl from '../assets/images/tiki_pool/tiki_bar_lei_garland.png';
import barSurfboardUrl from '../assets/images/tiki_pool/tiki_bar_surfboard.png';
import barMugHulaTanUrl from '../assets/images/tiki_pool/tiki_bar_mug_hula_tan.png';
import barMugBrownRedRimUrl from '../assets/images/tiki_pool/tiki_bar_mug_brown_redrim.png';
import barMugMosaicUrl from '../assets/images/tiki_pool/tiki_bar_mug_mosaic.png';
import barScorpionBowlUrl from '../assets/images/tiki_pool/tiki_bar_scorpion_bowl.png';
import barTikiAshtrayUrl from '../assets/images/tiki_pool/tiki_bar_tiki_ashtray.png';
import barBowlsPastelUrl from '../assets/images/tiki_pool/tiki_bar_bowls_pastel.png';
import barGlassDrinkUrl from '../assets/images/tiki_pool/tiki_bar_glass_drink.png';
import barCupBlueUmbrellaUrl from '../assets/images/tiki_pool/tiki_bar_cup_blue_umbrella.png';
import barGreenBlenderUrl from '../assets/images/tiki_pool/tiki_bar_green_blender.png';
import barOpticsRackUrl from '../assets/images/tiki_pool/tiki_bar_optics_rack.png';
import barMiniHutUrl from '../assets/images/tiki_pool/tiki_bar_mini_hut.png';
import barReedMatUrl from '../assets/images/tiki_pool/tiki_bar_reed_mat.png';
import barBurlapWrapUrl from '../assets/images/tiki_pool/tiki_bar_burlap_wrap.png';
import barOrbLampUrl from '../assets/images/tiki_pool/tiki_bar_orb_lamp.png';
import barNeonGreenUrl from '../assets/images/tiki_pool/tiki_bar_neon_green.png';
import barPosterVintageUrl from '../assets/images/tiki_pool/tiki_bar_poster_vintage.png';
import barPosterHotrodUrl from '../assets/images/tiki_pool/tiki_bar_poster_hotrod.png';
import barBottleAmberRedUrl from '../assets/images/tiki_pool/tiki_bar_bottle_amber_red.png';
import barRedTinUrl from '../assets/images/tiki_pool/tiki_bar_red_tin.png';
import barHawaiianFabricUrl from '../assets/images/tiki_pool/tiki_bar_hawaiian_fabric.png';
import barBottleSpicedUrl from '../assets/images/tiki_pool/tiki_bar_bottle_spiced.png';
import barBottleDarkrumUrl from '../assets/images/tiki_pool/tiki_bar_bottle_darkrum.png';
import barBottleCoconutUrl from '../assets/images/tiki_pool/tiki_bar_bottle_coconut.png';
import barWaterBottleUrl from '../assets/images/tiki_pool/tiki_bar_water_bottle.png';
import barHighballMintUrl from '../assets/images/tiki_pool/tiki_bar_highball_mint.png';
import barWoodenTrayUrl from '../assets/images/tiki_pool/tiki_bar_wooden_tray.png';

export interface TikiPoolTextureSet {
  volcanicFace: THREE.Texture;
  volcanicFaceBump: THREE.Texture;
  basaltRock: THREE.Texture;
  basaltBump: THREE.Texture;
  woodTikiFront: THREE.Texture;
  woodTikiBark: THREE.Texture;
  thatchRoof: THREE.Texture;
  thatchFringe: THREE.Texture;
  bambooPoles: THREE.Texture;
  bambooTrellis: THREE.Texture;
  bambooLashingCap: THREE.Texture;
  travertineCoping: THREE.Texture;
  stackedStone: THREE.Texture;
  woodPlanksDeck: THREE.Texture;
  barGraniteWet: THREE.Texture;
  mossyPebbles: THREE.Texture;
  lanternWarm: THREE.Texture;
  waterfallFoam: THREE.Texture;
  splashBurstPs1: THREE.Texture;
  splashRingPs1: THREE.Texture;
  waterCaustics: THREE.Texture;
  floorPlaster: THREE.Texture;
  waterlineTile: THREE.Texture;
  slideWet: THREE.Texture;
  mulchBed: THREE.Texture;
  lavaEmbers: THREE.Texture;
  pineappleSkin: THREE.Texture;
  pineappleCrownCross: THREE.Texture;
  pineappleBaseCross: THREE.Texture;
  plantBirdOfParadise: THREE.Texture;
  plantBromeliad: THREE.Texture;
  plantFernBush: THREE.Texture;
  plantFlowerVine: THREE.Texture;
  plantPalmFrond: THREE.Texture;
  plantFanPalm: THREE.Texture;
  plantDracaena: THREE.Texture;
  plantMonsteraCross: THREE.Texture;
  plantHibiscusRed: THREE.Texture;
  plantAlocasiaCross: THREE.Texture;
  plantBananaLeaf: THREE.Texture;
  plantGingerTorch: THREE.Texture;
  skyNoon: THREE.Texture;
  skySunset: THREE.Texture;
  skyNight: THREE.Texture;
  barSignTikiMask: THREE.Texture;
  barSignHibiscusPink: THREE.Texture;
  barLeiGarland: THREE.Texture;
  barSurfboard: THREE.Texture;
  barMugHulaTan: THREE.Texture;
  barMugBrownRedRim: THREE.Texture;
  barMugMosaic: THREE.Texture;
  barScorpionBowl: THREE.Texture;
  barTikiAshtray: THREE.Texture;
  barBowlsPastel: THREE.Texture;
  barGlassDrink: THREE.Texture;
  barCupBlueUmbrella: THREE.Texture;
  barGreenBlender: THREE.Texture;
  barOpticsRack: THREE.Texture;
  barMiniHut: THREE.Texture;
  barReedMat: THREE.Texture;
  barBurlapWrap: THREE.Texture;
  barOrbLamp: THREE.Texture;
  barNeonGreen: THREE.Texture;
  barPosterVintage: THREE.Texture;
  barPosterHotrod: THREE.Texture;
  barBottleAmberRed: THREE.Texture;
  barRedTin: THREE.Texture;
  barHawaiianFabric: THREE.Texture;
  barBottleSpiced: THREE.Texture;
  barBottleDarkrum: THREE.Texture;
  barBottleCoconut: THREE.Texture;
  barWaterBottle: THREE.Texture;
  barHighballMint: THREE.Texture;
  barWoodenTray: THREE.Texture;
  glowSprite: THREE.CanvasTexture;
  mistSprite: THREE.CanvasTexture;
  dispose: () => void;
}

function loadPs2Tex(
  loader: THREE.TextureLoader,
  url: string,
  opts: {
    repeatX?: number;
    repeatY?: number;
    clamp?: boolean;
    linear?: boolean;
    smooth?: boolean;
  } = {}
): THREE.Texture {
  const tex = loader.load(url);
  tex.colorSpace = opts.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.minFilter = opts.smooth ? THREE.LinearFilter : THREE.NearestFilter;
  tex.magFilter = opts.smooth ? THREE.LinearFilter : THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = opts.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = opts.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  if (opts.repeatX !== undefined || opts.repeatY !== undefined) {
    tex.repeat.set(opts.repeatX ?? 1, opts.repeatY ?? 1);
  }
  return tex;
}

function createSoftRadialSprite(
  innerColor: string,
  midColor: string,
  outerColor: string
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(16, 16, 1, 16, 16, 16);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.42, midColor);
  grad.addColorStop(1, outerColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

export function createTikiPoolTextures(): TikiPoolTextureSet {
  const loader = new THREE.TextureLoader();

  const volcanicFace = loadPs2Tex(loader, volcanicFaceUrl, { clamp: true });
  const volcanicFaceBump = loadPs2Tex(loader, volcanicFaceBumpUrl, { clamp: true, linear: true });
  const basaltRock = loadPs2Tex(loader, basaltRockUrl, { repeatX: 2.5, repeatY: 2.5 });
  const basaltBump = loadPs2Tex(loader, basaltBumpUrl, { repeatX: 2.5, repeatY: 2.5, linear: true });
  const woodTikiFront = loadPs2Tex(loader, woodTikiFrontUrl, { clamp: true });
  const woodTikiBark = loadPs2Tex(loader, woodTikiBarkUrl, { repeatX: 2, repeatY: 1 });
  const thatchRoof = loadPs2Tex(loader, thatchRoofUrl, { repeatX: 3.5, repeatY: 2.2 });
  const thatchFringe = loadPs2Tex(loader, thatchFringeUrl, { repeatX: 4, repeatY: 1 });
  thatchFringe.wrapT = THREE.ClampToEdgeWrapping;
  const bambooPoles = loadPs2Tex(loader, bambooPolesUrl, { repeatX: 1, repeatY: 2.5 });
  const bambooTrellis = loadPs2Tex(loader, bambooTrellisUrl, { repeatX: 2, repeatY: 1 });
  const bambooLashingCap = loadPs2Tex(loader, bambooLashingCapUrl, { repeatX: 2, repeatY: 1 });
  const travertineCoping = loadPs2Tex(loader, travertineCopingUrl, { repeatX: 4, repeatY: 4 });
  const stackedStone = loadPs2Tex(loader, stackedStoneUrl, { repeatX: 2.5, repeatY: 1.8 });
  const woodPlanksDeck = loadPs2Tex(loader, woodPlanksDeckUrl, { repeatX: 2.5, repeatY: 2.5 });
  const barGraniteWet = loadPs2Tex(loader, barGraniteWetUrl, { repeatX: 3, repeatY: 1.5 });
  const mossyPebbles = loadPs2Tex(loader, mossyPebblesUrl, { repeatX: 3, repeatY: 3 });
  const lanternWarm = loadPs2Tex(loader, lanternWarmUrl, { repeatX: 1, repeatY: 1 });
  const waterfallFoam = loadPs2Tex(loader, waterfallFoamUrl, { repeatX: 1.2, repeatY: 2.2 });
  const splashBurstPs1 = loadPs2Tex(loader, splashBurstPs1Url, { clamp: true });
  const splashRingPs1 = loadPs2Tex(loader, splashRingPs1Url, { clamp: true });
  const waterCaustics = loadPs2Tex(loader, waterCausticsUrl, { repeatX: 1, repeatY: 1 });
  const floorPlaster = loadPs2Tex(loader, floorPlasterUrl, { repeatX: 6, repeatY: 6 });
  const waterlineTile = loadPs2Tex(loader, waterlineTileUrl, { repeatX: 14, repeatY: 1 });
  const slideWet = loadPs2Tex(loader, slideWetUrl, { repeatX: 1, repeatY: 2.4 });
  const mulchBed = loadPs2Tex(loader, mulchBedUrl, { repeatX: 3.5, repeatY: 3.5 });
  const lavaEmbers = loadPs2Tex(loader, lavaEmbersUrl, { repeatX: 1.5, repeatY: 1.5 });

  // Seamless Pineapple Rind + Cross-Plane (十字法) Tropical Botanicals
  const pineappleSkin = loadPs2Tex(loader, pineappleSkinUrl, { repeatX: 2, repeatY: 2 });
  const pineappleCrownCross = loadPs2Tex(loader, pineappleCrownCrossUrl, { clamp: true });
  const pineappleBaseCross = loadPs2Tex(loader, pineappleBaseCrossUrl, { clamp: true });
  const plantBirdOfParadise = loadPs2Tex(loader, plantBirdOfParadiseUrl, { clamp: true });
  const plantBromeliad = loadPs2Tex(loader, plantBromeliadUrl, { clamp: true });
  const plantFernBush = loadPs2Tex(loader, plantFernBushUrl, { clamp: true });
  const plantFlowerVine = loadPs2Tex(loader, plantFlowerVineUrl, { clamp: true });
  const plantPalmFrond = loadPs2Tex(loader, plantPalmFrondUrl, { clamp: true });
  const plantFanPalm = loadPs2Tex(loader, plantFanPalmUrl, { clamp: true });
  const plantDracaena = loadPs2Tex(loader, plantDracaenaUrl, { clamp: true });
  const plantMonsteraCross = loadPs2Tex(loader, plantMonsteraCrossUrl, { clamp: true });
  const plantHibiscusRed = loadPs2Tex(loader, plantHibiscusRedUrl, { clamp: true });
  const plantAlocasiaCross = loadPs2Tex(loader, plantAlocasiaCrossUrl, { clamp: true });
  const plantBananaLeaf = loadPs2Tex(loader, plantBananaLeafUrl, { clamp: true });
  const plantGingerTorch = loadPs2Tex(loader, plantGingerTorchUrl, { clamp: true });

  // 3-Mood 360° PS2 Jungle Horizon Skyboxes
  const skyNoon = loadPs2Tex(loader, skyNoonUrl, { repeatX: 2, repeatY: 1 });
  skyNoon.wrapT = THREE.ClampToEdgeWrapping;
  const skySunset = loadPs2Tex(loader, skySunsetUrl, { repeatX: 2, repeatY: 1 });
  skySunset.wrapT = THREE.ClampToEdgeWrapping;
  const skyNight = loadPs2Tex(loader, skyNightUrl, { repeatX: 2, repeatY: 1 });
  skyNight.wrapT = THREE.ClampToEdgeWrapping;

  // 30 Dedicated Unique Low-Fi PS2 Bar Prop Textures
  const barSignTikiMask = loadPs2Tex(loader, barSignTikiMaskUrl, { clamp: true });
  const barSignHibiscusPink = loadPs2Tex(loader, barSignHibiscusPinkUrl, { clamp: true });
  const barLeiGarland = loadPs2Tex(loader, barLeiGarlandUrl, { clamp: true });
  const barSurfboard = loadPs2Tex(loader, barSurfboardUrl, { clamp: true });
  const barMugHulaTan = loadPs2Tex(loader, barMugHulaTanUrl, { clamp: true });
  const barMugBrownRedRim = loadPs2Tex(loader, barMugBrownRedRimUrl, { clamp: true });
  const barMugMosaic = loadPs2Tex(loader, barMugMosaicUrl, { repeatX: 2, repeatY: 1 });
  const barScorpionBowl = loadPs2Tex(loader, barScorpionBowlUrl, { repeatX: 1, repeatY: 1 });
  const barTikiAshtray = loadPs2Tex(loader, barTikiAshtrayUrl, { clamp: true });
  const barBowlsPastel = loadPs2Tex(loader, barBowlsPastelUrl, { repeatX: 2, repeatY: 1 });
  const barGlassDrink = loadPs2Tex(loader, barGlassDrinkUrl, { repeatX: 1, repeatY: 1 });
  const barCupBlueUmbrella = loadPs2Tex(loader, barCupBlueUmbrellaUrl, { clamp: true });
  const barGreenBlender = loadPs2Tex(loader, barGreenBlenderUrl, { clamp: true });
  const barOpticsRack = loadPs2Tex(loader, barOpticsRackUrl, { clamp: true });
  const barMiniHut = loadPs2Tex(loader, barMiniHutUrl, { clamp: true });
  const barReedMat = loadPs2Tex(loader, barReedMatUrl, { repeatX: 2, repeatY: 1 });
  const barBurlapWrap = loadPs2Tex(loader, barBurlapWrapUrl, { repeatX: 2, repeatY: 1 });
  const barOrbLamp = loadPs2Tex(loader, barOrbLampUrl, { repeatX: 1, repeatY: 1 });
  const barNeonGreen = loadPs2Tex(loader, barNeonGreenUrl, { clamp: true });
  const barPosterVintage = loadPs2Tex(loader, barPosterVintageUrl, { clamp: true });
  const barPosterHotrod = loadPs2Tex(loader, barPosterHotrodUrl, { clamp: true });
  const barBottleAmberRed = loadPs2Tex(loader, barBottleAmberRedUrl, { clamp: true });
  const barRedTin = loadPs2Tex(loader, barRedTinUrl, { clamp: true });
  const barHawaiianFabric = loadPs2Tex(loader, barHawaiianFabricUrl, { repeatX: 2, repeatY: 2 });
  const barBottleSpiced = loadPs2Tex(loader, barBottleSpicedUrl, { clamp: true });
  const barBottleDarkrum = loadPs2Tex(loader, barBottleDarkrumUrl, { clamp: true });
  const barBottleCoconut = loadPs2Tex(loader, barBottleCoconutUrl, { clamp: true });
  const barWaterBottle = loadPs2Tex(loader, barWaterBottleUrl, { clamp: true });
  const barHighballMint = loadPs2Tex(loader, barHighballMintUrl, { clamp: true });
  const barWoodenTray = loadPs2Tex(loader, barWoodenTrayUrl, { clamp: true });

  const glowSprite = createSoftRadialSprite(
    'rgba(255,244,185,0.95)',
    'rgba(255,136,36,0.58)',
    'rgba(255,70,12,0)'
  );
  const mistSprite = createSoftRadialSprite(
    'rgba(240,254,255,0.82)',
    'rgba(182,244,252,0.42)',
    'rgba(140,230,248,0)'
  );

  const all: THREE.Texture[] = [
    volcanicFace,
    volcanicFaceBump,
    basaltRock,
    basaltBump,
    woodTikiFront,
    woodTikiBark,
    thatchRoof,
    thatchFringe,
    bambooPoles,
    bambooTrellis,
    bambooLashingCap,
    travertineCoping,
    stackedStone,
    woodPlanksDeck,
    barGraniteWet,
    mossyPebbles,
    lanternWarm,
    waterfallFoam,
    splashBurstPs1,
    splashRingPs1,
    waterCaustics,
    floorPlaster,
    waterlineTile,
    slideWet,
    mulchBed,
    lavaEmbers,
    pineappleSkin,
    pineappleCrownCross,
    pineappleBaseCross,
    plantBirdOfParadise,
    plantBromeliad,
    plantFernBush,
    plantFlowerVine,
    plantPalmFrond,
    plantFanPalm,
    plantDracaena,
    plantMonsteraCross,
    plantHibiscusRed,
    plantAlocasiaCross,
    plantBananaLeaf,
    plantGingerTorch,
    skyNoon,
    skySunset,
    skyNight,
    barSignTikiMask,
    barSignHibiscusPink,
    barLeiGarland,
    barSurfboard,
    barMugHulaTan,
    barMugBrownRedRim,
    barMugMosaic,
    barScorpionBowl,
    barTikiAshtray,
    barBowlsPastel,
    barGlassDrink,
    barCupBlueUmbrella,
    barGreenBlender,
    barOpticsRack,
    barMiniHut,
    barReedMat,
    barBurlapWrap,
    barOrbLamp,
    barNeonGreen,
    barPosterVintage,
    barPosterHotrod,
    barBottleAmberRed,
    barRedTin,
    barHawaiianFabric,
    barBottleSpiced,
    barBottleDarkrum,
    barBottleCoconut,
    barWaterBottle,
    barHighballMint,
    barWoodenTray,
    glowSprite,
    mistSprite,
  ];

  return {
    volcanicFace,
    volcanicFaceBump,
    basaltRock,
    basaltBump,
    woodTikiFront,
    woodTikiBark,
    thatchRoof,
    thatchFringe,
    bambooPoles,
    bambooTrellis,
    bambooLashingCap,
    travertineCoping,
    stackedStone,
    woodPlanksDeck,
    barGraniteWet,
    mossyPebbles,
    lanternWarm,
    waterfallFoam,
    splashBurstPs1,
    splashRingPs1,
    waterCaustics,
    floorPlaster,
    waterlineTile,
    slideWet,
    mulchBed,
    lavaEmbers,
    pineappleSkin,
    pineappleCrownCross,
    pineappleBaseCross,
    plantBirdOfParadise,
    plantBromeliad,
    plantFernBush,
    plantFlowerVine,
    plantPalmFrond,
    plantFanPalm,
    plantDracaena,
    plantMonsteraCross,
    plantHibiscusRed,
    plantAlocasiaCross,
    plantBananaLeaf,
    plantGingerTorch,
    skyNoon,
    skySunset,
    skyNight,
    barSignTikiMask,
    barSignHibiscusPink,
    barLeiGarland,
    barSurfboard,
    barMugHulaTan,
    barMugBrownRedRim,
    barMugMosaic,
    barScorpionBowl,
    barTikiAshtray,
    barBowlsPastel,
    barGlassDrink,
    barCupBlueUmbrella,
    barGreenBlender,
    barOpticsRack,
    barMiniHut,
    barReedMat,
    barBurlapWrap,
    barOrbLamp,
    barNeonGreen,
    barPosterVintage,
    barPosterHotrod,
    barBottleAmberRed,
    barRedTin,
    barHawaiianFabric,
    barBottleSpiced,
    barBottleDarkrum,
    barBottleCoconut,
    barWaterBottle,
    barHighballMint,
    barWoodenTray,
    glowSprite,
    mistSprite,
    dispose: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
