/**
 * Wedding card color themes and print paper specifications.
 */
(function (global) {
  "use strict";

  global.WEDDING_THEMES = {
    maroon: {
      id: "maroon",
      name: "Royal Maroon & Gold",
      bg: "#FAF7F2",
      cardBg: "#FFFFFF",
      softBg: "#F4EDE3",
      primary: "#6B1D2F",
      primaryDark: "#4F1321",
      accent: "#C59B27",
      accentSoft: "#E7D5A3",
      text: "#241B1E",
      muted: "#66585C"
    },
    emerald: {
      id: "emerald",
      name: "Emerald & Ivory",
      bg: "#F6F9F7",
      cardBg: "#FFFFFF",
      softBg: "#EAF2ED",
      primary: "#14533C",
      primaryDark: "#0D3B2A",
      accent: "#C29B38",
      accentSoft: "#DFD2A9",
      text: "#18241E",
      muted: "#53665D"
    },
    blush: {
      id: "blush",
      name: "Blush Rose & Gold",
      bg: "#FDF7F5",
      cardBg: "#FFFFFF",
      softBg: "#F8EAE6",
      primary: "#8D3B4C",
      primaryDark: "#6A2735",
      accent: "#C59360",
      accentSoft: "#EBD5C0",
      text: "#2B1F22",
      muted: "#6E5A5E"
    },
    classic: {
      id: "classic",
      name: "Classic Noir & Gold",
      bg: "#F5F5F4",
      cardBg: "#FFFFFF",
      softBg: "#EFECE6",
      primary: "#1F1F24",
      primaryDark: "#101014",
      accent: "#B8922E",
      accentSoft: "#E3D6B4",
      text: "#1F1F24",
      muted: "#5E5E66"
    }
  };

  global.PRINT_FORMATS = {
    a5: {
      id: "a5",
      name: "A5 Table Tent",
      subtitle: "148 × 210 mm",
      widthMm: 148,
      heightMm: 210,
      widthPx: 1748,
      heightPx: 2480
    },
    a4: {
      id: "a4",
      name: "A4 Reception Standee",
      subtitle: "210 × 297 mm",
      widthMm: 210,
      heightMm: 297,
      widthPx: 2480,
      heightPx: 3508
    },
    card4x6: {
      id: "card4x6",
      name: "4×6\" Invite Card",
      subtitle: "102 × 152 mm",
      widthMm: 101.6,
      heightMm: 152.4,
      widthPx: 1200,
      heightPx: 1800
    },
    // Long venue banners (flex prints are made at 75–100 DPI; keeps canvases under
    // the ~16.7M px mobile Safari limit while the QR stays pixel-sharp).
    banner25x6: {
      id: "banner25x6",
      kind: "banner",
      name: "Long Banner 2.5×6 ft",
      subtitle: "76 × 183 cm",
      widthMm: 762,
      heightMm: 1829,
      widthPx: 2550,
      heightPx: 6121
    },
    banner2x5: {
      id: "banner2x5",
      kind: "banner",
      name: "Long Banner 2×5 ft",
      subtitle: "61 × 152 cm",
      widthMm: 610,
      heightMm: 1524,
      widthPx: 2402,
      heightPx: 6000
    },
    rollup: {
      id: "rollup",
      kind: "banner",
      name: "Roll-up Banner",
      subtitle: "85 × 200 cm",
      widthMm: 850,
      heightMm: 2000,
      widthPx: 2510,
      heightPx: 5906
    }
  };
})(window);
