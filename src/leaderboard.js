/**
 * 線上排行榜讀寫層（支援 Google Apps Script / Firebase RTDB / Supabase REST）
 * 含網址白名單驗證、請求逾時保護與回傳欄位消毒
 */
(function (global) {
  'use strict';

  const CUSTOM_EP_KEY = 'guan_muntjac_cloud_endpoint_v1';
  const REQUEST_TIMEOUT_MS = 10000;

  function validateEndpoint(url) {
    const cleaned = String(url || '').trim();
    if (!cleaned) return false;
    try {
      const u = new URL(cleaned);
      if (u.protocol !== 'https:') return false;
      if (
        u.hostname === 'script.google.com' &&
        /^\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(u.pathname)
      ) {
        return true;
      }
      if (
        u.hostname.endsWith('.firebaseio.com') &&
        u.pathname.endsWith('.json')
      ) {
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  function cleanText(val, fallback) {
    return String(val || fallback)
      .replace(/[\u0000-\u001F\u007F]/g, '')
      .trim()
      .slice(0, 12) || fallback;
  }

  function sanitizeEntry(r) {
    if (!r || typeof r !== 'object') return null;
    const rawTime = Number(r.clear_time ?? r.clearTime);
    const rawPct = Number(r.percent);
    const rawHits = Number(r.hits);
    const rawCrits = Number(r.crits);
    return {
      name: cleanText(r.name, '無名山羌'),
      clearTime: Number.isFinite(rawTime) ? Math.max(0.1, Math.min(999, rawTime)) : 999,
      percent: Number.isFinite(rawPct) ? Math.max(0, Math.min(100, rawPct)) : 0,
      hits: Number.isFinite(rawHits) ? Math.max(0, Math.min(9999, Math.floor(rawHits))) : 0,
      crits: Number.isFinite(rawCrits) ? Math.max(0, Math.min(9999, Math.floor(rawCrits))) : 0,
      rank: cleanText(r.rank, '山羌寶寶'),
      survived: Boolean(r.survived),
    };
  }

  function getConfig() {
    const base = global.LEADERBOARD_CONFIG || {};
    const rawCustom = (localStorage.getItem(CUSTOM_EP_KEY) || '').trim();
    const customEp = validateEndpoint(rawCustom) ? rawCustom : '';
    const baseEp = validateEndpoint(base.endpoint) ? String(base.endpoint).trim() : '';
    return {
      endpoint: customEp || baseEp,
      supabaseUrl: (base.supabaseUrl || '').trim().replace(/\/$/, ''),
      supabaseKey: (base.supabaseKey || '').trim(),
    };
  }

  function isConfigured() {
    const c = getConfig();
    return Boolean(c.endpoint || (c.supabaseUrl && c.supabaseKey));
  }

  function setCustomEndpoint(url) {
    const cleaned = String(url || '').trim();
    if (!cleaned) {
      localStorage.removeItem(CUSTOM_EP_KEY);
      return;
    }
    if (!validateEndpoint(cleaned)) {
      throw new Error('僅允許有效的 HTTPS Google Apps Script (.../exec) 或 Firebase (...firebaseio.com/*.json) 網址');
    }
    localStorage.setItem(CUSTOM_EP_KEY, cleaned);
  }

  function sortEntries(list) {
    return list
      .map(sanitizeEntry)
      .filter(Boolean)
      .sort((a, b) => (Number(b.survived) - Number(a.survived)) || (Number(a.clearTime) - Number(b.clearTime)) || (Number(b.percent) - Number(a.percent)))
      .slice(0, 20);
  }

  async function fetchWithTimeout(url, options = {}, timeoutMs = REQUEST_TIMEOUT_MS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, { ...options, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchOnline() {
    const c = getConfig();
    if (!c.endpoint && !(c.supabaseUrl && c.supabaseKey)) {
      return { configured: false, corridor: [], arcade: [] };
    }

    if (c.supabaseUrl && c.supabaseKey) {
      const url = `${c.supabaseUrl}/rest/v1/scores?select=*&order=survived.desc,clear_time.asc&limit=40`;
      const res = await fetchWithTimeout(url, {
        headers: {
          apikey: c.supabaseKey,
          Authorization: `Bearer ${c.supabaseKey}`,
        },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const rows = await res.json();
      const safeRows = Array.isArray(rows) ? rows : [];
      return {
        configured: true,
        corridor: sortEntries(safeRows.filter((r) => r && r.mode !== 'arcade')),
        arcade: sortEntries(safeRows.filter((r) => r && r.mode === 'arcade')),
      };
    }

    // Google Apps Script or Firebase RTDB
    const res = await fetchWithTimeout(c.endpoint, { method: 'GET', cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const norm = (arr) => (Array.isArray(arr) ? arr : (arr && typeof arr === 'object' ? Object.values(arr) : []));
    return {
      configured: true,
      corridor: sortEntries(norm(data && data.corridor)),
      arcade: sortEntries(norm(data && data.arcade)),
    };
  }

  async function submitOnline(entry) {
    const c = getConfig();
    if (!c.endpoint && !(c.supabaseUrl && c.supabaseKey)) {
      return { configured: false };
    }

    const safePayload = {
      mode: entry.mode === 'arcade' ? 'arcade' : 'corridor',
      name: cleanText(entry.name, '無名山羌'),
      clearTime: Math.max(0.1, Math.min(999, Number(entry.clearTime) || 999)),
      percent: Math.max(0, Math.min(100, Number(entry.percent) || 0)),
      hits: Math.max(0, Math.min(9999, Math.floor(Number(entry.hits) || 0))),
      crits: Math.max(0, Math.min(9999, Math.floor(Number(entry.crits) || 0))),
      survived: Boolean(entry.survived),
      runId: String(entry.runId || '').slice(0, 64),
    };

    if (c.supabaseUrl && c.supabaseKey) {
      const res = await fetchWithTimeout(`${c.supabaseUrl}/rest/v1/scores`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: c.supabaseKey,
          Authorization: `Bearer ${c.supabaseKey}`,
          Prefer: 'return=minimal',
        },
        body: JSON.stringify({
          mode: safePayload.mode,
          name: safePayload.name,
          clear_time: safePayload.clearTime,
          percent: safePayload.percent,
          hits: safePayload.hits,
          crits: safePayload.crits,
          rank: cleanText(entry.rank, '山羌寶寶'),
          survived: safePayload.survived,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return { configured: true, ok: true };
    }

    // Firebase RTDB (.json) vs Google Apps Script (text/plain avoids CORS preflight)
    if (c.endpoint.includes('firebaseio.com')) {
      const modeUrl = c.endpoint.replace(/\.json$/, `/${safePayload.mode}.json`);
      const res = await fetchWithTimeout(modeUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...safePayload,
          rank: cleanText(entry.rank, '山羌寶寶'),
          ts: Date.now(),
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return { configured: true, ok: true };
    }

    const res = await fetchWithTimeout(c.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(safePayload),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = await res.json().catch(() => ({ ok: true }));
    if (body && body.ok === false) {
      throw new Error(body.error || 'SUBMIT_REJECTED');
    }
    return { configured: true, ok: true };
  }

  global.OnlineLeaderboard = {
    validateEndpoint,
    getConfig,
    isConfigured,
    setCustomEndpoint,
    fetchOnline,
    submitOnline,
  };
})(window);
