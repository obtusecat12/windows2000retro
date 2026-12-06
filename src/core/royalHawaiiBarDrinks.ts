export type RoyalBarDrinkId = 'vicious-virgin' | 'rain-killer' | 'otea';

export interface RoyalBarDrinkSpec {
  id: RoyalBarDrinkId;
  menuTitle: string;
  nameZh: string;
  description: string;
  price: string;
  cutoutUrl: string;
  modelUrl: string;
  /** Target height of the cocktail in Three.js world units on the bar counter */
  modelHeight: number;
  /** Position on the bar countertop in bar-local normalized space (x: along counter width, z: depth) */
  counterOffsetX: number;
  counterOffsetZ: number;
  /** Initial Y rotation (radians) so the best garnish side faces the guest */
  rotationY: number;
  /** Subtle warm refraction caustic tint under the glass foot */
  causticHex: number;
  /** Layout alignment inside the Trader Vic's Exotic Drinks menu board */
  menuAlign: 'image-right' | 'image-left';
  /** Relative visual height of the cutout illustration in the menu board (px) */
  cutoutHeightPx: number;
}

/**
 * Exact 3 cocktails from the vintage Trader Vic's "EXOTIC DRINKS" Hawaii menu
 * paired with their retopologized, Cycles-baked PS2 GLB assets and painted cutouts.
 */
export const ROYAL_BAR_DRINKS: RoyalBarDrinkSpec[] = [
  {
    id: 'vicious-virgin',
    menuTitle: 'VICIOUS VIRGIN',
    nameZh: '维吉斯维珍',
    description:
      "Innocent as a babe in the woods, who's grown up. A giant snifter of rum and fruit juices.",
    price: '3.00',
    cutoutUrl: '/assets/royal-hawaii/vicious-virgin.png',
    modelUrl: '/models/royal-hawaii/vicious_virgin_ps2.glb',
    modelHeight: 0.96,
    counterOffsetX: -1.16,
    counterOffsetZ: 0.72,
    rotationY: 0.22,
    causticHex: 0xffa63e,
    menuAlign: 'image-right',
    cutoutHeightPx: 86,
  },
  {
    id: 'rain-killer',
    menuTitle: 'RAIN KILLER',
    nameZh: '雨夜杀手',
    description:
      'A blend of rum and tropical fruits. Guarantees sunshine on a rainy day.',
    price: '3.00',
    cutoutUrl: '/assets/royal-hawaii/rain-killer.png',
    modelUrl: '/models/royal-hawaii/rain_killer_ps2.glb',
    modelHeight: 1.08,
    counterOffsetX: -0.08,
    counterOffsetZ: 0.76,
    rotationY: -0.16,
    causticHex: 0xff5442,
    menuAlign: 'image-left',
    cutoutHeightPx: 94,
  },
  {
    id: 'otea',
    menuTitle: 'OTEA',
    nameZh: '乌龙特调',
    description:
      'Our newest original, a blending of rum, fruit juices, with a touch of vanilla.',
    price: '3.00',
    cutoutUrl: '/assets/royal-hawaii/otea.png',
    modelUrl: '/models/royal-hawaii/otea_ps2.glb',
    modelHeight: 1.05,
    counterOffsetX: 1.0,
    counterOffsetZ: 0.72,
    rotationY: -0.28,
    causticHex: 0xffcf46,
    menuAlign: 'image-right',
    cutoutHeightPx: 92,
  },
];

export function getRoyalBarDrink(id: RoyalBarDrinkId): RoyalBarDrinkSpec {
  return ROYAL_BAR_DRINKS.find((drink) => drink.id === id) ?? ROYAL_BAR_DRINKS[0];
}
