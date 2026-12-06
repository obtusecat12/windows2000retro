import React from 'react';
import { ROYAL_BAR_DRINKS, RoyalBarDrinkId } from '../../core/royalHawaiiBarDrinks';

interface RoyalHawaiiMenuAppProps {
  selectedDrinkId: RoyalBarDrinkId;
  onSelectDrink: (id: RoyalBarDrinkId) => void;
}

const PAPER_NOISE_BG =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='120' height='120' filter='url(%23n)' opacity='0.11'/%3E%3C/svg%3E\")";

const DARK_BOARD_GRAIN_BG =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.72' numOctaves='4' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)' opacity='0.14'/%3E%3C/svg%3E\")";

export const RoyalHawaiiMenuApp: React.FC<RoyalHawaiiMenuAppProps> = ({
  selectedDrinkId,
  onSelectDrink,
}) => {
  return (
    <div
      className="w-full h-full flex flex-col select-none overflow-hidden bg-[#181715]"
      style={{
        fontFamily: "'Helvetica Neue', 'Arial Narrow', Arial, sans-serif",
      }}
      data-testid="royal-hawaii-menu-window"
    >
      {/* Outer vintage parchment trim */}
      <div className="flex-1 min-h-0 flex flex-col border-[3px] border-[#ece4d1] bg-[#1b1a18] overflow-hidden">
        {/* Vintage Cream Header Banner — faithful to Trader Vic's "EXOTIC DRINKS" Hawaii menu */}
        <header
          className="relative shrink-0 px-2.5 pt-1 pb-1 text-center border-b-[3px] border-[#c83a2c]"
          style={{
            backgroundColor: '#f3ede0',
            backgroundImage: `${PAPER_NOISE_BG}, radial-gradient(ellipse at 50% 35%, rgba(255,252,244,0.8) 0%, rgba(232,221,197,0.72) 100%)`,
            boxShadow: 'inset 0 0 0 2px #f3ede0, inset 0 0 0 3.5px #d45849',
          }}
        >
          {/* Decorative top hairline rule */}
          <div className="w-full h-[1px] bg-[#d45849]/70 mb-0.5" />

          {/* Distressed Condensed Vermilion-Red "EXOTIC DRINKS" + Botanical Green "TRADER VIC'S" */}
          <svg
            viewBox="0 0 300 84"
            className="w-full h-auto block mx-auto max-w-[248px]"
            role="img"
            aria-label="EXOTIC DRINKS - Created by our Bartenders for TRADER VIC'S in Hawaii only..."
          >
            <defs>
              <filter id="vintagePrintRough" x="-3%" y="-3%" width="106%" height="106%">
                <feTurbulence
                  type="fractalNoise"
                  baseFrequency="0.14"
                  numOctaves="2"
                  seed="7"
                  result="noise"
                />
                <feDisplacementMap
                  in="SourceGraphic"
                  in2="noise"
                  scale="1.15"
                  xChannelSelector="R"
                  yChannelSelector="G"
                />
              </filter>
            </defs>

            {/* EXOTIC DRINKS tall condensed vermilion woodblock display header */}
            <g filter="url(#vintagePrintRough)">
              <text
                x="150"
                y="31"
                textAnchor="middle"
                fill="#cc3a2b"
                fontFamily="Impact, 'Arial Narrow', 'Haettenschweiler', 'Helvetica Condensed', sans-serif"
                fontWeight="900"
                fontSize="39"
                letterSpacing="1.2"
                textLength="274"
                lengthAdjust="spacingAndGlyphs"
              >
                EXOTIC DRINKS
              </text>
            </g>

            {/* Sub-caption */}
            <text
              x="150"
              y="43"
              textAnchor="middle"
              fill="#332e27"
              fontFamily="Georgia, 'Times New Roman', serif"
              fontSize="8.6"
              fontWeight="600"
              letterSpacing="0.35"
            >
              Created by our Bartenders for
            </text>

            {/* TRADER VIC'S botanical tiki-green engraved serif logotype */}
            <g filter="url(#vintagePrintRough)">
              <text
                x="150"
                y="67"
                textAnchor="middle"
                fill="#4e9445"
                stroke="#2f6629"
                strokeWidth="0.55"
                fontFamily="Georgia, 'Palatino Linotype', 'Book Antiqua', serif"
                fontWeight="700"
                fontSize="25"
                letterSpacing="1.6"
                textLength="226"
                lengthAdjust="spacingAndGlyphs"
              >
                TRADER VIC&apos;S
              </text>
              <text
                x="150"
                y="66.4"
                textAnchor="middle"
                fill="none"
                stroke="#c7e4b9"
                strokeWidth="0.45"
                strokeOpacity="0.65"
                fontFamily="Georgia, 'Palatino Linotype', 'Book Antiqua', serif"
                fontWeight="700"
                fontSize="25"
                letterSpacing="1.6"
                textLength="226"
                lengthAdjust="spacingAndGlyphs"
              >
                TRADER VIC&apos;S
              </text>
            </g>

            {/* "in Hawaii only..." italic caption */}
            <text
              x="150"
              y="80"
              textAnchor="middle"
              fill="#2e2923"
              fontFamily="Georgia, 'Times New Roman', serif"
              fontStyle="italic"
              fontSize="9.2"
              letterSpacing="0.4"
            >
              in Hawaii only...
            </text>
          </svg>

          {/* Red/gold bottom double rule reminiscent of the original folder hinge */}
          <div className="mt-0.5 flex items-center justify-center gap-1.5">
            <span className="h-[1px] flex-1 bg-[#d45849]/75" />
            <span className="w-1.5 h-1.5 rotate-45 bg-[#c83a2c]" />
            <span className="h-[1px] flex-1 bg-[#d45849]/75" />
          </div>
        </header>

        {/* Weathered Matte Charcoal-Black Menu Board */}
        <div
          className="relative flex-1 min-h-0 flex flex-col justify-between px-2.5 py-1.5"
          style={{
            backgroundColor: '#191816',
            backgroundImage: `${DARK_BOARD_GRAIN_BG}, radial-gradient(circle at 22% 18%, rgba(255,244,218,0.06) 0%, transparent 45%), radial-gradient(circle at 80% 78%, rgba(255,234,200,0.05) 0%, transparent 48%), linear-gradient(180deg, rgba(16,15,13,0.4) 0%, rgba(28,26,23,0.15) 50%, rgba(12,11,10,0.5) 100%)`,
          }}
        >
          {/* Subtle vintage worn-crease center sheen */}
          <div
            className="pointer-events-none absolute inset-x-0 top-1/2 h-[1px] opacity-15"
            style={{
              background:
                'linear-gradient(90deg, transparent 0%, #e7dec8 18%, #e7dec8 82%, transparent 100%)',
            }}
          />

          <div className="relative z-10 flex-1 flex flex-col justify-evenly">
            {ROYAL_BAR_DRINKS.map((drink) => {
              const isSelected = drink.id === selectedDrinkId;
              const isImageRight = drink.menuAlign === 'image-right';

              return (
                <button
                  key={drink.id}
                  type="button"
                  data-testid={`menu-drink-${drink.id}`}
                  aria-pressed={isSelected}
                  onClick={() => onSelectDrink(drink.id)}
                  className={`group relative w-full text-left flex items-center gap-1.5 px-2 py-0.5 transition-all duration-150 cursor-pointer focus:outline-none ${
                    isImageRight ? 'flex-row' : 'flex-row-reverse'
                  }`}
                  style={{
                    background: isSelected
                      ? 'radial-gradient(ellipse at center, rgba(226,184,104,0.16) 0%, rgba(204,58,43,0.08) 58%, transparent 100%)'
                      : 'transparent',
                  }}
                >
                  {/* Subtle vintage gold/vermilion hairline marker on active drink */}
                  {isSelected && (
                    <span
                      className="pointer-events-none absolute inset-y-1.5 w-[2px] bg-[#d84836]"
                      style={{
                        left: isImageRight ? 0 : undefined,
                        right: isImageRight ? undefined : 0,
                        boxShadow: '0 0 6px rgba(216,72,54,0.7)',
                      }}
                    />
                  )}

                  {/* Editorial Typography Column */}
                  <div
                    className={`flex-1 min-w-0 flex flex-col ${
                      isImageRight ? 'items-end text-right pr-1' : 'items-start text-left pl-1'
                    }`}
                  >
                    <div
                      className={`font-bold uppercase tracking-[0.04em] leading-[1.05] transition-colors ${
                        isSelected
                          ? 'text-[#f8dc98]'
                          : 'text-[#efe8d8] group-hover:text-[#f8e4b2]'
                      }`}
                      style={{
                        fontFamily:
                          "Impact, 'Arial Narrow', 'Helvetica Condensed', 'Franklin Gothic Medium', sans-serif",
                        fontSize: '14.5px',
                        textShadow: isSelected
                          ? '0 0 8px rgba(242,191,92,0.35)'
                          : '0 1px 1px rgba(0,0,0,0.8)',
                      }}
                    >
                      {drink.menuTitle}
                    </div>

                    <p
                      className="mt-0.5 text-[#d5cebe] leading-[1.24]"
                      style={{
                        fontFamily: "'Helvetica Neue', 'Arial Narrow', Arial, sans-serif",
                        fontSize: '10px',
                        maxWidth: '156px',
                      }}
                    >
                      {drink.description}
                    </p>

                    <div
                      className={`mt-0.5 font-bold tracking-[0.04em] ${
                        isSelected ? 'text-[#f5c86b]' : 'text-[#efe7d6]'
                      }`}
                      style={{
                        fontFamily: "Georgia, 'Times New Roman', serif",
                        fontSize: '13px',
                      }}
                    >
                      {drink.price}
                    </div>
                  </div>

                  {/* Hand-Painted Cocktail Cutout */}
                  <div className="shrink-0 w-[104px] flex items-center justify-center relative">
                    <div
                      className={`pointer-events-none absolute inset-1 rounded-full transition-opacity duration-200 ${
                        isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-60'
                      }`}
                      style={{
                        background:
                          'radial-gradient(circle, rgba(255,214,132,0.22) 0%, rgba(255,148,72,0.06) 55%, transparent 72%)',
                      }}
                    />
                    <img
                      src={drink.cutoutUrl}
                      alt={drink.menuTitle}
                      draggable={false}
                      className={`relative z-10 w-auto object-contain transition-transform duration-200 ${
                        isSelected
                          ? 'scale-[1.06] -translate-y-0.5'
                          : 'group-hover:scale-[1.04] group-hover:-translate-y-0.5'
                      }`}
                      style={{
                        height: `${drink.cutoutHeightPx}px`,
                        filter: isSelected
                          ? 'drop-shadow(0 4px 8px rgba(0,0,0,0.82)) drop-shadow(0 0 6px rgba(245,204,118,0.28))'
                          : 'drop-shadow(0 4px 7px rgba(0,0,0,0.78))',
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Subtle vintage footer stamp */}
          <div className="relative z-10 pt-1 border-t border-[#ece4d1]/15 flex items-center justify-between text-[9px] tracking-[0.06em] text-[#a79f8f] italic shrink-0">
            <span style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}>
              Royal Hawaiian Bar
            </span>
            <span className="not-italic uppercase text-[#c9bfa9]/85">
              Select to Pan View
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
