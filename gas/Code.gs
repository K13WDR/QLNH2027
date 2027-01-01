/**
 * 冬季登山裝備與分帳 — Google Apps Script 後端 API
 *
 * 支援功能：
 * - 9 張試算表分頁讀寫（依第 1 列標題動態對應，不寫死欄號）
 * - 列級／欄位級 Patch 更新 + LockService 並發防搶鎖（絕不整表覆蓋）
 * - 輕量變更檢查（GET ?passcode=...&checkOnly=1，大幅省山區行動流量與電量）
 * - 選用外部推播 Webhook（ntfy.sh / Telegram Bot / LINE Messaging API），關 App 鎖屏也能收到新留言通知
 *
 * 指令碼屬性（專案設定 → 指令碼屬性）：
 * - PASSCODE（必填！）          : 隊伍通關密語；未設定時一律拒絕所有請求
 * - NTFY_TOPIC                  : ntfy.sh 主題名稱（免費，手機裝 ntfy App 訂閱即收推播）
 * - TELEGRAM_BOT_TOKEN          : Telegram Bot Token（需搭配 TELEGRAM_CHAT_ID）
 * - TELEGRAM_CHAT_ID            : Telegram 群組或個人 Chat ID
 * - LINE_CHANNEL_ACCESS_TOKEN   : LINE Messaging API Channel Access Token（需搭配 LINE_TO_ID）
 * - LINE_TO_ID                  : LINE 群組 ID 或 User ID
 */

// 若將此腳本獨立建立（非綁定於試算表），請填入試算表 ID；綁定於試算表時留空即可
const SPREADSHEET_ID = '';

// 12 張試算表 Schema 定義（分頁名稱與第 1 列欄位名稱必須完全一致）
const SHEET_SCHEMAS = {
  '行程資訊': {
    primaryKey: '行程ID',
    readonly: false,
    headers: [
      '行程ID', '行程名稱', '出發日期', '結束日期', '天數', '總集合地點', '緊急聯絡人', '備註',
      '預計下山時間', '留守寬限分鐘', '平安報備狀態', '平安報備時間', '留守逾時已通知',
      '山區地點', '山區緯度', '山區經度', '總集合地圖連結', '訂餐綁定睡袋', '平安報備者ID',
      '領隊ID', '個資清除天數', '個資已清除',
    ],
    numberFields: ['天數', '留守寬限分鐘', '山區緯度', '山區經度', '個資清除天數'],
    booleanFields: ['留守逾時已通知', '訂餐綁定睡袋', '個資已清除'],
    dateFields: ['出發日期', '結束日期'],
  },
  '車輛': {
    primaryKey: '車輛ID',
    readonly: false,
    headers: ['車輛ID', '車輛名稱', '色系標籤', '集合出發地點', '主駕駛ID', '副駕駛ID', '座位上限', '油錢過路停車總計', '備註', '集合地圖連結', '車資代付者ID'],
    numberFields: ['座位上限', '油錢過路停車總計'],
    booleanFields: [],
    dateFields: [],
  },
  '人員': {
    primaryKey: '人員ID',
    readonly: false,
    headers: [
      '人員ID', '姓名', '出發地', '搭乘車輛ID', '角色備註',
      '手機', '緊急聯絡人', '緊急聯絡人關係', '緊急連絡人手機',
      '銀行代碼', '匯款帳號', '血型同意分享', '血型', '性別', '年紀', '綽號',
      '藥物過敏', '慢性病史', '個人PIN雜湊',
    ],
    numberFields: [],
    booleanFields: ['血型同意分享'],
    dateFields: [],
    textFields: ['手機', '緊急連絡人手機', '銀行代碼', '匯款帳號', '年紀', '個人PIN雜湊'],
    headerAliases: {
      '緊急連絡人手機': ['緊急聯絡人手機'],
    },
  },
  '團體裝備': {
    primaryKey: '公裝ID',
    readonly: false,
    headers: ['公裝ID', '分類', '裝備項目', '雪季必備', '需求數量', '規格備註', '裝備負責人ID', '攜帶車輛ID', '攜帶狀態', '已帶出', '已帶回', '單件重量g'],
    numberFields: ['需求數量', '單件重量g'],
    booleanFields: ['雪季必備', '已帶出', '已帶回'],
    dateFields: [],
  },
  '個人裝備目錄': {
    primaryKey: '目錄ID',
    readonly: true,
    headers: ['目錄ID', '分類', '裝備項目', '雪季必備', '預設規格備註'],
    numberFields: [],
    booleanFields: ['雪季必備'],
    dateFields: [],
  },
  '個人裝備填寫': {
    primaryKey: '紀錄ID',
    readonly: false,
    headers: ['紀錄ID', '人員ID', '目錄ID', '主裝備', '備用裝備', '已打包確認', '備註', '主裝備重量g', '備用裝備重量g', '不攜帶', '自訂裝備名稱', '自訂分類'],
    numberFields: ['主裝備重量g', '備用裝備重量g'],
    booleanFields: ['已打包確認', '不攜帶'],
    dateFields: [],
    headerAliases: {
      '主裝備重量g': ['重量g'],
    },
  },
  '分帳明細': {
    primaryKey: '帳目ID',
    readonly: false,
    headers: ['帳目ID', '日期', '代付者ID', '項目名稱', '費用類別', '金額', '分攤方式', '指定分攤人員ID清單', '備註', '收據照片'],
    numberFields: ['金額'],
    booleanFields: [],
    dateFields: ['日期'],
    mediaFields: ['收據照片'],
  },
  '留言板': {
    primaryKey: '留言ID',
    readonly: false,
    headers: ['留言ID', '時間', '發布者ID', '類別', '內容', '置頂', '圖片'],
    numberFields: [],
    booleanFields: ['置頂'],
    dateFields: [],
    mediaFields: ['圖片'],
  },
  '行程記錄': {
    primaryKey: '記錄ID',
    readonly: false,
    headers: ['記錄ID', '類型', '天數或標籤', '標題', '內容說明', '連結網址', '建立者ID', '更新時間'],
    numberFields: [],
    booleanFields: [],
    dateFields: [],
  },
  '餐食規劃': {
    primaryKey: '餐食ID',
    readonly: false,
    headers: ['餐食ID', '天數', '餐別', '用餐方式', '餐點內容', '食材清單', '採買攜帶人ID', '攜帶車輛ID', '預估重量g', '已準備', '備註'],
    numberFields: ['預估重量g'],
    booleanFields: ['已準備'],
    dateFields: [],
  },
  '訂餐租借': {
    primaryKey: '人員ID',
    readonly: false,
    headers: [
      '人員ID', '是否訂餐', '訂餐餐別備註', '飲食習慣', '是否租睡袋', '租借晚數與備註',
      '訂餐金額', '訂餐付款人ID', '租睡袋金額', '租睡袋付款人ID',
    ],
    numberFields: ['訂餐金額', '租睡袋金額'],
    booleanFields: ['是否訂餐', '是否租睡袋'],
    dateFields: [],
  },
  '還款紀錄': {
    primaryKey: '還款ID',
    readonly: false,
    headers: ['還款ID', '付款人ID', '收款人ID', '金額', '時間', '確認狀態', '備註'],
    numberFields: ['金額'],
    booleanFields: [],
    dateFields: [],
  },
};

