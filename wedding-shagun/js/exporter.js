/**
 * Client-side exporters for Print-Ready PDF, 300 DPI PNG, and Standalone HTML Website.
 */
(function (global) {
  "use strict";

  const ASSET_VERSION = "20261205h"; // keep in sync with ?v= in guest.html
  const DEFAULT_PRESETS = [501, 1001, 2101, 5101, 11001];

  function makeSlug(state) {
    const names = global.CardRenderer.getDisplayNames(state)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    return names || "wedding-blessings";
  }

  function triggerDownload(url, filename) {
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  function downloadBlob(blob, filename) {
    const blobUrl = URL.createObjectURL(blob);
    triggerDownload(blobUrl, filename);
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
  }

  function renderPrintCanvas(state, photoImage) {
    const fmt = global.PRINT_FORMATS[state.printFormat] || global.PRINT_FORMATS.a5;
    const canvas = document.createElement("canvas");
    global.CardRenderer.renderCardToCanvas(canvas, state, {
      targetWidth: fmt.widthPx,
      photoImage
    });
    return { canvas, fmt };
  }

  /**
   * Uses a Blob instead of a multi‑MB data: URL — large data URLs silently fail
   * to download on some mobile browsers.
   */
  function downloadPng(state, photoImage) {
    const { canvas, fmt } = renderPrintCanvas(state, photoImage);
    const filename = `${makeSlug(state)}-shagun-${fmt.id}.png`;
    return new Promise((resolve, reject) => {
      if (typeof canvas.toBlob !== "function") {
        triggerDownload(canvas.toDataURL("image/png"), filename);
        resolve();
        return;
      }
      canvas.toBlob((blob) => {
        if (!blob) {
          reject(new Error("Could not generate PNG (canvas too large for this device)."));
          return;
        }
        downloadBlob(blob, filename);
        resolve();
      }, "image/png");
    });
  }

  function canvasBlob(canvas, type, quality) {
    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("Image too large for this device."))),
        type,
        quality
      );
    });
  }

  /** JPG photo — easy to share on WhatsApp or save to the gallery. */
  async function downloadJpg(state, photoImage) {
    const { canvas, fmt } = renderPrintCanvas(state, photoImage);
    downloadBlob(await canvasBlob(canvas, "image/jpeg", 0.93), `${makeSlug(state)}-shagun-${fmt.id}.jpg`);
  }

  /** Just the QR code, large and sharp, for your own designs. */
  async function downloadQrOnly(state) {
    const payload = global.CardRenderer.getQrPayload(state);
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 1200;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 1200, 1200);
    if (global.BannerMaker && global.BannerMaker.drawQr) {
      // Extra white margin on top of drawQr's own border = a full 4-module quiet zone.
      global.BannerMaker.drawQr(ctx, payload, 60, 60, 1080);
    }
    downloadBlob(await canvasBlob(canvas, "image/png"), `${makeSlug(state)}-shagun-qr.png`);
  }

  function downloadPdf(state, photoImage) {
    if (!global.jspdf || typeof global.jspdf.jsPDF !== "function") {
      throw new Error("PDF engine failed to load.");
    }
    const { canvas, fmt } = renderPrintCanvas(state, photoImage);

    // PNG keeps card QR edges crisp; huge banners use high-quality JPEG to keep the PDF small.
    const isBanner = fmt.kind === "banner";
    const imgData = isBanner ? canvas.toDataURL("image/jpeg", 0.93) : canvas.toDataURL("image/png");
    const pdf = new global.jspdf.jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: [fmt.widthMm, fmt.heightMm],
      compress: true
    });
    pdf.setProperties({
      title: `${global.CardRenderer.getDisplayNames(state)} — Wedding Blessings Card`,
      subject: "Wedding Shagun UPI QR Card",
      creator: "Wedding Blessings Card & Shagun QR Maker"
    });
    pdf.addImage(imgData, isBanner ? "JPEG" : "PNG", 0, 0, fmt.widthMm, fmt.heightMm, undefined, "FAST");
    pdf.save(`${makeSlug(state)}-shagun-${fmt.id}.pdf`);
  }

  function safeJsonEmbed(obj) {
    return JSON.stringify(obj)
      .replace(/</g, "\\u003c")
      .replace(/>/g, "\\u003e")
      .replace(/\u2028/g, "\\u2028")
      .replace(/\u2029/g, "\\u2029");
  }

  /** Prevents inlined code from closing the surrounding <script>/<style> tag early. */
  function escapeInlineScript(code) {
    return String(code).replace(/<\/(script)/gi, "<\\/$1").replace(/<!--/g, "<\\!--");
  }

  function escapeInlineStyle(css) {
    return String(css).replace(/<\/(style)/gi, "<\\/$1");
  }

  /**
   * String.prototype.replace treats "$&", "$'", "$1"… in a *string* replacement
   * as special patterns, which can corrupt inlined JS/CSS or user text.
   * Always replace with a function, and fail loudly if a tag is missing.
   */
  function replaceExact(html, needle, replacement) {
    if (html.indexOf(needle) === -1) {
      throw new Error(`Export template is missing: ${needle}`);
    }
    return html.replace(needle, () => replacement);
  }

  async function fetchText(path) {
    const res = await fetch(path, { cache: "no-cache" });
    if (!res.ok) throw new Error(`Could not load ${path} (HTTP ${res.status}).`);
    return res.text();
  }

  function buildGuestConfig(state) {
    const U = global.UpiHelper;
    const presets = U.parseAmountList(state.presetAmounts);
    const finalPresets = presets.length ? presets : DEFAULT_PRESETS.slice();
    const defaultAmount = U.parsePositiveInt(state.defaultAmount) || finalPresets[Math.min(1, finalPresets.length - 1)];
    const ledgerUrl = String(state.ledgerUrl || "").trim();

    return {
      coupleNames: global.CardRenderer.getDisplayNames(state),
      monogram: global.CardRenderer.getMonogram(state),
      weddingDate: String(state.weddingDate || "").trim() || "Wedding Celebration",
      venue: String(state.venue || "").trim(),
      welcomeMessage:
        String(state.welcomeMessage || "").trim() ||
        "Your presence and blessings are our greatest gift. If you wish to send us Shagun, you can do so seamlessly below.",
      couplePhotoUrl: state.photoDataUrl || "",
      upiId: String(state.upiId || "").trim() || "yourname@okicici",
      payeeName:
        String(state.payeeName || "").trim() ||
        global.CardRenderer.getDisplayNames(state),
      currency: "INR",
      defaultNotePrefix: String(state.notePrefix || "Wedding Shagun").trim() || "Wedding Shagun",
      presetAmounts: finalPresets,
      defaultAmount,
      blessingEndpoint: U.isHttpsUrl(ledgerUrl) ? ledgerUrl : "",
      posterHeading: "Send Your Blessings & Shagun",
      posterSubheading: "Scan to bless the newlyweds via any UPI app"
    };
  }

  async function downloadStandaloneHtml(state) {
    if (window.location.protocol === "file:") {
      throw new Error(
        "Standalone website export needs the builder to be opened over http(s) (e.g. GitHub Pages, Netlify, or `npx serve`). Browsers block reading local files."
      );
    }

    const [cssText, upiText, qrText, appText, guestTemplate, bannerText] = await Promise.all([
      fetchText("./css/styles.css"),
      fetchText("./js/upi.js"),
      fetchText("./js/qrcode.min.js"),
      fetchText("./js/app.js"),
      fetchText("./guest.html"),
      fetchText("./js/banner.js")
    ]);

    const theme = global.WEDDING_THEMES[state.themeId] || global.WEDDING_THEMES.maroon;
    const configObj = buildGuestConfig(state);

    const themeVarsCss = `:root { --bg-ivory: ${theme.bg}; --bg-card: ${theme.cardBg}; --bg-soft: ${theme.softBg}; --maroon: ${theme.primary}; --maroon-dark: ${theme.primaryDark}; --gold: ${theme.accent}; --gold-light: ${theme.accentSoft}; --text-main: ${theme.text}; --text-muted: ${theme.muted}; }`;

    let bundled = guestTemplate;
    bundled = replaceExact(
      bundled,
      `<link rel="stylesheet" href="./css/styles.css?v=${ASSET_VERSION}" />`,
      `<style>\n${escapeInlineStyle(cssText)}\n${themeVarsCss}\n</style>`
    );
    bundled = replaceExact(
      bundled,
      `<script src="./js/qrcode.min.js?v=${ASSET_VERSION}"></script>`,
      `<script>\n${escapeInlineScript(qrText)}\n</script>`
    );
    bundled = replaceExact(
      bundled,
      `<script src="./js/config.js?v=${ASSET_VERSION}"></script>`,
      `<script>window.WEDDING_CONFIG = ${safeJsonEmbed(configObj)};</script>`
    );
    bundled = replaceExact(
      bundled,
      `<script src="./js/upi.js?v=${ASSET_VERSION}"></script>`,
      `<script>\n${escapeInlineScript(upiText)}\n</script>`
    );
    bundled = replaceExact(
      bundled,
      `<script src="./js/banner.js?v=${ASSET_VERSION}"></script>`,
      `<script>\n${escapeInlineScript(bannerText)}\n</script>`
    );
    bundled = replaceExact(
      bundled,
      `<script src="./js/app.js?v=${ASSET_VERSION}"></script>`,
      `<script>\n${escapeInlineScript(appText)}\n</script>`
    );
    // Strip the Shader7 site bar and noindex from the couple's own exported website.
    bundled = bundled
      .replace(/<!--S7BAR-->[\s\S]*?<!--\/S7BAR-->/, "")
      .replace(/\s*<meta name="robots" content="noindex" \/>/, "");
    bundled = bundled.replace(
      /<meta name="theme-color" content="[^"]*"\s*\/>/,
      () => `<meta name="theme-color" content="${theme.primary}" />`
    );

    downloadBlob(new Blob([bundled], { type: "text/html;charset=utf-8" }), `${makeSlug(state)}-shagun-website.html`);
  }

  global.CardExporter = {
    downloadPng,
    downloadPdf,
    downloadJpg,
    downloadQrOnly,
    downloadStandaloneHtml,
    buildGuestConfig,
    renderPrintCanvas
  };
})(window);
