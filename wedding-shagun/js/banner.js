/**
 * Shagun Banner Maker (guest.html?poster=1)
 * Long venue banners / A4 standee with editable names & UPI ID,
 * downloadable as Photo (JPG), PDF (exact print size), or QR only.
 */
(function (global) {
  "use strict";

  const STORAGE_KEY = "shader7_wedding_shagun_banner_v1";

  // dpi is capped per size so the canvas stays under ~16.7M px (iPhone Safari limit).
  const SIZES = {
    banner25x6: { id: "banner25x6", name: "Long Banner 2.5 × 6 ft", sub: "76 × 183 cm flex", wMm: 762, hMm: 1829, dpi: 85 },
    rollup: { id: "rollup", name: "Roll-up Banner", sub: "85 × 200 cm", wMm: 850, hMm: 2000, dpi: 75 },
    banner2x5: { id: "banner2x5", name: "Long Banner 2 × 5 ft", sub: "61 × 152 cm flex", wMm: 610, hMm: 1524, dpi: 100 },
    a4: { id: "a4", name: "A4 Table Standee", sub: "21 × 29.7 cm", wMm: 210, hMm: 297, dpi: 300 }
  };

  const upi = global.UpiHelper;
  let cfg = {};
  let siteUrl = "";
  let state = {};

  function $(id) {
    return document.getElementById(id);
  }

  function cssVar(name, fallback) {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fallback;
  }

  function pixelSize(size) {
    return {
      w: Math.round((size.wMm / 25.4) * size.dpi),
      h: Math.round((size.hMm / 25.4) * size.dpi)
    };
  }

  /** Shared sites (shader7.com) turn off the "Shagun Page" QR: it would point at the demo page. */
  function websiteAllowed() {
    return cfg.bannerAllowWebsiteMode !== false;
  }

  function loadState() {
    const defaults = {
      names: cfg.coupleNames || "",
      meta: [cfg.weddingDate, cfg.venue].filter(Boolean).join(" • "),
      upiId: cfg.upiId || "",
      mode: websiteAllowed() ? cfg.bannerDefaultMode || "website" : "direct",
      sizeId: "banner25x6",
      showUpi: true,
      templateId: DEFAULT_TEMPLATE,
      footer: DEFAULT_CLOSING
    };
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (saved && typeof saved === "object") {
        const merged = { ...defaults, ...saved };
        if (!SIZES[merged.sizeId]) merged.sizeId = defaults.sizeId;
        if (!TEMPLATE_MAP[merged.templateId]) merged.templateId = DEFAULT_TEMPLATE;
        if (typeof merged.footer !== "string") merged.footer = DEFAULT_CLOSING;
        if (merged.mode !== "direct") merged.mode = "website";
        if (!websiteAllowed()) merged.mode = "direct";
        return merged;
      }
    } catch (_) {
      // ignore
    }
    return defaults;
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {
      // ignore
    }
  }

  /** The UPI ID that actually receives money for the current QR. */
  function receivingUpi() {
    return state.mode === "website" ? cfg.upiId : String(state.upiId || "").trim();
  }

  function qrPayload() {
    if (state.mode === "website") return siteUrl;
    return upi.buildUpiUri({
      upiId: String(state.upiId || "").trim(),
      payeeName: state.names || cfg.payeeName,
      currency: "INR",
      notePrefix: cfg.defaultNotePrefix || "Wedding Shagun"
    });
  }

  function problems() {
    const list = [];
    if (!String(state.names || "").trim()) list.push("Enter the couple's names.");
    const id = receivingUpi();
    if (!upi.isValidUpiId(id) || upi.isPlaceholderUpi(id)) list.push("Enter a valid UPI ID (like 9876543210@ybl).");
    return list;
  }

  /* ---------- Drawing ---------- */

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function fitSize(ctx, text, maxWidth, template, start, min) {
    let size = start;
    ctx.font = template(size);
    while (ctx.measureText(text).width > maxWidth && size > min) {
      size *= 0.96;
      ctx.font = template(size);
    }
    return size;
  }

  function drawOrnament(ctx, cx, cy, halfWidth, color, u) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = Math.max(1, 3 * u);
    ctx.beginPath();
    ctx.moveTo(cx - halfWidth, cy);
    ctx.lineTo(cx - 22 * u, cy);
    ctx.moveTo(cx + 22 * u, cy);
    ctx.lineTo(cx + halfWidth, cy);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, cy - 13 * u);
    ctx.lineTo(cx + 13 * u, cy);
    ctx.lineTo(cx, cy + 13 * u);
    ctx.lineTo(cx - 13 * u, cy);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawCorner(ctx, x, y, dx, dy, len, color, u) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = Math.max(1, 5 * u);
    ctx.beginPath();
    ctx.moveTo(x, y + dy * len);
    ctx.lineTo(x, y);
    ctx.lineTo(x + dx * len, y);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + dx * len * 0.3, y + dy * len * 0.3, 6 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawQr(ctx, payload, x, y, size) {
    const qr = global.qrcode(0, "M");
    qr.addData(payload);
    qr.make();
    const n = qr.getModuleCount();
    const quiet = 3; // white frame adds the rest of the quiet zone
    const cell = size / (n + quiet * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x, y, size, size);
    ctx.fillStyle = "#111111";
    for (let r = 0; r < n; r += 1) {
      for (let c = 0; c < n; c += 1) {
        if (!qr.isDark(r, c)) continue;
        const px = Math.floor(x + (c + quiet) * cell);
        const py = Math.floor(y + (r + quiet) * cell);
        const nx = Math.floor(x + (c + quiet + 1) * cell);
        const ny = Math.floor(y + (r + quiet + 1) * cell);
        ctx.fillRect(px, py, Math.max(1, nx - px), Math.max(1, ny - py));
      }
    }
  }

  /** Build the banner content from the banner-maker page state. */
  function stateOptions() {
    const names = String(state.names || "").trim() || "Bride & Groom";
    const direct = state.mode === "direct";
    return {
      names,
      meta: String(state.meta || "").trim(),
      direct,
      payload: qrPayload(),
      showUpi: state.showUpi || direct,
      upiText: `UPI ID: ${receivingUpi() || "—"}`,
      heading: direct ? "" : cfg.posterHeading,
      sub: direct ? "" : cfg.posterSubheading,
      template: state.templateId,
      footer: state.footer
    };
  }

  function render(canvas, W, H) {
    return drawBanner(canvas, W, H, stateOptions());
  }

  /* ---------- Templates: 12 palettes × 5 designs = 60 ---------- */

  const PALETTES = [
    { id: "maroon", name: "Royal Maroon", deep: "#6B1D2F", accent: "#C59B27", accentSoft: "#E7D5A3", tint: "#FBF6EE", ink: "#241B1E", muted: "#66585C" },
    { id: "emerald", name: "Emerald Ivory", deep: "#14533C", accent: "#C29B38", accentSoft: "#DFD2A9", tint: "#F3F8F4", ink: "#18241E", muted: "#53665D" },
    { id: "blush", name: "Blush Rose", deep: "#8D3B4C", accent: "#C59360", accentSoft: "#EBD5C0", tint: "#FDF4F1", ink: "#2B1F22", muted: "#6E5A5E" },
    { id: "noir", name: "Classic Noir", deep: "#1F1F24", accent: "#B8922E", accentSoft: "#E3D6B4", tint: "#F7F6F3", ink: "#1F1F24", muted: "#5E5E66" },
    { id: "royalblue", name: "Royal Blue", deep: "#1D3A8A", accent: "#C9A227", accentSoft: "#E6D7A0", tint: "#F3F6FC", ink: "#18203A", muted: "#55607A" },
    { id: "saffron", name: "Saffron Marigold", deep: "#B4480C", accent: "#E0A21B", accentSoft: "#F4DA9A", tint: "#FFF7EC", ink: "#2E1A0E", muted: "#74584A" },
    { id: "peacock", name: "Peacock Teal", deep: "#0E5E6F", accent: "#C79A2E", accentSoft: "#E2D3A6", tint: "#F0F8F9", ink: "#13262B", muted: "#4E6870" },
    { id: "lavender", name: "Lavender Dream", deep: "#5B3F8C", accent: "#B8956A", accentSoft: "#E2D2BE", tint: "#F7F3FC", ink: "#241C33", muted: "#645A75" },
    { id: "mehendi", name: "Mehendi Green", deep: "#4F6B1F", accent: "#C0902C", accentSoft: "#E3D3A1", tint: "#F7F9EF", ink: "#1F2612", muted: "#5E6650" },
    { id: "sindoor", name: "Sindoor Red", deep: "#A3161F", accent: "#D4A12A", accentSoft: "#F0D9A0", tint: "#FFF5F2", ink: "#2A1013", muted: "#70504F" },
    { id: "ranipink", name: "Rani Pink", deep: "#A0185C", accent: "#D2A33A", accentSoft: "#F0DBA6", tint: "#FFF3F8", ink: "#2C1020", muted: "#715163" },
    { id: "navy", name: "Midnight Navy", deep: "#14213D", accent: "#D4AF37", accentSoft: "#EBDCA8", tint: "#F4F6FA", ink: "#121A2E", muted: "#56607A" }
  ];

  const STYLES = [
    { id: "classic", name: "Classic Frame" },
    { id: "band", name: "Royal Bands" },
    { id: "mandala", name: "Mandala" },
    { id: "arch", name: "Temple Arch" },
    { id: "night", name: "Night Sky" }
  ];

  const TEMPLATES = [];
  STYLES.forEach((style) => {
    PALETTES.forEach((palette) => {
      TEMPLATES.push({ id: `${style.id}-${palette.id}`, name: `${palette.name} · ${style.name}`, style: style.id, palette });
    });
  });
  const TEMPLATE_MAP = Object.fromEntries(TEMPLATES.map((t) => [t.id, t]));
  const DEFAULT_TEMPLATE = "classic-maroon";
  const DEFAULT_CLOSING = "With love and gratitude";

  /* ---------- 100 closing-line suggestions ---------- */

  const CLOSING_LINES = [
    { group: "Classic thank-you", lines: [
      "With love and gratitude", "Thank you for blessing our new beginning", "Your blessings mean the world to us",
      "With heartfelt thanks for your love", "Grateful for your presence and prayers", "Two hearts, one journey, endless thanks",
      "Thank you for being part of our story", "Blessed to celebrate with you", "Your love is our greatest gift",
      "With warm wishes and grateful hearts", "Thank you for showering us with love", "Forever grateful for your blessings",
      "Thank you for making our day special", "Love, laughter and happily ever after", "With joy and gratitude, always",
      "Thank you for celebrating our union", "Your wishes light up our new home", "Bless us as we begin forever",
      "Gratefully yours, today and always", "Thank you for your love and support", "Here's to love, family and forever",
      "Your presence made our day complete", "Thank you from the bottom of our hearts", "Together forever, thankful always",
      "With love from the newlyweds", "Thank you for your kind blessings", "A new chapter, written with your love",
      "Grateful hearts, happy beginnings", "Thank you for walking with us into forever", "Cherishing your blessings forever"
    ] },
    { group: "From the families", lines: [
      "From our families to yours, thank you", "With love from both our families", "Two families, one celebration, many thanks",
      "Thank you for blessing our family", "Our families are grateful for your love", "With the blessings of our elders",
      "Thank you for being family to us", "Your love makes our family bigger", "With gratitude from the bride's & groom's families",
      "Thank you for joining our family celebration", "Bound by love, blessed by you", "Family, friends and forever — thank you",
      "Our hearts are full because of you", "Thank you for the love you bring", "Blessed with family, friends and you"
    ] },
    { group: "Hinglish", lines: [
      "Aapka pyaar aur aashirwad hi hamara shagun hai", "Dil se dhanyavaad", "Aapke aashirwad ke saath nayi shuruaat",
      "Shukriya, hamare khaas din ka hissa banne ke liye", "Pyaar aur aashirwad ke liye dil se shukriya", "Aapki duaon se roshan hamari zindagi",
      "Saath nibhaane ka vaada, aashirwad aapka", "Hamesha aabhaari rahenge", "Aapka aashirwad, hamari taakat",
      "Shubh vivah, shubh aashirwad", "Do dil, ek safar, aapka aashirwad", "Aapki muskaan, hamara shagun",
      "Pyaar se bhara shukriya", "Nayi zindagi, purane rishte, dher saara pyaar", "Aashirwad dete rahiye"
    ] },
    { group: "हिन्दी", lines: [
      "आपके आशीर्वाद के लिए हार्दिक धन्यवाद", "आपका प्यार ही हमारा शगुन है", "प्रेम और आभार सहित",
      "शुभ विवाह, शुभ आशीर्वाद", "आपकी दुआओं से नई शुरुआत", "सदा आभारी रहेंगे",
      "आपका आशीर्वाद, हमारी खुशियाँ", "दिल से शुक्रिया", "दो दिल, एक सफ़र, आपका आशीर्वाद",
      "आपके स्नेह के लिए धन्यवाद", "नए जीवन की शुभ शुरुआत", "आपकी उपस्थिति हमारा सौभाग्य है",
      "आशीर्वाद बनाए रखें", "प्यार भरा धन्यवाद", "परिवार सहित हार्दिक आभार"
    ] },
    { group: "Blessings & prayers", lines: [
      "May God bless this sacred union", "With the blessings of the divine", "Shubh Vivah — blessed by your prayers",
      "With Ganesh ji's blessings and yours, thank you", "Saat phere, saat vachan, endless thanks", "With Waheguru's grace and your blessings",
      "By God's grace and your love", "Blessed by the heavens, thankful to you", "May this bond be blessed forever",
      "With divine grace and your good wishes"
    ] },
    { group: "Fun & modern", lines: [
      "Thanks for the love (and the Shagun)!", "Scan, bless, and dance with us!", "No envelopes needed — just love",
      "Shagun sent? You're officially family!", "Thank you for making it rain blessings", "Love is in the air, gratitude too",
      "Officially married, forever thankful", "Just married, very grateful", "Thanks for adding sparkle to our day",
      "Happily ever after starts with you", "You came, you blessed, we're grateful", "Digital Shagun, real love",
      "Swipe right on our thank you", "Eat, dance, bless — thank you!", "Here's to us, and thank you!"
    ] }
  ];

  function hexToRgb(hex) {
    const h = String(hex).replace("#", "");
    const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function rgba(hex, a) {
    const [r, g, b] = hexToRgb(hex);
    return `rgba(${r},${g},${b},${a})`;
  }

  /** Resolve the template (or a theme passed in as colors) into a palette + design. */
  function resolveLook(o) {
    const t = o.template && TEMPLATE_MAP[o.template];
    if (t) return { style: t.style, p: t.palette };
    const c = o.colors || {};
    return {
      style: "classic",
      p: {
        deep: c.maroon || "#6B1D2F",
        accent: c.gold || "#C59B27",
        accentSoft: c.goldLight || "#E7D5A3",
        tint: c.soft || "#F4EDE3",
        ink: c.text || "#241B1E",
        muted: c.muted || "#66585C"
      }
    };
  }

  function drawRosette(ctx, cx, cy, r, color, petals, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = Math.max(1, r * 0.035);
    for (let ring = 0; ring < 3; ring += 1) {
      const rr = r * (1 - ring * 0.3);
      const n = petals + ring * 4;
      for (let i = 0; i < n; i += 1) {
        const a = (i / n) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(cx + Math.cos(a) * rr * 0.62, cy + Math.sin(a) * rr * 0.62, rr * 0.34, rr * 0.13, a, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.98, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function archPath(ctx, x, y, w, h) {
    const r = w / 2;
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + r);
    ctx.arc(x + r, y + r, r, Math.PI, 0);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
  }

  /** Paint background + frame for a design. Returns content area and colours to use. */
  function paintDesign(ctx, W, H, u, style, p) {
    const light = {
      names: p.deep, heading: p.deep, body: p.ink, muted: p.muted, eyebrow: p.accent,
      ornament: p.accent, divider: p.accentSoft, pillBg: rgba(p.accentSoft, 0.35), pillBorder: p.accent, pillText: p.ink,
      qrBorder: p.deep, footer: p.muted
    };
    let top = 120 * u;
    let bottom = H - 120 * u;
    let colors = light;
    let eyebrowInBand = false;
    let footerInBand = false;
    let bandBottomH = 0;

    if (style === "night") {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, p.deep);
      g.addColorStop(1, rgba(p.deep, 0.92));
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      const glow = ctx.createRadialGradient(W / 2, H * 0.18, 10 * u, W / 2, H * 0.18, W * 0.9);
      glow.addColorStop(0, rgba(p.accent, 0.28));
      glow.addColorStop(1, rgba(p.accent, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);
      // little stars
      ctx.fillStyle = rgba(p.accentSoft, 0.55);
      for (let i = 0; i < 70; i += 1) {
        const sx = (Math.sin(i * 12.9898) * 43758.5453) % 1;
        const sy = (Math.sin(i * 78.233) * 12345.678) % 1;
        ctx.beginPath();
        ctx.arc(Math.abs(sx) * W, Math.abs(sy) * H, (1 + (i % 3)) * u * 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      roundRect(ctx, 40 * u, 40 * u, W - 80 * u, H - 80 * u, 46 * u);
      ctx.lineWidth = 8 * u;
      ctx.strokeStyle = p.accent;
      ctx.stroke();
      roundRect(ctx, 62 * u, 62 * u, W - 124 * u, H - 124 * u, 30 * u);
      ctx.lineWidth = 2.5 * u;
      ctx.strokeStyle = rgba(p.accentSoft, 0.7);
      ctx.stroke();
      colors = {
        names: p.accentSoft, heading: p.accent, body: "rgba(255,255,255,0.9)", muted: "rgba(255,255,255,0.72)", eyebrow: p.accent,
        ornament: p.accent, divider: rgba(p.accentSoft, 0.5), pillBg: "rgba(255,255,255,0.1)", pillBorder: p.accent,
        pillText: "#ffffff", qrBorder: p.accent, footer: p.accentSoft
      };
    } else {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = p.tint;
      ctx.fillRect(0, 0, W, H);
      const glow = ctx.createRadialGradient(W / 2, H * 0.14, 10 * u, W / 2, H * 0.3, W);
      glow.addColorStop(0, "rgba(255,255,255,0.95)");
      glow.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);

      if (style === "classic") {
        roundRect(ctx, 40 * u, 40 * u, W - 80 * u, H - 80 * u, 46 * u);
        ctx.lineWidth = 12 * u;
        ctx.strokeStyle = p.accent;
        ctx.stroke();
        roundRect(ctx, 66 * u, 66 * u, W - 132 * u, H - 132 * u, 30 * u);
        ctx.lineWidth = 3 * u;
        ctx.strokeStyle = p.accentSoft;
        ctx.stroke();
        const co = 92 * u;
        const cl = 60 * u;
        drawCorner(ctx, co, co, 1, 1, cl, p.accent, u);
        drawCorner(ctx, W - co, co, -1, 1, cl, p.accent, u);
        drawCorner(ctx, co, H - co, 1, -1, cl, p.accent, u);
        drawCorner(ctx, W - co, H - co, -1, -1, cl, p.accent, u);
      } else if (style === "band") {
        const bandTop = 170 * u;
        bandBottomH = 130 * u;
        ctx.fillStyle = p.deep;
        ctx.fillRect(0, 0, W, bandTop);
        ctx.fillRect(0, H - bandBottomH, W, bandBottomH);
        ctx.fillStyle = p.accent;
        ctx.fillRect(0, bandTop, W, 10 * u);
        ctx.fillRect(0, bandTop + 18 * u, W, 3 * u);
        ctx.fillRect(0, H - bandBottomH - 10 * u, W, 10 * u);
        ctx.fillRect(0, H - bandBottomH - 21 * u, W, 3 * u);
        // scalloped trim under the top band
        ctx.fillStyle = p.deep;
        const sc = 26 * u;
        for (let x = sc / 2; x < W; x += sc * 1.4) {
          ctx.beginPath();
          ctx.arc(x, bandTop + 30 * u, sc / 2, 0, Math.PI);
          ctx.fill();
        }
        ctx.strokeStyle = p.accentSoft;
        ctx.lineWidth = 3 * u;
        ctx.strokeRect(46 * u, bandTop + 70 * u, W - 92 * u, H - bandTop - bandBottomH - 120 * u);
        top = bandTop + 110 * u;
        bottom = H - bandBottomH - 80 * u;
        eyebrowInBand = true;
        footerInBand = true;
      } else if (style === "mandala") {
        drawRosette(ctx, W / 2, top + 210 * u, 420 * u, p.accent, 10, 0.1);
        const rr = 150 * u;
        drawRosette(ctx, 0, 0, rr * 1.6, p.deep, 8, 0.5);
        drawRosette(ctx, W, 0, rr * 1.6, p.deep, 8, 0.5);
        drawRosette(ctx, 0, H, rr * 1.6, p.deep, 8, 0.5);
        drawRosette(ctx, W, H, rr * 1.6, p.deep, 8, 0.5);
        ctx.lineWidth = 9 * u;
        ctx.strokeStyle = p.deep;
        ctx.strokeRect(34 * u, 34 * u, W - 68 * u, H - 68 * u);
        ctx.lineWidth = 3 * u;
        ctx.strokeStyle = p.accent;
        ctx.strokeRect(54 * u, 54 * u, W - 108 * u, H - 108 * u);
        top = 190 * u;
        bottom = H - 190 * u;
      } else if (style === "arch") {
        ctx.fillStyle = p.deep;
        ctx.fillRect(0, 0, W, H);
        const ax = 60 * u;
        const ay = 60 * u;
        const aw = W - 120 * u;
        const ah = H - 120 * u;
        archPath(ctx, ax, ay, aw, ah);
        ctx.fillStyle = p.tint;
        ctx.fill();
        ctx.lineWidth = 10 * u;
        ctx.strokeStyle = p.accent;
        ctx.stroke();
        archPath(ctx, ax + 24 * u, ay + 24 * u, aw - 48 * u, ah - 48 * u);
        ctx.lineWidth = 3 * u;
        ctx.strokeStyle = p.accentSoft;
        ctx.stroke();
        // bead dots along the arch
        ctx.fillStyle = p.accent;
        const r = aw / 2;
        for (let i = 0; i <= 24; i += 1) {
          const a = Math.PI + (i / 24) * Math.PI;
          ctx.beginPath();
          ctx.arc(ax + r + Math.cos(a) * (r + 22 * u), ay + r + Math.sin(a) * (r + 22 * u), 6 * u, 0, Math.PI * 2);
          ctx.fill();
        }
        // kalash-like finial
        ctx.beginPath();
        ctx.arc(W / 2, ay - 4 * u, 18 * u, 0, Math.PI * 2);
        ctx.fill();
        top = ay + r * 0.55;
        bottom = H - 130 * u;
      }
    }
    return { top, bottom, colors, eyebrowInBand, footerInBand, bandBottomH };
  }

  /**
   * Pure banner renderer, shared by the banner maker page and the card maker.
   * o = { names, meta, direct, payload, showUpi, upiText, heading?, sub?, footer?, template? | colors{...} }
   */
  function drawBanner(canvas, W, H, o) {
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    const u = W / 1000;
    const tall = H / W > 1.8;
    const serif = '"Cormorant Garamond", Georgia, "Noto Serif Devanagari", serif';
    const sans = '"Plus Jakarta Sans", Arial, "Noto Sans Devanagari", sans-serif';

    const look = resolveLook(o);
    const names = String(o.names || "").trim() || "Bride & Groom";
    const meta = String(o.meta || "").trim();
    const direct = Boolean(o.direct);
    const heading = o.heading || (direct ? "Send Your Shagun via UPI" : "Send Your Blessings & Shagun");
    const sub = o.sub || (direct ? "Scan with any UPI app to bless the newlyweds" : "Scan to bless the newlyweds via any UPI app");
    const footer = String(o.footer == null ? DEFAULT_CLOSING : o.footer).trim();
    const steps = direct
      ? [["1. Open any UPI app", "GPay, PhonePe, Paytm or BHIM"], ["2. Scan this QR", "Payee: " + (o.payee || names)], ["3. Enter amount & pay", "Your blessings mean the world"]]
      : [["1. Scan QR", "Point your phone camera at this code"], ["2. Pick Shagun", "Choose an amount & add a wish"], ["3. Pay via UPI", "GPay, PhonePe, Paytm or BHIM"]];
    const showUpi = Boolean(o.showUpi);
    const upiText = o.upiText || "";

    const area = paintDesign(ctx, W, H, u, look.style, look.p);
    const col = area.colors;

    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    const maxText = W - 240 * u;
    const eyebrowText = "SUBH VIVAH  •  WEDDING SHAGUN";

    if (area.eyebrowInBand) {
      ctx.fillStyle = look.p.accentSoft;
      ctx.font = `700 ${34 * u}px ${sans}`;
      ctx.fillText(eyebrowText, W / 2, 100 * u);
    }
    if (area.footerInBand && footer) {
      const fsz = fitSize(ctx, footer, maxText, (s) => `italic 600 ${s}px ${serif}`, 46 * u, 22 * u);
      ctx.fillStyle = look.p.accentSoft;
      ctx.font = `italic 600 ${fsz}px ${serif}`;
      ctx.fillText(footer, W / 2, H - area.bandBottomH / 2 + fsz * 0.35);
    }

    const nameSize = fitSize(ctx, names, maxText, (s) => `700 ${s}px ${serif}`, (tall ? 150 : 120) * u, 50 * u);
    const headSize = fitSize(ctx, heading, maxText, (s) => `700 ${s}px ${serif}`, (tall ? 80 : 64) * u, 34 * u);
    const subSize = fitSize(ctx, sub, maxText, (s) => `500 ${s}px ${sans}`, (tall ? 38 : 32) * u, 20 * u);
    const metaSize = meta ? fitSize(ctx, meta, maxText, (s) => `600 ${s}px ${sans}`, (tall ? 40 : 32) * u, 18 * u) : 0;
    const footSize = footer ? fitSize(ctx, footer, maxText, (s) => `italic 600 ${s}px ${serif}`, (tall ? 46 : 38) * u, 20 * u) : 0;

    const blocks = [];
    if (!area.eyebrowInBand) {
      blocks.push({ h: 36 * u, draw: (y) => {
        ctx.fillStyle = col.eyebrow;
        ctx.font = `700 ${30 * u}px ${sans}`;
        ctx.fillText(eyebrowText, W / 2, y + 30 * u);
      } });
    }
    blocks.push({ h: nameSize * 1.02, draw: (y) => {
      ctx.fillStyle = col.names;
      ctx.font = `700 ${nameSize}px ${serif}`;
      ctx.fillText(names, W / 2, y + nameSize * 0.82);
    } });
    if (meta) {
      blocks.push({ h: metaSize * 1.3, draw: (y) => {
        ctx.fillStyle = col.muted;
        ctx.font = `600 ${metaSize}px ${sans}`;
        ctx.fillText(meta, W / 2, y + metaSize);
      } });
    }
    blocks.push({ h: 30 * u, draw: (y) => drawOrnament(ctx, W / 2, y + 15 * u, 220 * u, col.ornament, u) });
    blocks.push({ h: headSize * 1.1, draw: (y) => {
      ctx.fillStyle = col.heading;
      ctx.font = `700 ${headSize}px ${serif}`;
      ctx.fillText(heading, W / 2, y + headSize * 0.85);
    } });
    blocks.push({ h: subSize * 1.4, draw: (y) => {
      ctx.fillStyle = col.body;
      ctx.font = `500 ${subSize}px ${sans}`;
      ctx.fillText(sub, W / 2, y + subSize * 1.05);
    } });
    const qrIndex = blocks.length;
    blocks.push({ h: 0, qr: true });
    if (showUpi) {
      const pillH = (tall ? 78 : 64) * u;
      blocks.push({ h: pillH, draw: (y) => {
        const fs = fitSize(ctx, upiText, maxText - 80 * u, (s) => `700 ${s}px ui-monospace, Consolas, monospace`, (tall ? 40 : 32) * u, 18 * u);
        const pw = Math.min(maxText, ctx.measureText(upiText).width + 90 * u);
        roundRect(ctx, (W - pw) / 2, y, pw, pillH, 18 * u);
        ctx.fillStyle = col.pillBg;
        ctx.fill();
        ctx.lineWidth = 3 * u;
        ctx.strokeStyle = col.pillBorder;
        ctx.stroke();
        ctx.fillStyle = col.pillText;
        ctx.fillText(upiText, W / 2, y + pillH / 2 + fs * 0.36);
      } });
    }
    if (tall) {
      const rowH = 112 * u;
      blocks.push({ h: rowH * 3, draw: (y) => {
        steps.forEach((step, i) => {
          const ry = y + i * rowH;
          ctx.fillStyle = col.heading;
          ctx.font = `700 ${50 * u}px ${sans}`;
          ctx.fillText(step[0], W / 2, ry + 50 * u);
          ctx.fillStyle = col.muted;
          const ds = fitSize(ctx, step[1], maxText, (s) => `500 ${s}px ${sans}`, 34 * u, 20 * u);
          ctx.font = `500 ${ds}px ${sans}`;
          ctx.fillText(step[1], W / 2, ry + 96 * u);
        });
      } });
    } else {
      blocks.push({ h: 120 * u, draw: (y) => {
        ctx.beginPath();
        ctx.moveTo(140 * u, y);
        ctx.lineTo(W - 140 * u, y);
        ctx.lineWidth = 2 * u;
        ctx.strokeStyle = col.divider;
        ctx.stroke();
        const colW = (W - 240 * u) / 3;
        steps.forEach((step, i) => {
          const cx = 120 * u + colW * i + colW / 2;
          ctx.fillStyle = col.heading;
          const ts = fitSize(ctx, step[0], colW - 20 * u, (s) => `700 ${s}px ${sans}`, 30 * u, 16 * u);
          ctx.font = `700 ${ts}px ${sans}`;
          ctx.fillText(step[0], cx, y + 52 * u);
          ctx.fillStyle = col.muted;
          const ds = fitSize(ctx, step[1], colW - 16 * u, (s) => `500 ${s}px ${sans}`, 22 * u, 12 * u);
          ctx.font = `500 ${ds}px ${sans}`;
          ctx.fillText(step[1], cx, y + 92 * u);
        });
      } });
    }
    if (footer && !area.footerInBand) {
      blocks.push({ h: footSize * 1.25, draw: (y) => {
        ctx.fillStyle = col.footer;
        ctx.font = `italic 600 ${footSize}px ${serif}`;
        ctx.fillText(footer, W / 2, y + footSize * 0.95);
      } });
    }

    // Fit the QR into the remaining space, then spread the leftover evenly.
    const top = area.top;
    const bottom = area.bottom;
    const avail = bottom - top;
    const fixed = blocks.reduce((sum, b) => sum + b.h, 0);
    const minGap = (tall ? 30 : 14) * u;
    const gaps = blocks.length - 1;
    const qrMax = (tall ? 0.78 : 0.58) * W;
    const qrSize = Math.max(200 * u, Math.min(qrMax, avail - fixed - minGap * gaps));
    blocks[qrIndex].h = qrSize;
    const gap = Math.max(minGap, (avail - fixed - qrSize) / gaps);
    const used = fixed + qrSize + gap * gaps;
    let y = top + Math.max(0, (avail - used) / 2);

    blocks.forEach((b) => {
      if (b.qr) {
        const x = (W - qrSize) / 2;
        roundRect(ctx, x, y, qrSize, qrSize, 34 * u);
        ctx.fillStyle = "#ffffff";
        ctx.fill();
        ctx.lineWidth = 8 * u;
        ctx.strokeStyle = col.qrBorder;
        ctx.stroke();
        const pad = 26 * u;
        drawQr(ctx, o.payload, x + pad, y + pad, qrSize - pad * 2);
      } else {
        b.draw(y);
      }
      y += b.h + gap;
    });
    return canvas;
  }

  /* ---------- UI ---------- */

  async function fontsReady() {
    if (!document.fonts) return;
    try {
      await Promise.all([
        document.fonts.load('700 100px "Cormorant Garamond"'),
        document.fonts.load('italic 600 100px "Cormorant Garamond"'),
        document.fonts.load('700 100px "Plus Jakarta Sans"'),
        document.fonts.load('500 100px "Plus Jakarta Sans"')
      ]);
    } catch (_) {
      // fall back to system fonts
    }
  }

  function renderPreview() {
    const size = SIZES[state.sizeId];
    const previewW = 600;
    const previewH = Math.round((previewW * size.hMm) / size.wMm);
    render($("banner-preview"), previewW, previewH);
    $("banner-preview").setAttribute("data-size", size.id);
    updateStatus();
  }

  function updateStatus() {
    const el = $("banner-status");
    const list = problems();
    const size = SIZES[state.sizeId];
    const px = pixelSize(size);
    if (list.length) {
      const needsOwnUpi = upi.isPlaceholderUpi(receivingUpi()) && list.length === 1;
      el.textContent = needsOwnUpi ? "👉 Type your own UPI ID above to make your banner." : list.join(" ");
      el.className = needsOwnUpi ? "field-hint banner-prompt" : "field-error";
      return;
    }
    let msg = `${size.name} (${size.sub}) • ${px.w} × ${px.h} px`;
    if (state.mode === "website") {
      msg += ` • QR opens your Shagun page — money goes to ${cfg.upiId} and is recorded in your sheet.`;
    } else {
      msg += websiteAllowed()
        ? ` • QR opens the UPI app directly — money goes to ${receivingUpi()}. These payments are NOT recorded in your sheet.`
        : ` • Guests scan and pay ${receivingUpi()} directly, with 0% fee.`;
    }
    el.textContent = msg;
    el.className = "field-hint";
  }

  function syncInputs() {
    $("banner-names").value = state.names;
    if ($("banner-footer")) $("banner-footer").value = state.footer;
    markTemplate();
    $("banner-meta").value = state.meta;
    const shownUpi = state.mode === "website" ? cfg.upiId : state.upiId;
    $("banner-upi").value = upi.isPlaceholderUpi(shownUpi) ? "" : shownUpi;
    $("banner-show-upi").checked = Boolean(state.showUpi);
    document.querySelectorAll("[data-banner-mode]").forEach((b) => {
      const active = b.dataset.bannerMode === state.mode;
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", String(active));
    });
    document.querySelectorAll("[data-banner-size]").forEach((b) => {
      const active = b.dataset.bannerSize === state.sizeId;
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", String(active));
    });
    $("banner-upi-note").textContent =
      state.mode === "website"
        ? `The Shagun page pays ${cfg.upiId}. Type a different UPI ID to switch this banner to a direct UPI QR.`
        : "Guests scan the banner and pay this UPI ID straight from GPay, PhonePe, Paytm or BHIM.";
  }

  function slug() {
    return (
      String(state.names || cfg.coupleNames || "wedding")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "wedding"
    );
  }

  function guardOrAlert() {
    const list = problems();
    if (list.length) {
      window.alert(list.join("\n"));
      return false;
    }
    return true;
  }

  async function buildFullCanvas() {
    await fontsReady();
    const px = pixelSize(SIZES[state.sizeId]);
    return render(document.createElement("canvas"), px.w, px.h);
  }

  function saveBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 15000);
  }

  function canvasToBlob(canvas, type, quality) {
    return new Promise((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Image too large for this device."))), type, quality);
    });
  }

  function loadJsPdf() {
    if (global.jspdf && global.jspdf.jsPDF) return Promise.resolve(global.jspdf.jsPDF);
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "./js/jspdf.umd.min.js?v=20261205i";
      s.onload = () => (global.jspdf && global.jspdf.jsPDF ? resolve(global.jspdf.jsPDF) : reject(new Error("PDF engine failed to load.")));
      s.onerror = () => reject(new Error("PDF download needs the online page (couldn't load the PDF engine)."));
      document.head.appendChild(s);
    });
  }

  async function withBusy(btn, fn) {
    if (!guardOrAlert()) return;
    const label = btn.textContent;
    btn.disabled = true;
    btn.textContent = "Preparing…";
    try {
      await fn();
    } catch (err) {
      window.alert(err && err.message ? err.message : "Something went wrong.");
    } finally {
      btn.disabled = false;
      btn.textContent = label;
    }
  }

  let templateFilter = "all";
  let thumbJob = 0;

  function markTemplate() {
    const t = TEMPLATE_MAP[state.templateId];
    if ($("banner-template-name")) $("banner-template-name").textContent = t ? t.name : "";
    document.querySelectorAll(".banner-tpl").forEach((el) => {
      const on = el.dataset.templateId === state.templateId;
      el.classList.toggle("active", on);
      el.setAttribute("aria-selected", String(on));
    });
  }

  function thumbOptions(tplId) {
    const o = stateOptions();
    o.template = tplId;
    return o;
  }

  /** Build the 60 thumbnails, drawing them a few at a time so the page stays responsive. */
  function buildGallery() {
    const box = $("banner-templates");
    if (!box) return;
    box.textContent = "";
    const list = TEMPLATES.filter((t) => templateFilter === "all" || t.style === templateFilter);
    const items = list.map((t) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "banner-tpl";
      btn.dataset.templateId = t.id;
      btn.setAttribute("role", "option");
      btn.title = t.name;
      const c = document.createElement("canvas");
      c.width = 150;
      c.height = 360;
      const label = document.createElement("span");
      label.textContent = t.name.replace(" · ", "\n");
      label.style.whiteSpace = "pre-line";
      btn.appendChild(c);
      btn.appendChild(label);
      btn.addEventListener("click", () => {
        state.templateId = t.id;
        saveState();
        markTemplate();
        renderPreview();
      });
      box.appendChild(btn);
      return { t, c };
    });
    markTemplate();
    const job = ++thumbJob;
    let i = 0;
    const step = () => {
      if (job !== thumbJob) return;
      const end = Math.min(items.length, i + 6);
      for (; i < end; i += 1) drawBanner(items[i].c, 150, 360, thumbOptions(items[i].t.id));
      if (i < items.length) window.setTimeout(step, 16);
    };
    step();
  }

  let galleryTimer = 0;
  function refreshGallerySoon() {
    window.clearTimeout(galleryTimer);
    galleryTimer = window.setTimeout(buildGallery, 400);
  }

  function fillSuggestions() {
    const sel = $("banner-footer-suggest");
    if (!sel) return;
    CLOSING_LINES.forEach((g) => {
      const og = document.createElement("optgroup");
      og.label = `${g.group} (${g.lines.length})`;
      g.lines.forEach((line) => {
        const opt = document.createElement("option");
        opt.value = line;
        opt.textContent = line;
        og.appendChild(opt);
      });
      sel.appendChild(og);
    });
  }

  function setFooter(text) {
    state.footer = text;
    $("banner-footer").value = text;
    saveState();
    renderPreview();
  }

  function bind() {
    $("banner-names").addEventListener("input", (e) => {
      state.names = e.target.value;
      saveState();
      renderPreview();
      refreshGallerySoon();
    });
    if ($("banner-footer")) {
      $("banner-footer").addEventListener("input", (e) => {
        state.footer = e.target.value;
        saveState();
        renderPreview();
      });
      $("banner-footer-suggest").addEventListener("change", (e) => {
        if (e.target.value) setFooter(e.target.value);
        e.target.value = "";
      });
      $("banner-footer-random").addEventListener("click", () => {
        const all = CLOSING_LINES.flatMap((g) => g.lines).filter((l) => l !== state.footer);
        setFooter(all[Math.floor(Math.random() * all.length)]);
      });
    }
    document.querySelectorAll("[data-template-filter]").forEach((chip) =>
      chip.addEventListener("click", () => {
        templateFilter = chip.dataset.templateFilter;
        document.querySelectorAll("[data-template-filter]").forEach((c) => c.classList.toggle("active", c === chip));
        buildGallery();
      })
    );
    if ($("banner-template-random")) {
      $("banner-template-random").addEventListener("click", () => {
        const pool = TEMPLATES.filter((t) => t.id !== state.templateId);
        state.templateId = pool[Math.floor(Math.random() * pool.length)].id;
        saveState();
        if (templateFilter !== "all" && TEMPLATE_MAP[state.templateId].style !== templateFilter) {
          templateFilter = "all";
          document.querySelectorAll("[data-template-filter]").forEach((c) => c.classList.toggle("active", c.dataset.templateFilter === "all"));
          buildGallery();
        }
        markTemplate();
        renderPreview();
        const el = document.querySelector(`.banner-tpl[data-template-id="${state.templateId}"]`);
        if (el) el.scrollIntoView({ block: "nearest" });
      });
    }
    $("banner-meta").addEventListener("input", (e) => {
      state.meta = e.target.value;
      saveState();
      renderPreview();
    });
    $("banner-upi").addEventListener("input", (e) => {
      const val = e.target.value.trim();
      state.upiId = val;
      if (state.mode === "website" && val.toLowerCase() !== String(cfg.upiId).toLowerCase()) {
        // A different UPI only works with a direct QR — the Shagun page always pays the site's UPI.
        state.mode = "direct";
      }
      saveState();
      syncInputs();
      $("banner-upi").value = val;
      renderPreview();
    });
    $("banner-show-upi").addEventListener("change", (e) => {
      state.showUpi = e.target.checked;
      saveState();
      renderPreview();
    });
    document.querySelectorAll("[data-banner-mode]").forEach((b) =>
      b.addEventListener("click", () => {
        state.mode = b.dataset.bannerMode;
        if (state.mode === "direct" && !state.upiId) state.upiId = cfg.upiId;
        saveState();
        syncInputs();
        renderPreview();
      })
    );
    document.querySelectorAll("[data-banner-size]").forEach((b) =>
      b.addEventListener("click", () => {
        state.sizeId = b.dataset.bannerSize;
        saveState();
        syncInputs();
        renderPreview();
      })
    );
    $("banner-reset-btn").addEventListener("click", () => {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch (_) {
        // ignore
      }
      state = loadState();
      syncInputs();
      renderPreview();
      buildGallery();
    });

    $("download-standee-btn").addEventListener("click", (e) =>
      withBusy(e.currentTarget, async () => {
        const canvas = await buildFullCanvas();
        saveBlob(await canvasToBlob(canvas, "image/jpeg", 0.93), `${slug()}-shagun-${state.sizeId}.jpg`);
      })
    );

    $("download-pdf-btn").addEventListener("click", (e) =>
      withBusy(e.currentTarget, async () => {
        const JsPDF = await loadJsPdf();
        const size = SIZES[state.sizeId];
        const canvas = await buildFullCanvas();
        const pdf = new JsPDF({ orientation: "portrait", unit: "mm", format: [size.wMm, size.hMm], compress: true });
        pdf.setProperties({ title: `${state.names} — Shagun ${size.name}` });
        pdf.addImage(canvas.toDataURL("image/jpeg", 0.93), "JPEG", 0, 0, size.wMm, size.hMm, undefined, "FAST");
        pdf.save(`${slug()}-shagun-${state.sizeId}.pdf`);
      })
    );

    $("download-poster-qr-btn").addEventListener("click", (e) =>
      withBusy(e.currentTarget, async () => {
        const c = document.createElement("canvas");
        c.width = 1200;
        c.height = 1200;
        drawQr(c.getContext("2d"), qrPayload(), 0, 0, 1200);
        saveBlob(await canvasToBlob(c, "image/png"), `${slug()}-shagun-qr.png`);
      })
    );

    $("print-poster-btn").addEventListener("click", (e) =>
      withBusy(e.currentTarget, async () => {
        const size = SIZES[state.sizeId];
        const canvas = await buildFullCanvas();
        $("banner-print-style").textContent =
          `@media print { @page { size: ${size.wMm}mm ${size.hMm}mm; margin: 0; } ` +
          `#banner-print-img { width: ${size.wMm}mm; height: ${size.hMm}mm; } }`;
        const img = $("banner-print-img");
        await new Promise((resolve) => {
          img.onload = resolve;
          img.onerror = resolve;
          img.src = canvas.toDataURL("image/jpeg", 0.93);
        });
        window.print();
      })
    );
  }

  function init(config, url) {
    cfg = config || {};
    siteUrl = url;
    state = loadState();
    if (!websiteAllowed()) {
      document.querySelectorAll("[data-banner-mode-group]").forEach((el) => el.classList.add("hidden"));
    }
    fillSuggestions();
    syncInputs();
    bind();
    renderPreview();
    buildGallery();
    fontsReady().then(() => {
      renderPreview();
      buildGallery();
    });
  }

  global.BannerMaker = {
    init,
    render,
    drawBanner,
    drawQr,
    SIZES,
    TEMPLATES,
    CLOSING_LINES,
    DEFAULT_CLOSING,
    pixelSize,
    fontsReady,
    _state: () => state
  };
})(window);
