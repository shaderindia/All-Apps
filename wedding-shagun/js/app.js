(function () {
  "use strict";

  const cfg = window.WEDDING_CONFIG;
  const upi = window.UpiHelper;

  const state = {
    amount: upi.parsePositiveInt(cfg.defaultAmount) || 1001,
    guestName: "",
    blessing: "",
    refCode: getOrCreateRefCode()
  };

  function getOrCreateRefCode() {
    const key = "wedding_shagun_ref_code";
    try {
      const existing = sessionStorage.getItem(key);
      if (existing) return existing;
      const fresh = upi.generateRefCode();
      sessionStorage.setItem(key, fresh);
      return fresh;
    } catch (_) {
      return upi.generateRefCode();
    }
  }

  function rotateRefCode() {
    const fresh = upi.generateRefCode();
    state.refCode = fresh;
    try {
      sessionStorage.setItem("wedding_shagun_ref_code", fresh);
    } catch (_) {
      // Ignore storage errors
    }
    return fresh;
  }

  function $(id) {
    return document.getElementById(id);
  }

  function renderQrToCanvas(canvas, text, cssSizePx, minPixels) {
    if (!canvas || typeof window.qrcode !== "function") return;
    const qr = window.qrcode(0, "M");
    qr.addData(text);
    qr.make();

    const moduleCount = qr.getModuleCount();
    const dpr = Math.max(window.devicePixelRatio || 1, 2);
    const totalSize = Math.max(cssSizePx * dpr, minPixels || 0);
    const quietModules = 4; // QR spec requires a 4-module quiet zone
    const totalModules = moduleCount + quietModules * 2;
    const cellSize = Math.max(1, Math.floor(totalSize / totalModules));
    const actualSize = cellSize * totalModules;

    canvas.width = actualSize;
    canvas.height = actualSize;
    canvas.style.width = `${cssSizePx}px`;
    canvas.style.height = `${cssSizePx}px`;

    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, actualSize, actualSize);

    ctx.fillStyle = "#241b1e";
    for (let row = 0; row < moduleCount; row += 1) {
      for (let col = 0; col < moduleCount; col += 1) {
        if (qr.isDark(row, col)) {
          ctx.fillRect(
            (col + quietModules) * cellSize,
            (row + quietModules) * cellSize,
            cellSize,
            cellSize
          );
        }
      }
    }
  }

  function clearCanvas(canvas) {
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    canvas.width = 0;
    canvas.height = 0;
  }

  function downloadCanvasPng(canvas, filename) {
    if (!canvas || !canvas.width) return;
    const link = document.createElement("a");
    link.download = filename;
    link.href = canvas.toDataURL("image/png");
    // Firefox ignores clicks on links that are not in the document.
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  function downloadCanvasBlob(canvas, filename, type, quality) {
    if (!canvas || !canvas.width) return Promise.resolve(false);
    return new Promise((resolve) => {
      if (typeof canvas.toBlob !== "function") {
        downloadCanvasPng(canvas, filename);
        resolve(true);
        return;
      }
      canvas.toBlob((blob) => {
        if (!blob) {
          resolve(false);
          return;
        }
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.setTimeout(() => URL.revokeObjectURL(url), 10000);
        resolve(true);
      }, type || "image/png", quality);
    });
  }

  function isMobileDevice() {
    const ua = navigator.userAgent || "";
    if (navigator.userAgentData && typeof navigator.userAgentData.mobile === "boolean") {
      return navigator.userAgentData.mobile;
    }
    return /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  }

  function populateHero() {
    document.title = `${cfg.coupleNames} — Wedding Shagun`;
    $("couple-names").textContent = cfg.coupleNames;
    $("wedding-meta").textContent = [cfg.weddingDate, cfg.venue].filter(Boolean).join(" • ");
    $("wedding-meta").classList.toggle("hidden", !$("wedding-meta").textContent);
    $("welcome-copy").textContent = cfg.welcomeMessage;
    $("upi-id-text").textContent = cfg.upiId;

    const crestWrap = $("crest-wrap");
    crestWrap.textContent = "";
    if (cfg.couplePhotoUrl) {
      const img = document.createElement("img");
      img.src = cfg.couplePhotoUrl;
      img.alt = cfg.coupleNames;
      img.className = "crest-photo";
      crestWrap.appendChild(img);
    } else {
      const mono = document.createElement("span");
      mono.className = "crest-monogram";
      mono.textContent = cfg.monogram || "❤";
      crestWrap.appendChild(mono);
    }

    if (upi.isPlaceholderUpi(cfg.upiId) || !upi.isValidUpiId(cfg.upiId)) {
      $("setup-banner").classList.remove("hidden");
    }

    if (!isMobileDevice()) {
      const hint = $("desktop-hint");
      if (hint) hint.classList.remove("hidden");
    }
  }

  function renderPresetButtons() {
    const grid = $("amount-grid");
    grid.textContent = "";

    const presets = upi.parseAmountList(cfg.presetAmounts || []);
    (presets.length ? presets : [501, 1001, 2101, 5101, 11001]).forEach((amt) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "amount-pill";
      btn.dataset.amount = String(amt);
      btn.textContent = upi.formatInr(amt);
      btn.setAttribute("aria-pressed", "false");
      btn.addEventListener("click", () => {
        state.amount = amt;
        $("custom-amount").value = "";
        syncPaymentUI();
      });
      grid.appendChild(btn);
    });
  }

  function syncPaymentUI() {
    const pills = document.querySelectorAll(".amount-pill");
    pills.forEach((pill) => {
      const pillAmt = Number(pill.dataset.amount);
      const isActive = pillAmt === state.amount && !$("custom-amount").value;
      pill.classList.toggle("active", isActive);
      pill.setAttribute("aria-pressed", String(isActive));
    });

    const amountError = $("amount-error");
    const limitHint = $("amount-limit-hint");
    const payBtn = $("pay-upi-btn");
    const qrAmountLabel = $("qr-amount-label");

    if (!state.amount || state.amount < 1) {
      amountError.classList.remove("hidden");
      limitHint.classList.add("hidden");
      payBtn.classList.add("disabled");
      payBtn.removeAttribute("href");
      payBtn.setAttribute("aria-disabled", "true");
      payBtn.textContent = "Enter a valid Shagun amount";
      qrAmountLabel.textContent = "Enter an amount above to generate QR";
      // Don't leave a stale QR for the previous amount on screen.
      clearCanvas($("upi-qr-canvas"));
      $("download-upi-qr-btn").disabled = true;
      return;
    }

    amountError.classList.add("hidden");
    limitHint.classList.toggle("hidden", state.amount <= 100000);

    const formatted = upi.formatInr(state.amount);
    const uri = upi.buildUpiUri({
      upiId: cfg.upiId,
      payeeName: cfg.payeeName,
      amount: state.amount,
      currency: cfg.currency,
      guestName: state.guestName,
      notePrefix: cfg.defaultNotePrefix,
      refCode: state.refCode
    });

    const refBadge = $("ref-code-badge");
    if (refBadge) refBadge.textContent = `Ref: #${state.refCode}`;

    payBtn.classList.remove("disabled");
    payBtn.removeAttribute("aria-disabled");
    $("download-upi-qr-btn").disabled = false;
    payBtn.href = uri;
    payBtn.textContent = `Pay ${formatted} via UPI App`;
    qrAmountLabel.textContent = `Scan with GPay, PhonePe, Paytm, or BHIM (${formatted})`;

    renderQrToCanvas($("upi-qr-canvas"), uri, 190);
  }

  async function copyUpiId() {
    const btn = $("copy-upi-btn");
    const text = cfg.upiId;
    let ok = false;

    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch (_) {
      ok = false;
    }

    if (!ok) {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        ok = document.execCommand("copy");
      } catch (_) {
        ok = false;
      }
      document.body.removeChild(ta);
    }

    btn.textContent = ok ? "Copied!" : "Copy failed";
    if (ok) btn.classList.add("copied");
    window.setTimeout(() => {
      btn.textContent = "Copy UPI ID";
      btn.classList.remove("copied");
    }, 1800);
  }

  function submitBlessingOptional(eventType, utrValue) {
    if (!cfg.blessingEndpoint) return;
    const payload = {
      event: eventType || "confirmed",
      refCode: state.refCode,
      guestName: upi.sanitizeDisplayText(state.guestName, 40) || "Anonymous Guest",
      blessing: String(state.blessing || "").trim().slice(0, 140),
      amountInr: state.amount || 0,
      utr: upi.sanitizeUtr(utrValue || ""),
      coupleNames: cfg.coupleNames,
      upiId: cfg.upiId,
      submittedAt: new Date().toISOString()
    };

    if (!upi.isHttpsUrl(cfg.blessingEndpoint)) return;
    const isAppsScript = /^https:\/\/script\.google(usercontent)?\.com\//i.test(cfg.blessingEndpoint);

    try {
      fetch(cfg.blessingEndpoint, {
        method: "POST",
        mode: isAppsScript ? "no-cors" : "cors",
        headers: {
          "Content-Type": isAppsScript ? "text/plain;charset=utf-8" : "application/json"
        },
        body: JSON.stringify(payload),
        keepalive: true
      }).catch(() => {});
    } catch (_) {
      // Non-blocking optional log
    }
  }

  function openConfirmModal() {
    const cleanName = upi.sanitizeDisplayText(state.guestName, 40) || "Guest";
    const amtText = state.amount ? upi.formatInr(state.amount) : "Custom";
    $("confirm-step-summary").textContent = `${cleanName} • ${amtText} • Ref: #${state.refCode}`;
    $("utr-input").value = "";
    $("modal-confirm-step").classList.remove("hidden");
    $("modal-done-step").classList.add("hidden");
    $("thankyou-modal").classList.remove("hidden");
    window.setTimeout(() => $("utr-input").focus(), 50);
  }

  function finishThankYouStep(includeUtr) {
    const rawUtr = includeUtr ? $("utr-input").value : "";
    const cleanUtr = upi.sanitizeUtr(rawUtr);
    submitBlessingOptional("confirmed", cleanUtr);

    const cleanName = upi.sanitizeDisplayText(state.guestName, 40);
    $("modal-title").textContent = cleanName
      ? `Thank You, ${cleanName}!`
      : "Thank You for Your Blessings!";

    $("modal-body").textContent = `Your love, prayers, and Shagun mean the world to ${cfg.coupleNames}.`;

    const summaryParts = [];
    if (state.amount) summaryParts.push(`Shagun: ${upi.formatInr(state.amount)}`);
    summaryParts.push(`Ref: #${state.refCode}`);
    if (cleanUtr) summaryParts.push(`UTR: ${cleanUtr}`);
    if (state.blessing) summaryParts.push(`Wish: "${state.blessing}"`);
    if (cfg.blessingEndpoint) summaryParts.push("Recorded in Shagun Ledger");

    const summaryEl = $("modal-summary");
    summaryEl.textContent = summaryParts.join(" • ");
    summaryEl.classList.remove("hidden");

    $("modal-confirm-step").classList.add("hidden");
    $("modal-done-step").classList.remove("hidden");
    $("modal-close-btn").focus();

    // This ref code is now used up: give the next payment from this phone a fresh one,
    // otherwise a second guest on the same phone would overwrite this guest's ledger row.
    rotateRefCode();
    clearGuestFields();
    syncPaymentUI();
  }

  function clearGuestFields() {
    state.guestName = "";
    state.blessing = "";
    $("guest-name").value = "";
    $("blessing-input").value = "";
    $("blessing-count").textContent = "0/140";
  }

  function closeThankYouModal() {
    $("thankyou-modal").classList.add("hidden");
  }

  function resetForAnotherShagun() {
    // Ref code was already rotated when the previous Shagun was recorded.
    $("utr-input").value = "";
    closeThankYouModal();
    syncPaymentUI();
  }

  function initPosterView() {
    $("guest-view").classList.add("hidden");
    $("poster-view").classList.remove("hidden");
    document.title = cfg.bannerPageTitle || `${cfg.coupleNames} — Shagun Banner Maker`;
    const siteUrl = `${window.location.origin}${window.location.pathname}`;
    if (window.BannerMaker) window.BannerMaker.init(cfg, siteUrl);
  }

  function initGuestView() {
    populateHero();
    renderPresetButtons();
    syncPaymentUI();

    $("custom-amount").addEventListener("input", (e) => {
      const parsed = upi.parsePositiveInt(e.target.value);
      state.amount = parsed;
      if (!e.target.value.trim()) {
        state.amount = upi.parsePositiveInt(cfg.defaultAmount) || 1001;
      }
      syncPaymentUI();
    });

    $("guest-name").addEventListener("input", (e) => {
      state.guestName = e.target.value;
      syncPaymentUI();
    });

    $("blessing-input").addEventListener("input", (e) => {
      state.blessing = e.target.value.slice(0, 140);
      $("blessing-count").textContent = `${state.blessing.length}/140`;
    });

    $("copy-upi-btn").addEventListener("click", copyUpiId);
    $("download-upi-qr-btn").addEventListener("click", () => {
      const amtLabel = state.amount || "custom";
      downloadCanvasPng($("upi-qr-canvas"), `shagun-upi-qr-${amtLabel}.png`);
    });

    $("pay-upi-btn").addEventListener("click", (e) => {
      if (!state.amount || $("pay-upi-btn").classList.contains("disabled")) {
        e.preventDefault();
        return;
      }
      submitBlessingOptional("initiated", "");
    });
    $("confirm-paid-btn").addEventListener("click", openConfirmModal);
    $("save-utr-btn").addEventListener("click", () => finishThankYouStep(true));
    $("skip-utr-btn").addEventListener("click", () => finishThankYouStep(false));
    $("modal-close-btn").addEventListener("click", closeThankYouModal);
    $("send-another-btn").addEventListener("click", resetForAnotherShagun);
    $("thankyou-modal").addEventListener("click", (e) => {
      if (e.target === $("thankyou-modal")) closeThankYouModal();
    });
    $("utr-input").addEventListener("keydown", (e) => {
      if (e.key === "Enter") finishThankYouStep(true);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !$("thankyou-modal").classList.contains("hidden")) {
        closeThankYouModal();
      }
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("poster") === "1") {
      initPosterView();
    } else {
      initGuestView();
    }
  });
})();