const LAZY_MEDIA_SENTINEL = '__LAZY_MEDIA__';

// 修改鎖保護範圍（方案 A：只鎖寫入與刪除，不鎖緊急讀取）
const SENSITIVE_MEMBER_FIELDS = [
  '手機',
  '緊急聯絡人',
  '緊急聯絡人關係',
  '緊急連絡人手機',
  '銀行代碼',
  '匯款帳號',
  '血型同意分享',
  '血型',
  '藥物過敏',
  '慢性病史',
];

function hashMemberPin_(memberId, pin) {
  var raw = 'QLNH_PIN_V1:' + String(memberId || '').trim() + ':' + String(pin || '').trim();
  var digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    raw,
    Utilities.Charset.UTF_8
  );
  return digest.map(function (b) {
    var v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? '0' + v : v;
  }).join('');
}

function getSpreadsheet_() {
  if (SPREADSHEET_ID) {
    return SpreadsheetApp.openById(SPREADSHEET_ID);
  }
  return SpreadsheetApp.getActiveSpreadsheet();
}

function getExpectedPasscode_() {
  var prop = PropertiesService.getScriptProperties().getProperty('PASSCODE');
  return (prop && prop.trim()) ? prop.trim() : '';
}

function checkPasscodeAuth_(inputPasscode) {
  var expected = getExpectedPasscode_();
  if (!expected) {
    return {
      ok: false,
      error: 'PASSCODE_NOT_CONFIGURED',
      message: '後端尚未於 Apps Script 指令碼屬性設定 PASSCODE，為保護資料安全已拒絕存取',
    };
  }
  if (String(inputPasscode || '').trim() !== expected) {
    return {
      ok: false,
      error: 'UNAUTHORIZED',
      message: '通關密語錯誤或未提供',
    };
  }
  return { ok: true };
}

/**
 * 簡單觸發器：直接於 Google 試算表編輯儲存格時自動更新 LAST_UPDATED，
 * 讓前端輕量 checkOnly 輪詢能即時偵測人工修改。
 */
function onEdit() {
  try {
    bumpLastUpdated_();
  } catch (err) {
    Logger.log('onEdit bumpLastUpdated skipped: ' + String(err));
  }
}

/**
 * 可安裝觸發器處理函式（支援 onEdit 與 onChange 貼上／刪列／新增分頁）
 */
function onSpreadsheetChanged() {
  bumpLastUpdated_();
}

/**
 * 一鍵安裝必要觸發器（請於 Apps Script 編輯器手動執行一次完成 Google 授權）：
 * - 試算表 onEdit / onChange → 自動更新 LAST_UPDATED
 * - 每 15 分鐘定時檢查 → 留守逾時未報平安自動透過現有推播通知留守人
 * - 每日凌晨 3 點檢查 → 行程結束後超過指定天數（預設 30 天）自動清除敏感個資
 */
