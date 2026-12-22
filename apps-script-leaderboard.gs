/**
 * Google Apps Script 免費線上排行榜後端（免建 Google Sheet、免伺服器、支援 CORS）
 * 已內建資安防護：Payload 大小限制、runId 防重複、暱稱冷卻與全域頻率限制、
 * 遊戲數值合理性反作弊檢查、伺服器端重算稱號、安全錯誤訊息。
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
var MAX_PAYLOAD_BYTES = 2048;
var GLOBAL_LIMIT_PER_MIN = 25;
var NAME_COOLDOWN_SEC = 8;
var RUN_ID_TTL_SEC = 600;

function jsonResp_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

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

function sanitizeName_(raw) {
  var cleaned = String(raw || '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/[<>"'&]/g, '')
    .trim()
    .slice(0, 12);
  return cleaned || '無名山羌';
}

function computeRankServer_(mode, survived, clearTime) {
  if (!survived) return '倒地直播主';
  if (mode === 'arcade') {
    if (clearTime <= 20) return '光速狂暴羌王';
    if (clearTime <= 30) return '三羌速殺神';
    if (clearTime <= 45) return '惡名討伐師';
    return '山羌寶寶';
  }
  if (clearTime <= 10) return '傳奇光速羌王';
  if (clearTime <= 16) return '惡名速通神';
  if (clearTime <= 24) return '三羌大師';
  if (clearTime <= 35) return '山羌寶寶';
  return '確定要拍嗎';
}

function doGet(e) {
  var store = getStore_();
  return jsonResp_(store);
}

function doPost(e) {
  var rawContents = (e && e.postData && e.postData.contents) ? String(e.postData.contents) : '';
  if (rawContents.length === 0 || rawContents.length > MAX_PAYLOAD_BYTES) {
    return jsonResp_({ ok: false, error: 'PAYLOAD_TOO_LARGE' });
  }

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(8000)) {
    return jsonResp_({ ok: false, error: 'RATE_LIMITED' });
  }

  try {
    var body = JSON.parse(rawContents);
    if (!body || typeof body !== 'object') {
      return jsonResp_({ ok: false, error: 'INVALID_SCORE' });
    }

    var cache = CacheService.getScriptCache();

    // 全域突發頻率限制（每 60 秒最多 25 筆）
    var globalKey = 'RL_GLOBAL_MIN';
    var globalCount = Number(cache.get(globalKey) || '0');
    if (globalCount >= GLOBAL_LIMIT_PER_MIN) {
      return jsonResp_({ ok: false, error: 'RATE_LIMITED' });
    }

    // runId 防重複送出
    var runId = String(body.runId || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
    if (runId.length >= 8) {
      var runKey = 'RUN_' + runId;
      if (cache.get(runKey)) {
        return jsonResp_({ ok: false, error: 'DUPLICATE_RUN' });
      }
    }

    var mode = body.mode === 'arcade' ? 'arcade' : 'corridor';
    var name = sanitizeName_(body.name);
    var normNameKey = 'CD_NAME_' + name.toLowerCase();
    if (cache.get(normNameKey)) {
      return jsonResp_({ ok: false, error: 'RATE_LIMITED' });
    }

    var survived = Boolean(body.survived);
    var clearTime = Number(body.clearTime);
    var percent = Number(body.percent);
    var hits = Number(body.hits);
    var crits = Number(body.crits);

    if (
      !isFinite(clearTime) || !isFinite(percent) ||
      !isFinite(hits) || !isFinite(crits)
    ) {
      return jsonResp_({ ok: false, error: 'INVALID_SCORE' });
    }

    clearTime = Math.round(clearTime * 100) / 100;
    percent = Math.round(percent * 10) / 10;
    hits = Math.floor(hits);
    crits = Math.floor(crits);

    if (
      clearTime < 0.1 || clearTime > 999 ||
      percent < 0 || percent > 100 ||
      hits < 0 || hits > 9999 ||
      crits < 0 || crits > hits
    ) {
      return jsonResp_({ ok: false, error: 'INVALID_SCORE' });
    }

    // 依遊戲物理規則檢查合理性（防止明顯改分數封包）
    if (survived) {
      if (mode === 'corridor' && (clearTime < 2.5 || hits < 9 || percent < 10)) {
        return jsonResp_({ ok: false, error: 'INVALID_SCORE' });
      }
      if (mode === 'arcade' && (clearTime < 5.0 || hits < 18 || percent < 10)) {
        return jsonResp_({ ok: false, error: 'INVALID_SCORE' });
      }
    }

    var entry = {
      name: name,
      clearTime: clearTime,
      percent: percent,
      hits: hits,
      crits: crits,
      rank: computeRankServer_(mode, survived, clearTime),
      survived: survived,
      ts: Date.now(),
    };

    var store = getStore_();
    store[mode].push(entry);
    store[mode] = sortList_(store[mode]);

    PropertiesService.getScriptProperties().setProperty(STORAGE_KEY, JSON.stringify(store));

    cache.put(globalKey, String(globalCount + 1), 60);
    cache.put(normNameKey, '1', NAME_COOLDOWN_SEC);
    if (runId.length >= 8) {
      cache.put('RUN_' + runId, '1', RUN_ID_TTL_SEC);
    }

    return jsonResp_({ ok: true, board: store });
  } catch (err) {
    return jsonResp_({ ok: false, error: 'SERVER_ERROR' });
  } finally {
    lock.releaseLock();
  }
}
