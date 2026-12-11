/**
 * 一鍋三饗 旗艦店｜各項表單（PDF 中心）— Google Sheets & Drive 即時同步後端 (Google Apps Script)
 * 對應試算表：https://docs.google.com/spreadsheets/d/14-AhtcmycTur9z-hlPx0beZA46SB0nEFl4q9uzpDyhQ/edit
 * 對應 PDF 資料夾：https://drive.google.com/drive/folders/1klulj-C8av-B_COhS-OZhdgLyimEa3xz
 *
 * 首次部署步驟：
 * 1. 開啟上述試算表 → 點上方選單「擴充功能」→「Apps Script」。
 * 2. 刪除預設程式碼，全選貼上本檔案全部內容並按 Ctrl+S 儲存。
 * 3. 點右上角「部署」→「新增部署作業」→ 類型選「網頁應用程式」。
 * 4. 執行身分選「我」，誰可以存取選「所有人」→ 按「部署」並完成授權（會請求 Google 試算表與雲端硬碟權限）。
 * 5. 複製產生的網頁應用程式網址（結尾為 /exec），貼給我寫入預設網址即可全門市即時同步！
 *
 * 日後更新步驟（保留原本網址，網頁不用改）：
 * 1. 更新程式碼並儲存。
 * 2. 點右上角「部署」→「管理部署作業」→ 點右側鉛筆「編輯」→ 版本選「建立新版本」→ 按「部署」。
 */

const STORE_NAME = "一鍋三饗 旗艦店";
const SPREADSHEET_ID = "14-AhtcmycTur9z-hlPx0beZA46SB0nEFl4q9uzpDyhQ";
const DRIVE_FOLDER_ID = "1klulj-C8av-B_COhS-OZhdgLyimEa3xz";
const SHEET_NAME = "PDF表單清單";
const ADMIN_PASSCODE = "9003";

const HEADERS = ["ID", "表單名稱", "PDF網址", "分類", "標籤", "簡短說明", "代表色", "檔案大小", "Drive檔案ID", "更新時間"];
const VALID_COLORS = ["rose", "teal", "amber", "indigo", "green", "slate"];

function getSpreadsheet_() {
  return SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.openById(SPREADSHEET_ID);
}

