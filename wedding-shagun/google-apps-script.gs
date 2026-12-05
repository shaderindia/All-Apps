/**
 * Free Google Sheets "Shagun Ledger" Backend (Google Apps Script)
 * ----------------------------------------------------------------
 * Setup (takes ~2 minutes, ₹0 cost):
 * 1. Create a new Google Sheet (https://sheets.new)
 * 2. Open Extensions -> Apps Script
 * 3. Paste this entire code and click Save
 * 4. Click Deploy -> New deployment -> Web app:
 *      - Execute as: Me
 *      - Who has access: Anyone
 *    Note: Tick "Received in Bank ✓" only after you see the money in your bank / UPI app —
 *    guests tapping "I've Sent My Shagun" is a claim, not proof of payment.
 * 5. Copy the Web App URL (https://script.google.com/macros/s/.../exec)
 *    and paste it into the "Google Sheet Web App URL" box on the website.
 *    Tip: open that URL in your browser — it should say the ledger is running.
 */

const SHEET_NAME = "Shagun Ledger";
const HEADERS = ["Timestamp", "Ref Code", "Guest Name", "Amount (INR)", "Status", "UTR / Ref No.", "Blessing", "Updated At", "Received in Bank ✓"];
const STATUS_OPENED = "UPI App Opened";
const STATUS_CLAIMED = "Guest says paid — check bank";
const COL_RECEIVED = 9; // column I: tick after you see the money in your bank / UPI app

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
  let text = String(value == null ? "" : value).replace(/[\r\n\t]+/g, " ").trim().slice(0, maxLen || 200);
  if (/^[=+\-@]/.test(text)) text = "'" + text;
  return text;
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
      const currentStatus = String(values[existingRow - 1][4] || "");
      // Never downgrade: VERIFIED stays VERIFIED, "says paid" doesn't go back to "App Opened".
      let nextStatus = status;
      if (currentStatus.indexOf("VERIFIED") === 0) nextStatus = currentStatus;
      else if (currentStatus !== STATUS_OPENED && currentStatus !== "" && status === STATUS_OPENED) nextStatus = currentStatus;
      if (hasRealName) sheet.getRange(existingRow, 3).setValue(guestName);
      if (amount > 0) sheet.getRange(existingRow, 4).setValue(amount);
      sheet.getRange(existingRow, 5).setValue(nextStatus);
      if (utr) sheet.getRange(existingRow, 6).setNumberFormat("@").setValue(utr);
      if (blessing) sheet.getRange(existingRow, 7).setValue(blessing);
      sheet.getRange(existingRow, 8).setValue(now);
    } else {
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
 * In Apps Script -> Triggers -> Add Trigger -> verifyBankEmails -> Time-driven -> Every 5 minutes.
 * Scans recent bank UPI credit alert emails in your Gmail for matching #SHG-XXXXXX ref codes.
 * Note: not every bank includes the UPI note in its alert email — if yours doesn't, verify by UTR.
 */
function verifyBankEmails() {
  const sheet = getOrCreateLedgerSheet();
  const lastRow = lastLedgerRow(sheet);
  if (lastRow <= 1) return;
  const values = sheet.getRange(1, 1, lastRow, HEADERS.length).getValues();

  const threads = GmailApp.search("newer_than:7d (credited OR UPI) SHG", 0, 50);
  if (!threads.length) return;

  const found = {};
  threads.forEach(function (thread) {
    thread.getMessages().forEach(function (msg) {
      const text = (msg.getSubject() + "\n" + msg.getPlainBody()).toUpperCase();
      const matches = text.match(/SHG-[A-Z0-9]{4,8}\b/g) || [];
      matches.forEach(function (code) { found[code] = true; });
    });
  });

  for (let i = 1; i < values.length; i++) {
    const refCode = String(values[i][1] || "").trim().toUpperCase();
    const status = String(values[i][4] || "");
    if (refCode && status.indexOf("VERIFIED") !== 0 && found[refCode]) {
      sheet.getRange(i + 1, 5).setValue("VERIFIED (Bank Email)");
      sheet.getRange(i + 1, COL_RECEIVED).setValue(true);
      sheet.getRange(i + 1, 8).setValue(new Date());
    }
  }
}