function installSafetyAndEditTriggers() {
  var ss = getSpreadsheet_();
  var existing = ScriptApp.getProjectTriggers();
  var managedHandlers = [
    'onSpreadsheetChanged',
    'checkOverdueSafetyAlerts',
    'purgePersonalDataAfterTrip',
  ];

  existing.forEach(function (t) {
    if (managedHandlers.indexOf(t.getHandlerFunction()) !== -1) {
      ScriptApp.deleteTrigger(t);
    }
  });

  ScriptApp.newTrigger('onSpreadsheetChanged').forSpreadsheet(ss).onEdit().create();
  ScriptApp.newTrigger('onSpreadsheetChanged').forSpreadsheet(ss).onChange().create();
  ScriptApp.newTrigger('checkOverdueSafetyAlerts').timeBased().everyMinutes(15).create();
  ScriptApp.newTrigger('purgePersonalDataAfterTrip').timeBased().everyDays(1).atHour(3).create();
  Logger.log('已成功安裝 onEdit / onChange、每 15 分鐘留守逾時檢查、每日個資自動清除觸發器！');
}

/**
 * 行程結束後自動清除敏感個資（預設結束日期後 30 天執行，保留姓名、分帳與裝備紀錄）：
 * 清空欄位：手機、緊急聯絡人／關係／手機、銀行代碼、匯款帳號、血型同意分享／血型／藥物過敏／慢性病史、個人PIN雜湊
 */
function purgePersonalDataAfterTrip() {
  var ss = getSpreadsheet_();
  var tripRows = readAllSheets_(ss, false)['行程資訊'];
  if (!tripRows || tripRows.length === 0) return;

  var trip = tripRows[0];
  if (trip['個資已清除']) return;

  var endStr = String(trip['結束日期'] || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(endStr)) return;

  var retentionDays = trip['個資清除天數'];
  if (retentionDays === undefined || retentionDays === null || retentionDays === '') {
    retentionDays = 30;
  } else {
    retentionDays = Number(retentionDays);
    if (isNaN(retentionDays)) retentionDays = 30;
  }
  // 0 表示停用自動清除
  if (retentionDays <= 0) return;

  var endDateMs = new Date(endStr + 'T23:59:59+08:00').getTime();
  if (isNaN(endDateMs)) return;

  var cutoffMs = endDateMs + retentionDays * 24 * 60 * 60 * 1000;
  if (Date.now() <= cutoffMs) return;

  var sheet = ss.getSheetByName('人員');
  if (sheet && sheet.getLastRow() >= 2) {
    var lastRow = sheet.getLastRow();
    var lastCol = sheet.getLastColumn();
    var headerRow = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
      return String(h || '').trim();
    });
    var schema = SHEET_SCHEMAS['人員'];
    var headerColMap = {};
    for (var c = 0; c < headerRow.length; c++) {
      if (headerRow[c]) headerColMap[headerRow[c]] = c + 1;
    }

    var fieldsToClear = SENSITIVE_MEMBER_FIELDS.concat(['個人PIN雜湊']);
    fieldsToClear.forEach(function (fieldName) {
      var col = resolveHeaderMap_(headerColMap, fieldName, schema);
      if (!col) return;
      var clearVal = fieldName === '血型同意分享' ? false : '';
      var fillVals = [];
      for (var r = 2; r <= lastRow; r++) {
        fillVals.push([clearVal]);
      }
      sheet.getRange(2, col, fillVals.length, 1).setValues(fillVals);
    });
  }

  applyOperation_(ss, {
    opId: 'PURGE_PII_' + Date.now(),
    sheet: '行程資訊',
    op: 'patch',
    keyValue: trip['行程ID'],
    data: { '個資已清除': true },
  });
  bumpLastUpdated_();
  var tripName = trip['行程名稱'] || '冬季登山行程';
  Logger.log('已完成行程結束後個資自動清除：' + tripName);
  try {
    dispatchExternalPush_(
      '🔒 【個資已自動清除】' + tripName,
      '行程結束已滿 ' + retentionDays + ' 天，系統已自動清空隊員手機、緊急聯絡人、匯款帳號與醫療欄位（姓名與分帳紀錄已完整保留）。'
    );
  } catch (ignorePushErr) {}
}

/**
 * 留守逾時定時檢查（每 15 分鐘由 GAS 時間觸發器執行）：
 * 若超過「預計下山時間 + 留守寬限分鐘」仍未標記「已平安下山」，
 * 透過現有外部推播（ntfy / Telegram / LINE）通知留守人，並標記「留守逾時已通知 = TRUE」避免重複轟炸。
 */
