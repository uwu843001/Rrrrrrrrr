/**
 * Google Apps Script 免費線上排行榜後端（免建 Google Sheet、免伺服器、支援 CORS）
 *
 * 使用步驟：
 * 1. 打開 https://script.google.com/home/start 點「新專案」
 * 2. 把下方整段程式碼貼上覆蓋原本內容並儲存
 * 3. 右上角點「部署」->「新增部署作業」-> 類型選「網頁應用程式」
 * 4. 「誰可以存取」選「所有人」-> 點「部署」-> 複製產生的網址（.../exec）
 * 5. 把網址貼到 src/config.js 的 endpoint 並推送到 GitHub Pages 即完成！
 */

var STORAGE_KEY = 'GUAN_MUNTJAC_SCORES_V1';
var MAX_ENTRIES = 30;

function getStore_() {
  var raw = PropertiesService.getScriptProperties().getProperty(STORAGE_KEY);
  if (!raw) return { corridor: [], arcade: [] };
  try {
    var parsed = JSON.parse(raw);
    return {
      corridor: Array.isArray(parsed.corridor) ? parsed.corridor : [],
      arcade: Array.isArray(parsed.arcade) ? parsed.arcade : [],
    };
  } catch (e) {
    return { corridor: [], arcade: [] };
  }
}

function sortList_(list) {
  list.sort(function (a, b) {
    if (a.survived !== b.survived) return (b.survived ? 1 : 0) - (a.survived ? 1 : 0);
    if (a.clearTime !== b.clearTime) return a.clearTime - b.clearTime;
    return b.percent - a.percent;
  });
  return list.slice(0, MAX_ENTRIES);
}

function doGet(e) {
  var store = getStore_();
  return ContentService
    .createTextOutput(JSON.stringify(store))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(8000);
  try {
    var body = JSON.parse(e.postData.contents || '{}');
    var mode = body.mode === 'arcade' ? 'arcade' : 'corridor';
    var entry = {
      name: String(body.name || '無名山羌').slice(0, 12),
      clearTime: Math.max(0.1, Math.min(999, Number(body.clearTime) || 999)),
      percent: Math.max(0, Math.min(100, Number(body.percent) || 0)),
      hits: Math.max(0, Math.min(9999, Math.floor(Number(body.hits) || 0))),
      crits: Math.max(0, Math.min(9999, Math.floor(Number(body.crits) || 0))),
      rank: String(body.rank || '山羌寶寶').slice(0, 12),
      survived: !!body.survived,
      ts: Date.now(),
    };

    var store = getStore_();
    store[mode].push(entry);
    store[mode] = sortList_(store[mode]);

    PropertiesService.getScriptProperties().setProperty(STORAGE_KEY, JSON.stringify(store));
    return ContentService
      .createTextOutput(JSON.stringify({ ok: true, board: store }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}
