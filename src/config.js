/**
 * 線上排行榜設定檔
 * 支援三種免費雲端後端（擇一填入即可讓所有玩家共用同一份全球榜）：
 * 1. Google Apps Script Web App（推薦，免建資料庫，複製 apps-script-leaderboard.gs 即可）
 *    endpoint: 'https://script.google.com/macros/s/你的ID/exec'
 * 2. Firebase Realtime Database（需將規則設為可讀寫）
 *    endpoint: 'https://你的專案-default-rtdb.firebaseio.com/leaderboard.json'
 * 3. Supabase REST API
 *    supabaseUrl: 'https://你的專案.supabase.co', supabaseKey: '你的 anon key'
 */
window.LEADERBOARD_CONFIG = {
  endpoint: '',
  supabaseUrl: '',
  supabaseKey: '',
};