function checkOverdueSafetyAlerts() {
  var ss = getSpreadsheet_();
  var tripRows = readAllSheets_(ss, false)['行程資訊'];
  if (!tripRows || tripRows.length === 0) return;

  var trip = tripRows[0];
  var expectedStr = String(trip['預計下山時間'] || '').trim();
  if (!expectedStr) return;

  var status = String(trip['平安報備狀態'] || '').trim();
  if (status === '已平安下山') return;
  if (trip['留守逾時已通知']) return;

  // 若無時區尾碼（來自 HTML datetime-local，例如 "2027-01-25T17:00"），一律視為台灣時間 +08:00
  var isoToParse = expectedStr;
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(expectedStr)) {
    isoToParse = expectedStr.replace(' ', 'T') + '+08:00';
  }
  var expectedDate = new Date(isoToParse);
  if (isNaN(expectedDate.getTime())) return;

  var graceMin = Number(trip['留守寬限分鐘']);
  if (isNaN(graceMin) || graceMin < 0) graceMin = 60;
  var deadlineMs = expectedDate.getTime() + graceMin * 60 * 1000;

  if (Date.now() <= deadlineMs) return;

  var tripName = trip['行程名稱'] || '冬季登山隊';
  var contact = trip['緊急聯絡人'] || '留守人';
  var mountain = trip['山區地點'] ? '（山區：' + trip['山區地點'] + '）' : '';
  var title = '🚨 【留守逾時警報】' + tripName;
  var body =
    '隊伍已超過預計下山時間（' + expectedStr.replace('T', ' ') + '）加上寬限 ' + graceMin + ' 分鐘，尚未回報「已平安下山」' + mountain + '。\n' +
    '請留守人（' + contact + '）立即嘗試聯繫領隊／隊員或查看衛星定位；註：若隊伍位於無訊號路段，報平安訊息可能延遲送達。';

  dispatchExternalPush_(title, body);
  applyOperation_(ss, {
    opId: 'SAFETY_ALERT_' + Date.now(),
    sheet: '行程資訊',
    op: 'patch',
    keyValue: trip['行程ID'],
    data: { '留守逾時已通知': true },
  });
  bumpLastUpdated_();
  Logger.log('已發送留守逾時警報：' + tripName);
}

function getLastUpdated_() {
  var props = PropertiesService.getScriptProperties();
  var val = props.getProperty('LAST_UPDATED');
  if (!val) {
    val = new Date().toISOString();
    props.setProperty('LAST_UPDATED', val);
  }
  return val;
}

function bumpLastUpdated_() {
  var now = new Date().toISOString();
  PropertiesService.getScriptProperties().setProperty('LAST_UPDATED', now);
  return now;
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * 檢查並補建缺少的分頁與缺少的欄位標題（絕不覆蓋既有資料）
 */
function setupMissingSheets() {
  var ss = getSpreadsheet_();
  Object.keys(SHEET_SCHEMAS).forEach(function (sheetName) {
    var schema = SHEET_SCHEMAS[sheetName];
    var sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
      sheet.getRange(1, 1, 1, schema.headers.length).setValues([schema.headers]);
      sheet.setFrozenRows(1);
    } else if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, schema.headers.length).setValues([schema.headers]);
      sheet.setFrozenRows(1);
    } else {
      var lastCol = Math.max(1, sheet.getLastColumn());
      var existingHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
        return String(h || '').trim();
      });
      var toAppend = [];
      schema.headers.forEach(function (h) {
        var found = existingHeaders.indexOf(h) !== -1;
        if (!found && schema.headerAliases && schema.headerAliases[h]) {
          found = schema.headerAliases[h].some(function (alias) {
            return existingHeaders.indexOf(alias) !== -1;
          });
        }
        if (!found) toAppend.push(h);
      });
      if (toAppend.length > 0) {
        sheet.getRange(1, lastCol + 1, 1, toAppend.length).setValues([toAppend]);
      }
    }
  });
  Logger.log('試算表結構與欄位檢查完成！');
}

/**
 * 測試外部推播 Webhook（請先於「專案設定 → 指令碼屬性」填入 NTFY_TOPIC / TELEGRAM / LINE 其中之一）
 * 首次手動執行此函式也會觸發 Google 授權外部連線權限。
 */
function testPushWebhook() {
  var sent = dispatchExternalPush_(
    '🏔️ 冬季登山推播測試',
    '恭喜！外部即時推播串接成功，之後隊友在留言板發布新訊息，就算關掉手機 App 也能秒收通知。'
  );
  Logger.log('外部推播測試結果：' + JSON.stringify(sent));
}

/**
 * GET: 讀取完整試算表資料，或 checkOnly=1 輕量檢查變更時間戳
 * - 完整讀取：GET <WEB_APP_URL>?passcode=<PASSCODE>
 * - 輕量檢查：GET <WEB_APP_URL>?passcode=<PASSCODE>&checkOnly=1
 */
function doGet(e) {
  try {
    var params = (e && e.parameter) ? e.parameter : {};
    var auth = checkPasscodeAuth_(params.passcode);
    if (!auth.ok) {
      return jsonResponse_(auth);
    }

    var lastUpdated = getLastUpdated_();
    if (String(params.checkOnly || '') === '1') {
      return jsonResponse_({
        ok: true,
        checkOnly: true,
        lastUpdated: lastUpdated,
        serverTime: new Date().toISOString(),
      });
    }

    var ss = getSpreadsheet_();

    // 單張照片懶載入端點：GET ?passcode=...&action=media&sheet=留言板&keyValue=MSG_xxx
    if (String(params.action || '') === 'media') {
      var mediaSheet = String(params.sheet || '');
      var mediaKey = String(params.keyValue || '').trim();
      var mediaData = readSingleMedia_(ss, mediaSheet, mediaKey);
      return jsonResponse_({
        ok: true,
        sheet: mediaSheet,
        keyValue: mediaKey,
        media: mediaData,
        serverTime: new Date().toISOString(),
      });
    }

    var omitMedia = String(params.omitMedia || '') === '1';
    var data = readAllSheets_(ss, omitMedia);
    return jsonResponse_({
      ok: true,
      lastUpdated: lastUpdated,
      serverTime: new Date().toISOString(),
      data: data,
    });
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: 'SERVER_ERROR',
      message: err && err.message ? err.message : String(err),
    });
  }
}

