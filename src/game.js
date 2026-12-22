/**
 * 開館長山羌 — 核心遊戲邏輯、攻擊編排、排行榜與分享／QR Code 管理
 */
(function () {
  'use strict';

  const M = window.MEME_DATA;
  const Audio = window.MemeAudio;
  const QR = window.SimpleQR;
  const CloudRank = window.OnlineLeaderboard;

  const $ = (id) => document.getElementById(id);

  // DOM 節點
  const app = $('app');
  const canvas = $('gameCanvas');
  const renderer = new window.CorridorRenderer(canvas);

  const crackOverlay = $('crackOverlay');
  const hitVignette = $('hitVignette');
  const flashOverlay = $('flashOverlay');
  const danmakuLayer = $('danmakuLayer');
  const screamLayer = $('screamLayer');
  const hitReactionPopup = $('hitReactionPopup');
  const hitReactionTag = $('hitReactionTag');
  const slashTransition = $('slashTransition');
  let hitReactionTimer = null;

  let lastPopupSide = 0;

  function showHitReactionGif(isCrit = false, label = '') {
    hitReactionPopup.classList.remove('hidden', 'active', 'crit');
    if (isCrit) hitReactionPopup.classList.add('crit');
    // 限定只在左右兩側彈出（交替左右，絕不遮擋中央瞄準區與館長）
    lastPopupSide = lastPopupSide === 0 ? 1 : 0;
    const isNarrow = window.innerWidth <= 760;
    const leftPct = lastPopupSide === 0
      ? (isNarrow ? 22 : 16)
      : (isNarrow ? 78 : 84);
    const topPct = 38 + Math.random() * 14;
    hitReactionPopup.style.left = `${leftPct}%`;
    hitReactionPopup.style.top = `${topPct}%`;
    hitReactionTag.textContent = label || pick(M.SCREAM_VARIANTS);
    void hitReactionPopup.offsetWidth;
    hitReactionPopup.classList.add('active');
    clearTimeout(hitReactionTimer);
    hitReactionTimer = setTimeout(() => {
      hitReactionPopup.classList.add('hidden');
      hitReactionPopup.classList.remove('active', 'crit');
    }, 930);
  }

  const titleUI = $('titleUI');
  const hudUI = $('hudUI');
  const resultUI = $('resultUI');
  const pauseModal = $('pauseModal');
  const shareModal = $('shareModal');
  const rankModal = $('rankModal');
  const memeModal = $('memeModal');
  const controlsModal = $('controlsModal');
  const toastEl = $('toast');

  const hudPercent = $('hudPercent');
  const hudPhase = $('hudPhase');
  const hudDistance = $('hudDistance');
  const hudDistanceWrap = $('hudDistanceWrap');
  const hudHits = $('hudHits');
  const hudCombo = $('hudCombo');
  const hudViewers = $('hudViewers');
  const hudLiveTime = $('hudLiveTime');
  const hudBossHpText = $('hudBossHpText');
  const hudBossHpFill = $('hudBossHpFill');
  const hudHint = $('hudHint');
  const crosshair = $('crosshair');

  const STORAGE_KEY = 'guan_muntjac_leaderboard_v2';
  const NAME_KEY = 'guan_muntjac_player_name_v1';

  const WEAK_POINTS = ['horn', 'arm', 'knee', 'mic'];
  const LANES = [-0.95, 0, 0.95];

  // 遊戲狀態
  const state = {
    screen: 'title', // title | playing | paused | result
    mode: 'corridor', // corridor | arcade
    time: 0,
    runTime: 0,
    scrollOffset: 0,

    distance: 220,
    bossMaxHp: 300,
    bossHp: 300,
    hp: 100,
    hits: 0,
    crits: 0,
    combo: 0,
    maxCombo: 0,
    comboTimer: 0,
    viewers: 1200,
    peakViewers: 1200,
    phaseIndex: 0,

    playerX: 0,
    playerVx: 0,
    aimX: window.innerWidth * 0.5,
    aimY: window.innerHeight * 0.44,

    bossX: 0,
    bossTargetX: 0,
    bossHitTimer: 0,
    bossAttackPose: 0,
    bossScream: 0,
    activeWeak: 'horn',
    weakTimer: 4.5,

    gunRecoil: 0,
    fireCooldown: 0,
    hitstop: 0,
    shakeMag: 0,
    shakeX: 0,
    shakeY: 0,
    invuln: 0,
    crackLevel: 0,

    beams: [],
    projectiles: [],
    miniTargets: [],
    tracers: [],
    particles: [],

    attackTimer: 1.8,
    miniTimer: 0.9,
    danmakuTimer: 1.1,
    hintHidden: false,

    playing: false,
    showViewmodel: false,
    lowHp: false,

    lastRenderMeta: { bossBounds: null, miniHitboxes: [] },
    lastResult: null,
  };

  // 輸入狀態
  const keys = { left: false, right: false };
  let toastTimer = null;
  let currentRankMode = 'corridor';
  let currentRankScope = 'online'; // online | local
  let scoreSavedForRun = false;

  // 戰敗CG 播放狀態與字幕腳本（含語音）
  const DEFEAT_CG_YOUTUBE_ID = 'YbB35vjUDeo';
  const DEFEAT_CG_SCRIPT = [
    { at: 0,     text: '師傅……確定要拍嗎？確定要拍嗎？', speak: '師傅，確定要拍嗎？確定要拍嗎？' },
    { at: 2600,  text: '我中了兩槍……（實際三槍）', speak: '我中了兩槍' },
    { at: 4800,  text: '如果我這一次不幸關播的話……', speak: '如果我這一次不幸關播的話' },
    { at: 7400,  text: '請大家一定要傳承我的精神！', speak: '請大家一定要傳承我的精神' },
    { at: 10200, text: '請大家照顧我的老婆跟小孩，拜託大家！', speak: '請大家照顧我的老婆跟小孩，拜託大家' },
    { at: 13600, text: '還有我的媽媽，拜託大家！', speak: '還有我的媽媽，拜託大家' },
    { at: 16200, text: 'RRRRRRRRRRRRRRR————！', scream: true },
  ];
  const DEFEAT_CG_DURATION = 19000;
  let cgVoiceOn = true;
  let cgTimers = [];
  let cgShowingYoutube = false;
  let cgShowingVideo = false;
  let cgCustomAudioUrl = 'assets/guan-voice.m4a'; // 預設使用 Google Drive 下載提取的真實原音檔
  let cgAudioSeeking = false;

  function formatMmSs(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '00:00';
    const s = Math.floor(sec);
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  function stopDefeatCg() {
    cgTimers.forEach((id) => clearTimeout(id));
    cgTimers = [];
    Audio.stopDefeatCgBgm();
    const customAudio = $('cgCustomAudio');
    if (customAudio) {
      customAudio.pause();
      customAudio.currentTime = 0;
    }
    const vicVideo = $('cgVictoryVideo');
    if (vicVideo) {
      vicVideo.pause();
      vicVideo.currentTime = 0;
    }
    $('cgPauseAudioBtn').textContent = '⏸ 暫停';
    $('cgYoutubeFrame').src = '';
    $('cgVideoWrap').classList.add('hidden');
    $('cgVictoryVideoWrap').classList.add('hidden');
    $('cgImageWrap').classList.remove('hidden');
    $('cgYoutubeBtn').textContent = '▶ YouTube';
    $('cgToggleCgImgBtn').textContent = '🖼️ 切換CG圖';
    cgShowingYoutube = false;
    cgShowingVideo = false;
  }

  function startVictoryVideo() {
    stopDefeatCg();
    const vicWrap = $('cgVictoryVideoWrap');
    const vicVideo = $('cgVictoryVideo');
    $('cgImageWrap').classList.add('hidden');
    $('cgVideoWrap').classList.add('hidden');
    vicWrap.classList.remove('hidden');
    cgShowingVideo = true;
    $('cgToggleCgImgBtn').textContent = '🎬 回到影片';
    if (vicVideo) {
      vicVideo.muted = !cgVoiceOn;
      vicVideo.volume = 1.0;
      vicVideo.currentTime = 0;
      vicVideo.play().catch(() => {
        showToast('點擊左側影片播放鍵即可觀看倒地影片！');
      });
    }
  }

  function startDefeatCgCutscene(playAudio = true) {
    stopDefeatCg();
    const cgImg = $('cgImage');
    const subBox = $('cgSubtitleBox');
    const subText = $('cgSubtitleText');
    const topBadge = $('cgTopBadge');
    const seekBar = $('cgSeekBar');
    const customAudio = $('cgCustomAudio');

    cgImg.classList.remove('cg-playing', 'cg-defeat-still');
    void cgImg.offsetWidth;
    cgImg.classList.add('cg-playing');
    topBadge.classList.remove('hidden');
    subBox.classList.remove('hidden');
    $('resultBadgeCaption').classList.add('hidden');
    seekBar.value = '0';
    $('cgTimeCur').textContent = '00:00';

    if (playAudio && cgVoiceOn) {
      if (customAudio) {
        if (!customAudio.getAttribute('src')) {
          customAudio.src = cgCustomAudioUrl;
        }
        customAudio.volume = 1.0;
        customAudio.muted = false;
        customAudio.play().catch(() => {
          // 若自動播放受瀏覽器限制，退回提示與內建配樂
          showToast('請點「↻ 重播原音CG」或「▶ 繼續」播放原音檔');
        });
      } else {
        Audio.playDefeatCgBgm();
      }
    }

    DEFEAT_CG_SCRIPT.forEach((line) => {
      const id = setTimeout(() => {
        subText.textContent = line.text;
        subText.classList.toggle('scream', !!line.scream);
      }, line.at);
      cgTimers.push(id);
    });
  }

  function showDefeatStill() {
    stopDefeatCg();
    const cgImg = $('cgImage');
    cgImg.classList.remove('cg-playing');
    cgImg.classList.add('cg-defeat-still');
    $('cgTopBadge').classList.add('hidden');
    $('cgSubtitleBox').classList.add('hidden');
    $('resultBadgeCaption').classList.remove('hidden');
  }

  function toggleYoutubeEmbed() {
    if (cgShowingYoutube) {
      $('cgYoutubeFrame').src = '';
      $('cgVideoWrap').classList.add('hidden');
      $('cgImageWrap').classList.remove('hidden');
      $('cgYoutubeBtn').textContent = '▶ YouTube';
      cgShowingYoutube = false;
      return;
    }
    stopDefeatCg();
    $('cgImageWrap').classList.add('hidden');
    $('cgVideoWrap').classList.remove('hidden');
    $('cgYoutubeFrame').src = `https://www.youtube-nocookie.com/embed/${DEFEAT_CG_YOUTUBE_ID}?autoplay=1&rel=0`;
    $('cgYoutubeBtn').textContent = '← 返回';
    cgShowingYoutube = true;
  }

  // =====================================
  // 工具函式
  // =====================================
  function showToast(msg, ms = 2200) {
    toastEl.textContent = msg;
    toastEl.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.add('hidden'), ms);
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function setScreen(name) {
    state.screen = name;
    app.className = `state-${name}`;
    titleUI.classList.toggle('hidden', name !== 'title');
    hudUI.classList.toggle('hidden', name !== 'playing' && name !== 'paused');
    resultUI.classList.toggle('hidden', name !== 'result');
    pauseModal.classList.toggle('hidden', name !== 'paused');
    state.playing = name === 'playing';
    state.showViewmodel = name === 'playing' || name === 'paused';

    if (name !== 'result') {
      stopDefeatCg();
    }
  }

  // 生成 SVG 碎裂手機鏡頭線條
  function updateCracks(level) {
    if (level <= 0) {
      crackOverlay.style.opacity = '0';
      crackOverlay.innerHTML = '';
      return;
    }
    const paths = [
      'M 80 60 L 180 140 L 260 118 M 180 140 L 155 245 M 180 140 L 285 210',
      'M 930 85 L 810 175 L 710 160 M 810 175 L 860 290 M 810 175 L 745 255',
      'M 120 540 L 245 430 L 340 470 M 245 430 L 210 345 M 245 430 L 350 390',
      'M 890 520 L 760 420 L 660 445 M 760 420 L 820 330 M 760 420 L 690 340',
      'M 500 0 L 470 110 L 535 190 M 470 110 L 400 175 M 535 190 L 590 250',
    ];
    let svg = '';
    for (let i = 0; i < Math.min(level, paths.length); i++) {
      svg += `<path d="${paths[i]}" stroke="rgba(255,245,235,0.58)" stroke-width="${1.2 + i * 0.2}" fill="none" stroke-linecap="round"/>`;
    }
    crackOverlay.innerHTML = svg;
    crackOverlay.style.opacity = String(Math.min(0.88, 0.28 + level * 0.14));
  }

  // 彈幕（7 條固定軌道避免互相重疊）
  const DANMAKU_TRACKS = [16, 25, 34, 43, 52, 61, 70];
  const trackBusyUntil = new Array(DANMAKU_TRACKS.length).fill(0);

  function spawnDanmaku(customText, tone = '') {
    if (danmakuLayer.childElementCount > 10) return;
    const now = performance.now();
    // 優先挑選已空出的軌道
    const freeIdx = [];
    for (let i = 0; i < DANMAKU_TRACKS.length; i++) {
      if (trackBusyUntil[i] <= now) freeIdx.push(i);
    }
    const laneIdx = freeIdx.length ? pick(freeIdx) : Math.floor(Math.random() * DANMAKU_TRACKS.length);
    const dur = 5.6 + Math.random() * 2.4;
    trackBusyUntil[laneIdx] = now + dur * 460;

    const item = customText ? { text: customText, tone } : pick(M.DANMAKU_LINES);
    const el = document.createElement('div');
    el.className = `danmaku-item ${item.tone || ''}`;
    el.textContent = item.text;
    el.style.top = `${DANMAKU_TRACKS[laneIdx]}%`;
    el.style.animationDuration = `${dur}s`;
    danmakuLayer.appendChild(el);
    setTimeout(() => el.remove(), dur * 1000 + 200);
  }

  // RRRRR 大字爆炸
  function spawnScreamPop(x, y, options = {}) {
    const el = document.createElement('div');
    const kind = options.player ? 'player-hit' : options.crit ? 'crit' : 'normal';
    el.className = `scream-pop ${kind}`;
    el.style.left = `${Math.max(90, Math.min(window.innerWidth - 90, x))}px`;
    el.style.top = `${Math.max(90, Math.min(window.innerHeight - 120, y))}px`;
    el.style.setProperty('--rot', `${(Math.random() - 0.5) * 14}deg`);

    const main = options.mainText || pick(M.SCREAM_VARIANTS);
    const sub = options.subText || '';
    el.textContent = main;
    if (sub) {
      const subSpan = document.createElement('span');
      subSpan.className = 'scream-sub';
      subSpan.textContent = sub;
      el.appendChild(subSpan);
    }
    screamLayer.appendChild(el);
    setTimeout(() => el.remove(), 980);
  }

  function spawnParticles(x, y, count, options = {}) {
    const colors = options.colors || ['#ffe066', '#ffffff', '#ff8c61', '#9bf0ff'];
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (options.speed || 260) * (0.35 + Math.random() * 0.9);
      const maxLife = 0.35 + Math.random() * 0.45;
      state.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (options.lift || 60),
        size: (options.size || 7) * (0.6 + Math.random() * 0.9),
        color: pick(colors),
        shape: options.shape || (Math.random() < 0.35 ? 'star' : Math.random() < 0.65 ? 'bubble' : 'rect'),
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 8,
        life: maxLife,
        maxLife,
      });
    }
  }

  function flashHit(kind) {
    if (kind === 'player') {
      hitVignette.style.opacity = '0.95';
      setTimeout(() => { hitVignette.style.opacity = '0'; }, 240);
    } else {
      flashOverlay.style.opacity = kind === 'crit' ? '0.22' : '0.11';
      setTimeout(() => { flashOverlay.style.opacity = '0'; }, 65);
    }
  }

  // =====================================
  // 開始／結束／重置
  // =====================================
  function makeRunId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return `r-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }

  function resetRun() {
    state.runTime = 0;
    state.runId = makeRunId();
    state.bossMaxHp = state.mode === 'arcade' ? 600 : 300;
    state.bossHp = state.bossMaxHp;
    state.distance = 220;
    state.hp = 100;
    state.hits = 0;
    state.crits = 0;
    state.combo = 0;
    state.maxCombo = 0;
    state.comboTimer = 0;
    state.viewers = 1240;
    state.peakViewers = 1240;
    state.phaseIndex = 0;

    state.playerX = 0;
    state.playerVx = 0;
    state.bossX = 0;
    state.bossTargetX = 0;
    state.bossHitTimer = 0;
    state.bossAttackPose = 0;
    state.bossScream = 0;
    state.activeWeak = 'horn';
    state.weakTimer = 4.2;

    state.gunRecoil = 0;
    state.fireCooldown = 0;
    state.hitstop = 0;
    state.shakeMag = 0;
    state.invuln = 0;
    state.crackLevel = 0;
    state.lowHp = false;

    state.beams = [];
    state.projectiles = [];
    state.miniTargets = [];
    state.tracers = [];
    state.particles = [];

    state.attackTimer = 1.6;
    state.miniTimer = 0.7;
    state.danmakuTimer = 0.6;
    state.hintHidden = false;
    scoreSavedForRun = false;

    danmakuLayer.innerHTML = '';
    screamLayer.innerHTML = '';
    updateCracks(0);
    hudHint.style.opacity = '1';
    updateHUD();
  }

  function startGame() {
    Audio.unlock();
    Audio.playStartSlash();

    slashTransition.classList.remove('active');
    void slashTransition.offsetWidth;
    slashTransition.classList.add('active');

    resetRun();
    setScreen('playing');
    spawnDanmaku('師傅！確定要拍嗎？！', 'gold');
    spawnDanmaku('開播啦！！凌晨 02:20 林口現場', 'cyan');
    Audio.speakMeme('師傅，確定要拍嗎？', true);
  }

  function finishGame(survived) {
    const clearTime = Number(state.runTime.toFixed(2));
    const stats = {
      mode: state.mode,
      survived,
      clearTime,
      runId: state.runId || makeRunId(),
      isPreview: false,
      percent: Number(Math.max(0, state.hp).toFixed(1)),
      hits: state.hits,
      crits: state.crits,
      maxCombo: state.maxCombo,
      peakViewers: Math.round(state.peakViewers),
      bossHpLeft: Math.max(0, Math.round(state.bossHp)),
    };
    stats.rank = M.computeRank(stats);
    state.lastResult = stats;

    setScreen('result');
    updateCracks(0);

    if (survived) {
      Audio.playVictory();
      $('resultTitle').textContent = '討伐成功';
      $('resultKicker').textContent = `${state.mode === 'arcade' ? '狂暴討伐 600HP' : '標準討伐 300HP'}・已解鎖倒地影片`;
      $('resultQuote').textContent = `通關時間 ${clearTime.toFixed(2)} 秒！「請大家照顧我的老婆跟小孩，拜託大家！RRRRRRR——！」`;
      $('resultBadgeCaption').textContent = `稱號【${stats.rank}】・倒地影片播放中`;
      startVictoryVideo();
    } else {
      Audio.playDefeat();
      $('resultTitle').textContent = '館長倒地';
      $('resultKicker').textContent = `支撐 ${clearTime.toFixed(2)} 秒（館長尚餘 ${stats.bossHpLeft} HP）`;
      $('resultQuote').textContent = '「師傅……確定要拍嗎？如果我這一次不幸關播的話……照顧我的老婆跟小孩……」';
      $('resultBadgeCaption').textContent = '電量低於 10%・討伐失敗（可點下方重播倒地影片或 YouTube）';
      showDefeatStill();
    }

    $('resMainLabel').textContent = survived ? '通關時間' : '存活時間';
    $('resTime').textContent = clearTime.toFixed(2);
    $('resPercent').textContent = stats.percent.toFixed(1);
    $('resHits').textContent = String(stats.hits);
    $('resCrits').textContent = String(stats.crits);
    $('resMaxCombo').textContent = String(stats.maxCombo);
    $('resRank').textContent = stats.rank;

    const savedName = localStorage.getItem(NAME_KEY) || '';
    $('playerNameInput').value = savedName;
    $('saveScoreBtn').disabled = false;
    $('saveScoreBtn').textContent = '登錄排行';
  }

  function damageBoss(dmg) {
    if (!state.playing) return;
    state.bossHp = Math.max(0, state.bossHp - dmg);
    const hpPct = (state.bossHp / state.bossMaxHp) * 100;
    state.distance = 120 + (hpPct / 100) * 150;
    const phase = M.getPhaseByHpPct(hpPct);
    if (phase.index !== state.phaseIndex) {
      state.phaseIndex = phase.index;
      spawnDanmaku(`【${phase.name}】${phase.quote}`, 'gold');
      if (phase.index >= 3) Audio.speakMeme('請大家一定要傳承我的精神');
    }
    if (state.bossHp <= 0) {
      updateHUD();
      finishGame(true);
    }
  }

  // =====================================
  // 射擊與判定
  // =====================================
  function fireAt(screenX, screenY) {
    if (!state.playing || state.fireCooldown > 0) return;
    Audio.unlock();

    if (!state.hintHidden) {
      state.hintHidden = true;
      hudHint.style.opacity = '0';
    }

    state.fireCooldown = 0.13;
    state.gunRecoil = 1.0;
    state.shakeMag = Math.max(state.shakeMag, 6);
    Audio.playShot();

    // 準星後座力
    crosshair.classList.add('recoil');
    setTimeout(() => crosshair.classList.remove('recoil'), 90);

    // 彈道起點（右下角傑里柯 941 槍口）
    const startX = window.innerWidth * 0.66;
    const startY = window.innerHeight * 0.72;

    // 拋出金色黃銅彈殼粒子
    state.particles.push({
      x: window.innerWidth * 0.78,
      y: window.innerHeight * 0.72,
      vx: 180 + Math.random() * 140,
      vy: -240 - Math.random() * 110,
      size: 9,
      color: '#e6b84c',
      shape: 'casing',
      rot: Math.random() * Math.PI,
      vrot: 14 + Math.random() * 10,
      life: 0.65,
      maxLife: 0.65,
    });

    let hitSomething = false;
    let isCrit = false;

    // 1. 先檢查迷你山羌彈出目標（純開羌模式）
    for (let i = state.miniTargets.length - 1; i >= 0; i--) {
      const box = state.lastRenderMeta.miniHitboxes[i];
      if (!box) continue;
      const dist = Math.hypot(screenX - box.x, screenY - box.y);
      if (dist <= box.r * 1.15) {
        const gain = box.target.gold ? 3 : 1;
        state.hits += gain;
        if (box.target.gold) state.crits++;
        state.combo++;
        state.comboTimer = 2.6;
        state.maxCombo = Math.max(state.maxCombo, state.combo);
        state.viewers += box.target.gold ? 2400 : 850;
        state.peakViewers = Math.max(state.peakViewers, state.viewers);
        state.miniTargets.splice(i, 1);

        Audio.playScream({ crit: box.target.gold, combo: state.combo });
        if (box.target.gold) Audio.playCritDing();
        spawnParticles(box.x, box.y, box.target.gold ? 18 : 10, {
          colors: box.target.gold ? ['#ffe066', '#fff', '#ff9f1c'] : ['#d9a272', '#fff', '#ff6b6b'],
        });
        spawnScreamPop(box.x, box.y - 10, {
          crit: box.target.gold,
          mainText: box.target.gold ? '三羌暴擊RRRR！' : pick(M.SCREAM_VARIANTS),
          subText: box.target.gold ? '-40 HP！' : '-15 HP！',
        });
        damageBoss(box.target.gold ? 40 : 15);
        hitSomething = true;
        isCrit = box.target.gold;
        break;
      }
    }

    // 2. 檢查是否打落飛來的啞鈴／滷肉便當！
    if (!hitSomething) {
      for (let i = state.projectiles.length - 1; i >= 0; i--) {
        const pr = state.projectiles[i];
        const cam = { x: state.playerX * 1.15, y: 0.12, shakeX: state.shakeX, shakeY: state.shakeY };
        const p = renderer.project(pr.x, pr.y, pr.z, cam);
        const r = Math.max(32, p.scale * 0.34);
        if (Math.hypot(screenX - p.x, screenY - p.y) <= r) {
          state.projectiles.splice(i, 1);
          state.hits += pr.kind === 'bento' ? 2 : 1;
          state.combo++;
          state.comboTimer = 2.6;
          state.maxCombo = Math.max(state.maxCombo, state.combo);
          state.viewers += 1200;
          Audio.playCritDing();
          Audio.playScream({ combo: state.combo });
          spawnParticles(p.x, p.y, 16, { colors: ['#ffd166', '#fff', '#d9a774'] });
          spawnScreamPop(p.x, p.y, {
            crit: true,
            mainText: pr.kind === 'bento' ? '沒收滷肉便當！' : '擊落啞鈴！',
            subText: 'RRRRR！',
          });
          hitSomething = true;
          isCrit = true;
          break;
        }
      }
    }

    // 3. 檢查 Boss 弱點與本體
    const meta = state.lastRenderMeta.bossBounds;
    if (!hitSomething && meta) {
      const spot = meta.activeSpot;
      const box = meta.bodyBox;
      const hitWeak = Math.hypot(screenX - spot.x, screenY - spot.y) <= spot.r * 1.18;
      const hitBody =
        screenX >= box.x - 16 &&
        screenX <= box.x + box.w + 16 &&
        screenY >= box.y - 26 &&
        screenY <= box.y + box.h + 12;

      if (hitWeak || hitBody) {
        hitSomething = true;
        isCrit = hitWeak;
        const hpDmg = hitWeak
          ? (state.activeWeak === 'horn' ? 35 : state.activeWeak === 'mic' ? 20 : 25)
          : 10;
        const dmgBonus = hitWeak ? (state.activeWeak === 'horn' ? 3 : 2) : 1;
        state.hits += dmgBonus;
        if (hitWeak) state.crits++;
        state.combo++;
        state.comboTimer = 2.8;
        state.maxCombo = Math.max(state.maxCombo, state.combo);
        state.bossHitTimer = hitWeak ? 0.34 : 0.22;
        state.bossScream = 0.65;
        state.viewers += hitWeak ? 1800 + state.combo * 180 : 620 + state.combo * 90;
        state.peakViewers = Math.max(state.peakViewers, state.viewers);

        // 打中麥克風弱點可震落空中飛來的便當與啞鈴！
        let interrupted = false;
        if (hitWeak && state.activeWeak === 'mic' && state.projectiles.length > 0) {
          state.projectiles = [];
          interrupted = true;
        }

        if (hitWeak) {
          state.hitstop = 0.04;
          state.shakeMag = Math.max(state.shakeMag, 12);
          Audio.playCritDing();
          state.weakTimer = 0.35; // 迅速換下一個弱點
        }

        Audio.playScream({ crit: hitWeak, combo: state.combo });
        flashHit(hitWeak ? 'crit' : 'normal');

        const sub = interrupted
          ? `震落便當啞鈴！-${hpDmg} HP`
          : hitWeak
            ? `${spot.label} -${hpDmg} HP`
            : state.combo % 3 === 0
              ? pick(M.HIT_SUBTITLES)
              : `-${hpDmg} HP`;

        spawnScreamPop(screenX, screenY - 12, { crit: hitWeak, subText: sub });
        showHitReactionGif(hitWeak, hitWeak ? `${spot.label}・RRRRR！` : pick(M.SCREAM_VARIANTS));
        spawnParticles(screenX, screenY, hitWeak ? 22 : 12, {
          speed: hitWeak ? 360 : 240,
          colors: hitWeak ? ['#ffe066', '#fff8d6', '#ff6b52', '#9bf0ff'] : ['#fff', '#ffd29d', '#ff8c61'],
        });

        if (hitWeak || Math.random() < 0.32) {
          spawnDanmaku(
            hitWeak ? `${spot.label}!! RRRRRRRRRR` : undefined,
            hitWeak ? 'gold' : ''
          );
        }
        if (state.combo % 6 === 0) {
          Audio.speakMeme(pick(M.VOICE_LINES));
        }

        damageBoss(hpDmg);
      }
    }

    // 彈道光線
    state.tracers.push({
      x0: startX,
      y0: startY,
      x1: screenX,
      y1: screenY,
      crit: isCrit,
      life: 0.16,
      maxLife: 0.16,
    });

    if (!hitSomething) {
      // 未命中地板／牆壁的小火花
      spawnParticles(screenX, screenY, 5, { speed: 120, size: 4, colors: ['#e0d4c2', '#9bf0ff'] });
    }
  }

  // =====================================
  // 攻擊編排（已移除斬擊光束，改為純啞鈴／滷肉便當飛投）
  // =====================================
  function spawnAttackPattern() {
    state.beams = [];
    const p = state.mode === 'arcade' ? 0 : state.phaseIndex;
    state.bossAttackPose = 0.45;

    const aimLane = Math.random() < 0.45 + p * 0.05
      ? nearestLane(state.playerX)
      : pick(LANES);

    const count = p >= 4 ? 2 : 1;
    const used = new Set();
    for (let i = 0; i < count; i++) {
      let lane = i === 0 ? aimLane : pick(LANES.filter((l) => !used.has(l)));
      if (!lane && lane !== 0) lane = pick(LANES);
      used.add(lane);
      state.projectiles.push({
        kind: Math.random() < 0.45 ? 'bento' : 'dumbbell',
        x: lane,
        y: -0.06 + (Math.random() - 0.5) * 0.22,
        z: 3.1 + i * 0.55,
        speed: 1.9 + p * 0.22 + Math.random() * 0.4,
        seed: Math.random() * 6,
      });
    }

    state.attackTimer = state.mode === 'arcade'
      ? 1.75
      : Math.max(0.95, 1.95 - p * 0.18);
  }

  function nearestLane(x) {
    let best = LANES[1];
    let minD = Infinity;
    for (const l of LANES) {
      const d = Math.abs(x - l);
      if (d < minD) { minD = d; best = l; }
    }
    return best;
  }

  function damagePlayer(amount) {
    if (state.invuln > 0 || !state.playing) return;
    state.hp = Math.max(0, state.hp - amount);
    state.invuln = 0.72;
    state.combo = 0;
    state.shakeMag = Math.max(state.shakeMag, 20);
    state.crackLevel = Math.min(5, state.crackLevel + 1);
    state.lowHp = state.hp < 32;
    updateCracks(state.crackLevel);
    flashHit('player');
    Audio.playPlayerHit();
    spawnScreamPop(window.innerWidth * 0.5, window.innerHeight * 0.36, {
      player: true,
      mainText: 'RRRRRRRR！',
      subText: pick(M.PLAYER_HIT_SUBS),
    });
    showHitReactionGif(true, '鏡頭裂了！RRRRR！');
    spawnDanmaku('鏡頭裂啦！！確定要拍嗎？！', 'red');

    if (state.mode === 'corridor' && state.hp < 10) {
      finishGame(false);
    } else if (state.mode === 'arcade' && state.hp < 10) {
      finishGame(false);
    }
  }

  // =====================================
  // 主更新迴圈
  // =====================================
  function update(dt) {
    state.time += dt;

    // 震動衰減
    if (state.shakeMag > 0.1) {
      state.shakeX = (Math.random() - 0.5) * state.shakeMag * 2;
      state.shakeY = (Math.random() - 0.5) * state.shakeMag * 2;
      state.shakeMag *= Math.pow(0.01, dt);
    } else {
      state.shakeX = 0;
      state.shakeY = 0;
      state.shakeMag = 0;
    }

    if (state.screen === 'title') {
      // 標題畫面待機生動擺動
      state.bossX = Math.sin(state.time * 0.7) * 0.25;
      return;
    }

    if (!state.playing) return;

    if (state.hitstop > 0) {
      state.hitstop -= dt;
      return;
    }

    state.runTime += dt;
    state.scrollOffset += dt * (state.mode === 'corridor' ? 2.4 + state.phaseIndex * 0.32 : 1.0);
    state.gunRecoil = Math.max(0, state.gunRecoil - dt * 6.5);
    state.fireCooldown = Math.max(0, state.fireCooldown - dt);
    state.invuln = Math.max(0, state.invuln - dt);
    state.bossHitTimer = Math.max(0, state.bossHitTimer - dt);
    state.bossAttackPose = Math.max(0, state.bossAttackPose - dt);
    state.bossScream = Math.max(0, state.bossScream - dt);

    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) state.combo = 0;
    }

    // 玩家左右移動
    const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    const moveSpeed = 3.2;
    state.playerVx += (dir * moveSpeed - state.playerVx) * Math.min(1, dt * 14);
    state.playerX = Math.max(-1.22, Math.min(1.22, state.playerX + state.playerVx * dt));

    // Boss 左右走位
    if (Math.abs(state.bossX - state.bossTargetX) < 0.05) {
      if (Math.random() < dt * (state.mode === 'arcade' ? 2.2 : 0.75 + state.phaseIndex * 0.22)) {
        state.bossTargetX = pick([-0.68, -0.32, 0, 0.32, 0.68]);
      }
    }
    const bossSpd = state.mode === 'arcade' ? 2.2 : 0.8 + state.phaseIndex * 0.22;
    state.bossX += (state.bossTargetX - state.bossX) * Math.min(1, dt * bossSpd);

    // 弱點輪替
    state.weakTimer -= dt;
    if (state.weakTimer <= 0) {
      const others = WEAK_POINTS.filter((wp) => wp !== state.activeWeak);
      state.activeWeak = pick(others);
      state.weakTimer = state.mode === 'arcade' ? 3.2 : 4.2;
    }

    // 狂暴模式額外生成彈出迷你山羌加快節奏
    if (state.mode === 'arcade') {
      state.miniTimer -= dt;
      if (state.miniTimer <= 0 && state.miniTargets.length < 3) {
        state.miniTargets.push({
          x: (Math.random() - 0.5) * 2.4,
          y: -0.25 + Math.random() * 0.65,
          z: 2.3 + Math.random() * 0.9,
          life: 2.4,
          gold: Math.random() < 0.28,
          seed: Math.random() * 10,
        });
        state.miniTimer = 0.85 + Math.random() * 0.6;
      }
    }

    // 更新迷你山羌
    for (let i = state.miniTargets.length - 1; i >= 0; i--) {
      state.miniTargets[i].life -= dt;
      if (state.miniTargets[i].life <= 0) state.miniTargets.splice(i, 1);
    }

    // 攻擊排程
    state.attackTimer -= dt;
    if (state.attackTimer <= 0) spawnAttackPattern();

    // 更新光束
    for (let i = state.beams.length - 1; i >= 0; i--) {
      const b = state.beams[i];
      b.remaining -= dt;
      if (b.state === 'telegraph' && b.remaining <= 0) {
        b.state = 'active';
        b.remaining = b.activeDur;
        Audio.playBeamFire();
        state.shakeMag = Math.max(state.shakeMag, 5);
      } else if (b.state === 'active') {
        if (!b.hitPlayer) {
          const hit = b.kind === 'sweep'
            ? Math.abs(state.playerX - b.laneX) > 0.36
            : Math.abs(state.playerX - b.laneX) < (b.kind === 'vertical' ? 0.33 : 0.3);
          if (hit) {
            b.hitPlayer = true;
            damagePlayer(12 + state.phaseIndex * 1.4);
          }
        }
        if (b.remaining <= 0) state.beams.splice(i, 1);
      }
    }

    // 更新飛來的啞鈴／滷肉便當
    for (let i = state.projectiles.length - 1; i >= 0; i--) {
      const pr = state.projectiles[i];
      pr.z -= pr.speed * dt;
      if (pr.z <= 0.42) {
        if (Math.abs(state.playerX - pr.x) < 0.36) {
          damagePlayer(state.mode === 'arcade' ? 5 : 10);
        }
        state.projectiles.splice(i, 1);
      }
    }

    // 更新彈道與粒子
    for (let i = state.tracers.length - 1; i >= 0; i--) {
      state.tracers[i].life -= dt;
      if (state.tracers[i].life <= 0) state.tracers.splice(i, 1);
    }
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 420 * dt;
      pt.rot += pt.vrot * dt;
      pt.life -= dt;
      if (pt.life <= 0) state.particles.splice(i, 1);
    }

    // 背景隨機彈幕與觀眾數成長
    state.danmakuTimer -= dt;
    if (state.danmakuTimer <= 0) {
      spawnDanmaku();
      state.danmakuTimer = 1.6 + Math.random() * 1.8;
    }
    state.viewers += dt * (28 + state.combo * 14);
    state.peakViewers = Math.max(state.peakViewers, state.viewers);

    updateHUD();
  }

  function updateHUD() {
    hudPercent.textContent = Math.max(0, state.hp).toFixed(1);
    hudHits.textContent = String(state.hits);
    hudCombo.textContent = String(state.combo);
    hudViewers.textContent = M.formatViewers(state.viewers);

    // 凌晨 02:20 起算的惡搞直播時間
    const secTotal = Math.floor(state.runTime);
    const mm = 20 + Math.floor(secTotal / 60);
    const ss = secTotal % 60;
    hudLiveTime.textContent = `02:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;

    const hpPct = (state.bossHp / state.bossMaxHp) * 100;
    const phase = M.getPhaseByHpPct(hpPct);
    hudPhase.textContent = state.mode === 'arcade' ? `狂暴討伐・${phase.name}` : phase.name;

    hudDistanceWrap.querySelector('.hud-dist-label').textContent = '計時';
    hudDistance.textContent = state.runTime.toFixed(2);
    hudDistanceWrap.querySelector('.hud-dist-unit').textContent = '秒';

    hudBossHpText.textContent = `${Math.ceil(state.bossHp)} / ${state.bossMaxHp}`;
    hudBossHpFill.style.width = `${Math.max(0, Math.min(100, hpPct)).toFixed(1)}%`;
  }

  let lastTs = performance.now();
  function loop(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    update(dt);
    state.lastRenderMeta = renderer.render(state);
    requestAnimationFrame(loop);
  }

  // =====================================
  // 排行榜 (localStorage)
  // =====================================
  function loadBoard() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      return {
        corridor: Array.isArray(raw.corridor) ? raw.corridor : [],
        arcade: Array.isArray(raw.arcade) ? raw.arcade : [],
      };
    } catch {
      return { corridor: [], arcade: [] };
    }
  }

  async function saveToBoard() {
    if (!state.lastResult || scoreSavedForRun) return;
    if (state.lastResult.isPreview) {
      showToast('鑑賞模式不可登錄排行榜，請實際通關挑戰！');
      return;
    }
    scoreSavedForRun = true;
    const btn = $('saveScoreBtn');
    btn.disabled = true;
    btn.textContent = '上傳中…';

    const name = ($('playerNameInput').value.replace(/[\u0000-\u001F\u007F<>"'&]/g, '').trim() || '無名山羌').slice(0, 12);
    localStorage.setItem(NAME_KEY, name);
    const entry = {
      mode: state.lastResult.mode,
      runId: state.lastResult.runId || makeRunId(),
      name,
      clearTime: state.lastResult.clearTime,
      percent: state.lastResult.percent,
      hits: state.lastResult.hits,
      crits: state.lastResult.crits,
      rank: state.lastResult.rank,
      survived: state.lastResult.survived,
      ts: Date.now(),
    };

    const board = loadBoard();
    const list = board[state.lastResult.mode];
    list.push(entry);
    // 優先以成功討伐、最快通關時間排序
    list.sort((a, b) => (b.survived - a.survived) || (a.clearTime - b.clearTime) || (b.percent - a.percent));
    board[state.lastResult.mode] = list.slice(0, 10);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(board));

    if (CloudRank && CloudRank.isConfigured()) {
      try {
        await CloudRank.submitOnline(entry);
        btn.textContent = '已登錄';
        showToast(`已登錄本機＋線上全球榜：${name}（${entry.clearTime.toFixed(2)} 秒）`);
        return;
      } catch (err) {
        btn.textContent = '已存本機';
        showToast(`本機已存，線上同步失敗：${err.message}`);
        return;
      }
    }

    btn.textContent = '已登錄';
    showToast(`已登錄本機排行：${name}（${entry.clearTime.toFixed(2)} 秒）`);
  }

  function renderRankNotice(msg) {
    const el = $('rankList');
    el.textContent = '';
    const notice = document.createElement('div');
    notice.className = 'modal-desc';
    notice.style.textAlign = 'center';
    notice.style.padding = '24px 0';
    notice.textContent = msg;
    el.appendChild(notice);
  }

  function renderRankRows(list, emptyMsg) {
    const el = $('rankList');
    if (!list.length) {
      renderRankNotice(emptyMsg);
      return;
    }
    el.textContent = '';
    const frag = document.createDocumentFragment();
    list.forEach((item, i) => {
      const row = document.createElement('div');
      row.className = 'rank-row';

      const pos = document.createElement('div');
      pos.className = 'rank-pos';
      pos.textContent = String(i + 1);

      const info = document.createElement('div');
      const nameEl = document.createElement('div');
      nameEl.className = 'rank-name';
      nameEl.textContent = String(item.name || '無名山羌');
      const titleEl = document.createElement('div');
      titleEl.className = 'rank-title';
      titleEl.textContent = `${String(item.rank || '山羌寶寶')}・暴擊 ${Number(item.crits) || 0} 次`;
      info.appendChild(nameEl);
      info.appendChild(titleEl);

      const scoreEl = document.createElement('div');
      scoreEl.className = 'rank-score';
      scoreEl.textContent = item.survived ? `${Number(item.clearTime).toFixed(2)} 秒` : '討伐失敗';

      const pctEl = document.createElement('div');
      pctEl.className = 'rank-title';
      pctEl.textContent = `${Number(item.percent).toFixed(1)}% 電量`;

      row.appendChild(pos);
      row.appendChild(info);
      row.appendChild(scoreEl);
      row.appendChild(pctEl);
      frag.appendChild(row);
    });
    el.appendChild(frag);
  }

  async function renderLeaderboard(mode, scope = currentRankScope) {
    currentRankMode = mode;
    currentRankScope = scope;
    document.querySelectorAll('.rank-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.rankMode === mode);
    });
    document.querySelectorAll('.rank-scope-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.rankScope === scope);
    });

    if (scope === 'local') {
      $('rankSetupPanel').classList.add('hidden');
      renderRankRows(loadBoard()[mode], '還沒有本機通關紀錄，快來搶佔第一名！');
      return;
    }

    if (!CloudRank || !CloudRank.isConfigured()) {
      $('rankSetupPanel').classList.remove('hidden');
      $('onlineEndpointInput').value = '';
      renderRankRows([], '尚未設定雲端排行榜 API，請依上方 30 秒教學貼上網址即可啟用全球榜（或先切到「💻 本機排行」）。');
      return;
    }

    renderRankNotice('正在載入線上全球排行榜…');
    try {
      const res = await CloudRank.fetchOnline();
      renderRankRows(res[mode] || [], '線上排行榜目前還沒有紀錄，快來搶下世界第一！');
    } catch (err) {
      renderRankRows([], `無法讀取線上排行榜（${err.message}），請檢查連線網址或切換「💻 本機排行」。`);
    }
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  // =====================================
  // 分享連結、QR Code 與成績卡匯出
  // =====================================
  function buildShareUrl(includeChallenge = true) {
    const base = `${window.location.href.split('?')[0].split('#')[0]}`;
    if (!includeChallenge || !state.lastResult) return base;
    const name = ($('playerNameInput').value.trim() || localStorage.getItem(NAME_KEY) || '好友').slice(0, 12);
    const token = M.encodeChallenge({
      n: name,
      m: state.lastResult.mode,
      t: state.lastResult.clearTime,
      p: state.lastResult.percent,
      h: state.lastResult.hits,
      r: state.lastResult.rank,
    });
    return token ? `${base}?c=${token}` : base;
  }

  function renderQR(url) {
    const warn = $('qrWarning');
    const trimmed = String(url || '').trim();
    if (/^\s*(javascript|data|vbscript):/i.test(trimmed)) {
      warn.classList.remove('hidden');
      warn.textContent = '基於安全考量，不允許將危險協定（javascript: / data: / vbscript:）編碼成 QR Code。';
      const c = $('qrCanvas');
      c.getContext('2d').clearRect(0, 0, c.width, c.height);
      return;
    }
    if (trimmed.startsWith('file://')) {
      warn.classList.remove('hidden');
      warn.textContent = '目前是用本機檔案 (file://) 開啟，手機掃描無法直接開啟本機路徑。建議把這個資料夾上傳到 Netlify Drop / GitHub Pages，或用區域網路伺服器開啟，再把網址貼在下方即時產生 QR Code！';
    } else if (/localhost|127\.0\.0\.1/.test(trimmed)) {
      warn.classList.remove('hidden');
      warn.textContent = '目前網址為 localhost，只限這台電腦自己開啟。要讓同 Wi-Fi 的手機掃碼，請把 localhost 換成這台電腦的區網 IP（例如 http://192.168.1.x:8080/），或部署成公開網址！';
    } else {
      warn.classList.add('hidden');
    }

    try {
      QR.renderToCanvas($('qrCanvas'), trimmed, { size: 224, margin: 4 });
    } catch (e) {
      warn.classList.remove('hidden');
      warn.textContent = `網址過長無法產生 QR Code：${e.message}`;
    }
  }

  function openShareModal(includeChallenge) {
    const url = buildShareUrl(includeChallenge);
    $('shareUrlInput').value = url;
    renderQR(url);
    $('nativeShareBtn').classList.toggle('hidden', !navigator.share);
    shareModal.classList.remove('hidden');
  }

  async function copyText(text, successMsg = '已複製分享連結！') {
    try {
      await navigator.clipboard.writeText(text);
      showToast(successMsg);
    } catch {
      const inp = document.createElement('textarea');
      inp.value = text;
      document.body.appendChild(inp);
      inp.select();
      try {
        document.execCommand('copy');
        showToast(successMsg);
      } catch {
        showToast('請手動複製欄位中的網址');
      }
      inp.remove();
    }
  }

  // 匯出可發限動／LINE 的 PNG 成績卡（內含 QR Code）
  function downloadScoreCard() {
    if (!state.lastResult) return;
    const res = state.lastResult;
    const name = ($('playerNameInput').value.trim() || localStorage.getItem(NAME_KEY) || '林口直播主').slice(0, 12);
    const url = buildShareUrl(true);

    const card = document.createElement('canvas');
    card.width = 960;
    card.height = 540;
    const ctx = card.getContext('2d');

    // 背景
    const bg = ctx.createLinearGradient(0, 0, 960, 540);
    bg.addColorStop(0, '#1e140d');
    bg.addColorStop(0.55, '#0d0907');
    bg.addColorStop(1, '#1a0e0b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 960, 540);

    // 金色邊框
    ctx.strokeStyle = 'rgba(230, 164, 82, 0.55)';
    ctx.lineWidth = 3;
    ctx.strokeRect(22, 22, 916, 496);

    // 標題
    ctx.fillStyle = '#e6a452';
    ctx.font = '700 18px "Noto Sans TC", sans-serif';
    ctx.fillText('惡名昭彰・深夜林口三公尺', 58, 78);

    ctx.fillStyle = '#f4efe6';
    ctx.font = '900 58px "Noto Serif TC", "PMingLiU", serif';
    ctx.fillText('開館長山羌', 54, 152);

    ctx.fillStyle = '#ff927a';
    ctx.font = '700 24px "Noto Serif TC", serif';
    ctx.fillText(res.survived ? `戰績：${res.rank}（已解鎖戰敗CG）` : '戰績：館長倒地（確定要拍嗎？）', 58, 200);

    // 玩家名稱
    ctx.fillStyle = 'rgba(244, 239, 230, 0.72)';
    ctx.font = '500 18px "Noto Sans TC", sans-serif';
    ctx.fillText(`實況主：${name}`, 58, 240);

    // 數據格
    const boxes = [
      [res.survived ? '通關時間' : '存活時間', `${Number(res.clearTime || 0).toFixed(2)} 秒`],
      ['剩餘完整度', `${res.percent.toFixed(1)}%`],
      ['命中山羌', `${res.hits} 發`],
      ['暴擊弱點', `${res.crits} 次`],
    ];
    boxes.forEach(([label, val], idx) => {
      const bx = 58 + (idx % 2) * 265;
      const by = 278 + Math.floor(idx / 2) * 102;
      ctx.fillStyle = 'rgba(244, 239, 230, 0.06)';
      ctx.fillRect(bx, by, 246, 84);
      ctx.strokeStyle = 'rgba(244, 239, 230, 0.18)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(bx, by, 246, 84);
      ctx.fillStyle = 'rgba(244, 239, 230, 0.65)';
      ctx.font = '500 15px sans-serif';
      ctx.fillText(label, bx + 18, by + 30);
      ctx.fillStyle = '#ffe09a';
      ctx.font = '700 32px "Noto Serif TC", serif';
      ctx.fillText(val, bx + 18, by + 68);
    });

    // 右側 QR Code
    const qrC = document.createElement('canvas');
    try {
      QR.renderToCanvas(qrC, url, { size: 260, margin: 4 });
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(634, 126, 260, 260);
      ctx.drawImage(qrC, 634, 126, 260, 260);
    } catch {}
    ctx.fillStyle = '#f4efe6';
    ctx.font = '700 18px "Noto Serif TC", serif';
    ctx.textAlign = 'center';
    ctx.fillText('掃碼接受戰帖開羌', 764, 424);
    ctx.fillStyle = 'rgba(244, 239, 230, 0.55)';
    ctx.font = '400 13px sans-serif';
    ctx.fillText('RRRRRRRRR——！', 764, 452);

    const a = document.createElement('a');
    a.download = `開館長山羌_${name}_${res.hits}發.png`;
    a.href = card.toDataURL('image/png');
    a.click();
    showToast('已下載成績分享卡 PNG！');
  }

  // 解析網址上的戰帖 ?c=
  function checkIncomingChallenge() {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('c');
    if (!token) return;
    const ch = M.decodeChallenge(token);
    if (!ch) return;
    const banner = $('challengeBanner');
    const text = $('challengeText');
    const modeLabel = ch.m === 'arcade' ? '狂暴討伐 600HP' : '標準討伐 300HP';
    const timeText = ch.t ? `只花 ${ch.t.toFixed(2)} 秒` : `打出 ${ch.h} 發`;
    text.textContent = `【${ch.n}】在${modeLabel}${timeText}（稱號：${ch.r}）！敢不敢來破紀錄？`;
    banner.classList.remove('hidden');
  }

  // 渲染經典梗圖庫卡片（使用安全 DOM 建立，避免 innerHTML）
  function initMemeArchive() {
    const container = $('memeCards');
    container.textContent = '';
    const frag = document.createDocumentFragment();
    M.MEME_ARCHIVE.forEach((item) => {
      const card = document.createElement('div');
      card.className = 'meme-item';
      const h3 = document.createElement('h3');
      h3.textContent = item.title;
      const p = document.createElement('p');
      p.textContent = item.body;
      card.appendChild(h3);
      card.appendChild(p);
      frag.appendChild(card);
    });
    container.appendChild(frag);
  }

  // =====================================
  // 事件綁定
  // =====================================
  function syncAudioUI() {
    $('soundToggleBtn').setAttribute('aria-pressed', String(Audio.enabled));
    $('soundIcon').textContent = Audio.enabled ? '🔊' : '🔇';
    $('soundLabel').textContent = Audio.enabled ? '音效開' : '音效關';
    $('hudSoundBtn').textContent = Audio.enabled ? '🔊' : '🔇';

    $('voiceToggleBtn').setAttribute('aria-pressed', String(Audio.voiceEnabled));
    $('voiceIcon').textContent = Audio.voiceEnabled ? '🗣️' : '🤫';
    $('voiceLabel').textContent = Audio.voiceEnabled ? '台詞開' : '台詞關';
  }

  $('soundToggleBtn').addEventListener('click', () => {
    Audio.setEnabled(!Audio.enabled);
    syncAudioUI();
    if (Audio.enabled) {
      Audio.unlock();
      Audio.playTestChirp();
      showToast('音效已開啟（已播放測試音）');
    }
  });
  $('hudSoundBtn').addEventListener('click', () => {
    Audio.setEnabled(!Audio.enabled);
    syncAudioUI();
    if (Audio.enabled) {
      Audio.unlock();
      Audio.playTestChirp();
    }
  });
  // 任意第一次點擊或按鍵立即解鎖 Web Audio（防止瀏覽器自動靜音）
  ['pointerdown', 'keydown', 'touchstart'].forEach((evt) => {
    window.addEventListener(evt, () => Audio.unlock(), { once: true, passive: true });
  });
  $('voiceToggleBtn').addEventListener('click', () => {
    const next = !Audio.voiceEnabled;
    Audio.setVoiceEnabled(next);
    syncAudioUI();
    showToast(next ? '已開啟台灣迷因語音台詞！' : '已關閉語音台詞');
    if (next) Audio.speakMeme('確定要拍嗎？', true);
  });

  document.querySelectorAll('.mode-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.mode-pill').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.mode = btn.dataset.mode;
    });
  });

  $('startBtn').addEventListener('click', startGame);
  $('playAgainBtn').addEventListener('click', startGame);
  $('restartFromPauseBtn').addEventListener('click', startGame);
  $('resumeBtn').addEventListener('click', () => setScreen('playing'));
  $('quitToTitleBtn').addEventListener('click', () => setScreen('title'));
  $('backTitleBtn').addEventListener('click', () => setScreen('title'));
  $('hudPauseBtn').addEventListener('click', () => {
    if (state.screen === 'playing') setScreen('paused');
    else if (state.screen === 'paused') setScreen('playing');
  });

  $('clearChallengeBtn').addEventListener('click', () => {
    $('challengeBanner').classList.add('hidden');
  });

  // 戰敗CG 控制列按鈕（綁定真實原音檔 guan-voice.m4a + 進度條）
  const cgAudioEl = $('cgCustomAudio');
  const cgSeekEl = $('cgSeekBar');

  if (cgAudioEl) {
    cgAudioEl.addEventListener('loadedmetadata', () => {
      $('cgTimeDur').textContent = formatMmSs(cgAudioEl.duration);
    });
    cgAudioEl.addEventListener('timeupdate', () => {
      if (cgAudioSeeking || !Number.isFinite(cgAudioEl.duration) || cgAudioEl.duration <= 0) return;
      cgSeekEl.value = ((cgAudioEl.currentTime / cgAudioEl.duration) * 100).toFixed(2);
      $('cgTimeCur').textContent = formatMmSs(cgAudioEl.currentTime);
    });
    cgAudioEl.addEventListener('play', () => { $('cgPauseAudioBtn').textContent = '⏸ 暫停'; });
    cgAudioEl.addEventListener('pause', () => { $('cgPauseAudioBtn').textContent = '▶ 繼續'; });
  }

  cgSeekEl.addEventListener('input', () => {
    cgAudioSeeking = true;
    if (cgAudioEl && Number.isFinite(cgAudioEl.duration) && cgAudioEl.duration > 0) {
      const target = (Number(cgSeekEl.value) / 100) * cgAudioEl.duration;
      $('cgTimeCur').textContent = formatMmSs(target);
    }
  });
  cgSeekEl.addEventListener('change', () => {
    if (cgAudioEl && Number.isFinite(cgAudioEl.duration) && cgAudioEl.duration > 0) {
      cgAudioEl.currentTime = (Number(cgSeekEl.value) / 100) * cgAudioEl.duration;
    }
    cgAudioSeeking = false;
  });

  $('cgReplayBtn').addEventListener('click', () => {
    Audio.unlock();
    startVictoryVideo();
  });
  $('cgToggleCgImgBtn').addEventListener('click', () => {
    if (cgShowingVideo) {
      startDefeatCgCutscene(true);
    } else {
      startVictoryVideo();
    }
  });
  $('cgPauseAudioBtn').addEventListener('click', () => {
    const vicVideo = $('cgVictoryVideo');
    if (cgShowingVideo && vicVideo) {
      if (vicVideo.paused) vicVideo.play().catch(() => {});
      else vicVideo.pause();
      return;
    }
    if (!cgAudioEl) return;
    if (cgAudioEl.paused) {
      cgAudioEl.play().catch(() => {});
    } else {
      cgAudioEl.pause();
    }
  });
  $('cgVoiceBtn').addEventListener('click', () => {
    cgVoiceOn = !cgVoiceOn;
    $('cgVoiceBtn').classList.toggle('active', cgVoiceOn);
    $('cgVoiceBtn').textContent = cgVoiceOn ? '🔊 聲音開' : '🔇 靜音';
    const vicVideo = $('cgVictoryVideo');
    if (vicVideo) vicVideo.muted = !cgVoiceOn;
    if (cgAudioEl) {
      cgAudioEl.muted = !cgVoiceOn;
      if (cgVoiceOn && state.screen === 'result' && !cgShowingYoutube && !cgShowingVideo) {
        cgAudioEl.play().catch(() => {});
      }
    }
    if (!cgVoiceOn && 'speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch {}
    }
  });
  $('cgYoutubeBtn').addEventListener('click', toggleYoutubeEmbed);
  $('cgCustomAudioInput').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (cgCustomAudioUrl && cgCustomAudioUrl.startsWith('blob:')) URL.revokeObjectURL(cgCustomAudioUrl);
    cgCustomAudioUrl = URL.createObjectURL(file);
    if (cgAudioEl) cgAudioEl.src = cgCustomAudioUrl;
    showToast(`已載入語音檔：${file.name}`);
    startDefeatCgCutscene(true);
  });

  // 視窗開啟/關閉
  $('rankBtn').addEventListener('click', () => {
    $('onlineEndpointInput').value = CloudRank ? CloudRank.getConfig().endpoint : '';
    renderLeaderboard(state.mode, currentRankScope);
    rankModal.classList.remove('hidden');
  });
  document.querySelectorAll('.rank-tab').forEach((btn) => {
    btn.addEventListener('click', () => renderLeaderboard(btn.dataset.rankMode, currentRankScope));
  });
  document.querySelectorAll('.rank-scope-btn').forEach((btn) => {
    btn.addEventListener('click', () => renderLeaderboard(currentRankMode, btn.dataset.rankScope));
  });
  $('rankRefreshBtn').addEventListener('click', () => renderLeaderboard(currentRankMode, currentRankScope));
  $('rankSetupToggleBtn').addEventListener('click', () => {
    $('onlineEndpointInput').value = CloudRank ? CloudRank.getConfig().endpoint : '';
    $('rankSetupPanel').classList.toggle('hidden');
  });
  $('saveEndpointBtn').addEventListener('click', () => {
    if (!CloudRank) return;
    try {
      CloudRank.setCustomEndpoint($('onlineEndpointInput').value);
    } catch (err) {
      showToast(err.message, 3200);
      return;
    }
    $('rankSetupPanel').classList.add('hidden');
    showToast('已更新雲端排行榜連線設定！');
    renderLeaderboard(currentRankMode, 'online');
  });
  $('memeListBtn').addEventListener('click', () => memeModal.classList.remove('hidden'));
  $('previewCgBtn').addEventListener('click', () => {
    memeModal.classList.add('hidden');
    Audio.unlock();
    state.lastResult = {
      mode: state.mode,
      survived: true,
      isPreview: true,
      clearTime: 18.88,
      percent: 100.0,
      hits: 0,
      crits: 0,
      maxCombo: 0,
      peakViewers: 22000,
      rank: '影片鑑賞',
    };
    setScreen('result');
    $('resultTitle').textContent = '倒地影片鑑賞';
    $('resultKicker').textContent = '勝利通關後將自動播放此倒地影片';
    $('resultQuote').textContent = '「請大家照顧我的老婆跟小孩，拜託大家！還有我的媽媽……RRRRRRR——！」';
    $('resultBadgeCaption').textContent = '館長倒地影片';
    $('resMainLabel').textContent = '通關時間';
    $('resTime').textContent = '—';
    $('resPercent').textContent = '100.0';
    $('resHits').textContent = '—';
    $('resCrits').textContent = '—';
    $('resMaxCombo').textContent = '—';
    $('resRank').textContent = '影片鑑賞';
    $('saveScoreBtn').disabled = true;
    $('saveScoreBtn').textContent = '鑑賞不可登錄';
    startVictoryVideo();
  });
  $('controlsBtn').addEventListener('click', () => controlsModal.classList.remove('hidden'));

  $('titleShareBtn').addEventListener('click', () => openShareModal(false));
  $('openQrBtn').addEventListener('click', () => openShareModal(true));
  $('copyLinkBtn').addEventListener('click', () => copyText(buildShareUrl(true)));
  $('modalCopyBtn').addEventListener('click', () => copyText($('shareUrlInput').value));
  $('downloadCardBtn').addEventListener('click', downloadScoreCard);
  $('saveScoreBtn').addEventListener('click', saveToBoard);

  $('shareUrlInput').addEventListener('input', (e) => {
    renderQR(e.target.value.trim() || window.location.href);
  });

  $('downloadQrBtn').addEventListener('click', () => {
    const a = document.createElement('a');
    a.download = '開館長山羌_QR.png';
    a.href = $('qrCanvas').toDataURL('image/png');
    a.click();
    showToast('已下載 QR Code 圖片！');
  });

  $('nativeShareBtn').addEventListener('click', () => {
    if (!navigator.share) return;
    const url = $('shareUrlInput').value;
    navigator.share({
      title: '開館長山羌 — 深夜林口三公尺',
      text: state.lastResult
        ? `我在《開館長山羌》打出 ${state.lastResult.hits} 發 / ${state.lastResult.percent.toFixed(1)}%【${state.lastResult.rank}】，敢不敢來挑戰？`
        : '來玩超鬧的第一人稱迷因遊戲《開館長山羌》！',
      url,
    }).catch(() => {});
  });

  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => $(btn.dataset.close).classList.add('hidden'));
  });
  document.querySelectorAll('.modal-backdrop').forEach((bd) => {
    bd.addEventListener('click', (e) => {
      if (e.target === bd && bd !== pauseModal) bd.classList.add('hidden');
    });
  });

  // 鍵盤操作
  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = true;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = true;
    if (e.code === 'Space' && state.playing) {
      e.preventDefault();
      fireAt(state.aimX, state.aimY);
    }
    if (e.code === 'Escape') {
      if (state.screen === 'playing') setScreen('paused');
      else if (state.screen === 'paused') setScreen('playing');
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
  });

  // 滑鼠瞄準與射擊
  window.addEventListener('mousemove', (e) => {
    state.aimX = e.clientX;
    state.aimY = e.clientY;
    crosshair.style.left = `${e.clientX}px`;
    crosshair.style.top = `${e.clientY}px`;
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (!state.playing) return;
    state.aimX = e.clientX;
    state.aimY = e.clientY;
    crosshair.style.left = `${e.clientX}px`;
    crosshair.style.top = `${e.clientY}px`;
    fireAt(e.clientX, e.clientY);
  });

  // 手機觸控按鈕
  const bindHold = (el, key) => {
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); keys[key] = true; });
    el.addEventListener('pointerup', () => { keys[key] = false; });
    el.addEventListener('pointerleave', () => { keys[key] = false; });
    el.addEventListener('pointercancel', () => { keys[key] = false; });
  };
  bindHold($('touchLeftBtn'), 'left');
  bindHold($('touchRightBtn'), 'right');
  $('touchFireBtn').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (!state.playing) return;
    const boss = state.lastRenderMeta.bossBounds;
    const tx = boss ? boss.center.x : window.innerWidth * 0.5;
    const ty = boss ? boss.center.y : window.innerHeight * 0.42;
    fireAt(tx, ty);
  });

  // 初始化
  initMemeArchive();
  checkIncomingChallenge();
  syncAudioUI();
  setScreen('title');
  requestAnimationFrame(loop);
})();
