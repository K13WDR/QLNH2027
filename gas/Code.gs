/**
 * 冬季登山裝備與分帳 — Google Apps Script 後端 API
 *
 * 支援功能：
 * - 9 張試算表分頁讀寫（依第 1 列標題動態對應，不寫死欄號）
 * - 列級／欄位級 Patch 更新 + LockService 並發防搶鎖（絕不整表覆蓋）
 * - 輕量變更檢查（GET ?passcode=...&checkOnly=1，大幅省山區行動流量與電量）
 * - 選用外部推播 Webhook（ntfy.sh / Telegram Bot / LINE Messaging API），關 App 鎖屏也能收到新留言通知
 *
 * 指令碼屬性（專案設定 → 指令碼屬性）可選參數：
 * - PASSCODE                    : 隊伍通關密語（預設 fallback 為下方 DEFAULT_PASSCODE）
 * - NTFY_TOPIC                  : ntfy.sh 主題名稱（免費，手機裝 ntfy App 訂閱即收推播）
 * - TELEGRAM_BOT_TOKEN          : Telegram Bot Token（需搭配 TELEGRAM_CHAT_ID）
 * - TELEGRAM_CHAT_ID            : Telegram 群組或個人 Chat ID
 * - LINE_CHANNEL_ACCESS_TOKEN   : LINE Messaging API Channel Access Token（需搭配 LINE_TO_ID）
 * - LINE_TO_ID                  : LINE 群組 ID 或 User ID
 */

// 若將此腳本獨立建立（非綁定於試算表），請填入試算表 ID；綁定於試算表時留空即可
const SPREADSHEET_ID = '';

// 預設通關密語（建議改於 Apps Script「專案設定 → 指令碼屬性」新增 PASSCODE 覆蓋此值）
const DEFAULT_PASSCODE = 'WINTER2027';

// 11 張試算表 Schema 定義（分頁名稱與第 1 列欄位名稱必須完全一致）
const SHEET_SCHEMAS = {
  '行程資訊': {
    primaryKey: '行程ID',
    readonly: false,
    headers: ['行程ID', '行程名稱', '出發日期', '結束日期', '天數', '總集合地點', '緊急聯絡人', '備註'],
    numberFields: ['天數'],
    booleanFields: [],
    dateFields: ['出發日期', '結束日期'],
  },
  '車輛': {
    primaryKey: '車輛ID',
    readonly: false,
    headers: ['車輛ID', '車輛名稱', '色系標籤', '集合出發地點', '主駕駛ID', '副駕駛ID', '座位上限', '油錢過路停車總計', '備註'],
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
      '銀行代碼', '匯款帳號',
    ],
    numberFields: [],
    booleanFields: [],
    dateFields: [],
    textFields: ['手機', '緊急連絡人手機', '銀行代碼', '匯款帳號'],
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
    headers: ['紀錄ID', '人員ID', '目錄ID', '主裝備', '備用裝備', '已打包確認', '備註', '主裝備重量g', '備用裝備重量g'],
    numberFields: ['主裝備重量g', '備用裝備重量g'],
    booleanFields: ['已打包確認'],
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
  },
  '留言板': {
    primaryKey: '留言ID',
    readonly: false,
    headers: ['留言ID', '時間', '發布者ID', '類別', '內容', '置頂', '圖片'],
    numberFields: [],
    booleanFields: ['置頂'],
    dateFields: [],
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
    headers: ['人員ID', '是否訂餐', '訂餐餐別備註', '飲食習慣', '是否租睡袋', '租借晚數與備註'],
    numberFields: [],
    booleanFields: ['是否訂餐', '是否租睡袋'],
    dateFields: [],
  },
};

function getSpreadsheet_() {
  if (SPREADSHEET_ID) {
    return SpreadsheetApp.openById(SPREADSHEET_ID);
  }
  return SpreadsheetApp.getActiveSpreadsheet();
}

function getExpectedPasscode_() {
  var prop = PropertiesService.getScriptProperties().getProperty('PASSCODE');
  return (prop && prop.trim()) ? prop.trim() : DEFAULT_PASSCODE;
}