/**
 * POST: 接收前端離線佇列的列級／欄位級異動（絕不整表覆蓋）
 * 前端務必以 Content-Type: text/plain;charset=utf-8 傳送 JSON 字串避免 CORS preflight
 */
function doPost(e) {
  var lock = LockService.getScriptLock();
  var lockAcquired = false;

  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse_({
        ok: false,
        error: 'BAD_REQUEST',
        message: '缺少請求內容',
      });
    }

    var payload = JSON.parse(e.postData.contents);
    var auth = checkPasscodeAuth_(payload.passcode);
    if (!auth.ok) {
      return jsonResponse_(auth);
    }

    // 防止多人同時寫入搶鎖錯位（最多等待 15 秒）
    lock.waitLock(15000);
    lockAcquired = true;

    var ss = getSpreadsheet_();
    var cache = CacheService.getScriptCache();
    var operations = Array.isArray(payload.operations) ? payload.operations : [];
    var results = [];
    var newBoardNotifications = [];
    var anyMutated = false;

    for (var i = 0; i < operations.length; i++) {
      var op = operations[i];
      var opId = op && op.opId ? String(op.opId).trim() : '';

      // 冪等去重：網路逾時重送同一 opId 時直接回傳先前成功結果，避免重複寫入與重複推播
      if (opId) {
        var cachedRaw = cache.get('OP_' + opId);
        if (cachedRaw) {
          try {
            var cachedRes = JSON.parse(cachedRaw);
            cachedRes.deduplicated = true;
            results.push(cachedRes);
            continue;
          } catch (ignoreParseErr) {}
        }
      }

      var res = applyOperation_(ss, op);
      results.push(res);

      if (res.ok) {
        anyMutated = true;
        if (opId) {
          try {
            cache.put('OP_' + opId, JSON.stringify(res), 21600); // 快取 6 小時
          } catch (ignoreCacheErr) {}
        }
        // 僅於首次實際新增留言時發送外部推播
        if (res.action === 'inserted' && op.sheet === '留言板' && op.data) {
          newBoardNotifications.push(op.data);
        }
      }
    }

    SpreadsheetApp.flush();
    var lastUpdated = anyMutated ? bumpLastUpdated_() : getLastUpdated_();

    var snapshot = null;
    if (payload.includeSnapshot !== false) {
      snapshot = readAllSheets_(ss, Boolean(payload.omitMedia));
    }

    // 盡早釋放鎖再執行外部 Webhook，不阻塞其他隊友寫入
    lock.releaseLock();
    lockAcquired = false;

    if (newBoardNotifications.length > 0) {
      try {
        notifyNewBoardMessages_(newBoardNotifications, snapshot ? snapshot['人員'] : []);
      } catch (pushErr) {
        // 外部推播失敗絕不影響主流程回傳成功
        Logger.log('External push skipped/failed: ' + String(pushErr));
      }
    }

    var response = {
      ok: true,
      lastUpdated: lastUpdated,
      serverTime: new Date().toISOString(),
      results: results,
    };

    if (snapshot !== null) {
      response.data = snapshot;
    }

    return jsonResponse_(response);
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: 'SERVER_ERROR',
      message: err && err.message ? err.message : String(err),
    });
  } finally {
    if (lockAcquired) {
      lock.releaseLock();
    }
  }
}

/**
 * 將新留言轉發至已設定的外部推播通道（ntfy / Telegram / LINE）
 */
function notifyNewBoardMessages_(newMessages, members) {
  var memberNameMap = {};
  if (Array.isArray(members)) {
    for (var i = 0; i < members.length; i++) {
      memberNameMap[members[i]['人員ID']] = members[i]['姓名'];
    }
  }

  for (var j = 0; j < newMessages.length; j++) {
    var msg = newMessages[j];
    var author = memberNameMap[msg['發布者ID']] || msg['發布者ID'] || '隊友';
    var cat = msg['類別'] || '留言';
    var body = String(msg['內容'] || '').trim();
    if (!body && msg['圖片']) body = '（張貼了一張照片）';
    if (body.length > 140) body = body.slice(0, 140) + '…';

    var title = '🏔️ [' + cat + '] ' + author;
    dispatchExternalPush_(title, body);
  }
}