function getOrCreateFormsSheet_(ss) {
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sheet.getRange(1, 1, 1, HEADERS.length)
      .setBackground("#9A3412")
      .setFontColor("#FFFFFF")
      .setFontWeight("bold")
      .setHorizontalAlignment("center");
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function formatNow_() {
  const tz = Session.getScriptTimeZone() || "Asia/Taipei";
  return Utilities.formatDate(new Date(), tz, "yyyy/MM/dd HH:mm");
}

function formatBytes_(bytes) {
  const n = Number(bytes) || 0;
  if (n <= 0) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function normalizeUrl_(raw) {
  const s = String(raw || "").trim();
  if (/^https?:\/\//i.test(s)) return s;
  return "";
}

function extractDriveId_(url) {
  const s = String(url || "").trim();
  if (!s) return "";
  const m1 = s.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (m1) return m1[1];
  const m2 = s.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (m2) return m2[1];
  return "";
}

function readFormsFromSheet_(ss) {
  const sheet = getOrCreateFormsSheet_(ss);
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];

  const values = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();
  const forms = [];

  values.forEach((row, idx) => {
    const id = String(row[0] || "").trim() || `form_${idx + 1}`;
    const name = String(row[1] || "").trim();
    const url = normalizeUrl_(row[2]);
    if (!name || !url) return;

    const category = String(row[3] || "").trim() || "常用表單";
    const tag = String(row[4] || "").trim();
    const description = String(row[5] || "").trim();
    const rawColor = String(row[6] || "").trim();
    const fileSize = String(row[7] || "").trim();
    const driveFileId = String(row[8] || "").trim() || extractDriveId_(url);
    const updatedAt = row[9] instanceof Date
      ? Utilities.formatDate(row[9], Session.getScriptTimeZone() || "Asia/Taipei", "yyyy/MM/dd HH:mm")
      : String(row[9] || "").trim();

    forms.push({
      id,
      name,
      url,
      category,
      tag,
      description,
      color: VALID_COLORS.includes(rawColor) ? rawColor : "rose",
      fileSize,
      driveFileId,
      updatedAt
    });
  });

  return forms;
}

function isPdfBytes_(bytes) {
  return Array.isArray(bytes) && bytes.length >= 5 &&
    bytes[0] === 37 && // %
    bytes[1] === 80 && // P
    bytes[2] === 68 && // D
    bytes[3] === 70 && // F
    bytes[4] === 45;   // -
}

function assertPdfEntry_(name, url, driveFileId) {
  if (/^https?:\/\/docs\.google\.com\//i.test(url)) {
    throw new Error(`「${name}」不是 PDF 檔案，僅允許 PDF 檔或 Google 雲端硬碟 PDF 連結`);
  }
  if (driveFileId) {
    try {
      const file = DriveApp.getFileById(driveFileId);
      const mime = String(file.getMimeType() || "");
      if (mime !== MimeType.PDF && mime !== "application/pdf") {
        throw new Error(`「${name}」在雲端硬碟中不是 PDF 檔（目前格式：${mime}），僅允許加入 PDF 檔`);
      }
      return;
    } catch (err) {
      if (String(err.message || err).includes("不是 PDF 檔")) throw err;
      // 若為外部未授權直接讀取 metadata 的分享連結，保留檢核但不中斷
      return;
    }
  }
  if (!/\.pdf(\?|#|$)/i.test(url)) {
    throw new Error(`「${name}」網址不是 PDF 檔（須以 .pdf 結尾或為 Google 雲端硬碟 PDF 連結）`);
  }
}

function writeFormsToSheet_(ss, forms) {
  const sheet = getOrCreateFormsSheet_(ss);
  const nowText = formatNow_();
  const cleanForms = [];
  const rows = [];

  (Array.isArray(forms) ? forms : []).forEach((f, idx) => {
    const name = String(f.name || "").trim();
    const url = normalizeUrl_(f.url);
    if (!name || !url) return;

    const driveFileId = String(f.driveFileId || "").trim() || extractDriveId_(url);
    assertPdfEntry_(name, url, driveFileId);
    const clean = {
      id: String(f.id || "").trim() || `form_${Date.now()}_${idx + 1}`,
      name,
      url,
      category: String(f.category || "").trim() || "常用表單",
      tag: String(f.tag || "").trim(),
      description: String(f.description || "").trim(),
      color: VALID_COLORS.includes(String(f.color || "").trim()) ? String(f.color).trim() : "rose",
      fileSize: String(f.fileSize || "").trim(),
      driveFileId,
      updatedAt: String(f.updatedAt || "").trim() || nowText
    };
    cleanForms.push(clean);
    rows.push([
      clean.id,
      clean.name,
      clean.url,
      clean.category,
      clean.tag,
      clean.description,
      clean.color,
      clean.fileSize,
      clean.driveFileId,
      clean.updatedAt
    ]);
  });

  const lastRow = sheet.getLastRow();
  if (lastRow >= 2) {
    sheet.getRange(2, 1, lastRow - 1, HEADERS.length).clearContent();
  }

  if (rows.length > 0) {
    sheet.getRange(2, 1, rows.length, HEADERS.length).setValues(rows);
    sheet.getRange(2, 6, rows.length, 1).setWrap(true);
    sheet.getRange(2, 1, rows.length, HEADERS.length).setVerticalAlignment("middle");
  }

  return { forms: cleanForms, updatedAt: nowText };
}

function uploadPdfToDrive_(fileName, base64Data) {
  const rawName = String(fileName || "").trim();
  if (!/\.pdf$/i.test(rawName)) {
    throw new Error("僅允許上傳副檔名為 .pdf 的檔案");
  }
  const bytes = Utilities.base64Decode(base64Data);
  if (!isPdfBytes_(bytes)) {
    throw new Error("檔案內容不是有效的 PDF 格式（拒絕非 PDF 檔）");
  }
  const folder = DriveApp.getFolderById(DRIVE_FOLDER_ID);
  const cleanName = rawName.replace(/[\\/:*?"<>|]/g, "_");
  const blob = Utilities.newBlob(bytes, "application/pdf", cleanName);
  const file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  return {
    driveFileId: file.getId(),
    url: `https://drive.google.com/file/d/${file.getId()}/view`,
    fileSize: formatBytes_(file.getSize())
  };
}

function syncDriveFolderToSheet_(ss) {
  const folder = DriveApp.getFolderById(DRIVE_FOLDER_ID);
  const existing = readFormsFromSheet_(ss);
  const existingIds = new Set(existing.map(f => f.driveFileId).filter(Boolean));
  const files = folder.getFilesByType(MimeType.PDF);
  const nowText = formatNow_();
  let addedCount = 0;

  while (files.hasNext()) {
    const file = files.next();
    const fid = file.getId();
    if (existingIds.has(fid)) continue;

    // 確保門市夥伴可檢視下載
    try {
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (_) {}

    const baseName = file.getName().replace(/\.pdf$/i, "").trim() || file.getName();
    existing.push({
      id: `form_${Date.now()}_${addedCount + 1}`,
      name: baseName,
      url: `https://drive.google.com/file/d/${fid}/view`,
      category: "常用表單",
      tag: "PDF",
      description: "",
      color: "rose",
      fileSize: formatBytes_(file.getSize()),
      driveFileId: fid,
      updatedAt: nowText
    });
    existingIds.add(fid);
    addedCount++;
  }

  const saved = writeFormsToSheet_(ss, existing);
  return { addedCount, forms: saved.forms, updatedAt: saved.updatedAt };
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// ==================== Web App API ====================
function doGet(e) {
  try {
    const ss = getSpreadsheet_();
    const forms = readFormsFromSheet_(ss);
    return jsonResponse_({
      ok: true,
      storeName: STORE_NAME,
      forms,
      updatedAt: formatNow_()
    });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    const passcode = String(body.passcode || "").trim();

    if (passcode !== ADMIN_PASSCODE) {
      return jsonResponse_({ ok: false, error: "管理密碼錯誤，拒絕操作" });
    }

    const ss = getSpreadsheet_();
    const action = String(body.action || "save").trim();

    if (action === "upload") {
      if (!body.base64Data) {
        return jsonResponse_({ ok: false, error: "缺少 PDF 檔案資料" });
      }
      const uploaded = uploadPdfToDrive_(body.fileName, body.base64Data);
      const forms = readFormsFromSheet_(ss);
      const nowText = formatNow_();

      const newItem = {
        id: String(body.id || "").trim() || `form_${Date.now()}`,
        name: String(body.name || "").trim() || String(body.fileName || "未命名表單").replace(/\.pdf$/i, ""),
        url: uploaded.url,
        category: String(body.category || "").trim() || "常用表單",
        tag: String(body.tag || "").trim(),
        description: String(body.description || "").trim(),
        color: VALID_COLORS.includes(String(body.color || "").trim()) ? String(body.color).trim() : "rose",
        fileSize: uploaded.fileSize,
        driveFileId: uploaded.driveFileId,
        updatedAt: nowText
      };

      const existingIdx = forms.findIndex(f => f.id === newItem.id);
      if (existingIdx >= 0) {
        forms[existingIdx] = newItem;
      } else {
        forms.push(newItem);
      }

      const saved = writeFormsToSheet_(ss, forms);
      return jsonResponse_({
        ok: true,
        uploaded: newItem,
        forms: saved.forms,
        updatedAt: saved.updatedAt
      });
    }

    if (action === "syncFolder") {
      const synced = syncDriveFolderToSheet_(ss);
      return jsonResponse_({
        ok: true,
        addedCount: synced.addedCount,
        forms: synced.forms,
        updatedAt: synced.updatedAt
      });
    }

    const saved = writeFormsToSheet_(ss, body.forms);
    return jsonResponse_({
      ok: true,
      count: saved.forms.length,
      forms: saved.forms,
      updatedAt: saved.updatedAt
    });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}
