/**
 * Web Audio API 惡搞音效合成器
 * 內建：空氣砲／玩具槍音效、魔性山羌「RRRRRRR」尖叫合成、光束預兆、碎鏡、勝利與戰敗CG音效
 * 並支援可選的 zh-TW 語音台詞朗讀（預設關閉，玩家可一鍵開啟）
 */
(function (global) {
  'use strict';

  class MemeAudio {
    constructor() {
      this.ctx = null;
      this.enabled = true;
      this.voiceEnabled = false;
      this.lastVoiceAt = 0;
      this.screamVoices = 0;
      this.zhVoice = null;
      this.masterGain = null;
      this.realScreamUrls = [
        'assets/rrr-1.m4a',
        'assets/rrr-2.m4a',
        'assets/rrr-3.m4a',
        'assets/rrr-4.m4a',
      ];
      this.realScreamBuffers = [];
      this.loadingScreams = false;
      this.lastScreamIdx = -1;
      this.initVoiceSelection();
    }

    initVoiceSelection() {
      if (!('speechSynthesis' in window)) return;
      const pick = () => {
        const voices = window.speechSynthesis.getVoices() || [];
        this.zhVoice =
          voices.find((v) => /zh[-_]TW/i.test(v.lang)) ||
          voices.find((v) => /zh/i.test(v.lang)) ||
          null;
      };
      pick();
      window.speechSynthesis.addEventListener?.('voiceschanged', pick);
    }

    ensureContext() {
      if (!this.enabled) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.value = -10;
        this.compressor.knee.value = 18;
        this.compressor.ratio.value = 6;
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 1.0;
        this.masterGain.connect(this.compressor);
        this.compressor.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    unlock() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      // 播放極短靜音緩衝區以確實解鎖 iOS / Safari / Chrome 音訊
      try {
        const b = ctx.createBuffer(1, 1, ctx.sampleRate);
        const src = ctx.createBufferSource();
        src.buffer = b;
        src.connect(ctx.destination);
        src.start(0);
      } catch {}
      this.loadRealScreams();
    }

    // 預載真實原音 RRRRR 片段（支援零延遲重疊播放）
    loadRealScreams() {
      if (this.loadingScreams || this.realScreamBuffers.length > 0) return;
      const ctx = this.ctx;
      if (!ctx || typeof fetch !== 'function') return;
      this.loadingScreams = true;
      Promise.all(
        this.realScreamUrls.map((url) =>
          fetch(url)
            .then((r) => (r.ok ? r.arrayBuffer() : null))
            .then((buf) => (buf ? ctx.decodeAudioData(buf.slice(0)) : null))
            .catch(() => null)
        )
      )
        .then((decoded) => {
          this.realScreamBuffers = decoded.filter(Boolean);
        })
        .catch(() => {})
        .finally(() => {
          this.loadingScreams = false;
        });
    }

    playRealScreamClip(options = {}) {
      const ctx = this.ensureContext();
      if (!ctx) return false;
      const isCrit = !!options.crit;
      const isPlayer = !!options.player;
      const total = this.realScreamBuffers.length;

      if (total > 0) {
        if (this.screamVoices >= 3) return true;
        this.screamVoices++;
        let idx = Math.floor(Math.random() * total);
        if (total > 1 && idx === this.lastScreamIdx) idx = (idx + 1) % total;
        this.lastScreamIdx = idx;

        const src = ctx.createBufferSource();
        src.buffer = this.realScreamBuffers[idx];
        // 輕微音高變化讓連發更魔性
        const rate = isCrit ? 1.08 + Math.random() * 0.08 : isPlayer ? 0.94 : 0.96 + Math.random() * 0.14;
        src.playbackRate.value = rate;

        const g = ctx.createGain();
        g.gain.value = isCrit ? 1.25 : isPlayer ? 1.15 : 1.0;

        src.connect(g).connect(this.masterGain);
        src.onended = () => {
          this.screamVoices = Math.max(0, this.screamVoices - 1);
        };
        src.start(0);
        return true;
      }

      // file:// 或解碼尚未完成時的原生 Audio 元素備援
      if (this.realScreamUrls.length > 0 && !this.loadingScreams) {
        try {
          const url = this.realScreamUrls[Math.floor(Math.random() * this.realScreamUrls.length)];
          const el = new window.Audio(url);
          el.volume = 1.0;
          el.play().catch(() => {});
          return true;
        } catch {}
      }
      return false;
    }

    playTestChirp() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(783.99, now + 0.07);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.32, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(g).connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.22);
    }

    setEnabled(val) {
      this.enabled = !!val;
    }

    setVoiceEnabled(val) {
      this.voiceEnabled = !!val;
      if (!val && 'speechSynthesis' in window) {
        try { window.speechSynthesis.cancel(); } catch {}
      }
    }

    createNoiseBuffer(ctx, duration) {
      const len = Math.max(1, Math.floor(ctx.sampleRate * duration));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buf;
    }

    // 開場斬擊音效
    playStartSlash() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(1400, now);
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.28);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.24, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2200, now);
      filter.frequency.exponentialRampToValueAtTime(420, now + 0.3);
      filter.Q.value = 1.6;

      osc.connect(filter).connect(g).connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.36);

      // 金屬嗡鳴尾韻
      const noise = ctx.createBufferSource();
      noise.buffer = this.createNoiseBuffer(ctx, 0.25);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 2800;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.18, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      noise.connect(hp).connect(ng).connect(this.masterGain);
      noise.start(now);
    }

    // 開羌發射聲（清脆玩具空氣砲 + 深夜騎樓回音低頻）
    playShot() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      // Punchy bass kick
      const kick = ctx.createOscillator();
      const kg = ctx.createGain();
      kick.type = 'triangle';
      kick.frequency.setValueAtTime(280, now);
      kick.frequency.exponentialRampToValueAtTime(52, now + 0.14);
      kg.gain.setValueAtTime(0.62, now);
      kg.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      kick.connect(kg).connect(this.masterGain);
      kick.start(now);
      kick.stop(now + 0.17);

      // Crisp noise snap
      const noise = ctx.createBufferSource();
      noise.buffer = this.createNoiseBuffer(ctx, 0.14);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1750, now);
      bp.frequency.exponentialRampToValueAtTime(550, now + 0.12);
      bp.Q.value = 1.1;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.54, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      noise.connect(bp).connect(ng).connect(this.masterGain);
      noise.start(now);
    }

    // 被打到的 RRRRRR 音效：優先播放真實原音片段，載入前退回合聲備援
    playScream(options = {}) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      if (this.playRealScreamClip(options)) return;
      if (this.screamVoices >= 4) return;
      this.screamVoices++;

      const isCrit = !!options.crit;
      const isPlayer = !!options.player;
      const combo = Math.min(18, options.combo || 0);
      const now = ctx.currentTime;
      const dur = isCrit ? 0.58 : isPlayer ? 0.48 : 0.36 + Math.random() * 0.16;

      // Base frequency shaped like dramatic muntjac bark / meme scream
      const baseF = (isPlayer ? 490 : isCrit ? 620 : 440) + combo * 14 + Math.random() * 85;

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc2.type = 'square';

      osc1.frequency.setValueAtTime(baseF * 0.72, now);
      osc1.frequency.exponentialRampToValueAtTime(baseF * 1.24, now + 0.06);
      osc1.frequency.linearRampToValueAtTime(baseF * 1.05, now + dur * 0.65);
      osc1.frequency.exponentialRampToValueAtTime(baseF * 0.62, now + dur);

      osc2.frequency.setValueAtTime(baseF * 1.49, now);
      osc2.frequency.exponentialRampToValueAtTime(baseF * 2.1, now + 0.08);
      osc2.frequency.linearRampToValueAtTime(baseF * 1.65, now + dur);

      // Vibrato / rolling RRR modulation (~22-30Hz flutter)
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(isCrit ? 29 : 24 + Math.random() * 6, now);
      lfoGain.gain.setValueAtTime(baseF * 0.09, now);
      lfo.connect(lfoGain);
      lfoGain.connect(osc1.frequency);
      lfoGain.connect(osc2.frequency);

      // Vocal formant filters ("R-A-A-A")
      const formant1 = ctx.createBiquadFilter();
      formant1.type = 'bandpass';
      formant1.Q.value = 3.8;
      formant1.frequency.setValueAtTime(isCrit ? 1280 : 980, now);
      formant1.frequency.linearRampToValueAtTime(1450, now + dur * 0.25);
      formant1.frequency.linearRampToValueAtTime(860, now + dur);

      // 獨立 tremolo 節點（避免負值振幅干擾 exponentialRamp 導致某些瀏覽器靜音！）
      const ampMod = ctx.createOscillator();
      const ampModGain = ctx.createGain();
      ampMod.type = 'sine';
      ampMod.frequency.setValueAtTime(21 + Math.random() * 5, now);
      ampModGain.gain.value = 0.16;

      const tremolo = ctx.createGain();
      tremolo.gain.value = 0.84;
      ampMod.connect(ampModGain).connect(tremolo.gain);

      const mix = ctx.createGain();
      mix.gain.setValueAtTime(0.001, now);
      mix.gain.linearRampToValueAtTime(isCrit ? 0.58 : 0.48, now + 0.025);
      mix.gain.setValueAtTime(isCrit ? 0.52 : 0.42, now + dur * 0.65);
      mix.gain.exponentialRampToValueAtTime(0.001, now + dur);

      // Rasp noise layer
      const noise = ctx.createBufferSource();
      noise.buffer = this.createNoiseBuffer(ctx, dur);
      const nb = ctx.createBiquadFilter();
      nb.type = 'bandpass';
      nb.frequency.setValueAtTime(2100, now);
      nb.Q.value = 2.0;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.14, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + dur);

      const osc2Gain = ctx.createGain();
      osc2Gain.gain.value = 0.42;

      osc1.connect(formant1);
      osc2.connect(osc2Gain).connect(formant1);
      formant1.connect(tremolo).connect(mix).connect(this.masterGain);
      noise.connect(nb).connect(ng).connect(this.masterGain);

      osc1.start(now);
      osc2.start(now);
      lfo.start(now);
      ampMod.start(now);
      noise.start(now);

      osc1.stop(now + dur + 0.02);
      osc2.stop(now + dur + 0.02);
      lfo.stop(now + dur + 0.02);
      ampMod.stop(now + dur + 0.02);

      osc1.onended = () => {
        this.screamVoices = Math.max(0, this.screamVoices - 1);
      };
    }

    // 暴擊叮噹回饋
    playCritDing() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const freqs = [988, 1319, 1760];
      freqs.forEach((f, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now + i * 0.028);
        g.gain.setValueAtTime(0.001, now + i * 0.028);
        g.gain.linearRampToValueAtTime(0.16, now + i * 0.028 + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.028 + 0.18);
        osc.connect(g).connect(this.masterGain);
        osc.start(now + i * 0.028);
        osc.stop(now + i * 0.028 + 0.2);
      });
    }

    // 光束預兆音
    playTelegraph() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(1180, now + 0.16);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.08, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(g).connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.19);
    }

    // 館長光束揮下
    playBeamFire() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const noise = ctx.createBufferSource();
      noise.buffer = this.createNoiseBuffer(ctx, 0.2);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(3200, now);
      bp.frequency.exponentialRampToValueAtTime(480, now + 0.18);
      bp.Q.value = 1.8;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      noise.connect(bp).connect(g).connect(this.masterGain);
      noise.start(now);
    }

    // 玩家受擊（手機碎裂 + RRRR）
    playPlayerHit() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      const thud = ctx.createOscillator();
      const tg = ctx.createGain();
      thud.type = 'sawtooth';
      thud.frequency.setValueAtTime(150, now);
      thud.frequency.exponentialRampToValueAtTime(38, now + 0.22);
      tg.gain.setValueAtTime(0.4, now);
      tg.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      thud.connect(tg).connect(this.masterGain);
      thud.start(now);
      thud.stop(now + 0.25);

      // Glass crack sparkles
      const noise = ctx.createBufferSource();
      noise.buffer = this.createNoiseBuffer(ctx, 0.16);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 3400;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.25, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      noise.connect(hp).connect(ng).connect(this.masterGain);
      noise.start(now);

      this.playScream({ player: true });
    }

    // 勝利號角
    playVictory() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, i) => {
        const t = now + i * 0.11;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(n, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.22, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
        osc.connect(g).connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.45);
      });
    }

    // 失敗音效（戲劇化沉重下滑和弦）
    playDefeat() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const seq = [392, 370, 349, 293.66];
      seq.forEach((n, i) => {
        const t = now + i * 0.22;
        const dur = i === 3 ? 0.6 : 0.2;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(n, t);
        if (i === 3) osc.frequency.linearRampToValueAtTime(n * 0.88, t + dur);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 900;
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.18, t + 0.03);
        g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        osc.connect(lp).connect(g).connect(this.masterGain);
        osc.start(t);
        osc.stop(t + dur + 0.02);
      });
    }

    // 戰敗CG 專用悲壯背景音樂（小調鋼琴和弦 + 慢心跳）
    playDefeatCgBgm() {
      this.stopDefeatCgBgm();
      const ctx = this.ensureContext();
      if (!ctx) return;
      const chords = [
        [220, 261.63, 329.63], // Am
        [174.61, 220, 261.63], // F
        [196, 246.94, 293.66], // G
        [164.81, 196, 246.94], // Em
      ];
      let step = 0;
      const playChord = () => {
        if (!this.enabled || !this.ctx) return;
        const now = this.ctx.currentTime;
        const notes = chords[step % chords.length];
        step++;
        notes.forEach((freq, idx) => {
          const osc = this.ctx.createOscillator();
          const lp = this.ctx.createBiquadFilter();
          const g = this.ctx.createGain();
          osc.type = idx === 0 ? 'triangle' : 'sine';
          osc.frequency.setValueAtTime(freq, now);
          lp.type = 'lowpass';
          lp.frequency.value = 1100;
          g.gain.setValueAtTime(0.001, now);
          g.gain.linearRampToValueAtTime(idx === 0 ? 0.14 : 0.09, now + 0.08);
          g.gain.exponentialRampToValueAtTime(0.001, now + 2.6);
          osc.connect(lp).connect(g).connect(this.masterGain);
          osc.start(now);
          osc.stop(now + 2.7);
        });
      };
      playChord();
      this._cgBgmTimer = setInterval(playChord, 2650);
    }

    stopDefeatCgBgm() {
      if (this._cgBgmTimer) {
        clearInterval(this._cgBgmTimer);
        this._cgBgmTimer = null;
      }
      if ('speechSynthesis' in window) {
        try { window.speechSynthesis.cancel(); } catch {}
      }
    }

    // 戰敗CG 專用台詞朗讀（可由 CG 語音開關獨立控制）
    speakCutsceneLine(text, cgVoiceOn) {
      if (!cgVoiceOn || !this.enabled || !('speechSynthesis' in window)) return;
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'zh-TW';
        if (this.zhVoice) u.voice = this.zhVoice;
        u.rate = 0.96;
        u.pitch = 0.9;
        u.volume = 0.95;
        window.speechSynthesis.speak(u);
      } catch {}
    }

    // 選用：台灣華語 TTS 惡搞台詞
    speakMeme(text, force = false) {
      if (!this.voiceEnabled || !('speechSynthesis' in window)) return;
      const now = Date.now();
      if (!force && now - this.lastVoiceAt < 2800) return;
      this.lastVoiceAt = now;
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'zh-TW';
        if (this.zhVoice) u.voice = this.zhVoice;
        u.rate = 1.18;
        u.pitch = 1.12;
        u.volume = 0.88;
        window.speechSynthesis.speak(u);
      } catch {}
    }
  }

  global.MemeAudio = new MemeAudio();
})(window);