function dispatchExternalPush_(title, body) {
  var props = PropertiesService.getScriptProperties();
  var sent = [];

  // 1. ntfy.sh（免費免註冊，手機裝 ntfy App 訂閱專屬主題即收鎖屏推播）
  var ntfyTopic = (props.getProperty('NTFY_TOPIC') || '').trim();
  if (ntfyTopic) {
    UrlFetchApp.fetch('https://ntfy.sh/' + encodeURIComponent(ntfyTopic), {
      method: 'post',
      contentType: 'text/plain; charset=utf-8',
      headers: {
        'Title': title,
        'Priority': 'high',
      },
      payload: body,
      muteHttpExceptions: true,
    });
    sent.push('ntfy');
  }

  // 2. Telegram Bot
  var tgToken = (props.getProperty('TELEGRAM_BOT_TOKEN') || '').trim();
  var tgChatId = (props.getProperty('TELEGRAM_CHAT_ID') || '').trim();
  if (tgToken && tgChatId) {
    UrlFetchApp.fetch('https://api.telegram.org/bot' + tgToken + '/sendMessage', {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify({
        chat_id: tgChatId,
        text: title + '\n' + body,
      }),
      muteHttpExceptions: true,
    });
    sent.push('telegram');
  }

  // 3. LINE Messaging API Push
  var lineToken = (props.getProperty('LINE_CHANNEL_ACCESS_TOKEN') || '').trim();
  var lineToId = (props.getProperty('LINE_TO_ID') || '').trim();
  if (lineToken && lineToId) {
    UrlFetchApp.fetch('https://api.line.me/v2/bot/message/push', {
      method: 'post',
      contentType: 'application/json',
      headers: {
        'Authorization': 'Bearer ' + lineToken,
      },
      payload: JSON.stringify({
        to: lineToId,
        messages: [{ type: 'text', text: title + '\n' + body }],
      }),
      muteHttpExceptions: true,
    });
    sent.push('line');
  }

  return sent;
}

/**
 * 單張照片懶載入（節省全表同步流量）
 */
function readSingleMedia_(ss, sheetName, keyValue) {
  var schema = SHEET_SCHEMAS[sheetName];
  if (!schema || !schema.mediaFields || schema.mediaFields.length === 0 || !keyValue) {
    return '';
  }
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() < 2) return '';

  var lastCol = sheet.getLastColumn();
  var headerRow = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });
  var headerColMap = {};
  for (var c = 0; c < headerRow.length; c++) {
    if (headerRow[c]) headerColMap[headerRow[c]] = c + 1;
  }

  var pkCol = headerColMap[schema.primaryKey];
  var mediaCol = headerColMap[schema.mediaFields[0]];
  if (!pkCol || !mediaCol) return '';

  var rowIndex = findRowByPrimaryKey_(sheet, pkCol, keyValue);
  if (rowIndex <= 0) return '';
  var val = sheet.getRange(rowIndex, mediaCol).getValue();
  return val ? String(val) : '';
}

/**
 * 讀取全部試算表分頁；omitMedia=true 時將圖片 Data URL 替換為輕量標記 __LAZY_MEDIA__
 */
function readAllSheets_(ss, omitMedia) {
  var result = {};
  var tz = ss.getSpreadsheetTimeZone() || 'Asia/Taipei';

  Object.keys(SHEET_SCHEMAS).forEach(function (sheetName) {
    var schema = SHEET_SCHEMAS[sheetName];
    var sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      result[sheetName] = [];
      return;
    }

    var lastRow = sheet.getLastRow();
    var lastCol = sheet.getLastColumn();
    if (lastRow < 2 || lastCol < 1) {
      result[sheetName] = [];
      return;
    }

    var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
    var headerRow = values[0].map(function (h) { return String(h || '').trim(); });
    var headerIndexMap = {};
    for (var c = 0; c < headerRow.length; c++) {
      if (headerRow[c]) {
        headerIndexMap[headerRow[c]] = c;
      }
    }

    var rows = [];
    for (var r = 1; r < values.length; r++) {
      var rawRow = values[r];
      var pkIdx = headerIndexMap[schema.primaryKey];
      var pkVal = pkIdx !== undefined ? String(rawRow[pkIdx] === null || rawRow[pkIdx] === undefined ? '' : rawRow[pkIdx]).trim() : '';

      // 略過空白列（主鍵為空）
      if (!pkVal) continue;

      var obj = {};
      for (var hIdx = 0; hIdx < schema.headers.length; hIdx++) {
        var colName = schema.headers[hIdx];
        var colIndex = resolveHeaderMap_(headerIndexMap, colName, schema);
        var rawVal = colIndex !== undefined ? rawRow[colIndex] : '';
        // 絕不回傳個人 PIN 雜湊值至前端，僅提供布林旗標「已設PIN」
        if (sheetName === '人員' && colName === '個人PIN雜湊') {
          obj['已設PIN'] = Boolean(rawVal !== null && rawVal !== undefined && String(rawVal).trim());
          continue;
        }
        var parsed = deserializeCell_(colName, rawVal, schema, tz);
        if (
          omitMedia &&
          schema.mediaFields &&
          schema.mediaFields.indexOf(colName) !== -1 &&
          typeof parsed === 'string' &&
          parsed.indexOf('data:image/') === 0
        ) {
          obj[colName] = LAZY_MEDIA_SENTINEL;
        } else {
          obj[colName] = parsed;
        }
      }
      rows.push(obj);
    }

    result[sheetName] = rows;
  });

  return result;
}

/**
 * 執行單筆列級／欄位級操作（patch / upsert / delete）
 */