function verifyPasscode_(inputPasscode) {
  var expected = getExpectedPasscode_();
  return String(inputPasscode || '').trim() === expected;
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
 * 檢查並補建缺少的分頁與第 1 列標題（不會覆蓋既有資料）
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
    }
  });
  Logger.log('試算表結構檢查完成！');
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
 * GET: 讀取完整 9 張表資料，或 checkOnly=1 輕量檢查變更時間戳
 * - 完整讀取：GET <WEB_APP_URL>?passcode=WINTER2027
 * - 輕量檢查：GET <WEB_APP_URL>?passcode=WINTER2027&checkOnly=1
 */
function doGet(e) {
  try {
    var params = (e && e.parameter) ? e.parameter : {};
    if (!verifyPasscode_(params.passcode)) {
      return jsonResponse_({
        ok: false,
        error: 'UNAUTHORIZED',
        message: '通關密語錯誤或未提供',
      });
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
    var data = readAllSheets_(ss);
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
    if (!verifyPasscode_(payload.passcode)) {
      return jsonResponse_({
        ok: false,
        error: 'UNAUTHORIZED',
        message: '通關密語錯誤',
      });
    }

    // 防止多人同時寫入搶鎖錯位（最多等待 15 秒）
    lock.waitLock(15000);
    lockAcquired = true;

    var ss = getSpreadsheet_();
    var operations = Array.isArray(payload.operations) ? payload.operations : [];
    var results = [];
    var newBoardNotifications = [];

    for (var i = 0; i < operations.length; i++) {
      var op = operations[i];
      var res = applyOperation_(ss, op);
      results.push(res);

      // 記錄新插入的留言板訊息，稍後釋放鎖前（或後）發送外部推播
      if (res.ok && res.action === 'inserted' && op.sheet === '留言板' && op.data) {
        newBoardNotifications.push(op.data);
      }
    }

    SpreadsheetApp.flush();
    var lastUpdated = operations.length > 0 ? bumpLastUpdated_() : getLastUpdated_();

    var snapshot = null;
    if (payload.includeSnapshot !== false) {
      snapshot = readAllSheets_(ss);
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
 * 讀取全部 9 張表
 */
function readAllSheets_(ss) {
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
        obj[colName] = deserializeCell_(colName, rawVal, schema, tz);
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

  if (action === 'delete') {
    if (rowIndex > 0) {
      sheet.deleteRow(rowIndex);
      return { opId: opId, ok: true, action: 'deleted', keyValue: keyValue };
    }
    return { opId: opId, ok: true, action: 'noop_not_found', keyValue: keyValue };
  }

  if (action === 'patch' || action === 'upsert') {
    if (rowIndex > 0) {
      // 列已存在：僅更新 patchData 內有指定的欄位，避免覆蓋他人同時編輯的欄位
      var updatedFields = [];
      Object.keys(patchData).forEach(function (fieldName) {
        if (fieldName === schema.primaryKey) return; // 主鍵不覆蓋
        var col = resolveHeaderMap_(headerColMap, fieldName, schema);
        if (!col) return;
        var val = serializeCell_(fieldName, patchData[fieldName], schema);
        var cell = sheet.getRange(rowIndex, col);
        if (schema.textFields && schema.textFields.indexOf(fieldName) !== -1) {
          cell.setNumberFormat('@');
        }
        cell.setValue(val);
        updatedFields.push(fieldName);
      });
      return { opId: opId, ok: true, action: 'patched', keyValue: keyValue, updatedFields: updatedFields };
    } else {
      // 列不存在：新增一列並依標題列對齊欄位
      var newRow = new Array(headerRow.length);
      for (var i = 0; i < headerRow.length; i++) {
        var hName = headerRow[i];
        var canonicalName = toCanonicalFieldName_(hName, schema);
        if (hName === schema.primaryKey) {
          newRow[i] = keyValue;
        } else if (Object.prototype.hasOwnProperty.call(patchData, canonicalName)) {
          newRow[i] = serializeCell_(canonicalName, patchData[canonicalName], schema);
        } else if (Object.prototype.hasOwnProperty.call(patchData, hName)) {
          newRow[i] = serializeCell_(hName, patchData[hName], schema);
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
