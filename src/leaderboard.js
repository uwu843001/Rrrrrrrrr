/**
 * 線上排行榜讀寫層（支援 Google Apps Script / Firebase RTDB / Supabase REST）
 */
(function (global) {
  'use strict';

  const CUSTOM_EP_KEY = 'guan_muntjac_cloud_endpoint_v1';

  function getConfig() {
    const base = global.LEADERBOARD_CONFIG || {};
    const customEp = (localStorage.getItem(CUSTOM_EP_KEY) || '').trim();
    return {
      endpoint: customEp || (base.endpoint || '').trim(),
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
    if (cleaned) localStorage.setItem(CUSTOM_EP_KEY, cleaned);
    else localStorage.removeItem(CUSTOM_EP_KEY);
  }

  function sortEntries(list) {
    return [...list]
      .sort((a, b) => (Number(b.survived) - Number(a.survived)) || (Number(a.clearTime) - Number(b.clearTime)) || (Number(b.percent) - Number(a.percent)))
      .slice(0, 20);
  }

  async function fetchOnline() {
    const c = getConfig();
    if (!c.endpoint && !(c.supabaseUrl && c.supabaseKey)) {
      return { configured: false, corridor: [], arcade: [] };
    }

    if (c.supabaseUrl && c.supabaseKey) {
      const url = `${c.supabaseUrl}/rest/v1/scores?select=*&order=survived.desc,clear_time.asc&limit=40`;
      const res = await fetch(url, {
        headers: {
          apikey: c.supabaseKey,
          Authorization: `Bearer ${c.supabaseKey}`,
        },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const rows = await res.json();
      const mapRow = (r) => ({
        name: r.name || '無名山羌',
        clearTime: Number(r.clear_time ?? r.clearTime) || 999,
        percent: Number(r.percent) || 0,
        hits: Number(r.hits) || 0,
        crits: Number(r.crits) || 0,
        rank: r.rank || '山羌寶寶',
        survived: Boolean(r.survived),
      });
      return {
        configured: true,
        corridor: sortEntries(rows.filter((r) => r.mode !== 'arcade').map(mapRow)),
        arcade: sortEntries(rows.filter((r) => r.mode === 'arcade').map(mapRow)),
      };
    }

    // Google Apps Script or Firebase RTDB
    const res = await fetch(c.endpoint, { method: 'GET', cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const norm = (arr) => (Array.isArray(arr) ? arr : Object.values(arr || {}));
    return {
      configured: true,
      corridor: sortEntries(norm(data.corridor)),
      arcade: sortEntries(norm(data.arcade)),
    };
  }

  async function submitOnline(entry) {
    const c = getConfig();
    if (!c.endpoint && !(c.supabaseUrl && c.supabaseKey)) {
      return { configured: false };
    }

    if (c.supabaseUrl && c.supabaseKey) {
      const res = await fetch(`${c.supabaseUrl}/rest/v1/scores`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: c.supabaseKey,
          Authorization: `Bearer ${c.supabaseKey}`,
          Prefer: 'return=minimal',
        },
        body: JSON.stringify({
          mode: entry.mode,
          name: entry.name,
          clear_time: entry.clearTime,
          percent: entry.percent,
          hits: entry.hits,
          crits: entry.crits,
          rank: entry.rank,
          survived: entry.survived,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return { configured: true, ok: true };
    }

    // Firebase RTDB (.json) vs Google Apps Script (text/plain avoids CORS preflight)
    if (c.endpoint.includes('firebaseio.com')) {
      const modeUrl = c.endpoint.replace(/\.json$/, `/${entry.mode}.json`);
      const res = await fetch(modeUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(entry),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return { configured: true, ok: true };
    }

    const res = await fetch(c.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(entry),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return { configured: true, ok: true };
  }

  global.OnlineLeaderboard = {
    getConfig,
    isConfigured,
    setCustomEndpoint,
    fetchOnline,
    submitOnline,
  };
})(window);