function applyOperation_(ss, op) {
  var opId = op && op.opId ? String(op.opId) : '';
  var sheetName = op && op.sheet ? String(op.sheet) : '';
  var action = op && op.op ? String(op.op) : '';
  var keyValue = op && op.keyValue !== undefined && op.keyValue !== null ? String(op.keyValue).trim() : '';
  var patchData = (op && op.data && typeof op.data === 'object') ? op.data : {};

  var schema = SHEET_SCHEMAS[sheetName];
  if (!schema) {
    return { opId: opId, ok: false, error: 'UNKNOWN_SHEET', sheet: sheetName };
  }
  if (schema.readonly) {
    return { opId: opId, ok: false, error: 'READONLY_SHEET', sheet: sheetName };
  }
  if (!keyValue) {
    return { opId: opId, ok: false, error: 'MISSING_PRIMARY_KEY', sheet: sheetName };
  }

  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
    sheet.getRange(1, 1, 1, schema.headers.length).setValues([schema.headers]);
    sheet.setFrozenRows(1);
  }

  var lastCol = Math.max(sheet.getLastColumn(), schema.headers.length);
  var headerRow = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });

  // 確保標題列存在
  if (headerRow.join('') === '') {
    sheet.getRange(1, 1, 1, schema.headers.length).setValues([schema.headers]);
    headerRow = schema.headers.slice();
  }

  var headerColMap = {}; // columnName -> 1-based column index
  for (var c = 0; c < headerRow.length; c++) {
    if (headerRow[c]) {
      headerColMap[headerRow[c]] = c + 1;
    }
  }

  var pkCol = headerColMap[schema.primaryKey];
  if (!pkCol) {
    return { opId: opId, ok: false, error: 'PRIMARY_KEY_HEADER_NOT_FOUND', sheet: sheetName };
  }

  var rowIndex = findRowByPrimaryKey_(sheet, pkCol, keyValue);

  // 「人員」方案 A 個人 4 位數 PIN 驗證（只鎖敏感欄位修改與刪除，不鎖緊急讀取）
  var safeData = {};
  Object.keys(patchData).forEach(function (k) {
    safeData[k] = patchData[k];
  });

  if (sheetName === '人員') {
    var verifyPin = String(safeData['_verifyPin'] || '').trim();
    var newPin = String(safeData['_newPin'] || '').trim();
    var clearPin = Boolean(safeData['_clearPin']);
    delete safeData['_verifyPin'];
    delete safeData['_newPin'];
    delete safeData['_clearPin'];
    delete safeData['個人PIN雜湊'];
    delete safeData['已設PIN'];

    var pinCol = resolveHeaderMap_(headerColMap, '個人PIN雜湊', schema);
    var existingHash = '';
    if (rowIndex > 0 && pinCol) {
      existingHash = String(sheet.getRange(rowIndex, pinCol).getValue() || '').trim();
    }

    var needsPinCheck = false;
    if (existingHash) {
      if (action === 'delete' || newPin || clearPin) {
        needsPinCheck = true;
      } else if (rowIndex > 0 && (action === 'patch' || action === 'upsert')) {
        var currentRowVals = sheet.getRange(rowIndex, 1, 1, lastCol).getValues()[0];
        var tz = ss.getSpreadsheetTimeZone() || 'Asia/Taipei';
        for (var sf = 0; sf < SENSITIVE_MEMBER_FIELDS.length; sf++) {
          var field = SENSITIVE_MEMBER_FIELDS[sf];
          if (!Object.prototype.hasOwnProperty.call(safeData, field)) continue;
          var fCol = resolveHeaderMap_(headerColMap, field, schema);
          var curVal = fCol ? deserializeCell_(field, currentRowVals[fCol - 1], schema, tz) : defaultCellValue_(field, schema);
          var nextVal = deserializeCell_(field, safeData[field], schema, tz);
          if (String(curVal) !== String(nextVal)) {
            needsPinCheck = true;
            break;
          }
        }
      }
    }

    if (needsPinCheck) {
      if (!verifyPin) {
        return {
          opId: opId,
          ok: false,
          error: 'PIN_REQUIRED',
          message: '此隊員已設定個人 4 位數 PIN 碼，修改敏感資料或刪除前請先輸入 PIN 驗證',
          sheet: sheetName,
          keyValue: keyValue,
        };
      }
      if (!/^\d{4}$/.test(verifyPin) || hashMemberPin_(keyValue, verifyPin) !== existingHash) {
        return {
          opId: opId,
          ok: false,
          error: 'PIN_INVALID',
          message: '個人 4 位數 PIN 碼錯誤，已拒絕修改（忘記 PIN 請領隊於試算表清空「個人PIN雜湊」重設）',
          sheet: sheetName,
          keyValue: keyValue,
        };
      }
    }

    if (clearPin) {
      safeData['個人PIN雜湊'] = '';
    } else if (newPin) {
      if (!/^\d{4}$/.test(newPin)) {
        return {
          opId: opId,
          ok: false,
          error: 'PIN_FORMAT_INVALID',
          message: '個人 PIN 碼必須為 4 位數字',
          sheet: sheetName,
          keyValue: keyValue,
        };
      }
      safeData['個人PIN雜湊'] = hashMemberPin_(keyValue, newPin);
    }
  }

  if (action === 'delete') {
    if (rowIndex > 0) {
      sheet.deleteRow(rowIndex);
      return { opId: opId, ok: true, action: 'deleted', keyValue: keyValue };
    }
    return { opId: opId, ok: true, action: 'noop_not_found', keyValue: keyValue };
  }

  if (action === 'patch' || action === 'upsert') {
    if (rowIndex > 0) {
      // 列已存在：僅更新 safeData 內有指定的欄位，避免覆蓋他人同時編輯的欄位
      var updatedFields = [];
      Object.keys(safeData).forEach(function (fieldName) {
        if (fieldName === schema.primaryKey) return; // 主鍵不覆蓋
        var col = resolveHeaderMap_(headerColMap, fieldName, schema);
        if (!col) return;
        var val = serializeCell_(fieldName, safeData[fieldName], schema);
        var cell = sheet.getRange(rowIndex, col);
        if (schema.textFields && schema.textFields.indexOf(fieldName) !== -1) {
          cell.setNumberFormat('@');
        }
        cell.setValue(val);
        updatedFields.push(fieldName);
      });
      return { opId: opId, ok: true, action: 'patched', keyValue: keyValue, updatedFields: updatedFields };
    } else if (action === 'patch') {
      // 安全規則：patch 找不到主鍵時不可新增殘缺／空白列，回報資料已被刪除
      return {
        opId: opId,
        ok: false,
        error: 'NOT_FOUND_DELETED',
        message: '資料已被刪除，無法更新',
        sheet: sheetName,
        keyValue: keyValue,
      };
    } else {
      // 只有 upsert 可新增一列並依標題列對齊欄位
      var newRow = new Array(headerRow.length);
      for (var i = 0; i < headerRow.length; i++) {
        var hName = headerRow[i];
        var canonicalName = toCanonicalFieldName_(hName, schema);
        if (hName === schema.primaryKey) {
          newRow[i] = keyValue;
        } else if (Object.prototype.hasOwnProperty.call(safeData, canonicalName)) {
          newRow[i] = serializeCell_(canonicalName, safeData[canonicalName], schema);
        } else if (Object.prototype.hasOwnProperty.call(safeData, hName)) {
          newRow[i] = serializeCell_(hName, safeData[hName], schema);
        } else {
          newRow[i] = defaultCellValue_(canonicalName, schema);
        }
      }
      var targetRowIdx = sheet.getLastRow() + 1;
      for (var t = 0; t < headerRow.length; t++) {
        var cName = toCanonicalFieldName_(headerRow[t], schema);
        if (schema.textFields && schema.textFields.indexOf(cName) !== -1) {
          sheet.getRange(targetRowIdx, t + 1).setNumberFormat('@');
        }
      }
      sheet.getRange(targetRowIdx, 1, 1, newRow.length).setValues([newRow]);
      return { opId: opId, ok: true, action: 'inserted', keyValue: keyValue };
    }
  }

  return { opId: opId, ok: false, error: 'UNKNOWN_OP', op: action };
}

