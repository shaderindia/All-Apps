/**
 * Pure UPI deep-link and currency formatting utilities.
 */
(function (global) {
  "use strict";

  // Unambiguous alphabet (no 0/O, 1/I/L) so guests can read ref codes aloud.
  const REF_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
  const REF_LENGTH = 6;

  /**
   * Parses a whole-rupee amount. Accepts "1001", "1,001", "₹ 1001".
   * Rejects decimals ("1001.50") and junk instead of silently mangling them
   * (the old version turned "1001.50" into 100150).
   */
  function parsePositiveInt(value) {
    if (value === null || value === undefined) return null;
    if (typeof value === "number") {
      return Number.isInteger(value) && value >= 1 ? value : null;
    }
    const cleaned = String(value).replace(/[\s,₹]/g, "").replace(/^rs\.?/i, "");
    if (!/^\d{1,9}$/.test(cleaned)) return null;
    const num = Number.parseInt(cleaned, 10);
    if (!Number.isFinite(num) || num < 1) return null;
    return num;
  }

  function formatInr(amount) {
    const num = Number(amount) || 0;
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0
    }).format(num);
  }

  /** ASCII-only cleanup for fields that go inside the UPI link (pn / tn). */
  function sanitizeText(input, maxLen) {
    return String(input || "")
      .replace(/[^\w\s.,'-]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, maxLen || 45);
  }

  /** Unicode-aware cleanup for on-screen text (keeps Hindi, Tamil, etc. names). */
  function sanitizeDisplayText(input, maxLen) {
    return String(input || "")
      .replace(/[^\p{L}\p{M}\p{N}\s.,'&-]/gu, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, maxLen || 45);
  }

  function randomIndex(max) {
    const cryptoObj = global.crypto || global.msCrypto;
    if (cryptoObj && typeof cryptoObj.getRandomValues === "function") {
      const buf = new Uint32Array(1);
      cryptoObj.getRandomValues(buf);
      return buf[0] % max;
    }
    return Math.floor(Math.random() * max);
  }

  /**
   * 6 characters from a 31-symbol alphabet ≈ 887 million codes.
   * The previous 4-digit code had only 9,000 values, so with ~100 guests there
   * was a ~40% chance two guests shared a code and overwrote each other's
   * ledger row.
   */
  function generateRefCode() {
    let code = "";
    for (let i = 0; i < REF_LENGTH; i += 1) {
      code += REF_ALPHABET[randomIndex(REF_ALPHABET.length)];
    }
    return `SHG-${code}`;
  }

  function sanitizeUtr(input) {
    return String(input || "")
      .replace(/[^a-zA-Z0-9]/g, "")
      .slice(0, 22)
      .toUpperCase();
  }

  function buildTransactionNote(guestName, prefix, refCode) {
    const tag = refCode ? `#${sanitizeText(refCode, 12)}` : "";
    const base = sanitizeText(prefix || "Wedding Shagun", 20) || "Wedding Shagun";
    const maxGuestLen = Math.max(8, 45 - base.length - (tag ? tag.length + 2 : 0));
    const cleanGuest = sanitizeText(guestName, maxGuestLen);

    const parts = [base];
    if (cleanGuest) parts.push(cleanGuest);
    if (tag) parts.push(tag);
    let note = parts.join(" ");
    // Never let truncation cut off the ref code — it is what links the payment to the ledger.
    if (note.length > 50 && tag) {
      note = `${note.slice(0, 50 - tag.length - 1).trim()} ${tag}`;
    }
    return note.slice(0, 50);
  }

  function encodeUpiValue(value) {
    return encodeURIComponent(value);
  }

  function buildUpiUri(options) {
    const pa = String(options.upiId || "").trim();
    const pn = sanitizeText(options.payeeName || "", 50);
    const amount = parsePositiveInt(options.amount);
    const cu = String(options.currency || "INR").trim().toUpperCase();
    const tn = buildTransactionNote(options.guestName, options.notePrefix, options.refCode);

    // Keep "@" literal in the VPA: a few UPI apps fail to resolve "%40".
    const parts = [`pa=${encodeUpiValue(pa).replace(/%40/g, "@")}`];
    if (pn) parts.push(`pn=${encodeUpiValue(pn)}`);
    if (amount) parts.push(`am=${amount}.00`);
    parts.push(`cu=${encodeUpiValue(cu)}`);
    if (tn) parts.push(`tn=${encodeUpiValue(tn)}`);
    return `upi://pay?${parts.join("&")}`;
  }

  function isPlaceholderUpi(upiId) {
    const normalized = String(upiId || "").trim().toLowerCase();
    return (
      !normalized ||
      normalized === "yourname@okicici" ||
      normalized === "example@upi" ||
      /@demobank$/.test(normalized) // demo UPI used on shader7.com — cannot receive money
    );
  }

  function isValidUpiId(upiId) {
    const trimmed = String(upiId || "").trim();
    return /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9.-]{1,63}$/.test(trimmed);
  }

  function isHttpsUrl(value) {
    try {
      const url = new URL(String(value || "").trim());
      return url.protocol === "https:" && Boolean(url.hostname);
    } catch (_) {
      return false;
    }
  }

  function isHttpUrl(value) {
    try {
      const url = new URL(String(value || "").trim());
      return (url.protocol === "https:" || url.protocol === "http:") && Boolean(url.hostname);
    } catch (_) {
      return false;
    }
  }

  /** Parses "501, 1001, 2,101" style lists into unique, sorted whole amounts. */
  function parseAmountList(input) {
    const raw = Array.isArray(input) ? input : String(input || "").split(/[;\s]+|,(?!\d{3}\b)/);
    const seen = new Set();
    raw.forEach((part) => {
      const n = parsePositiveInt(part);
      if (n && n <= 1000000) seen.add(n);
    });
    return Array.from(seen).sort((a, b) => a - b).slice(0, 8);
  }

  global.UpiHelper = {
    parsePositiveInt,
    formatInr,
    sanitizeText,
    sanitizeDisplayText,
    generateRefCode,
    sanitizeUtr,
    buildTransactionNote,
    buildUpiUri,
    isPlaceholderUpi,
    isValidUpiId,
    isHttpsUrl,
    isHttpUrl,
    parseAmountList
  };
})(window);
