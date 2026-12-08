(function () {
  "use strict";

  const STORAGE_KEY = "shader7_wedding_shagun_builder_v1";

  const DEFAULT_STATE = {
    brideName: "Kavya",
    groomName: "Arjun",
    weddingDate: "February 14, 2027",
    venue: "Jaipur, Rajasthan",
    welcomeMessage:
      "Your presence and blessings are our greatest gift. Scan below to send your Shagun & wishes.",
    upiId: "arjun.kavya@demobank",
    payeeName: "",
    notePrefix: "Wedding Blessings",
    fixedAmount: "",
    qrMode: "direct",
    websiteUrl: "",
    themeId: "maroon",
    printFormat: "a5",
    photoDataUrl: "",
    ledgerUrl: "",
    presetAmounts: [501, 1001, 2101, 5101, 11001],
    defaultAmount: 1001,
    closingLine: "With love and gratitude"
  };

  // Keep in sync with google-apps-script.gs
  const APPS_SCRIPT_SNIPPET = `const SHEET_NAME = "Shagun Ledger";
const HEADERS = ["Timestamp", "Ref Code", "Guest Name", "Amount (INR)", "Status", "UTR / Ref No.", "Blessing", "Updated At", "Received in Bank ✓"];
const STATUS_OPENED = "UPI App Opened";
const STATUS_CLAIMED = "Guest says paid — check bank";
const COL_RECEIVED = 9; // column I: tick after you see the money in your bank / UPI app

// Auto-verify (verifyBankEmails) trusts ONLY emails from these addresses, and only when Gmail
// shows they passed DMARC (really sent by that domain). Put your bank's UPI credit-alert
// address here, for example
// const BANK_SENDERS = ["alerts@hdfcbank.net"];   Left empty, auto-verify stays off.
const BANK_SENDERS = [];
// The Web App URL is public, so cap how many new guest rows can be added per hour (stops spam).
const MAX_NEW_ROWS_PER_HOUR = 120;

function getOrCreateLedgerSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) sheet = ss.insertSheet(SHEET_NAME);
  ensureLedgerLayout(sheet);
  return sheet;
}

// Idempotent: adds headers, the "Received in Bank" checkbox column, colours and totals.
function ensureLedgerLayout(sheet) {
  if (sheet.getRange(1, COL_RECEIVED).getValue() === HEADERS[COL_RECEIVED - 1]) return;

  sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight("bold");
  sheet.setFrozenRows(1);
  sheet.getRange("D2:D").setNumberFormat("#,##0");

  // Checkboxes for rows that already exist.
  const last = lastLedgerRow(sheet);
  if (last >= 2) sheet.getRange(2, COL_RECEIVED, last - 1, 1).insertCheckboxes();

  // Yellow = still to check, green = money seen in bank.
  const area = sheet.getRange("A2:I");
  const green = SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied('=AND($B2<>"",$I2=TRUE)')
    .setBackground("#D9F2E3").setRanges([area]).build();
  const yellow = SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied('=AND($B2<>"",$I2<>TRUE)')
    .setBackground("#FFF4CC").setRanges([area]).build();
  sheet.setConditionalFormatRules([green, yellow]);

  // Totals that only count money you have confirmed in your bank.
  sheet.getRange("K1:L5").setValues([
    ["Shagun Summary", ""],
    ["Received in bank (₹)", '=IFERROR(SUM(FILTER(D2:D,I2:I=TRUE)),0)'],
    ["Guests verified", "=COUNTIF(I2:I,TRUE)"],
    ["Claimed, not yet checked (₹)", '=IFERROR(SUM(FILTER(D2:D,B2:B<>"",I2:I<>TRUE)),0)'],
    ["Guests not yet checked", '=IFERROR(ROWS(FILTER(B2:B,B2:B<>"",I2:I<>TRUE)),0)']
  ]);
  sheet.getRange("K1:K5").setFontWeight("bold");
  sheet.getRange("K1:L1").setBackground("#6B1D2F").setFontColor("#FFFFFF");
  sheet.getRange("K2:L2").setBackground("#D9F2E3");
  sheet.getRange("K4:L5").setBackground("#FFF4CC");
  sheet.getRange("L2").setNumberFormat("₹#,##0");
  sheet.getRange("L4").setNumberFormat("₹#,##0");
  sheet.setColumnWidth(5, 210);
  sheet.setColumnWidth(COL_RECEIVED, 140);
  sheet.setColumnWidth(11, 210);
}

// Last row with a ref code (the totals in K:L must not push guests further down).
function lastLedgerRow(sheet) {
  const col = sheet.getRange(1, 2, Math.max(sheet.getLastRow(), 1), 1).getValues();
  for (let i = col.length - 1; i >= 0; i--) {
    if (String(col[i][0]).trim() !== "") return i + 1;
  }
  return 1;
}

// Guests' text is public input: stop it being run as a spreadsheet formula
// (e.g. a "name" of =IMPORTXML(...)) and cap its length.
function cleanCell(value, maxLen) {
  let text = String(value == null ? "" : value).replace(/[\\r\\n\\t]+/g, " ").trim().slice(0, maxLen || 200);
  if (/^[=+\\-@]/.test(text)) text = "'" + text;
  return text;
}

// Counts new rows per clock hour; returns false once MAX_NEW_ROWS_PER_HOUR is reached.
function allowNewRow() {
  const cache = CacheService.getScriptCache();
  const key = "newRows:" + Math.floor(Date.now() / 3600000);
  const count = Number(cache.get(key) || 0);
  if (count >= MAX_NEW_ROWS_PER_HOUR) return false;
  cache.put(key, String(count + 1), 3700);
  return true;
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return jsonOut({ ok: true, message: "Shagun Ledger is running. Paste this URL into the card builder." });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return jsonOut({ ok: false, error: "busy" });
  try {
    let data = {};
    try {
      data = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    } catch (err) {
      return jsonOut({ ok: false, error: "bad json" });
    }

    const refCode = String(data.refCode || "").trim().toUpperCase();
    if (!/^SHG-[A-Z0-9]{4,8}$/.test(refCode)) return jsonOut({ ok: false, error: "bad ref" });

    const sheet = getOrCreateLedgerSheet();
    const now = new Date();
    const rawName = String(data.guestName || "").trim();
    const hasRealName = rawName && rawName !== "Anonymous Guest";
    const guestName = cleanCell(rawName || "Anonymous Guest", 60);
    let amount = Math.floor(Number(data.amountInr) || 0);
    if (amount < 0 || amount > 10000000) amount = 0;
    const utr = String(data.utr || "").replace(/[^a-zA-Z0-9]/g, "").slice(0, 22).toUpperCase();
    const blessing = cleanCell(data.blessing, 300);
    const status = data.event === "initiated" ? STATUS_OPENED : STATUS_CLAIMED;

    const lastRow = lastLedgerRow(sheet);
    const values = sheet.getRange(1, 1, lastRow, HEADERS.length).getValues();
    let existingRow = -1;
    for (let i = values.length - 1; i >= 1; i--) {
      if (String(values[i][1]).trim().toUpperCase() === refCode) {
        existingRow = i + 1;
        break;
      }
    }

    if (existingRow > 0) {
      const current = values[existingRow - 1];
      const currentStatus = String(current[4] || "");
      // Locked once you've ticked "Received in Bank" or it was auto-verified: nobody can edit it.
      if (current[COL_RECEIVED - 1] === true || currentStatus.indexOf("VERIFIED") === 0) return jsonOut({ ok: true });
      // Name and amount can change only until the guest says they've paid; after that only
      // empty fields (UTR, blessing) can be filled in, so a stranger can't rewrite the row.
      const stillOpen = currentStatus === STATUS_OPENED || currentStatus === "";
      const nextStatus = status === STATUS_OPENED && !stillOpen ? currentStatus : status;
      if (stillOpen && hasRealName) sheet.getRange(existingRow, 3).setValue(guestName);
      if (stillOpen && amount > 0) sheet.getRange(existingRow, 4).setValue(amount);
      sheet.getRange(existingRow, 5).setValue(nextStatus);
      if (utr && (stillOpen || !String(current[5] || "").trim())) sheet.getRange(existingRow, 6).setNumberFormat("@").setValue(utr);
      if (blessing && (stillOpen || !String(current[6] || "").trim())) sheet.getRange(existingRow, 7).setValue(blessing);
      sheet.getRange(existingRow, 8).setValue(now);
    } else {
      if (!allowNewRow()) return jsonOut({ ok: false, error: "too many requests, try again later" });
      const row = lastRow + 1;
      sheet.getRange(row, 1, 1, 8).setValues([[now, refCode, guestName, amount, status, "", blessing, now]]);
      sheet.getRange(row, COL_RECEIVED).insertCheckboxes();
      if (utr) sheet.getRange(row, 6).setNumberFormat("@").setValue(utr);
    }

    return jsonOut({ ok: true });
  } finally {
    lock.releaseLock();
  }
}

/**
 * Optional Zero-Cost Auto-Verification via Bank Credit Emails:
 * 1. Put your bank's credit-alert email address in BANK_SENDERS at the top of this script.
 * 2. In Apps Script -> Triggers -> Add Trigger -> verifyBankEmails -> Time-driven -> Every 5 minutes.
 * A row is marked verified only when an email from that address, which passed Gmail's
 * DMARC check, mentions both the guest's #SHG-XXXXXX ref code and the same amount.
 * Anyone can email you text like "credited SHG-1234", so other senders are ignored.
 * Note: not every bank includes the UPI note in its alert email — if yours doesn't, verify by UTR.
 */
function verifyBankEmails() {
  const senders = BANK_SENDERS.map(function (a) { return String(a).trim().toLowerCase(); }).filter(Boolean);
  if (!senders.length) return; // auto-verify is off until you add your bank's address

  const sheet = getOrCreateLedgerSheet();
  const lastRow = lastLedgerRow(sheet);
  if (lastRow <= 1) return;
  const values = sheet.getRange(1, 1, lastRow, HEADERS.length).getValues();

  const query = "newer_than:7d SHG (" + senders.map(function (a) { return "from:" + a; }).join(" OR ") + ")";
  const threads = GmailApp.search(query, 0, 50);
  if (!threads.length) return;

  const found = {}; // ref code -> email texts (commas removed) that mention it
  threads.forEach(function (thread) {
    thread.getMessages().forEach(function (msg) {
      const fromMatch = String(msg.getFrom() || "").toLowerCase().match(/[^\\s<>"]+@[^\\s<>"]+/);
      if (!fromMatch || senders.indexOf(fromMatch[0]) === -1) return;
      // Gmail records whether the sender's domain really sent it (DMARC). No pass = likely spoofed.
      const domain = fromMatch[0].split("@")[1];
      const auth = String(msg.getHeader("Authentication-Results") || "").toLowerCase();
      const dmarc = auth.match(/dmarc=pass[^;]*header\\.from=([a-z0-9.-]+)/);
      if (!dmarc || (dmarc[1] !== domain && !domain.endsWith("." + dmarc[1]))) return;
      const text = (msg.getSubject() + "\\n" + msg.getPlainBody()).toUpperCase().replace(/,/g, "");
      const matches = text.match(/SHG-[A-Z0-9]{4,8}\\b/g) || [];
      matches.forEach(function (code) { (found[code] = found[code] || []).push(text); });
    });
  });

  for (let i = 1; i < values.length; i++) {
    const refCode = String(values[i][1] || "").trim().toUpperCase();
    const status = String(values[i][4] || "");
    const amount = Math.floor(Number(values[i][3]) || 0);
    if (!refCode || status.indexOf("VERIFIED") === 0 || !found[refCode] || amount <= 0) continue;
    const amountRe = new RegExp("(RS\\\\.?|INR|₹)\\\\s*" + amount + "(\\\\.0{1,2})?(?![0-9])");
    if (!found[refCode].some(function (text) { return amountRe.test(text); })) continue;
    sheet.getRange(i + 1, 5).setValue("VERIFIED (Bank Email)");
    sheet.getRange(i + 1, COL_RECEIVED).setValue(true);
    sheet.getRange(i + 1, 8).setValue(new Date());
  }
}
`;

  const U = window.UpiHelper;
  let state = loadState();
  let photoImage = null;
  let activeTab = "card";

  function $(id) {
    return document.getElementById(id);
  }

  function loadState() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return { ...DEFAULT_STATE };
      const parsed = JSON.parse(saved);
      const merged = { ...DEFAULT_STATE, ...(parsed && typeof parsed === "object" ? parsed : {}) };
      // Guard against stale/corrupt saved values from older versions.
      if (!window.WEDDING_THEMES[merged.themeId]) merged.themeId = DEFAULT_STATE.themeId;
      if (!window.PRINT_FORMATS[merged.printFormat]) merged.printFormat = DEFAULT_STATE.printFormat;
      if (merged.qrMode !== "website") merged.qrMode = "direct";
      Object.keys(DEFAULT_STATE).forEach((key) => {
        if (merged[key] === null || merged[key] === undefined) merged[key] = DEFAULT_STATE[key];
      });
      return merged;
    } catch (_) {
      return { ...DEFAULT_STATE };
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {
      // Storage full (usually a large photo) — keep working, just don't persist the photo.
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, photoDataUrl: "" }));
      } catch (__) {
        // Ignore
      }
    }
  }

  function loadPhotoObject(dataUrl) {
    if (!dataUrl) {
      photoImage = null;
      renderPreview();
      return;
    }
    const img = new Image();
    img.onload = () => {
      photoImage = img;
      renderPreview();
    };
    img.onerror = () => {
      photoImage = null;
      renderPreview();
    };
    img.src = dataUrl;
  }

  function resizeImageToDataUrl(file, maxSize, callback, onError) {
    if (!/^image\//i.test(file.type || "")) {
      onError("Please choose a JPG, PNG or WebP image.");
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => onError("Could not read that file.");
    reader.onload = () => {
      const img = new Image();
      img.onerror = () =>
        onError("This image format isn't supported by your browser (iPhone HEIC? Export as JPG first).");
      img.onload = () => {
        // Center-crop to a square — the card shows the photo in a circle.
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2;
        const sy = (img.height - side) / 2;
        const out = Math.min(maxSize, side);
        const canvas = document.createElement("canvas");
        canvas.width = out;
        canvas.height = out;
        const ctx = canvas.getContext("2d");
        // JPEG has no transparency: paint white first so transparent PNGs don't turn black.
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, out, out);
        ctx.drawImage(img, sx, sy, side, side, 0, 0, out, out);
        callback(canvas.toDataURL("image/jpeg", 0.88));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  function setStatus(id, text, kind) {
    const el = $(id);
    if (!el) return;
    if (!text) {
      el.textContent = "";
      el.classList.add("hidden");
      return;
    }
    el.textContent = text;
    el.className = `status-text${kind ? ` ${kind}` : ""}`;
  }

  function getUpiProblem() {
    const val = String(state.upiId || "").trim();
    if (!val) return "No UPI ID entered — the QR will not work.";
    if (U.isPlaceholderUpi(val)) return "The UPI ID is still the placeholder — the QR will not work.";
    if (!U.isValidUpiId(val)) return "The UPI ID doesn't look valid (should be like name@bank).";
    return "";
  }

  function getExportProblems(forWebsite) {
    const problems = [];
    const upiProblem = getUpiProblem();
    if (upiProblem && (forWebsite || state.qrMode !== "website")) problems.push(upiProblem);
    if (!forWebsite && state.qrMode === "website" && !U.isHttpUrl(state.websiteUrl)) {
      problems.push("Website QR mode is on but the URL is missing/invalid, so the card falls back to a direct UPI QR.");
    }
    const fixed = String(state.fixedAmount || "").trim();
    if (!forWebsite && state.qrMode !== "website" && fixed && !U.parsePositiveInt(fixed)) {
      problems.push("The fixed amount isn't a whole number, so it is ignored (guests can enter any amount).");
    }
    return problems;
  }

  function confirmExport(forWebsite) {
    const problems = getExportProblems(forWebsite);
    if (!problems.length) return true;
    return window.confirm(`Please check before continuing:\n\n• ${problems.join("\n• ")}\n\nContinue anyway?`);
  }

  function updateUpiValidation() {
    const el = $("upi-status");
    const val = String(state.upiId || "").trim();
    if (!val) {
      el.textContent = "Enter your real UPI ID (e.g. name@okicici, 9876543210@ybl).";
      el.className = "status-text warn";
      return;
    }
    if (window.UpiHelper.isPlaceholderUpi(val)) {
      el.textContent = "Placeholder detected — replace with your actual UPI ID before printing.";
      el.className = "status-text warn";
      return;
    }
    if (window.UpiHelper.isValidUpiId(val)) {
      el.textContent = "Valid UPI ID format. Please still test-scan ₹1 before printing.";
      el.className = "status-text ok";
    } else {
      el.textContent = "UPI ID should look like name@bank (must include @).";
      el.className = "status-text warn";
    }
  }

  function renderThemeButtons() {
    const container = $("theme-grid");
    container.textContent = "";
    Object.values(window.WEDDING_THEMES).forEach((theme) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `theme-btn${state.themeId === theme.id ? " active" : ""}`;
      btn.setAttribute("aria-pressed", String(state.themeId === theme.id));
      btn.dataset.themeId = theme.id;

      const swatch = document.createElement("span");
      swatch.className = "swatch";
      swatch.style.background = theme.primary;

      const label = document.createElement("span");
      label.textContent = theme.name;

      btn.appendChild(swatch);
      btn.appendChild(label);
      btn.addEventListener("click", () => {
        state.themeId = theme.id;
        saveState();
        renderThemeButtons();
        renderPreview();
      });
      container.appendChild(btn);
    });
  }

  function renderFormatButtons() {
    const container = $("format-grid");
    container.textContent = "";
    Object.values(window.PRINT_FORMATS).forEach((fmt) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `format-btn${state.printFormat === fmt.id ? " active" : ""}`;
      btn.setAttribute("aria-pressed", String(state.printFormat === fmt.id));
      btn.dataset.formatId = fmt.id;
      btn.textContent = fmt.name;

      const sub = document.createElement("span");
      sub.textContent = fmt.subtitle;
      btn.appendChild(sub);

      btn.addEventListener("click", () => {
        state.printFormat = fmt.id;
        saveState();
        renderFormatButtons();
        renderPreview();
      });
      container.appendChild(btn);
    });
  }

  function syncModeUI() {
    $("mode-direct-btn").classList.toggle("active", state.qrMode !== "website");
    $("mode-website-btn").classList.toggle("active", state.qrMode === "website");
    $("mode-direct-btn").setAttribute("aria-pressed", String(state.qrMode !== "website"));
    $("mode-website-btn").setAttribute("aria-pressed", String(state.qrMode === "website"));
    $("direct-options").classList.toggle("hidden", state.qrMode === "website");
    $("website-options").classList.toggle("hidden", state.qrMode !== "website");
  }

  function renderWebPreview() {
    const theme = window.WEDDING_THEMES[state.themeId] || window.WEDDING_THEMES.maroon;
    const box = $("web-preview-box");
    box.style.backgroundColor = theme.bg;
    box.style.borderColor = theme.accentSoft;

    const namesEl = $("web-preview-names");
    namesEl.textContent = window.CardRenderer.getDisplayNames(state);
    namesEl.style.color = theme.primary;

    $("web-preview-meta").textContent = [state.weddingDate, state.venue].filter(Boolean).join(" • ") || "Wedding Celebration";
    $("web-preview-msg").textContent =
      state.welcomeMessage || "Your presence and blessings are our greatest gift.";

    const cfg = window.CardExporter.buildGuestConfig(state);
    const pills = $("web-preview-pills");
    pills.textContent = "";
    cfg.presetAmounts.forEach((amt) => {
      const pill = document.createElement("span");
      pill.className = "web-preview-pill";
      pill.textContent = U.formatInr(amt);
      if (amt === cfg.defaultAmount) {
        pill.style.borderColor = theme.primary;
        pill.style.color = theme.primary;
        pill.style.fontWeight = "700";
      }
      pills.appendChild(pill);
    });

    const ctaEl = $("web-preview-cta");
    ctaEl.style.backgroundColor = theme.primary;
    ctaEl.textContent = `Pay ${U.formatInr(cfg.defaultAmount)} via UPI`;
  }

  function updateFieldValidation() {
    const fixed = String(state.fixedAmount || "").trim();
    if (fixed && !U.parsePositiveInt(fixed)) {
      setStatus("fixed-amount-status", "Enter a whole rupee amount like 1001 (no decimals).", "warn");
    } else if (fixed && U.parsePositiveInt(fixed) > 100000) {
      setStatus("fixed-amount-status", "Note: most banks cap UPI at ₹1,00,000 per transaction.", "warn");
    } else {
      setStatus("fixed-amount-status", "");
    }

    const url = String(state.websiteUrl || "").trim();
    if (state.qrMode === "website") {
      if (!url) {
        setStatus("website-url-status", "Paste your hosted page URL — until then the card shows a direct UPI QR.", "warn");
      } else if (!U.isHttpUrl(url)) {
        setStatus("website-url-status", "URL must start with https:// — the card shows a direct UPI QR until it's fixed.", "warn");
      } else if (!U.isHttpsUrl(url)) {
        setStatus("website-url-status", "Tip: use https:// — some phones warn guests about http:// links.", "warn");
      } else {
        setStatus("website-url-status", "Website QR active.", "ok");
      }
    } else {
      setStatus("website-url-status", "");
    }

    const amountsRaw = Array.isArray(state.presetAmounts)
      ? state.presetAmounts.join(", ")
      : String(state.presetAmounts || "").trim();
    const presets = U.parseAmountList(state.presetAmounts);
    const defRaw = String(state.defaultAmount || "").trim();
    const def = U.parsePositiveInt(defRaw);
    if (amountsRaw && !presets.length) {
      setStatus("amounts-status", "Couldn't read those amounts — using the default set (₹501 … ₹11,001).", "warn");
    } else if (defRaw && !def) {
      setStatus("amounts-status", "Pre-selected amount must be a whole number.", "warn");
    } else {
      setStatus("amounts-status", "Separate amounts with commas. Up to 8 amounts.", "");
    }
  }

  function updateLedgerStatus() {
    const el = $("ledger-status");
    const val = String(state.ledgerUrl || "").trim();
    if (!val) {
      el.textContent =
        "Logs guest names, amounts, #SHG ref codes & optional UTR numbers into your private Google Sheet.";
      el.className = "status-text";
      return;
    }
    if (/^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec\/?$/i.test(val)) {
      el.textContent = "Ledger connected — included in your Standalone Website (.html) export.";
      el.className = "status-text ok";
    } else if (/^https:\/\/script\.google\.com\/.*\/dev\/?$/i.test(val)) {
      el.textContent = "This is a test (/dev) URL that only works for you. Use the /exec URL from Deploy → New deployment.";
      el.className = "status-text warn";
    } else if (U.isHttpsUrl(val)) {
      el.textContent = "Custom https endpoint — will receive JSON POSTs from the guest page.";
      el.className = "status-text ok";
    } else {
      el.textContent = "Please enter a valid https:// Web App URL (ending in /exec).";
      el.className = "status-text warn";
    }
  }

  function renderPreview() {
    updateUpiValidation();
    updateLedgerStatus();
    updateFieldValidation();
    const fmtNow = window.PRINT_FORMATS[state.printFormat] || {};
    const isBanner = fmtNow.kind === "banner";
    $("card-preview-canvas").setAttribute("data-banner", isBanner ? "1" : "0");
    window.CardRenderer.renderCardToCanvas($("card-preview-canvas"), state, {
      targetWidth: isBanner ? 500 : 900,
      photoImage
    });
    renderWebPreview();
  }

  function syncInputsFromState() {
    $("bride-name").value = state.brideName;
    $("groom-name").value = state.groomName;
    $("wedding-date").value = state.weddingDate;
    $("wedding-venue").value = state.venue;
    $("welcome-message").value = state.welcomeMessage;
    $("closing-line").value = state.closingLine == null ? "" : state.closingLine;
    $("upi-id").value = state.upiId;
    $("payee-name").value = state.payeeName;
    $("fixed-amount").value = state.fixedAmount;
    $("website-url").value = state.websiteUrl;
    $("ledger-url").value = state.ledgerUrl || "";
    $("preset-amounts").value = Array.isArray(state.presetAmounts)
      ? state.presetAmounts.join(", ")
      : String(state.presetAmounts || "");
    $("default-amount").value = state.defaultAmount ? String(state.defaultAmount) : "";
    $("note-prefix").value = state.notePrefix || "";
    $("remove-photo-btn").classList.toggle("hidden", !state.photoDataUrl);
  }

  function bindInput(id, key) {
    $(id).addEventListener("input", (e) => {
      state[key] = e.target.value;
      saveState();
      renderPreview();
    });
  }

  function setTab(tab) {
    activeTab = tab;
    $("tab-card-btn").classList.toggle("active", tab === "card");
    $("tab-web-btn").classList.toggle("active", tab === "web");
    $("tab-card-btn").setAttribute("aria-pressed", String(tab === "card"));
    $("tab-web-btn").setAttribute("aria-pressed", String(tab === "web"));
    $("card-stage").classList.toggle("hidden", tab !== "card");
    $("web-stage").classList.toggle("hidden", tab !== "web");
  }

  function setFeedback(text, isError) {
    const el = $("export-feedback");
    if (!text) {
      el.classList.add("hidden");
      return;
    }
    el.textContent = text;
    el.className = `status-text ${isError ? "warn" : "ok"}`;
    el.classList.remove("hidden");
  }

  function init() {
    syncInputsFromState();
    renderThemeButtons();
    renderFormatButtons();
    syncModeUI();
    loadPhotoObject(state.photoDataUrl);

    bindInput("bride-name", "brideName");
    bindInput("groom-name", "groomName");
    bindInput("wedding-date", "weddingDate");
    bindInput("wedding-venue", "venue");
    bindInput("welcome-message", "welcomeMessage");
    bindInput("closing-line", "closingLine");

    // 100 closing-line suggestions (shared with the banner maker)
    const closingGroups = (window.BannerMaker && window.BannerMaker.CLOSING_LINES) || [];
    closingGroups.forEach((g) => {
      const og = document.createElement("optgroup");
      og.label = `${g.group} (${g.lines.length})`;
      g.lines.forEach((line) => {
        const opt = document.createElement("option");
        opt.value = line;
        opt.textContent = line;
        og.appendChild(opt);
      });
      $("closing-suggest").appendChild(og);
    });
    const setClosing = (text) => {
      state.closingLine = text;
      $("closing-line").value = text;
      saveState();
      renderPreview();
    };
    $("closing-suggest").addEventListener("change", (e) => {
      if (e.target.value) setClosing(e.target.value);
      e.target.value = "";
    });
    $("closing-random").addEventListener("click", () => {
      const all = closingGroups.flatMap((g) => g.lines).filter((l) => l !== state.closingLine);
      if (all.length) setClosing(all[Math.floor(Math.random() * all.length)]);
    });
    bindInput("upi-id", "upiId");
    bindInput("payee-name", "payeeName");
    bindInput("fixed-amount", "fixedAmount");
    bindInput("website-url", "websiteUrl");
    bindInput("ledger-url", "ledgerUrl");
    bindInput("preset-amounts", "presetAmounts");
    bindInput("default-amount", "defaultAmount");
    bindInput("note-prefix", "notePrefix");

    $("apps-script-code").textContent = APPS_SCRIPT_SNIPPET;

    const closeLedgerModal = () => {
      $("ledger-modal").classList.add("hidden");
      $("open-ledger-guide-btn").focus();
    };

    $("open-ledger-guide-btn").addEventListener("click", () => {
      $("copy-script-status").textContent = "";
      $("ledger-modal").classList.remove("hidden");
      $("close-ledger-modal-btn").focus();
    });

    $("close-ledger-modal-btn").addEventListener("click", closeLedgerModal);

    $("ledger-modal").addEventListener("click", (e) => {
      if (e.target === $("ledger-modal")) closeLedgerModal();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !$("ledger-modal").classList.contains("hidden")) closeLedgerModal();
    });

    $("copy-script-btn").addEventListener("click", async () => {
      let ok = false;
      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(APPS_SCRIPT_SNIPPET);
          ok = true;
        }
      } catch (_) {
        ok = false;
      }
      if (!ok) {
        // Fallback for http:// or file:// pages: select the code box and use execCommand.
        try {
          const range = document.createRange();
          range.selectNodeContents($("apps-script-code"));
          const sel = window.getSelection();
          sel.removeAllRanges();
          sel.addRange(range);
          ok = document.execCommand("copy");
        } catch (_) {
          ok = false;
        }
      }
      $("copy-script-status").textContent = ok ? "Copied Apps Script!" : "Copy failed — select the code above and copy manually.";
      $("copy-script-status").className = `status-text ${ok ? "ok" : "warn"}`;
    });

    $("mode-direct-btn").addEventListener("click", () => {
      state.qrMode = "direct";
      saveState();
      syncModeUI();
      renderPreview();
    });

    $("mode-website-btn").addEventListener("click", () => {
      state.qrMode = "website";
      saveState();
      syncModeUI();
      renderPreview();
    });

    $("photo-upload").addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      resizeImageToDataUrl(
        file,
        640,
        (dataUrl) => {
          state.photoDataUrl = dataUrl;
          saveState();
          $("remove-photo-btn").classList.remove("hidden");
          $("photo-status").textContent = "Photo added (processed locally in your browser).";
          $("photo-status").className = "status-text ok";
          loadPhotoObject(dataUrl);
        },
        (message) => {
          $("photo-upload").value = "";
          $("photo-status").textContent = message;
          $("photo-status").className = "status-text warn";
        }
      );
    });

    $("remove-photo-btn").addEventListener("click", () => {
      state.photoDataUrl = "";
      $("photo-upload").value = "";
      $("remove-photo-btn").classList.add("hidden");
      saveState();
      loadPhotoObject("");
    });

    $("tab-card-btn").addEventListener("click", () => setTab("card"));
    $("tab-web-btn").addEventListener("click", () => setTab("web"));

    $("download-pdf-btn").addEventListener("click", () => {
      if (!confirmExport(false)) return;
      try {
        window.CardExporter.downloadPdf(state, photoImage);
        setFeedback("Print-ready PDF downloaded!", false);
      } catch (err) {
        setFeedback(err.message || "Could not generate PDF.", true);
      }
    });

    $("download-png-btn").addEventListener("click", async () => {
      if (!confirmExport(false)) return;
      try {
        await window.CardExporter.downloadPng(state, photoImage);
        setFeedback("High-resolution PNG downloaded!", false);
      } catch (err) {
        setFeedback(err.message || "Could not generate PNG.", true);
      }
    });

    $("download-jpg-btn").addEventListener("click", async () => {
      if (!confirmExport(false)) return;
      try {
        setFeedback("Preparing photo…", false);
        await window.CardExporter.downloadJpg(state, photoImage);
        setFeedback("Photo (JPG) downloaded!", false);
      } catch (err) {
        setFeedback(err.message || "Could not generate photo.", true);
      }
    });

    $("download-qr-btn").addEventListener("click", async () => {
      if (!confirmExport(false)) return;
      try {
        await window.CardExporter.downloadQrOnly(state);
        setFeedback("QR code downloaded!", false);
      } catch (err) {
        setFeedback(err.message || "Could not generate QR.", true);
      }
    });

    $("download-html-btn").addEventListener("click", async () => {
      if (!confirmExport(true)) return;
      try {
        setFeedback("Bundling your standalone wedding website...", false);
        await window.CardExporter.downloadStandaloneHtml(state);
        setFeedback("Standalone HTML website downloaded!", false);
      } catch (err) {
        setFeedback(err.message || "Standalone HTML export requires HTTP/HTTPS hosting.", true);
      }
    });

    $("print-card-btn").addEventListener("click", () => {
      if (!confirmExport(false)) return;
      const { canvas, fmt } = window.CardExporter.renderPrintCanvas(state, photoImage);
      // Print at the exact paper size, edge to edge.
      $("print-page-style").textContent =
        `@media print { @page { size: ${fmt.widthMm}mm ${fmt.heightMm}mm; margin: 0; } ` +
        `.print-only img { width: ${fmt.widthMm}mm; height: ${fmt.heightMm}mm; max-width: none; max-height: none; display: block; } }`;
      const img = $("print-target-img");
      const doPrint = () => {
        img.onload = null;
        window.print();
      };
      // Wait for the image to decode, otherwise browsers often print a blank page.
      img.onload = doPrint;
      img.src = canvas.toDataURL("image/png");
      if (img.complete && img.naturalWidth) doPrint();
    });

    $("reset-btn").addEventListener("click", () => {
      if (!window.confirm("Reset all fields (including your UPI ID and photo) to the defaults?")) return;
      state = { ...DEFAULT_STATE };
      $("photo-upload").value = "";
      $("photo-status").textContent = "Processed locally in your browser.";
      $("photo-status").className = "status-text";
      saveState();
      syncInputsFromState();
      renderThemeButtons();
      renderFormatButtons();
      syncModeUI();
      loadPhotoObject("");
      setFeedback("", false);
    });

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(renderPreview);
    } else {
      renderPreview();
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