function resolveHeaderMap_(mapObj, fieldName, schema) {
  if (mapObj[fieldName] !== undefined) return mapObj[fieldName];
  if (schema.headerAliases && schema.headerAliases[fieldName]) {
    var aliases = schema.headerAliases[fieldName];
    for (var i = 0; i < aliases.length; i++) {
      if (mapObj[aliases[i]] !== undefined) return mapObj[aliases[i]];
    }
  }
  return undefined;
}

function toCanonicalFieldName_(headerName, schema) {
  if (!schema.headerAliases) return headerName;
  var keys = Object.keys(schema.headerAliases);
  for (var i = 0; i < keys.length; i++) {
    var canonical = keys[i];
    if (schema.headerAliases[canonical].indexOf(headerName) !== -1) {
      return canonical;
    }
  }
  return headerName;
}

function findRowByPrimaryKey_(sheet, pkCol, keyValue) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return -1;
  var keys = sheet.getRange(2, pkCol, lastRow - 1, 1).getValues();
  for (var i = 0; i < keys.length; i++) {
    if (String(keys[i][0] === null || keys[i][0] === undefined ? '' : keys[i][0]).trim() === keyValue) {
      return i + 2; // 1-based sheet row
    }
  }
  return -1;
}

function deserializeCell_(colName, rawVal, schema, tz) {
  if (schema.booleanFields.indexOf(colName) !== -1) {
    if (typeof rawVal === 'boolean') return rawVal;
    var s = String(rawVal || '').trim().toLowerCase();
    return s === 'true' || s === 'yes' || s === '1' || s === '✓' || s === 'v' || s === '★' || s === '是';
  }
  if (schema.numberFields.indexOf(colName) !== -1) {
    if (typeof rawVal === 'number') return isNaN(rawVal) ? 0 : rawVal;
    var cleaned = String(rawVal || '').replace(/,/g, '').trim();
    var num = Number(cleaned);
    return isNaN(num) ? 0 : num;
  }
  if (schema.dateFields.indexOf(colName) !== -1) {
    if (rawVal instanceof Date && !isNaN(rawVal.getTime())) {
      return Utilities.formatDate(rawVal, tz, 'yyyy-MM-dd');
    }
    return String(rawVal || '').trim();
  }
  if (rawVal === null || rawVal === undefined) return '';
  return String(rawVal);
}

function serializeCell_(colName, val, schema) {
  if (schema.booleanFields.indexOf(colName) !== -1) {
    return Boolean(val);
  }
  if (schema.numberFields.indexOf(colName) !== -1) {
    var num = Number(val);
    return isNaN(num) ? 0 : num;
  }
  if (val === null || val === undefined) return '';
  return String(val);
}

function defaultCellValue_(colName, schema) {
  if (schema.booleanFields.indexOf(colName) !== -1) return false;
  if (schema.numberFields.indexOf(colName) !== -1) return 0;
  return '';
}
