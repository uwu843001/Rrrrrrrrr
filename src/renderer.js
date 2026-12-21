/**
 * 高解析度 3D 透視走廊與「山羌館長」迷因惡搞渲染器
 * 仿《斬撃豆腐》的暗色暖木燈光氛圍、一點透視壓迫感、白紅細光預兆與左右分割結局畫面
 */
(function (global) {
  'use strict';

  class CorridorRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.width = 1280;
      this.height = 720;
      this.dpr = 1;
      this.resize();
      window.addEventListener('resize', () => this.resize());
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.width = Math.max(320, Math.round(rect.width || window.innerWidth));
      this.height = Math.max(240, Math.round(rect.height || window.innerHeight));
      this.canvas.width = Math.round(this.width * this.dpr);
      this.canvas.height = Math.round(this.height * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    // 簡易 3D 透視投影（x: 左右, y: 上下, z: 深度距離 > 0）
    project(x, y, z, cam) {
      const safeZ = Math.max(0.18, z);
      const fov = Math.min(this.width, this.height) * 0.92;
      const sx = this.width * 0.5 + ((x - cam.x) / safeZ) * fov + cam.shakeX;
      const sy = this.height * 0.44 - ((y - cam.y) / safeZ) * fov + cam.shakeY;
      const scale = fov / safeZ;
      return { x: sx, y: sy, scale, z: safeZ };
    }

    render(state) {
      const ctx = this.ctx;
      const w = this.width;
      const h = this.height;
      const t = state.time;

      // 攝影機（玩家左右閃避 + 呼吸起伏 + 震動）
      const cam = {
        x: state.playerX * 1.15,
        y: 0.12 + Math.sin(t * 7.2) * (state.playing ? 0.022 : 0.008),
        shakeX: state.shakeX || 0,
        shakeY: state.shakeY || 0,
      };

      // 背景底色
      const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
      bgGrad.addColorStop(0, '#0b0807');
      bgGrad.addColorStop(0.42, '#1e150f');
      bgGrad.addColorStop(0.55, '#120d0a');
      bgGrad.addColorStop(1, '#080605');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // 隨進度推進的走廊距離（純開羌模式固定中景）
      const zDist = state.mode === 'arcade'
        ? 3.15
        : 1.55 + (state.distance / 300) * 3.1;

      // 1. 走廊地板、牆壁、天花板、霓虹招牌
      this.drawCorridor(ctx, cam, zDist, t, state);

      // 2. 地面光束預兆線（斬擊豆腐風紅色雷射追蹤）
      this.drawFloorTelegraphs(ctx, cam, zDist, state);

      // 3. 山羌館長 Boss（回傳各弱點精準螢幕座標供射擊判定）
      const bossBounds = this.drawBoss(ctx, cam, zDist, t, state);

      // 4. 純開羌模式的彈出小山羌
      const miniHitboxes = this.drawMiniTargets(ctx, cam, t, state);

      // 5. 飛行中的啞鈴／乳清罐／便當障礙物
      this.drawProjectiles(ctx, cam, t, state);

      // 6. 斬擊光束預兆與爆發斬光
      this.drawBeams(ctx, cam, zDist, t, state);

      // 7. 彈道與粒子特效（星星、泡泡、彩紙、彈殼）
      this.drawTracers(ctx, state);
      this.drawParticles(ctx, state);

      // 8. 空氣蒸氣與暗角氛圍
      this.drawAtmosphere(ctx, w, h, t, state);

      // 9. 第一人稱視角（左手直播手機 + 右手傑里柯 941）
      if (state.playing || state.showViewmodel) {
        this.drawViewmodel(ctx, w, h, t, state);
      }

      return { bossBounds, miniHitboxes };
    }

    drawCorridor(ctx, cam, zDist, t, state) {
      const halfW = 1.9;
      const floorY = -0.95;
      const ceilY = 1.55;
      const nearZ = 0.25;
      const farZ = zDist + 1.0;

      // 地板本體（溫潤暗木紋／深夜濕騎樓板）
      const fl1 = this.project(-halfW, floorY, farZ, cam);
      const fr1 = this.project(halfW, floorY, farZ, cam);
      const fl0 = this.project(-halfW, floorY, nearZ, cam);
      const fr0 = this.project(halfW, floorY, nearZ, cam);

      const floorGrad = ctx.createLinearGradient(0, fl1.y, 0, this.height);
      floorGrad.addColorStop(0, '#3a2719');
      floorGrad.addColorStop(0.28, '#2b1c12');
      floorGrad.addColorStop(0.68, '#1a120c');
      floorGrad.addColorStop(1, '#0d0906');
      ctx.fillStyle = floorGrad;
      ctx.beginPath();
      ctx.moveTo(fl1.x, fl1.y);
      ctx.lineTo(fr1.x, fr1.y);
      ctx.lineTo(fr0.x, fr0.y);
      ctx.lineTo(fl0.x, fl0.y);
      ctx.closePath();
      ctx.fill();

      // 地板木板條紋（模擬前進捲動）
      const scroll = state.playing ? (state.scrollOffset || 0) : t * 0.25;
      const plankSpacing = 0.55;
      const offset = scroll % plankSpacing;
      ctx.strokeStyle = 'rgba(244, 210, 165, 0.11)';
      ctx.lineWidth = 1.2;
      for (let z = nearZ + offset; z < farZ; z += plankSpacing) {
        const a = this.project(-halfW, floorY, z, cam);
        const b = this.project(halfW, floorY, z, cam);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }

      // 縱向木紋與閃避跑道參考線（3道清楚的視覺導引）
      for (let i = -3; i <= 3; i++) {
        const x = (i / 3) * halfW;
        const a = this.project(x, floorY, farZ, cam);
        const b = this.project(x, floorY, nearZ, cam);
        ctx.strokeStyle = Math.abs(i) === 1
          ? 'rgba(230, 164, 82, 0.22)'
          : 'rgba(255, 226, 190, 0.08)';
        ctx.lineWidth = Math.abs(i) === 1 ? 1.8 : 1;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }

      // 地板暖色倒影光池（來自後方惡名招牌）
      const centerFar = this.project(0, floorY, farZ - 0.1, cam);
      const glow = ctx.createRadialGradient(
        centerFar.x, centerFar.y + 18, 6,
        centerFar.x, centerFar.y + 90, this.width * 0.42
      );
      glow.addColorStop(0, 'rgba(255, 175, 92, 0.28)');
      glow.addColorStop(0.35, 'rgba(224, 60, 60, 0.12)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, fl1.y - 10, this.width, this.height - fl1.y + 20);

      // 左右牆面（橄欖灰磁磚 + 不鏽鋼 + 暖木框，致敬斬撃豆腐廚房配色）
      const cl1 = this.project(-halfW, ceilY, farZ, cam);
      const cr1 = this.project(halfW, ceilY, farZ, cam);
      const cl0 = this.project(-halfW, ceilY, nearZ, cam);
      const cr0 = this.project(halfW, ceilY, nearZ, cam);

      // 左牆
      const lwGrad = ctx.createLinearGradient(0, 0, fl1.x, 0);
      lwGrad.addColorStop(0, '#0f0c0a');
      lwGrad.addColorStop(0.65, '#1d1a16');
      lwGrad.addColorStop(1, '#2f2923');
      ctx.fillStyle = lwGrad;
      ctx.beginPath();
      ctx.moveTo(cl0.x, cl0.y);
      ctx.lineTo(cl1.x, cl1.y);
      ctx.lineTo(fl1.x, fl1.y);
      ctx.lineTo(fl0.x, fl0.y);
      ctx.closePath();
      ctx.fill();

      // 右牆
      const rwGrad = ctx.createLinearGradient(this.width, 0, fr1.x, 0);
      rwGrad.addColorStop(0, '#0f0c0a');
      rwGrad.addColorStop(0.65, '#1d1a16');
      rwGrad.addColorStop(1, '#2f2923');
      ctx.fillStyle = rwGrad;
      ctx.beginPath();
      ctx.moveTo(cr0.x, cr0.y);
      ctx.lineTo(cr1.x, cr1.y);
      ctx.lineTo(fr1.x, fr1.y);
      ctx.lineTo(fr0.x, fr0.y);
      ctx.closePath();
      ctx.fill();

      // 天花板暗影
      ctx.fillStyle = '#0c0907';
      ctx.beginPath();
      ctx.moveTo(cl0.x, cl0.y);
      ctx.lineTo(cr0.x, cr0.y);
      ctx.lineTo(cr1.x, cr1.y);
      ctx.lineTo(cl1.x, cl1.y);
      ctx.closePath();
      ctx.fill();

      // 走廊柱子與壁燈
      for (let z = nearZ + 0.45 + offset; z < farZ; z += 1.15) {
        const lTop = this.project(-halfW, ceilY, z, cam);
        const lBot = this.project(-halfW, floorY, z, cam);
        const rTop = this.project(halfW, ceilY, z, cam);
        const rBot = this.project(halfW, floorY, z, cam);

        ctx.strokeStyle = 'rgba(20, 14, 10, 0.85)';
        ctx.lineWidth = Math.max(2, lTop.scale * 0.055);
        ctx.beginPath();
        ctx.moveTo(lTop.x, lTop.y);
        ctx.lineTo(lBot.x, lBot.y);
        ctx.moveTo(rTop.x, rTop.y);
        ctx.lineTo(rBot.x, rBot.y);
        ctx.stroke();

        // 壁燈暖光點
        const lLamp = this.project(-halfW + 0.08, 0.62, z, cam);
        const rLamp = this.project(halfW - 0.08, 0.62, z, cam);
        const rad = Math.max(6, lLamp.scale * 0.16);
        for (const pt of [lLamp, rLamp]) {
          const lg = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, rad);
          lg.addColorStop(0, 'rgba(255, 224, 165, 0.72)');
          lg.addColorStop(0.35, 'rgba(230, 150, 72, 0.22)');
          lg.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = lg;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, rad, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 遠端背景牆（深夜健身房玻璃門 + 鐵捲門）
      const wallTop = Math.min(cl1.y, this.height * 0.14);
      ctx.fillStyle = '#181412';
      ctx.fillRect(cl1.x, wallTop, cr1.x - cl1.x, fl1.y - wallTop);

      // 鐵捲門橫紋
      const doorW = (cr1.x - cl1.x) * 0.68;
      const doorX = (cl1.x + cr1.x - doorW) * 0.5;
      const doorY = cl1.y + (fl1.y - cl1.y) * 0.34;
      const doorH = fl1.y - doorY;
      ctx.fillStyle = '#25211e';
      ctx.fillRect(doorX, doorY, doorW, doorH);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.lineWidth = 1;
      for (let y = doorY; y < fl1.y; y += Math.max(5, doorH / 16)) {
        ctx.beginPath();
        ctx.moveTo(doorX, y);
        ctx.lineTo(doorX + doorW, y);
        ctx.stroke();
      }

      // 門口上方霓虹招牌「惡名昭彰 24H・林口館」（抬高避開山羌角與弱點光環）
      const signW = doorW * 1.24;
      const signH = Math.max(26, (fl1.y - wallTop) * 0.14);
      const signX = (cl1.x + cr1.x - signW) * 0.5;
      const signY = Math.max(this.height * 0.135, wallTop + 6);

      ctx.save();
      ctx.shadowColor = 'rgba(224, 60, 60, 0.65)';
      ctx.shadowBlur = 18;
      ctx.fillStyle = '#120d0c';
      ctx.strokeStyle = '#ff6b52';
      ctx.lineWidth = 2;
      ctx.fillRect(signX, signY, signW, signH);
      ctx.strokeRect(signX, signY, signW, signH);
      ctx.shadowBlur = 0;

      const flicker = 0.88 + Math.sin(t * 23) * (Math.sin(t * 3.1) > 0.85 ? 0.12 : 0.02);
      ctx.fillStyle = `rgba(255, 224, 178, ${flicker})`;
      ctx.font = `700 ${Math.max(10, Math.round(signH * 0.48))}px "Noto Serif TC", "PMingLiU", serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('惡名昭彰 24H・林口館', signX + signW * 0.5, signY + signH * 0.52);
      ctx.restore();

      // 門口兩側暖紅警戒燈條
      const pillarGlow = ctx.createRadialGradient(
        (cl1.x + cr1.x) * 0.5,
        (doorY + fl1.y) * 0.52,
        10,
        (cl1.x + cr1.x) * 0.5,
        (doorY + fl1.y) * 0.52,
        doorW * 0.9
      );
      pillarGlow.addColorStop(0, 'rgba(255, 198, 130, 0.28)');
      pillarGlow.addColorStop(0.55, 'rgba(224, 60, 60, 0.1)');
      pillarGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = pillarGlow;
      ctx.fillRect(cl1.x, cl1.y, cr1.x - cl1.x, fl1.y - cl1.y);
    }

    drawFloorTelegraphs(ctx, cam, zDist, state) {
      if (!state.beams || !state.beams.length) return;
      const floorY = -0.93;
      for (const b of state.beams) {
        if (b.kind !== 'vertical' && b.kind !== 'diagonal') continue;
        const pFar = this.project(b.laneX, floorY, zDist + 0.15, cam);
        const pNear = this.project(b.laneX, floorY, 0.25, cam);
        const alpha = b.state === 'active' ? 0.92 : 0.25 + 0.55 * (1 - b.remaining / b.telegraphDur);
        ctx.save();
        ctx.strokeStyle = b.state === 'active'
          ? `rgba(255, 255, 255, ${alpha})`
          : `rgba(255, 92, 92, ${alpha})`;
        ctx.lineWidth = b.state === 'active' ? 8 : 2.5;
        ctx.setLineDash(b.state === 'active' ? [] : [8, 6]);
        ctx.beginPath();
        ctx.moveTo(pFar.x, pFar.y);
        ctx.lineTo(pNear.x, pNear.y);
        ctx.stroke();
        ctx.restore();
      }
    }

    drawBoss(ctx, cam, zDist, t, state) {
      const bx = state.bossX || 0;
      const bob = Math.sin(t * 4.5) * 0.035;
      const hitTimer = state.bossHitTimer || 0;
      const recoil = hitTimer > 0 ? Math.sin(hitTimer * 50) * 0.09 : 0;
      const flash = hitTimer > 0.14;
      const screamOpen = hitTimer > 0 ? Math.min(1, hitTimer * 4.2) : (state.bossScream ? 0.85 : 0);

      const foot = this.project(bx, -0.95, zDist, cam);
      const s = foot.scale; // 1 world unit in px at boss depth

      // 腳下陰影
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
      ctx.beginPath();
      ctx.ellipse(foot.x, foot.y, s * 0.62, s * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const squashX = 1 + (hitTimer > 0 ? Math.sin(hitTimer * 42) * 0.09 : 0);
      const squashY = 1 - (hitTimer > 0 ? Math.sin(hitTimer * 42) * 0.07 : 0);
      const cx = foot.x + recoil * s * 0.7;
      const baseY = foot.y - bob * s * 0.5;

      ctx.save();
      ctx.translate(cx, baseY);
      ctx.scale(squashX, squashY);

      // 身後氣場（階段越高越強）
      if (state.phaseIndex >= 2 || state.bossScream) {
        const aura = ctx.createRadialGradient(0, -s * 0.95, s * 0.1, 0, -s * 0.95, s * 1.15);
        aura.addColorStop(0, state.bossScream ? 'rgba(255, 80, 60, 0.45)' : 'rgba(230, 164, 82, 0.24)');
        aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, -s * 0.95, s * 1.15, 0, Math.PI * 2);
        ctx.fill();
      }

      // --- 雙腿 ---
      const legFill = flash ? '#fff6e6' : '#262220';
      const kneeGlow = state.activeWeak === 'knee';
      this.drawRoundRect(ctx, -s * 0.34, -s * 0.68, s * 0.26, s * 0.62, s * 0.08, legFill, '#110d0b', 2);
      this.drawRoundRect(ctx, s * 0.08, -s * 0.68, s * 0.26, s * 0.62, s * 0.08, legFill, '#110d0b', 2);

      // 護膝
      ctx.fillStyle = kneeGlow ? '#ffe066' : '#d6523a';
      ctx.fillRect(-s * 0.33, -s * 0.42, s * 0.24, s * 0.11);
      ctx.fillRect(s * 0.09, -s * 0.42, s * 0.24, s * 0.11);

      // 球鞋
      ctx.fillStyle = '#e8e0d5';
      ctx.beginPath();
      ctx.ellipse(-s * 0.22, -s * 0.04, s * 0.17, s * 0.065, 0, 0, Math.PI * 2);
      ctx.ellipse(s * 0.22, -s * 0.04, s * 0.17, s * 0.065, 0, 0, Math.PI * 2);
      ctx.fill();

      // --- 寬厚肌肉軀幹（黑色「惡名」背心）---
      const torsoGrad = ctx.createLinearGradient(-s * 0.5, -s * 1.35, s * 0.5, -s * 0.65);
      if (flash) {
        torsoGrad.addColorStop(0, '#ffffff');
        torsoGrad.addColorStop(1, '#ffe4b8');
      } else {
        torsoGrad.addColorStop(0, '#2a2624');
        torsoGrad.addColorStop(0.55, '#191513');
        torsoGrad.addColorStop(1, '#0e0b0a');
      }
      ctx.fillStyle = torsoGrad;
      ctx.strokeStyle = '#5c4b3c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-s * 0.54, -s * 1.28);
      ctx.quadraticCurveTo(0, -s * 1.4, s * 0.54, -s * 1.28);
      ctx.lineTo(s * 0.38, -s * 0.65);
      ctx.lineTo(-s * 0.38, -s * 0.65);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 背心白字「惡名」
      ctx.fillStyle = flash ? '#140e0a' : '#f4efe6';
      ctx.font = `900 ${Math.max(11, Math.round(s * 0.18))}px "Noto Serif TC", serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('惡 名', 0, -s * 1.0);

      ctx.font = `700 ${Math.max(7, Math.round(s * 0.068))}px sans-serif`;
      ctx.fillStyle = '#e6a452';
      ctx.fillText('NOTORIOUS', 0, -s * 0.82);

      // 粗金項鍊
      ctx.strokeStyle = '#f2c14e';
      ctx.lineWidth = Math.max(2, s * 0.028);
      ctx.beginPath();
      ctx.arc(0, -s * 1.28, s * 0.21, 0.2, Math.PI - 0.2);
      ctx.stroke();

      // --- 粗壯雙臂（揮動啞鈴 + 擴音大聲公）---
      const armSwing = state.bossAttackPose ? -0.58 : Math.sin(t * 4.5) * 0.12;
      const furColor = flash ? '#fff6e6' : '#a86f43';
      const furDark = flash ? '#ffe2b8' : '#7a4b29';

      // 左臂（畫面右側：啞鈴）
      ctx.save();
      ctx.translate(s * 0.48, -s * 1.2);
      ctx.rotate(0.28 + armSwing);
      this.drawRoundRect(ctx, -s * 0.11, -s * 0.02, s * 0.26, s * 0.52, s * 0.11, furColor, '#3a2212', 2);
      // 護臂弱點
      ctx.fillStyle = state.activeWeak === 'arm' ? '#ffe066' : '#e03c3c';
      ctx.fillRect(-s * 0.12, s * 0.24, s * 0.28, s * 0.11);
      // 啞鈴
      ctx.save();
      ctx.translate(s * 0.04, s * 0.48);
      ctx.fillStyle = '#555b62';
      ctx.fillRect(-s * 0.24, -s * 0.04, s * 0.48, s * 0.08);
      ctx.fillStyle = '#24272b';
      ctx.fillRect(-s * 0.28, -s * 0.15, s * 0.11, s * 0.3);
      ctx.fillRect(s * 0.17, -s * 0.15, s * 0.11, s * 0.3);
      ctx.restore();
      ctx.restore();

      // 右臂（畫面左側：紅白大聲公麥克風）
      ctx.save();
      ctx.translate(-s * 0.48, -s * 1.2);
      ctx.rotate(-0.34 - armSwing * 0.9);
      this.drawRoundRect(ctx, -s * 0.15, -s * 0.02, s * 0.26, s * 0.52, s * 0.11, furColor, '#3a2212', 2);
      // 護臂
      ctx.fillStyle = state.activeWeak === 'arm' ? '#ffe066' : '#e03c3c';
      ctx.fillRect(-s * 0.16, s * 0.24, s * 0.28, s * 0.11);
      // 大聲公
      ctx.save();
      ctx.translate(-s * 0.08, s * 0.46);
      ctx.rotate(-0.3);
      ctx.fillStyle = state.activeWeak === 'mic' ? '#ffe066' : '#e83e3e';
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.07);
      ctx.lineTo(-s * 0.28, -s * 0.19);
      ctx.lineTo(-s * 0.28, s * 0.19);
      ctx.lineTo(0, s * 0.07);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f4efe6';
      ctx.fillRect(-s * 0.3, -s * 0.21, s * 0.05, s * 0.42);
      ctx.restore();
      ctx.restore();

      // --- 山羌館長頭部 ---
      const headTilt = hitTimer > 0 ? Math.sin(hitTimer * 44) * 0.26 : Math.sin(t * 2.2) * 0.04;
      ctx.save();
      ctx.translate(0, -s * 1.54);
      ctx.rotate(headTilt);

      // 雙耳（受擊會抖）
      const earFlap = hitTimer > 0 ? 0.35 : Math.sin(t * 5) * 0.08;
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(side * s * 0.26, -s * 0.18);
        ctx.rotate(side * (0.45 + earFlap));
        ctx.fillStyle = furColor;
        ctx.beginPath();
        ctx.ellipse(0, -s * 0.1, s * 0.09, s * 0.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e7b99a';
        ctx.beginPath();
        ctx.ellipse(0, -s * 0.09, s * 0.045, s * 0.13, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 山羌短角（弱點標記！）
      const hornColor = state.activeWeak === 'horn' ? '#ffe066' : '#e8d8b8';
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.strokeStyle = hornColor;
        ctx.lineWidth = Math.max(4, s * 0.055);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(side * s * 0.12, -s * 0.22);
        ctx.quadraticCurveTo(side * s * 0.18, -s * 0.44, side * s * 0.08, -s * 0.54);
        ctx.stroke();
        // 小分岔
        ctx.beginPath();
        ctx.moveTo(side * s * 0.15, -s * 0.37);
        ctx.lineTo(side * s * 0.25, -s * 0.45);
        ctx.stroke();
        ctx.restore();
      }

      // 臉輪廓（山羌暖棕色）
      ctx.fillStyle = furColor;
      ctx.strokeStyle = '#402512';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, s * 0.31, s * 0.29, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 額頭深色 V 紋（山羌特徵！）
      ctx.strokeStyle = furDark;
      ctx.lineWidth = Math.max(2, s * 0.03);
      ctx.beginPath();
      ctx.moveTo(-s * 0.14, -s * 0.2);
      ctx.lineTo(0, -s * 0.05);
      ctx.lineTo(s * 0.14, -s * 0.2);
      ctx.stroke();

      // 運動頭帶
      ctx.fillStyle = '#e03c3c';
      ctx.fillRect(-s * 0.29, -s * 0.18, s * 0.58, s * 0.065);

      // 奶油色口鼻部
      ctx.fillStyle = '#e8c7a3';
      ctx.beginPath();
      ctx.ellipse(0, s * 0.13, s * 0.17, s * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();

      // 黑鼻子
      ctx.fillStyle = '#1b1410';
      ctx.beginPath();
      ctx.ellipse(0, s * 0.06, s * 0.055, s * 0.036, 0, 0, Math.PI * 2);
      ctx.fill();

      // 惡搞反光墨鏡（受擊歪一邊 + 露出驚恐眼）
      ctx.save();
      ctx.translate(0, -s * 0.04);
      ctx.rotate(hitTimer > 0 ? 0.18 : 0);
      ctx.fillStyle = '#111318';
      ctx.strokeStyle = '#f2c14e';
      ctx.lineWidth = Math.max(1.5, s * 0.018);
      this.drawRoundRect(ctx, -s * 0.24, -s * 0.065, s * 0.21, s * 0.125, s * 0.03, '#111318', '#f2c14e', 1.6);
      this.drawRoundRect(ctx, s * 0.03, -s * 0.065, s * 0.21, s * 0.125, s * 0.03, '#111318', '#f2c14e', 1.6);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.fillRect(-s * 0.21, -s * 0.04, s * 0.08, s * 0.03);
      ctx.fillRect(s * 0.06, -s * 0.04, s * 0.08, s * 0.03);
      // 墨鏡紅光殺氣
      if (state.bossAttackPose) {
        ctx.fillStyle = '#ff4444';
        ctx.beginPath();
        ctx.arc(-s * 0.135, 0, s * 0.03, 0, Math.PI * 2);
        ctx.arc(s * 0.135, 0, s * 0.03, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 驚恐張大的「RRRR!」嘴巴
      if (screamOpen > 0.05) {
        const mh = s * (0.08 + screamOpen * 0.11);
        const mw = s * (0.1 + screamOpen * 0.05);
        ctx.fillStyle = '#3d0909';
        ctx.strokeStyle = '#180808';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, s * 0.16, mw, mh, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // 舌頭
        ctx.fillStyle = '#e86a6a';
        ctx.beginPath();
        ctx.ellipse(0, s * 0.16 + mh * 0.38, mw * 0.65, mh * 0.38, 0, 0, Math.PI);
        ctx.fill();
        // 小白牙
        ctx.fillStyle = '#fff';
        ctx.fillRect(-mw * 0.45, s * 0.16 - mh * 0.72, mw * 0.9, mh * 0.26);
      } else {
        ctx.strokeStyle = '#3a2212';
        ctx.lineWidth = Math.max(2, s * 0.02);
        ctx.beginPath();
        ctx.arc(0, s * 0.15, s * 0.07, 0.2, Math.PI - 0.2);
        ctx.stroke();
      }

      ctx.restore(); // 結束頭部
      ctx.restore(); // 結束 Boss

      // 計算螢幕空間碰撞框與弱點座標
      const bodyBox = {
        x: cx - s * 0.56,
        y: baseY - s * 1.88,
        w: s * 1.12,
        h: s * 1.82,
      };

      const weakMap = {
        horn: { x: cx, y: baseY - s * 1.98, r: Math.max(26, s * 0.28), label: '山羌角 ×3' },
        arm:  { x: cx + s * 0.54, y: baseY - s * 1.0, r: Math.max(26, s * 0.26), label: '護臂 ×2' },
        knee: { x: cx + s * 0.2, y: baseY - s * 0.36, r: Math.max(26, s * 0.26), label: '護膝 ×2' },
        mic:  { x: cx - s * 0.62, y: baseY - s * 0.85, r: Math.max(28, s * 0.28), label: '麥克風 打斷!' },
      };

      const activeSpot = weakMap[state.activeWeak] || weakMap.horn;

      // 繪製發光弱點鎖定圈
      if (state.playing) {
        const pulse = 1 + Math.sin(t * 10) * 0.14;
        ctx.save();
        ctx.strokeStyle = '#ffe066';
        ctx.lineWidth = 2.5;
        ctx.shadowColor = '#ffb703';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(activeSpot.x, activeSpot.y, activeSpot.r * 0.78 * pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(activeSpot.x, activeSpot.y, activeSpot.r * 1.08, t * 2, t * 2 + Math.PI * 2);
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#ffe066';
        ctx.font = `700 12px "Noto Sans TC", sans-serif`;
        ctx.textAlign = state.activeWeak === 'horn' ? 'left' : 'center';
        const lx = state.activeWeak === 'horn' ? activeSpot.x + activeSpot.r * 1.18 : activeSpot.x;
        const ly = state.activeWeak === 'horn' ? activeSpot.y + 4 : activeSpot.y - activeSpot.r * 1.05 - 6;
        ctx.fillText(activeSpot.label, lx, ly);
        ctx.restore();
      }

      return { bodyBox, activeSpot, center: { x: cx, y: baseY - s * 1.05 } };
    }

    drawMiniTargets(ctx, cam, t, state) {
      const hitboxes = [];
      if (!state.miniTargets || !state.miniTargets.length) return hitboxes;
      for (const m of state.miniTargets) {
        const p = this.project(m.x, m.y + Math.sin(t * 6 + m.seed) * 0.04, m.z, cam);
        const r = Math.max(22, p.scale * 0.28);

        ctx.save();
        ctx.translate(p.x, p.y);
        // 光暈
        ctx.fillStyle = m.gold ? 'rgba(255, 215, 70, 0.35)' : 'rgba(255, 110, 90, 0.24)';
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.35, 0, Math.PI * 2);
        ctx.fill();

        // 迷你山羌頭
        ctx.fillStyle = m.gold ? '#f4c542' : '#b27545';
        ctx.strokeStyle = '#fff3d6';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 小角
        ctx.strokeStyle = '#fff3d6';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-r * 0.25, -r * 0.65);
        ctx.lineTo(-r * 0.4, -r * 1.12);
        ctx.moveTo(r * 0.25, -r * 0.65);
        ctx.lineTo(r * 0.4, -r * 1.12);
        ctx.stroke();

        // 驚訝臉
        ctx.fillStyle = '#1b120e';
        ctx.beginPath();
        ctx.arc(-r * 0.25, -r * 0.1, r * 0.1, 0, Math.PI * 2);
        ctx.arc(r * 0.25, -r * 0.1, r * 0.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#4f0c0c';
        ctx.beginPath();
        ctx.ellipse(0, r * 0.25, r * 0.2, r * 0.25, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#fff';
        ctx.font = '700 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(m.gold ? '三羌 +3' : '山羌', 0, -r * 1.25);
        ctx.restore();

        hitboxes.push({ target: m, x: p.x, y: p.y, r: r * 1.15 });
      }
      return hitboxes;
    }

    drawProjectiles(ctx, cam, t, state) {
      if (!state.projectiles || !state.projectiles.length) return;
      for (const proj of state.projectiles) {
        const p = this.project(proj.x, proj.y, proj.z, cam);
        const s = Math.max(12, p.scale * 0.26);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(t * 7 + proj.seed);

        if (proj.kind === 'dumbbell') {
          ctx.shadowColor = '#ff7b52';
          ctx.shadowBlur = 12;
          ctx.fillStyle = '#60666e';
          ctx.fillRect(-s * 0.9, -s * 0.16, s * 1.8, s * 0.32);
          ctx.fillStyle = '#202326';
          ctx.fillRect(-s * 1.05, -s * 0.55, s * 0.42, s * 1.1);
          ctx.fillRect(s * 0.63, -s * 0.55, s * 0.42, s * 1.1);
        } else {
          // 惡搞滷肉便當盒！
          ctx.shadowColor = '#ffd166';
          ctx.shadowBlur = 12;
          ctx.fillStyle = '#d9b382';
          ctx.strokeStyle = '#6d4c2f';
          ctx.lineWidth = 2;
          ctx.fillRect(-s * 0.72, -s * 0.52, s * 1.44, s * 1.04);
          ctx.strokeRect(-s * 0.72, -s * 0.52, s * 1.44, s * 1.04);
          ctx.fillStyle = '#e03c3c';
          ctx.font = `700 ${Math.max(10, Math.round(s * 0.48))}px serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('便當', 0, 0);
        }
        ctx.restore();
      }
    }

    // 斬撃豆腐標誌性的銳利白／青／紅斜線預兆與斬擊光束
    drawBeams(ctx, cam, zDist, t, state) {
      if (!state.beams || !state.beams.length) return;
      const w = this.width;
      const h = this.height;

      for (const b of state.beams) {
        const progress = b.state === 'telegraph'
          ? 1 - b.remaining / b.telegraphDur
          : 1 - b.remaining / b.activeDur;

        if (b.kind === 'vertical') {
          const pTop = this.project(b.laneX, 1.35, 1.1, cam);
          const pBot = this.project(b.laneX, -0.95, 0.55, cam);
          const x = (pTop.x + pBot.x) * 0.5;
          if (b.state === 'telegraph') {
            ctx.save();
            const a = 0.35 + progress * 0.65;
            ctx.strokeStyle = `rgba(216, 248, 255, ${a})`;
            ctx.lineWidth = 1.6 + progress * 2.4;
            ctx.shadowColor = '#d8f8ff';
            ctx.shadowBlur = 12;
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, h);
            ctx.stroke();

            // 內層細紅雷射
            ctx.strokeStyle = `rgba(255, 80, 80, ${0.4 + progress * 0.5})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(x + 2, 0);
            ctx.lineTo(x + 2, h);
            ctx.stroke();
            ctx.restore();
          } else {
            ctx.save();
            const bw = w * 0.14 * (1 - progress * 0.45);
            const g = ctx.createLinearGradient(x - bw, 0, x + bw, 0);
            g.addColorStop(0, 'rgba(255, 100, 90, 0)');
            g.addColorStop(0.5, `rgba(255, 255, 255, ${1 - progress * 0.85})`);
            g.addColorStop(1, 'rgba(255, 100, 90, 0)');
            ctx.fillStyle = g;
            ctx.fillRect(x - bw, 0, bw * 2, h);
            ctx.restore();
          }
        } else if (b.kind === 'diagonal') {
          const p = this.project(b.laneX, 0.05, 1.0, cam);
          const angle = b.dir * 0.68;
          const len = Math.max(w, h) * 1.4;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(angle);
          if (b.state === 'telegraph') {
            ctx.strokeStyle = `rgba(235, 250, 255, ${0.32 + progress * 0.68})`;
            ctx.lineWidth = 1.4 + progress * 2.2;
            ctx.shadowColor = '#fff';
            ctx.shadowBlur = 10;
            ctx.beginPath();
            ctx.moveTo(-len, 0);
            ctx.lineTo(len, 0);
            ctx.stroke();
          } else {
            const bh = 38 * (1 - progress * 0.6);
            ctx.fillStyle = `rgba(255, 252, 240, ${1 - progress * 0.88})`;
            ctx.shadowColor = '#ff5a5a';
            ctx.shadowBlur = 24;
            ctx.fillRect(-len, -bh * 0.5, len * 2, bh);
          }
          ctx.restore();
        } else if (b.kind === 'sweep') {
          // 橫向掃描光線（配合左右缺口閃避！）
          const gapScreen = this.project(b.laneX, 0.0, 1.2, cam).x;
          const gapHalfW = w * 0.14;
          const y = h * (0.28 + Math.sin(t * 2) * 0.02 + 0.18);
          ctx.save();
          if (b.state === 'telegraph') {
            ctx.strokeStyle = `rgba(255, 224, 150, ${0.35 + progress * 0.6})`;
            ctx.lineWidth = 2 + progress * 2;
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(gapScreen - gapHalfW, y);
            ctx.moveTo(gapScreen + gapHalfW, y);
            ctx.lineTo(w, y);
            ctx.stroke();
            // 安全缺口提示
            ctx.strokeStyle = 'rgba(130, 255, 190, 0.55)';
            ctx.setLineDash([4, 4]);
            ctx.strokeRect(gapScreen - gapHalfW, y - 34, gapHalfW * 2, 68);
          } else {
            ctx.fillStyle = `rgba(255, 245, 220, ${0.95 - progress * 0.8})`;
            ctx.fillRect(0, y - 24, Math.max(0, gapScreen - gapHalfW), 48);
            ctx.fillRect(gapScreen + gapHalfW, y - 24, w, 48);
          }
          ctx.restore();
        }
      }
    }

    drawTracers(ctx, state) {
      if (!state.tracers || !state.tracers.length) return;
      for (const tr of state.tracers) {
        const a = Math.max(0, tr.life / tr.maxLife);
        ctx.save();
        ctx.strokeStyle = tr.crit
          ? `rgba(255, 230, 102, ${a})`
          : `rgba(216, 248, 255, ${a})`;
        ctx.lineWidth = (tr.crit ? 5 : 3) * a;
        ctx.shadowColor = tr.crit ? '#ffb703' : '#7ae7ff';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.moveTo(tr.x0, tr.y0);
        ctx.lineTo(tr.x1, tr.y1);
        ctx.stroke();

        // 命中擴散環
        const ringR = (1 - a) * (tr.crit ? 56 : 36);
        ctx.strokeStyle = tr.crit
          ? `rgba(255, 220, 80, ${a})`
          : `rgba(255, 255, 255, ${a})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(tr.x1, tr.y1, ringR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    drawParticles(ctx, state) {
      if (!state.particles || !state.particles.length) return;
      for (const pt of state.particles) {
        const a = Math.max(0, pt.life / pt.maxLife);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rot || 0);
        if (pt.shape === 'bubble') {
          ctx.strokeStyle = pt.color;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(0, 0, pt.size, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = 'rgba(255,255,255,0.45)';
          ctx.beginPath();
          ctx.arc(-pt.size * 0.32, -pt.size * 0.32, pt.size * 0.25, 0, Math.PI * 2);
          ctx.fill();
        } else if (pt.shape === 'star') {
          ctx.fillStyle = pt.color;
          this.drawStar(ctx, pt.size, pt.size * 0.45);
        } else if (pt.shape === 'casing') {
          ctx.fillStyle = pt.color;
          ctx.fillRect(-pt.size * 0.65, -pt.size * 0.3, pt.size * 1.3, pt.size * 0.6);
          ctx.fillStyle = 'rgba(255, 250, 220, 0.55)';
          ctx.fillRect(-pt.size * 0.5, -pt.size * 0.24, pt.size * 0.9, pt.size * 0.16);
        } else {
          ctx.fillStyle = pt.color;
          ctx.fillRect(-pt.size * 0.5, -pt.size * 0.5, pt.size, pt.size * 0.65);
        }
        ctx.restore();
      }
    }

    drawAtmosphere(ctx, w, h, t, state) {
      // 柔和飄浮蒸氣／深夜水氣
      ctx.save();
      for (let i = 0; i < 6; i++) {
        const px = ((i * 237 + t * (14 + i * 3)) % (w + 260)) - 130;
        const py = h * (0.28 + (i % 3) * 0.14) + Math.sin(t + i) * 14;
        const g = ctx.createRadialGradient(px, py, 10, px, py, 140);
        g.addColorStop(0, 'rgba(244, 224, 198, 0.04)');
        g.addColorStop(1, 'rgba(244, 224, 198, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(px - 140, py - 140, 280, 280);
      }

      // 邊緣暗角（電影感壓迫）
      const vig = ctx.createRadialGradient(w * 0.5, h * 0.48, Math.min(w, h) * 0.28, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, state.lowHp ? 'rgba(110, 12, 12, 0.62)' : 'rgba(6, 4, 3, 0.56)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    // 第一人稱手持物件：左手直播手機 + 右手傑里柯 941 (Jericho 941)
    drawViewmodel(ctx, w, h, t, state) {
      const bobX = Math.sin(t * 4.4) * 5;
      const bobY = Math.abs(Math.cos(t * 4.4)) * 7;
      const recoil = state.gunRecoil || 0;
      const aimX = ((state.aimX || w * 0.5) - w * 0.5) / (w * 0.5);
      const aimY = ((state.aimY || h * 0.5) - h * 0.5) / (h * 0.5);
      const scale = Math.min(1.08, Math.max(0.62, w / 1180));

      // --- 左手直播手機（只在寬螢幕清晰呈現）---
      if (w > 540) {
        ctx.save();
        ctx.translate(w * 0.14 + bobX * 0.8, h - 18 * scale + bobY);
        ctx.rotate(-0.14 + aimX * 0.04);
        ctx.scale(scale, scale);

        // 手機框
        this.drawRoundRect(ctx, -56, -158, 112, 196, 16, '#141314', '#4f463d', 2.5);
        // 螢幕
        const scrGrad = ctx.createLinearGradient(0, -144, 0, 22);
        scrGrad.addColorStop(0, '#2a1d14');
        scrGrad.addColorStop(1, '#120d0a');
        this.drawRoundRect(ctx, -47, -144, 94, 166, 8, scrGrad, null, 0);

        // 小型 LIVE 介面
        ctx.fillStyle = '#e03c3c';
        ctx.fillRect(-38, -134, 34, 14);
        ctx.fillStyle = '#fff';
        ctx.font = '700 9px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('LIVE', -21, -124);
        ctx.fillStyle = '#ffe09a';
        ctx.font = '700 10px sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(global.MEME_DATA.formatViewers(state.viewers || 1200), 38, -123);

        // 迷你山羌剪影
        ctx.fillStyle = '#a86f43';
        ctx.beginPath();
        ctx.arc(0, -68, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#201c1a';
        ctx.fillRect(-26, -46, 52, 54);
        ctx.fillStyle = '#f4efe6';
        ctx.font = '700 9px serif';
        ctx.textAlign = 'center';
        ctx.fillText('確定要拍嗎', 0, 12);

        // 手指
        this.drawRoundRect(ctx, -64, -76, 22, 62, 10, '#d8aa86', '#8c6244', 1.5);
        ctx.restore();
      }

      // --- 右手：傑里柯 941 (IWI Jericho 941) 風格化半自動手槍 ---
      ctx.save();
      ctx.translate(
        w * 0.77 - bobX + aimX * 34,
        h + 28 * scale + bobY + recoil * 30 + aimY * 16
      );
      ctx.rotate(-0.18 + aimX * 0.13 - recoil * 0.19);
      ctx.scale(scale, scale);

      const slideBack = recoil * 28; // 滑套覆進後坐位移

      // 槍口十字火焰閃光
      if (recoil > 0.42) {
        ctx.save();
        ctx.translate(-174, -214);
        const mf = ctx.createRadialGradient(0, 0, 4, 0, 0, 74);
        mf.addColorStop(0, 'rgba(255, 255, 240, 0.98)');
        mf.addColorStop(0.32, 'rgba(255, 206, 98, 0.8)');
        mf.addColorStop(0.7, 'rgba(255, 118, 42, 0.28)');
        mf.addColorStop(1, 'rgba(255, 90, 20, 0)');
        ctx.fillStyle = mf;
        ctx.beginPath();
        ctx.arc(0, 0, 74, 0, Math.PI * 2);
        ctx.fill();
        // 俐落光芒尖刺
        ctx.fillStyle = 'rgba(255, 248, 210, 0.92)';
        this.drawStar(ctx, 52 * recoil, 12);
        ctx.restore();
      }

      // 下槍身握把（經典微斜人體工學造型 + 防滑紋）
      const gripGrad = ctx.createLinearGradient(-34, -172, 48, -20);
      gripGrad.addColorStop(0, '#2a2d32');
      gripGrad.addColorStop(0.5, '#191b1f');
      gripGrad.addColorStop(1, '#101215');
      ctx.save();
      ctx.fillStyle = gripGrad;
      ctx.strokeStyle = '#0c0d10';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-22, -182);
      ctx.lineTo(36, -184);
      ctx.lineTo(66, -24);
      ctx.lineTo(-2, -20);
      ctx.quadraticCurveTo(-18, -86, -22, -148);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 握把側板紋路
      ctx.fillStyle = '#202226';
      ctx.beginPath();
      ctx.roundRect(-4, -158, 38, 108, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1.2;
      for (let gy = -148; gy < -60; gy += 8) {
        ctx.beginPath();
        ctx.moveTo(2, gy);
        ctx.lineTo(28, gy);
        ctx.stroke();
      }
      ctx.restore();

      // 扳機護弓與扳機
      ctx.strokeStyle = '#2f3339';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-88, -176);
      ctx.lineTo(-80, -144);
      ctx.quadraticCurveTo(-74, -134, -56, -134);
      ctx.lineTo(-16, -136);
      ctx.stroke();
      ctx.strokeStyle = '#b4bcc6';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-40, -172);
      ctx.quadraticCurveTo(-48, -155, -38, -144);
      ctx.stroke();

      // 下槍身防塵蓋（Jericho 941 標誌性全長圓潤下槍身）
      const frameGrad = ctx.createLinearGradient(0, -196, 0, -166);
      frameGrad.addColorStop(0, '#58606a');
      frameGrad.addColorStop(0.55, '#343940');
      frameGrad.addColorStop(1, '#1e2126');
      ctx.fillStyle = frameGrad;
      ctx.strokeStyle = '#111317';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-162, -196);
      ctx.lineTo(42, -196);
      ctx.lineTo(42, -172);
      ctx.lineTo(-144, -172);
      ctx.quadraticCurveTo(-158, -172, -162, -184);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 槍身側面保險／滑套釋放鈕
      ctx.fillStyle = '#737d89';
      ctx.fillRect(-10, -190, 26, 5);
      ctx.fillRect(14, -206 + (recoil > 0.2 ? 3 : 0), 16, 7);

      // 露出的外置擊錘（射擊時後倒）
      ctx.save();
      ctx.translate(42, -214);
      ctx.rotate(recoil > 0.15 ? 0.52 : 0.18);
      ctx.fillStyle = '#8b949e';
      ctx.strokeStyle = '#1a1d21';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-2, -14, 16, 16, 4);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // 槍管前端（後坐時露出金屬內管）
      ctx.fillStyle = '#b9c2cc';
      ctx.fillRect(-168, -220, 44, 14);
      ctx.fillStyle = '#14171a';
      ctx.fillRect(-170, -218, 8, 10);

      // --- 標誌性 Jericho 941 斜切不鏽鋼滑套 ---
      ctx.save();
      ctx.translate(slideBack, 0);

      const slideGrad = ctx.createLinearGradient(0, -238, 0, -194);
      slideGrad.addColorStop(0, '#c8d0d8'); // 頂部拉絲反光
      slideGrad.addColorStop(0.28, '#8d96a0');
      slideGrad.addColorStop(0.68, '#535a64');
      slideGrad.addColorStop(1, '#31363d');

      ctx.fillStyle = slideGrad;
      ctx.strokeStyle = '#14171b';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-162, -222);
      ctx.lineTo(-144, -235); // Jericho 經典斜角槍頭
      ctx.lineTo(40, -235);
      ctx.lineTo(46, -224);
      ctx.lineTo(46, -196);
      ctx.lineTo(-162, -196);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 側面斜切亮面線條
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-144, -227);
      ctx.lineTo(38, -227);
      ctx.stroke();

      // 拋殼窗（銀白鋼色）
      ctx.fillStyle = recoil > 0.25 ? '#201812' : '#cfd6de';
      ctx.strokeStyle = '#1f2328';
      ctx.lineWidth = 1.4;
      ctx.fillRect(-46, -234, 42, 16);
      ctx.strokeRect(-46, -234, 42, 16);

      // 後段防滑刻紋（Jericho 經典多條斜刻紋）
      ctx.strokeStyle = 'rgba(18, 22, 26, 0.72)';
      ctx.lineWidth = 2;
      for (let sx = 6; sx <= 34; sx += 5) {
        ctx.beginPath();
        ctx.moveTo(sx, -232);
        ctx.lineTo(sx + 4, -199);
        ctx.stroke();
      }

      // 前照門與後照門（三點白光準星）
      ctx.fillStyle = '#1b1f24';
      ctx.fillRect(-146, -244, 12, 9);
      ctx.fillRect(26, -244, 14, 9);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-140, -240, 2.2, 0, Math.PI * 2);
      ctx.arc(30, -240, 1.8, 0, Math.PI * 2);
      ctx.arc(36, -240, 1.8, 0, Math.PI * 2);
      ctx.fill();

      // 滑套刻印字樣
      ctx.fillStyle = 'rgba(20, 24, 28, 0.85)';
      ctx.font = '800 10px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('JERICHO 941', -138, -206);
      ctx.restore(); // 結束滑套

      // 右手握持手掌（包覆握把）
      this.drawRoundRect(ctx, -20, -150, 74, 82, 22, '#d8aa86', '#7a5438', 2);
      // 拇指與食指細節
      this.drawRoundRect(ctx, -32, -162, 34, 22, 10, '#cfa07b', '#7a5438', 1.6);
      this.drawRoundRect(ctx, -12, -134, 52, 18, 9, '#c79772', '#7a5438', 1.4);
      this.drawRoundRect(ctx, -10, -114, 52, 18, 9, '#c79772', '#7a5438', 1.4);

      // 角落小標籤
      ctx.fillStyle = 'rgba(244, 239, 230, 0.55)';
      ctx.font = '700 11px "Noto Serif TC", serif';
      ctx.textAlign = 'right';
      ctx.fillText('傑里柯 941', 56, -252);
      ctx.restore();
    }

    drawRoundRect(ctx, x, y, w, h, r, fill, stroke, lineWidth) {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lineWidth || 1.5;
        ctx.stroke();
      }
    }

    drawStar(ctx, outerR, innerR) {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        const r = i % 2 === 0 ? outerR : innerR;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
    }
  }

  global.CorridorRenderer = CorridorRenderer;
})(window);
