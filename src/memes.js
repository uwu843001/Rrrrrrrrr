/**
 * 台灣迷因／館長中槍・山羌寶寶 惡搞台詞庫、階段定義與戰帖編解碼
 */
(function (global) {
  'use strict';

  const SCREAM_VARIANTS = [
    'RRRRRR！',
    'RRRRRRRR！',
    'RRRRRRRRRRR！',
    'R——R——R——！',
    '山羌叫RRRRR！',
    'RRRR！啊！',
  ];

  const HIT_SUBTITLES = [
    '我中了兩槍！(實際三槍)',
    '師傅！確定要拍嗎？！',
    '照我！照我！',
    '傳承我的精神！',
    '拜託大家！',
    '照顧我的老婆跟小孩！',
    '還有我的媽媽，拜託大家！',
    '這不是三槍，這是山羌！',
    '惡名昭彰！',
    '翼更贏金 亮克縞紈',
    '滷肉便當掉出來了！',
    '確定要拍嗎？！確定要拍嗎？！',
    '不要讓我倒下！',
    '我還有一口氣直播！',
  ];

  const PLAYER_HIT_SUBS = [
    '鏡頭裂了！確定要拍嗎？！',
    '手機飛出去啦！RRRRR！',
    '電量狂掉！撐住啊！',
    '這波音波太猛了！',
    '照我！不要晃到鏡頭！',
  ];

  const DANMAKU_LINES = [
    { text: '師傅確定要拍嗎？？', tone: 'gold' },
    { text: 'RRRRRRRRRRRRRRRRR', tone: 'red' },
    { text: '我中了兩槍（數學系崩潰）', tone: '' },
    { text: '如果這次不幸死的話…', tone: '' },
    { text: '請大家一定要傳承我的精神！', tone: 'gold' },
    { text: '照顧我的老婆跟小孩，拜託大家！', tone: '' },
    { text: '還有我的媽媽！', tone: '' },
    { text: '拿去用，最好是複製到筆記本裡面', tone: 'cyan' },
    { text: '這叫聲根本林口山羌吧w', tone: '' },
    { text: '翼更贏金 亮克縞紈', tone: 'cyan' },
    { text: '山羌寶寶可愛捏', tone: '' },
    { text: '照我！照我！流量密碼啟動', tone: 'gold' },
    { text: '惡名昭彰 24H 現場連線', tone: '' },
    { text: '777777777777', tone: '' },
    { text: '剛剛那發是不是山羌角暴擊？', tone: 'gold' },
    { text: '警察杯杯就是這隻山羌', tone: '' },
    { text: '不要停下來啊！（直播中）', tone: '' },
    { text: '尼古羌羌 滷肉便當', tone: 'cyan' },
    { text: '開三槍變開山羌 太地獄了吧', tone: '' },
    { text: '這音效太還原我笑到岔氣', tone: '' },
  ];

  const VOICE_LINES = [
    '師傅，確定要拍嗎？',
    '我中了兩槍',
    '照我！照我！',
    '請大家一定要傳承我的精神',
    '拜託大家照顧我的老婆跟小孩',
    '還有我的媽媽，拜託大家',
  ];

  const PHASES = [
    { minDist: 250, name: '階段一・暖身直播', quote: '凌晨 02:20，鏡頭已經對準你了。' },
    { minDist: 200, name: '階段二・確定要拍嗎', quote: '師傅確定要拍嗎？確定要拍嗎？' },
    { minDist: 150, name: '階段三・啞鈴飛投', quote: '啞鈴與便當飛過來啦，閃開或直接打落！' },
    { minDist: 100, name: '階段四・惡名風暴', quote: '彈幕與便當全面暴走！' },
    { minDist: 50,  name: '階段五・山羌暴走', quote: '全場 RRRRR 音量破表！' },
    { minDist: 0,   name: '終極階段・最後三槍', quote: '傳承精神的時刻到了！' },
  ];

  const MEME_ARCHIVE = [
    {
      title: '「師傅！確定要拍嗎？」',
      body: '2020 年 8 月 28 日凌晨直播開場的經典對話，緊張又敬業的反差感讓網友拿來當成任何翻車現場的萬用配音。',
    },
    {
      title: '「我中了兩槍（實際三槍）」',
      body: '事件實際開了三槍，但經典口述與二創流傳久了常變成兩槍與三槍混用，也成為社群數學迷因。',
    },
    {
      title: '「RRRRRRR——／山羌梗」',
      body: '高亢連音的痛苦嘶吼被實況圈與網友形容像台灣特有種「山羌」的叫聲，搭配諧音「三槍＝山羌」從此爆紅。',
    },
    {
      title: '「請大家一定要傳承我的精神」',
      body: '「如果我這次不幸死的話…照顧我的老婆跟小孩，還有我的媽媽，拜託大家！」成為 PTT / 巴哈 / Dcard 萬用複製文。',
    },
    {
      title: '「山羌寶寶／翼更贏金 亮克縞紈」',
      body: '台灣二創「羌片」將海綿寶寶片頭與各種諧音字幕惡搞混剪，荒謬魔性的節奏讓山羌迷因再次進化。',
    },
    {
      title: '「館長倒地戰敗CG」',
      body: '結算畫面徹底移除味噌湯，改用山羌館長倒地插圖；勝利後會自動播放「照顧我的老婆跟小孩」動態戰敗CG、語音與 YouTube 原梗影片切換！',
    },
  ];

  function getPhaseByDistance(dist) {
    for (let i = 0; i < PHASES.length; i++) {
      if (dist >= PHASES[i].minDist) return { index: i, ...PHASES[i] };
    }
    return { index: PHASES.length - 1, ...PHASES[PHASES.length - 1] };
  }

  function computeRank(stats) {
    if (!stats.survived && stats.mode === 'corridor') return '倒地直播主';
    const score = stats.percent * 1.4 + stats.hits * 4 + stats.crits * 7 + stats.maxCombo * 3;
    if (stats.mode === 'arcade') {
      if (stats.hits >= 70) return '傳奇羌王';
      if (stats.hits >= 48) return '林口連發神';
      if (stats.hits >= 30) return '三羌大師';
      if (stats.hits >= 16) return '山羌寶寶';
      return '確定要拍嗎';
    }
    if (stats.percent >= 92 && stats.hits >= 26) return '傳奇羌王';
    if (score >= 250) return '惡名直播神';
    if (score >= 200) return '傳承大師';
    if (score >= 150) return '三槍算兩槍';
    if (score >= 100) return '山羌寶寶';
    return '確定要拍嗎';
  }

  function formatViewers(num) {
    if (num >= 10000) return (num / 10000).toFixed(1) + '萬';
    if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
    return Math.floor(num).toString();
  }

  // UTF-8 safe Base64url 編解碼（用於分享連結戰帖）
  function encodeChallenge(obj) {
    try {
      const json = JSON.stringify(obj);
      const bytes = new TextEncoder().encode(json);
      let bin = '';
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    } catch {
      return '';
    }
  }

  function decodeChallenge(token) {
    if (!token) return null;
    try {
      let b64 = token.replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4) b64 += '=';
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const json = new TextDecoder().decode(bytes);
      const data = JSON.parse(json);
      if (typeof data !== 'object' || data === null) return null;
      return {
        n: String(data.n || '神秘網友').slice(0, 12),
        m: data.m === 'arcade' ? 'arcade' : 'corridor',
        p: Math.max(0, Math.min(100, Number(data.p) || 0)),
        h: Math.max(0, Math.min(999, Math.floor(Number(data.h) || 0))),
        r: String(data.r || '山羌寶寶').slice(0, 12),
      };
    } catch {
      return null;
    }
  }

  global.MEME_DATA = {
    SCREAM_VARIANTS,
    HIT_SUBTITLES,
    PLAYER_HIT_SUBS,
    DANMAKU_LINES,
    VOICE_LINES,
    PHASES,
    MEME_ARCHIVE,
    getPhaseByDistance,
    computeRank,
    formatViewers,
    encodeChallenge,
    decodeChallenge,
  };
})(window);
