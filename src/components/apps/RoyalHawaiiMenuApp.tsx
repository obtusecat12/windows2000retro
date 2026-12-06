import React from 'react';
import type { RoyalBarDrinkId } from '../../core/royalHawaiiBarDrinks';

interface RoyalHawaiiMenuAppProps {
  selectedDrinkId: RoyalBarDrinkId;
  onSelectDrink: (id: RoyalBarDrinkId) => void;
}

interface DrinkHotspot {
  id: RoyalBarDrinkId;
  label: string;
  /** Exact percentage bounding box on the 320x496 vintage scanned Trader Vic's menu JPEG */
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
  /** Subtle vintage ink arrow anchor beside the drink title */
  markerLeftPct: number;
  markerTopPct: number;
}

const DRINK_HOTSPOTS: DrinkHotspot[] = [
  {
    id: 'vicious-virgin',
    label: 'VICIOUS VIRGIN - 3.00',
    leftPct: 6,
    topPct: 30.8,
    widthPct: 86,
    heightPct: 26.5,
    markerLeftPct: 16.5,
    markerTopPct: 34.4,
  },
  {
    id: 'rain-killer',
    label: 'RAIN KILLER - 3.00',
    leftPct: 3,
    topPct: 61.5,
    widthPct: 63,
    heightPct: 35.5,
    markerLeftPct: 5.5,
    markerTopPct: 73.2,
  },
  {
    id: 'otea',
    label: 'OTEA - 3.00',
    leftPct: 65,
    topPct: 51.5,
    widthPct: 33,
    heightPct: 46.5,
    markerLeftPct: 76.5,
    markerTopPct: 52.8,
  },
];

export const RoyalHawaiiMenuApp: React.FC<RoyalHawaiiMenuAppProps> = ({
  selectedDrinkId,
  onSelectDrink,
}) => {
  return (
    <div
      className="w-full h-full bg-[#1f1d19] select-none overflow-hidden flex items-center justify-center"
      data-testid="royal-hawaii-menu-window"
    >
      {/* Authentic 1960s Trader Vic's Exotic Drinks scanned menu page (320x496 aspect ratio) */}
      <div className="relative w-full h-full overflow-hidden bg-[#1f1d19]">
        <img
          src="/assets/royal-hawaii/exotic-drinks-menu.jpg"
          alt="Trader Vic's Exotic Drinks Hawaii Menu"
          draggable={false}
          className="w-full h-full object-fill block"
        />

        {/* Pixel-accurate interactive hotspots directly over the printed drink entries */}
        {DRINK_HOTSPOTS.map((spot) => {
          const isSelected = spot.id === selectedDrinkId;
          return (
            <button
              key={spot.id}
              type="button"
              data-testid={`menu-drink-${spot.id}`}
              aria-label={spot.label}
              aria-pressed={isSelected}
              onClick={() => onSelectDrink(spot.id)}
              className="group absolute cursor-pointer focus:outline-none transition-colors duration-100"
              style={{
                left: `${spot.leftPct}%`,
                top: `${spot.topPct}%`,
                width: `${spot.widthPct}%`,
                height: `${spot.heightPct}%`,
                background: 'transparent',
                border: 'none',
              }}
            >
              {/* Hover-only faint vintage paper highlight */}
              <span className="pointer-events-none absolute inset-0 bg-[#f4ead4]/0 group-hover:bg-[#f4ead4]/[0.05] transition-colors" />
            </button>
          );
        })}

        {/* Subtle vintage letterpress vermilion pointer next to the active drink title */}
        {DRINK_HOTSPOTS.map((spot) =>
          spot.id === selectedDrinkId ? (
            <span
              key={`marker-${spot.id}`}
              aria-hidden="true"
              className="pointer-events-none absolute text-[#d65a44] font-bold leading-none"
              style={{
                left: `${spot.markerLeftPct}%`,
                top: `${spot.markerTopPct}%`,
                fontSize: '11px',
                textShadow: '0 1px 1px rgba(0,0,0,0.85)',
              }}
            >
              ▸
            </span>
          ) : null
        )}
      </div>
    </div>
  );
};
