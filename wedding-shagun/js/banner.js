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
      showUpi: true
    };
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (saved && typeof saved === "object") {
        const merged = { ...defaults, ...saved };
        if (!SIZES[merged.sizeId]) merged.sizeId = defaults.sizeId;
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
      colors: {
        maroon: cssVar("--maroon", "#6b1d2f"),
        gold: cssVar("--gold", "#c59b27"),
        goldLight: cssVar("--gold-light", "#e7d5a3"),
        soft: cssVar("--bg-soft", "#f4ede3"),
        muted: cssVar("--text-muted", "#66585c"),
        text: cssVar("--text-main", "#241b1e")
      }
    };
  }

  function render(canvas, W, H) {
    return drawBanner(canvas, W, H, stateOptions());
  }

  /**
   * Pure banner renderer, shared by the banner maker page and the card maker.
   * o = { names, meta, direct, payload, showUpi, upiText, heading?, sub?, colors{maroon,gold,goldLight,soft,muted,text} }
   */
  function drawBanner(canvas, W, H, o) {
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    const u = W / 1000;
    const tall = H / W > 1.8;

    const c = o.colors || {};
    const maroon = c.maroon || "#6b1d2f";
    const gold = c.gold || "#c59b27";
    const goldLight = c.goldLight || "#e7d5a3";
    const soft = c.soft || "#f4ede3";
    const muted = c.muted || "#66585c";
    const textMain = c.text || "#241b1e";
    const serif = '"Cormorant Garamond", Georgia, serif';
    const sans = '"Plus Jakarta Sans", Arial, sans-serif';

    const names = String(o.names || "").trim() || "Bride & Groom";
    const meta = String(o.meta || "").trim();
    const direct = Boolean(o.direct);
    const heading = o.heading || (direct ? "Send Your Shagun via UPI" : "Send Your Blessings & Shagun");
    const sub = o.sub || (direct ? "Scan with any UPI app to bless the newlyweds" : "Scan to bless the newlyweds via any UPI app");
    const steps = direct
      ? [["1. Open any UPI app", "GPay, PhonePe, Paytm or BHIM"], ["2. Scan this QR", "Payee: " + (o.payee || names)], ["3. Enter amount & pay", "Your blessings mean the world"]]
      : [["1. Scan QR", "Point your phone camera at this code"], ["2. Pick Shagun", "Choose an amount & add a wish"], ["3. Pay via UPI", "GPay, PhonePe, Paytm or BHIM"]];
    const showUpi = Boolean(o.showUpi);
    const upiText = o.upiText || "";

    // Background & frame
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);
    const grad = ctx.createRadialGradient(W / 2, H * 0.12, 10 * u, W / 2, H * 0.3, W);
    grad.addColorStop(0, soft);
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    const outer = 40 * u;
    roundRect(ctx, outer, outer, W - outer * 2, H - outer * 2, 46 * u);
    ctx.lineWidth = 12 * u;
    ctx.strokeStyle = gold;
    ctx.stroke();
    const inner = 66 * u;
    roundRect(ctx, inner, inner, W - inner * 2, H - inner * 2, 30 * u);
    ctx.lineWidth = 3 * u;
    ctx.strokeStyle = goldLight;
    ctx.stroke();
    const co = 92 * u;
    const cl = 60 * u;
    drawCorner(ctx, co, co, 1, 1, cl, gold, u);
    drawCorner(ctx, W - co, co, -1, 1, cl, gold, u);
    drawCorner(ctx, co, H - co, 1, -1, cl, gold, u);
    drawCorner(ctx, W - co, H - co, -1, -1, cl, gold, u);

    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    const maxText = W - 240 * u;

    // Measure fixed blocks
    const nameSize = fitSize(ctx, names, maxText, (s) => `700 ${s}px ${serif}`, (tall ? 150 : 120) * u, 50 * u);
    const headSize = fitSize(ctx, heading, maxText, (s) => `700 ${s}px ${serif}`, (tall ? 80 : 64) * u, 34 * u);
    const subSize = fitSize(ctx, sub, maxText, (s) => `500 ${s}px ${sans}`, (tall ? 38 : 32) * u, 20 * u);
    const metaSize = meta ? fitSize(ctx, meta, maxText, (s) => `600 ${s}px ${sans}`, (tall ? 40 : 32) * u, 18 * u) : 0;

    const blocks = [];
    blocks.push({ h: 36 * u, draw: (y) => {
      ctx.fillStyle = gold;
      ctx.font = `700 ${30 * u}px ${sans}`;
      ctx.fillText("SUBH VIVAH  •  WEDDING SHAGUN", W / 2, y + 30 * u);
    } });
    blocks.push({ h: nameSize * 1.02, draw: (y) => {
      ctx.fillStyle = maroon;
      ctx.font = `700 ${nameSize}px ${serif}`;
      ctx.fillText(names, W / 2, y + nameSize * 0.82);
    } });
    if (meta) {
      blocks.push({ h: metaSize * 1.3, draw: (y) => {
        ctx.fillStyle = muted;
        ctx.font = `600 ${metaSize}px ${sans}`;
        ctx.fillText(meta, W / 2, y + metaSize);
      } });
    }
    blocks.push({ h: 30 * u, draw: (y) => drawOrnament(ctx, W / 2, y + 15 * u, 220 * u, gold, u) });
    blocks.push({ h: headSize * 1.1, draw: (y) => {
      ctx.fillStyle = maroon;
      ctx.font = `700 ${headSize}px ${serif}`;
      ctx.fillText(heading, W / 2, y + headSize * 0.85);
    } });
    blocks.push({ h: subSize * 1.4, draw: (y) => {
      ctx.fillStyle = textMain;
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
        ctx.fillStyle = soft;
        ctx.fill();
        ctx.lineWidth = 3 * u;
        ctx.strokeStyle = gold;
        ctx.stroke();
        ctx.fillStyle = textMain;
        ctx.fillText(upiText, W / 2, y + pillH / 2 + fs * 0.36);
      } });
    }
    if (tall) {
      const rowH = 112 * u;
      blocks.push({ h: rowH * 3, draw: (y) => {
        steps.forEach((step, i) => {
          const ry = y + i * rowH;
          ctx.fillStyle = maroon;
          ctx.font = `700 ${50 * u}px ${sans}`;
          ctx.fillText(step[0], W / 2, ry + 50 * u);
          ctx.fillStyle = muted;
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
        ctx.strokeStyle = goldLight;
        ctx.stroke();
        const colW = (W - 240 * u) / 3;
        steps.forEach((step, i) => {
          const cx = 120 * u + colW * i + colW / 2;
          ctx.fillStyle = maroon;
          const ts = fitSize(ctx, step[0], colW - 20 * u, (s) => `700 ${s}px ${sans}`, 30 * u, 16 * u);
          ctx.font = `700 ${ts}px ${sans}`;
          ctx.fillText(step[0], cx, y + 52 * u);
          ctx.fillStyle = muted;
          const ds = fitSize(ctx, step[1], colW - 16 * u, (s) => `500 ${s}px ${sans}`, 22 * u, 12 * u);
          ctx.font = `500 ${ds}px ${sans}`;
          ctx.fillText(step[1], cx, y + 92 * u);
        });
      } });
    }
    blocks.push({ h: 46 * u, draw: (y) => {
      ctx.fillStyle = muted;
      ctx.font = `italic 600 ${40 * u}px ${serif}`;
      ctx.fillText("With love and gratitude", W / 2, y + 38 * u);
    } });

    // Fit the QR into the remaining space, then spread the leftover evenly.
    const top = 120 * u;
    const bottom = H - 120 * u;
    const avail = bottom - top;
    const fixed = blocks.reduce((sum, b) => sum + b.h, 0);
    const minGap = (tall ? 34 : 16) * u;
    const gaps = blocks.length - 1;
    const qrMax = (tall ? 0.8 : 0.6) * W;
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
        ctx.strokeStyle = maroon;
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
      s.src = "./js/jspdf.umd.min.js?v=20261205h";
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

  function bind() {
    $("banner-names").addEventListener("input", (e) => {
      state.names = e.target.value;
      saveState();
      renderPreview();
    });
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
    syncInputs();
    bind();
    renderPreview();
    fontsReady().then(renderPreview);
  }

  global.BannerMaker = { init, render, drawBanner, drawQr, SIZES, pixelSize, fontsReady, _state: () => state };
})(window);
