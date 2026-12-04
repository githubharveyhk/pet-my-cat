(() => {
  'use strict';

  const STAGE_W = 1517;
  const STAGE_H = 935;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const angleDelta = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
  const smoothstep = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const damp = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));

  // Pose configurations calibrated to the user's real cat photos
  const POSES = {
    stretch: {
      label: '趴睡伸懶腰',
      bodySrc: '/assets/cat1-body.png',
      tailSrc: '/assets/cat1-tail.png',
      // Normalized stage rect (0..1 of 1517x935)
      cx: 0.56,
      cy: 0.52,
      baseHeight: 0.49,
      hasTail: true,
      // Bury the entire root cross-section, not just its centre, in the rump fur
      tailSocket: { u: 0.228, v: 0.188 },
      tailRestAngle: Math.PI + 0.03,
      tailCurve: -0.17, // curls softly downward at tip
      tailLengthRatio: 0.36, // relative to body width
      tailWidthScale: 1.0, // preserve the photographed tail's aspect ratio
      tailRootTaper: 0.96,
      tailRootFeather: 0.055, // only the short, buried end is feathered
      // Anatomical regions in normalized body coordinates
      head: { u: 0.89, v: 0.28, rx: 0.13, ry: 0.25 },
      ears: [
        { u: 0.94, v: 0.09, rx: 0.06, ry: 0.12 },
        { u: 0.89, v: 0.28, rx: 0.05, ry: 0.10 }
      ],
      torso: { u: 0.50, v: 0.44, rx: 0.32, ry: 0.32 },
      belly: null,
      shadowOffsetY: 0.045,
      shadowScaleX: 0.84,
      shadowScaleY: 0.60,
      breathAxis: 'y',
      handScale: 0.56
    },
    side: {
      label: '側躺放空',
      bodySrc: '/assets/cat2-body.png',
      tailSrc: '/assets/cat2-tail.png',
      cx: 0.52,
      cy: 0.49,
      baseHeight: 0.78,
      hasTail: true,
      tailSocket: { u: 0.160, v: 0.562 },
      tailRestAngle: Math.PI * 0.58,
      tailCurve: -0.13,
      tailLengthRatio: 0.46,
      tailWidthScale: 1.0,
      tailRootTaper: 1.0,
      tailRootFeather: 0.045,
      head: { u: 0.72, v: 0.16, rx: 0.16, ry: 0.16 },
      ears: [
        { u: 0.71, v: 0.06, rx: 0.07, ry: 0.09 }
      ],
      torso: { u: 0.42, v: 0.44, rx: 0.26, ry: 0.24 },
      belly: { u: 0.45, v: 0.58, rx: 0.16, ry: 0.13 },
      paws: [
        { u: 0.90, v: 0.56, rx: 0.14, ry: 0.12 },
        { u: 0.75, v: 0.62, rx: 0.10, ry: 0.12 }
      ],
      shadowOffsetY: 0.05,
      shadowScaleX: 0.78,
      shadowScaleY: 0.68,
      breathAxis: 'xy',
      handScale: 0.58
    },
    portrait: {
      label: '近距摸頭',
      bodySrc: '/assets/cat3-portrait.png',
      tailSrc: null,
      cx: 0.50,
      cy: 0.55,
      baseHeight: 0.92,
      hasTail: false,
      head: { u: 0.40, v: 0.28, rx: 0.36, ry: 0.22 },
      ears: [
        { u: 0.10, v: 0.10, rx: 0.14, ry: 0.12, side: -1 },
        { u: 0.70, v: 0.09, rx: 0.16, ry: 0.13, side: 1 }
      ],
      chin: { u: 0.38, v: 0.48, rx: 0.24, ry: 0.10 },
      torso: { u: 0.48, v: 0.72, rx: 0.40, ry: 0.26 },
      // Calibrated pixel-by-pixel to cat3-portrait.png (504x880)
      eyes: [
        {
          outer: { u: 0.102, v: 0.281 },
          inner: { u: 0.217, v: 0.316 },
          top: { u: 0.158, v: 0.270 },
          bot: { u: 0.160, v: 0.328 },
          center: { u: 0.159, v: 0.300 },
          rx: 0.062,
          ry: 0.030,
          upperSampleDy: -34,
          upperSampleDx: -2,
          lowerSampleDy: 30,
          lowerSampleDx: 2,
          side: -1
        },
        {
          outer: { u: 0.542, v: 0.258 },
          inner: { u: 0.394, v: 0.303 },
          top: { u: 0.461, v: 0.246 },
          bot: { u: 0.469, v: 0.319 },
          center: { u: 0.468, v: 0.283 },
          rx: 0.078,
          ry: 0.037,
          upperSampleDy: -40,
          upperSampleDx: 2,
          lowerSampleDy: 36,
          lowerSampleDx: -2,
          side: 1
        }
      ],
      shadowOffsetY: 0.04,
      shadowScaleX: 0.68,
      shadowScaleY: 0.76,
      breathAxis: 'y',
      handScale: 0.72
    }
  };

  // --- Synthesized Feline Purr Engine (Pure Web Audio API) ---
  class PurrAudio {
    constructor() {
      this.ctx = null;
      this.enabled = false;
      this.master = null;
      this.filter = null;
      this.targetLevel = 0;
      this.level = 0;
      this.lastChirp = 0;
    }

    init() {
      if (this.ctx) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      this.ctx = ctx;

      // Create seamless 9-second natural feline purring buffer
      const rate = 24000;
      const len = rate * 9;
      const buf = ctx.createBuffer(1, len, rate);
      const data = buf.getChannelData(0);

      let phase = 0;
      let pink = 0;
      let lp = 0;
      const tau = Math.PI * 2;
      for (let i = 0; i < len; i++) {
        const t = i / rate;
        // Breathing rhythm (~3s cycle: gentle inhale + longer warm exhale)
        const breath = Math.sin(t * tau / 3.0);
        const breath2 = Math.sin(t * tau / 3.0 + 0.35 * Math.sin(t * tau / 9.0));
        const freq = 24.4 + 1.15 * breath + 0.45 * Math.sin(t * tau / 1.5);
        phase += tau * freq / rate;

        const s1 = Math.sin(phase);
        const s2 = Math.sin(2 * phase + 0.22);
        const s3 = Math.sin(3 * phase + 0.45);
        const s4 = Math.sin(4 * phase + 0.7);
        const pulse = Math.pow(0.5 + 0.5 * s1, 2.2);

        // Soft velvet throat rattle
        const white = Math.random() * 2 - 1;
        pink = 0.88 * pink + 0.12 * white;
        lp = 0.92 * lp + 0.08 * pink;

        const voice = (0.42 * s1 + 0.24 * s2 + 0.11 * s3 + 0.045 * s4) * (0.55 + 0.45 * pulse);
        const throat = lp * (0.28 + 0.72 * pulse) * 0.55;
        const env = 0.36 + 0.38 * Math.abs(breath) + 0.22 * Math.max(0, breath2);

        // Smooth loop fade at edges
        const edge = Math.min(1, i / 1200, (len - 1 - i) / 1200);
        data[i] = (voice + throat) * env * edge * 0.52;
      }

      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 340;
      lowpass.Q.value = 0.8;

      const warmth = ctx.createBiquadFilter();
      warmth.type = 'peaking';
      warmth.frequency.value = 78;
      warmth.gain.value = 5.5;
      warmth.Q.value = 1.2;

      const gain = ctx.createGain();
      gain.gain.value = 0.0001;

      src.connect(warmth);
      warmth.connect(lowpass);
      lowpass.connect(gain);
      gain.connect(ctx.destination);
      src.start();

      this.filter = lowpass;
      this.master = gain;
    }

    setEnabled(on) {
      this.enabled = on;
      if (on) {
        this.init();
        if (this.ctx && this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
      } else if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.12);
      }
    }

    update(dt, comfort, petting) {
      if (!this.enabled || !this.ctx || !this.master) return;
      if (this.ctx.state === 'suspended') return;
      const target = clamp(comfort * 0.55 + (petting ? 0.28 : 0), 0, 0.85);
      this.level = damp(this.level, target, petting ? 3.2 : 0.9, dt);
      const vol = this.level > 0.02 ? 0.03 + this.level * 0.42 : 0.0001;
      const now = this.ctx.currentTime;
      this.master.gain.setTargetAtTime(vol, now, 0.08);
      this.filter.frequency.setTargetAtTime(280 + this.level * 220, now, 0.12);
    }

    chirp() {
      if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      if (now - this.lastChirp < 4.5) return;
      this.lastChirp = now;

      // Ultra-soft affectionate feline "mrrp" trill
      const osc = this.ctx.createOscillator();
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      const env = this.ctx.createGain();
      const filt = this.ctx.createBiquadFilter();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(560, now + 0.16);
      osc.frequency.exponentialRampToValueAtTime(490, now + 0.28);

      lfo.frequency.value = 28;
      lfoGain.gain.value = 24;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      filt.type = 'lowpass';
      filt.frequency.value = 850;

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.048, now + 0.06);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.30);

      osc.connect(filt);
      filt.connect(env);
      env.connect(this.ctx.destination);

      osc.start(now);
      lfo.start(now);
      osc.stop(now + 0.32);
      lfo.stop(now + 0.32);
    }
  }

  // --- Articulated Physics Tail ---
  class CatTail {
    constructor() {
      this.count = 12;
      this.nodes = [];
      for (let i = 0; i < this.count; i++) {
        this.nodes.push({ x: 0, y: 0, angle: 0, restAngle: 0, vel: 0 });
      }
      this.swishTime = Math.random() * 10;
      this.strokeActive = false;
      this.strokeProgress = 0; // 0..1 along tail
      this.strokeTargetAngle = Math.PI;
      this.stretchAmount = 0;
      this.releaseInertia = 0;
      this.baseLen = 200;
      this.baseWidth = 60;
      this.rootX = 0;
      this.rootY = 0;
      this.restAngle = Math.PI;
      this.curve = -0.16;
      this.rootTaper = 1;
      this.rootWidthScale = 1;
    }

    configure(rootX, rootY, length, width, restAngle, curve, rootTaper = 1) {
      this.rootX = rootX;
      this.rootY = rootY;
      this.baseLen = length;
      this.baseWidth = width;
      this.restAngle = restAngle;
      this.curve = curve;
      this.rootTaper = rootTaper;
      this.rootWidthScale = 1;
    }

    setAttachment(rootX, rootY, angle, widthScale) {
      // Carry existing bends/velocities with the rump instead of resetting the tail
      const turn = angleDelta(this.restAngle, angle);
      this.rootX = rootX;
      this.rootY = rootY;
      this.restAngle += turn;
      this.strokeTargetAngle += turn;
      this.rootWidthScale = clamp(widthScale, 0.86, 1.18);
      for (const n of this.nodes) {
        n.angle += turn;
        n.restAngle += turn;
      }
    }

    halfWidthAt(t) {
      const rootWeight = 1 - smoothstep(0, 0.28, t);
      return this.baseWidth * 0.5 * lerp(1, this.rootTaper * this.rootWidthScale, rootWeight);
    }

    reset() {
      this.strokeActive = false;
      this.strokeProgress = 0;
      this.stretchAmount = 0;
      this.releaseInertia = 0;
      this.strokeTargetAngle = this.restAngle;
      for (let i = 0; i < this.count; i++) {
        const t = i / (this.count - 1);
        const a = this.restAngle + this.curve * Math.pow(t, 1.5) * 4.2;
        this.nodes[i].angle = a;
        this.nodes[i].restAngle = a;
        this.nodes[i].vel = 0;
      }
      this.rebuildPositions();
    }

    hitTest(px, py) {
      let bestDist = Infinity;
      let bestT = 0;
      for (let i = 0; i < this.count - 1; i++) {
        const a = this.nodes[i];
        const b = this.nodes[i + 1];
        const dx = b.x - a.x, dy = b.y - a.y;
        const lengthSq = dx * dx + dy * dy;
        const f = lengthSq > 0 ? clamp(((px - a.x) * dx + (py - a.y) * dy) / lengthSq, 0, 1) : 0;
        const d = Math.hypot(px - (a.x + f * dx), py - (a.y + f * dy));
        if (d < bestDist) {
          bestDist = d;
          bestT = (i + f) / (this.count - 1);
        }
      }
      // A small touch allowance, without the old >2x-visible-width hit radius
      return { dist: bestDist, t: bestT, hit: bestDist < this.halfWidthAt(bestT) + 12 };
    }

    pointAt(t) {
      const idx = clamp(t, 0, 1) * (this.count - 1);
      const i0 = Math.floor(idx);
      const i1 = Math.min(this.count - 1, i0 + 1);
      const f = idx - i0;
      return {
        x: lerp(this.nodes[i0].x, this.nodes[i1].x, f),
        y: lerp(this.nodes[i0].y, this.nodes[i1].y, f),
        angle: this.nodes[i0].angle + angleDelta(this.nodes[i0].angle, this.nodes[i1].angle) * f
      };
    }

    update(dt, comfort, pointer, down) {
      this.swishTime += dt * (1.15 - 0.35 * comfort);

      if (this.strokeActive && down && pointer) {
        const dx = pointer.x - this.rootX;
        const dy = pointer.y - this.rootY;
        const dist = Math.hypot(dx, dy);
        const rawAngle = Math.atan2(dy, dx);
        // Limit angle deviation around restAngle so the tail never bends unnaturally into the body
        const diff = clamp(angleDelta(this.restAngle, rawAngle), -0.95, 0.95);
        this.strokeTargetAngle += angleDelta(this.strokeTargetAngle, this.restAngle + diff) * (1 - Math.exp(-11 * dt));
        this.strokeProgress = clamp(dist / (this.baseLen * 1.05), 0.05, 1.0);
        this.stretchAmount = damp(this.stretchAmount, clamp(this.strokeProgress * 1.05, 0, 1), 8, dt);
      } else {
        this.strokeActive = false;
        this.stretchAmount = damp(this.stretchAmount, 0, 3.2, dt);
      }

      // Compute organic resting + swishing angles
      const swishAmp = (0.14 + 0.06 * Math.sin(this.swishTime * 0.43)) * (1 - 0.5 * this.stretchAmount);
      for (let i = 0; i < this.count; i++) {
        const t = i / (this.count - 1);
        const n = this.nodes[i];
        if (i === 0) {
          // The buried root is rigidly attached; flexibility grows toward the tip
          n.angle = this.restAngle;
          n.vel = 0;
          continue;
        }
        const wave = Math.sin(this.swishTime * 1.65 - t * 2.5) * swishAmp * Math.pow(t, 1.15)
          + Math.sin(this.swishTime * 0.72 - t * 1.4) * 0.06 * t;
        const naturalCurl = this.curve * Math.pow(t, 1.65) * 4.4 * (1 - 0.82 * this.stretchAmount);
        const rootFlex = smoothstep(0.04, 0.30, t);
        let targetAngle = this.restAngle + (naturalCurl + wave) * rootFlex;

        if (this.stretchAmount > 0.01) {
          const blend = smoothstep(0.08, 0.40, t) * this.stretchAmount;
          // Blend toward the pulled stroke angle
          targetAngle += angleDelta(targetAngle, this.strokeTargetAngle) * blend;
        }

        const stiffness = 40 - 24 * t;
        const damping = 8.2;
        const diff = angleDelta(n.angle, targetAngle);
        n.vel += diff * stiffness * dt;
        n.vel *= Math.exp(-damping * dt);
        n.angle += n.vel * dt;
        // Do not allow a dragged tail to crease sharply at the skin junction
        const maxRootBend = lerp(0.05, 1.35, smoothstep(0.08, 0.34, t));
        const bend = angleDelta(this.restAngle, n.angle);
        if (Math.abs(bend) > maxRootBend) {
          n.angle = this.restAngle + clamp(bend, -maxRootBend, maxRootBend);
          n.vel = 0;
        }
      }

      const segLen = (this.baseLen * (1 + 0.14 * this.stretchAmount)) / (this.count - 1);
      this.rebuildPositions(segLen);
    }

    rebuildPositions(segLen) {
      const len = segLen || (this.baseLen / (this.count - 1));
      this.nodes[0].x = this.rootX;
      this.nodes[0].y = this.rootY;
      for (let i = 1; i < this.count; i++) {
        const prev = this.nodes[i - 1];
        const a = prev.angle + angleDelta(prev.angle, this.nodes[i].angle) * 0.5;
        this.nodes[i].x = prev.x + Math.cos(a) * len;
        this.nodes[i].y = prev.y + Math.sin(a) * len;
      }
    }

    drawShadow(ctx) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i < this.count; i++) {
        const n = this.nodes[i];
        const sx = n.x + 8;
        const sy = n.y + 16;
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.strokeStyle = 'rgba(42, 28, 16, 0.20)';
      ctx.lineWidth = this.baseWidth * 0.62;
      ctx.filter = 'blur(9px)';
      ctx.stroke();
      ctx.restore();
    }

    draw(ctx, tailImg) {
      if (!tailImg) return;
      const tw = tailImg.width;
      const th = tailImg.height;

      // Render curved tail as textured triangle pairs along the articulated spline
      for (let i = 0; i < this.count - 1; i++) {
        const n0 = this.nodes[i];
        const n1 = this.nodes[i + 1];
        const t0 = i / (this.count - 1);
        const t1 = (i + 1) / (this.count - 1);

        const a0 = i === 0 ? n0.angle : Math.atan2(n1.y - this.nodes[i - 1].y, n1.x - this.nodes[i - 1].x);
        const a1 = i === this.count - 2 ? n1.angle : Math.atan2(this.nodes[i + 2].y - n0.y, this.nodes[i + 2].x - n0.x);

        const nx0 = -Math.sin(a0), ny0 = Math.cos(a0);
        const nx1 = -Math.sin(a1), ny1 = Math.cos(a1);

        // Photograph-proportioned width, with a narrow, body-coupled root transition
        const w0 = this.halfWidthAt(t0);
        const w1 = this.halfWidthAt(t1);

        const p00 = { x: n0.x - nx0 * w0, y: n0.y - ny0 * w0, u: t0 * tw, v: 0 };
        const p01 = { x: n0.x + nx0 * w0, y: n0.y + ny0 * w0, u: t0 * tw, v: th };
        const p10 = { x: n1.x - nx1 * w1, y: n1.y - ny1 * w1, u: t1 * tw, v: 0 };
        const p11 = { x: n1.x + nx1 * w1, y: n1.y + ny1 * w1, u: t1 * tw, v: th };

        drawTexturedTriangle(ctx, tailImg, p00, p10, p11);
        drawTexturedTriangle(ctx, tailImg, p00, p11, p01);
      }
    }
  }

  // Fast affine-mapped textured triangle with tiny 0.9px expansion to eliminate hairline seam cracks
  function drawTexturedTriangle(ctx, img, p0, p1, p2) {
    const cx = (p0.x + p1.x + p2.x) / 3;
    const cy = (p0.y + p1.y + p2.y) / 3;
    const expand = (p) => {
      const dx = p.x - cx, dy = p.y - cy;
      const d = Math.hypot(dx, dy) || 1;
      const s = 0.95 / d;
      return { x: p.x + dx * s, y: p.y + dy * s };
    };
    const e0 = expand(p0), e1 = expand(p1), e2 = expand(p2);

    const du1 = p1.u - p0.u, dv1 = p1.v - p0.v;
    const du2 = p2.u - p0.u, dv2 = p2.v - p0.v;
    const det = du1 * dv2 - du2 * dv1;
    if (Math.abs(det) < 1e-4) return;
    const inv = 1 / det;

    const dx1 = p1.x - p0.x, dy1 = p1.y - p0.y;
    const dx2 = p2.x - p0.x, dy2 = p2.y - p0.y;

    const a = (dx1 * dv2 - dx2 * dv1) * inv;
    const b = (dy1 * dv2 - dy2 * dv1) * inv;
    const c = (dx2 * du1 - dx1 * du2) * inv;
    const d = (dy2 * du1 - dy1 * du2) * inv;
    const e = p0.x - a * p0.u - c * p0.v;
    const f = p0.y - b * p0.u - d * p0.v;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(e0.x, e0.y);
    ctx.lineTo(e1.x, e1.y);
    ctx.lineTo(e2.x, e2.y);
    ctx.closePath();
    ctx.clip();
    ctx.transform(a, b, c, d, e, f);
    ctx.drawImage(img, 0, 0);
    ctx.restore();
  }

  // --- Main Interactive Simulator ---
  class PetMyCatApp {
    constructor() {
      this.stage = document.getElementById('stage');
      this.canvas = document.getElementById('scene');
      this.ctx = this.canvas.getContext('2d');
      this.hintEl = document.getElementById('hint');
      this.purrBadge = document.getElementById('purr-badge');
      this.purrLabel = document.getElementById('purr-label');
      this.notice = document.getElementById('notice');

      this.viewer = document.getElementById('viewer');
      this.themeBtn = document.getElementById('theme');
      this.soundBtn = document.getElementById('sound');
      this.expandBtn = document.getElementById('expand');
      this.propToggle = document.getElementById('proportions-toggle');
      this.propPanel = document.getElementById('proportions-panel');
      this.sizeInput = document.getElementById('cat-size');
      this.widthInput = document.getElementById('cat-width');
      this.poseButtons = [...document.querySelectorAll('.choices button[data-pose]')];

      this.assets = {};
      this.poseKey = 'stretch';
      this.tail = new CatTail();
      this.audio = new PurrAudio();

      // Proportions (0..10, default 5)
      this.sizeStops = [0.76, 0.81, 0.86, 0.91, 0.95, 1.0, 1.03, 1.06, 1.09, 1.12, 1.15];
      this.widthStops = [0.84, 0.87, 0.90, 0.94, 0.97, 1.0, 1.05, 1.11, 1.17, 1.23, 1.30];
      this.catScale = 1.0;
      this.catChonk = 1.0;

      // Simulation state
      this.time = 0;
      this.comfort = 0; // 0..1 contentment
      this.squint = 0; // 0..1 happy slow-blink / eye closure
      this.squintL = 0;
      this.squintR = 0;
      this.squintOverride = null;
      this.blinkTimer = 3.2;
      this.blinkTime = -1; // -1 = idle, 0..blinkDur = active asymmetric slow-blink
      this.blinkDur = 1.15;
      this.wasPetting = false;
      this.earTwitch = 0;
      this.earRelax = 0;
      this.headLeanX = 0;
      this.headLeanY = 0;
      this.chinLift = 0;
      this.pawTwitch = 0;
      this.hasInteracted = false;

      // Mesh grid resolution
      this.cols = 24;
      this.rows = 18;
      this.meshVerts = [];
      for (let i = 0; i < (this.cols + 1) * (this.rows + 1); i++) {
        this.meshVerts.push({ x: 0, y: 0, u: 0, v: 0 });
      }
      this.eyeLids = null;
      this.portraitBgCanvas = null;

      // Pointer & Hand state (in virtual 1517x935 stage space)
      this.pointerOver = false;
      this.pointerDown = false;
      this.pointerType = 'mouse';
      this.pointer = { x: STAGE_W * 0.56, y: STAGE_H * 0.48 };
      this.hand = {
        x: STAGE_W * 1.15,
        y: STAGE_H * 1.15,
        vx: 0,
        vy: 0,
        presence: 0, // 0 = off-stage, 1 = visible
        press: 0,    // 0 = hovering, 1 = pressing into fur
        angle: 0,
        dragX: 0,
        dragY: 0,
        contactU: 0.5,
        contactV: 0.5,
        onCat: false
      };

      // Keyboard auto-stroke
      this.autoStroke = null; // { mode: 'back'|'tail', t: 0 }

      // Subtle fur-nap sheen ribbons & floating soft bliss particles
      this.furTrails = [];
      this.particles = [];
      this.particleCooldown = 0;

      // View layout
      this.view = { w: STAGE_W, h: STAGE_H, dpr: 1, scale: 1 };
      this.bodyRect = { x: 0, y: 0, w: 1, h: 1 };

      // Offscreen moonlight radial mask
      this.moonCanvas = this.createMoonlightField();

      this.bindUI();
      this.loadSavedPrefs();
      this.boot();
    }

    createMoonlightField() {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 316;
      const g = c.getContext('2d');
      g.fillStyle = '#334866';
      g.fillRect(0, 0, c.width, c.height);

      // Soft silver-blue window moonbeams from upper-left/right
      const rad = g.createRadialGradient(c.width * 0.68, c.height * 0.24, 15, c.width * 0.55, c.height * 0.48, c.width * 0.72);
      rad.addColorStop(0, '#9cbbe0');
      rad.addColorStop(0.45, '#597499');
      rad.addColorStop(1, '#26364d');
      g.fillStyle = rad;
      g.fillRect(0, 0, c.width, c.height);
      return c;
    }

    loadImage(src) {
      return new Promise((resolve, reject) => {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src;
      });
    }

    async boot() {
      try {
        const sources = {
          room: '/assets/room-rug.jpg',
          hand: '/assets/hand-open.png',
          stretchBody: '/assets/cat1-body.png',
          stretchTail: '/assets/cat1-tail.png',
          sideBody: '/assets/cat2-body.png',
          sideTail: '/assets/cat2-tail.png',
          portraitBody: '/assets/cat3-portrait.png'
        };
        const entries = await Promise.all(
          Object.entries(sources).map(async ([k, src]) => [k, await this.loadImage(src)])
        );
        for (const [k, img] of entries) this.assets[k] = img;
        this.assets.stretchTail = this.buildTailTexture(this.assets.stretchTail, POSES.stretch);
        this.assets.sideTail = this.buildTailTexture(this.assets.sideTail, POSES.side);
        this.eyeLids = this.buildEyelidTextures(this.assets.portraitBody);
        this.portraitBgCanvas = this.buildPortraitBackground(this.assets.room);

        this.resize();
        this.applyPoseLayout(true);
        this.update(0.016);
        this.render();
        this.stage.dataset.ready = 'true';
        this.lastTime = performance.now();
        requestAnimationFrame((now) => this.loop(now));
      } catch (err) {
        console.error('Failed to load assets:', err);
        this.hintEl.textContent = '圖片載入失敗，請重新整理頁面。';
      }
    }

    buildPortraitBackground(roomImg) {
      const c = document.createElement('canvas');
      c.width = 760;
      c.height = 468;
      const g = c.getContext('2d');
      g.save();
      g.filter = 'blur(7px) brightness(0.96)';
      g.drawImage(roomImg, -20, -20, c.width + 40, c.height + 40);
      g.restore();
      const vig = g.createRadialGradient(c.width * 0.5, c.height * 0.48, c.width * 0.16, c.width * 0.5, c.height * 0.5, c.width * 0.62);
      vig.addColorStop(0, 'rgba(255, 245, 230, 0.16)');
      vig.addColorStop(1, 'rgba(46, 32, 20, 0.34)');
      g.fillStyle = vig;
      g.fillRect(0, 0, c.width, c.height);
      return c;
    }

    buildTailTexture(tailImg, cfg) {
      // Keep every photographed pixel/stripe; soften only the hidden cut end once
      const c = document.createElement('canvas');
      c.width = tailImg.width;
      c.height = tailImg.height;
      const g = c.getContext('2d');
      g.drawImage(tailImg, 0, 0);
      const featherPx = Math.max(1, c.width * cfg.tailRootFeather);
      const mask = g.createLinearGradient(0, 0, featherPx, 0);
      mask.addColorStop(0, 'rgba(0, 0, 0, 0)');
      mask.addColorStop(0.45, 'rgba(0, 0, 0, 0.55)');
      mask.addColorStop(1, 'rgba(0, 0, 0, 1)');
      g.globalCompositeOperation = 'destination-in';
      g.fillStyle = mask;
      g.fillRect(0, 0, c.width, c.height);
      return c;
    }

    // Build pure, unstretched, soft-feathered real-fur eyelid textures strictly from brow/cheek fur
    buildEyelidTextures(portraitImg) {
      const pw = portraitImg.width;
      const ph = portraitImg.height;
      return POSES.portrait.eyes.map((eye) => {
        const ox = eye.outer.u * pw, oy = eye.outer.v * ph;
        const ix = eye.inner.u * pw, iy = eye.inner.v * ph;
        const lx = eye.side === -1 ? ox : ix;
        const ly = eye.side === -1 ? oy : iy;
        const rxPt = eye.side === -1 ? ix : ox;
        const ryPt = eye.side === -1 ? iy : oy;
        const angle = Math.atan2(ryPt - ly, rxPt - lx);
        const spanW = Math.hypot(rxPt - lx, ryPt - ly);
        const cx = (lx + rxPt) * 0.5;
        const cy = (ly + ryPt) * 0.5;
        const topPx = eye.top.v * ph;
        const botPx = eye.bot.v * ph;

        // Render eye-aligned face strip at crisp 2x scale
        const z = 2;
        const stripW = Math.round(spanW * 1.60 * z);
        const stripH = Math.round(spanW * 2.10 * z);
        const aligned = document.createElement('canvas');
        aligned.width = stripW;
        aligned.height = stripH;
        const ag = aligned.getContext('2d');
        ag.save();
        ag.translate(stripW * 0.5, stripH * 0.5);
        ag.scale(z, z);
        ag.rotate(-angle);
        ag.drawImage(portraitImg, -cx, -cy);
        ag.restore();

        const eyeHalfH = Math.max(15, (botPx - topPx) * 0.50) * z;
        const midY = stripH * 0.5;
        const texW = stripW;
        const texH = Math.round(eyeHalfH * 2.25);

        // 1. Upper lid texture: 1:1 natural scale brow fur directly above the eye (no vertical smearing!)
        const upSrcBottom = Math.max(12, Math.floor(midY - eyeHalfH - 3 * z));
        const upSrcH = Math.min(texH, upSrcBottom);
        const upSrcTop = upSrcBottom - upSrcH;

        const upCanvas = document.createElement('canvas');
        upCanvas.width = texW;
        upCanvas.height = texH;
        const ug = upCanvas.getContext('2d');
        // Draw at crisp near-1:1 aspect ratio
        ug.drawImage(aligned, 0, upSrcTop, stripW, upSrcH, 0, 0, texW, texH);

        // Gently blend subtle fine velvety feline-eyelid fur warmth (cats' eyelids have shorter, slightly softer warm-taupe fur)
        const tint = ug.createLinearGradient(0, 0, 0, texH);
        tint.addColorStop(0, 'rgba(130, 92, 58, 0.04)');
        tint.addColorStop(0.55, 'rgba(116, 80, 50, 0.16)');
        tint.addColorStop(0.86, 'rgba(66, 44, 26, 0.28)');
        tint.addColorStop(1, 'rgba(28, 18, 10, 0.52)');
        ug.fillStyle = tint;
        ug.fillRect(0, 0, texW, texH);

        // 2. Lower lid texture: 1:1 natural scale creamy cheek/under-eye fur directly below the eye
        const loSrcTop = Math.min(stripH - 20, Math.ceil(midY + eyeHalfH + 3 * z));
        const loSrcH = Math.min(texH, stripH - loSrcTop);

        const loCanvas = document.createElement('canvas');
        loCanvas.width = texW;
        loCanvas.height = texH;
        const lg = loCanvas.getContext('2d');
        lg.drawImage(aligned, 0, loSrcTop, stripW, loSrcH, 0, 0, texW, texH);

        const loShade = lg.createLinearGradient(0, 0, 0, texH);
        loShade.addColorStop(0, 'rgba(34, 22, 13, 0.30)');
        loShade.addColorStop(0.28, 'rgba(130, 96, 66, 0.10)');
        loShade.addColorStop(1, 'rgba(0, 0, 0, 0)');
        lg.fillStyle = loShade;
        lg.fillRect(0, 0, texW, texH);

        // Reusable per-eye scratch canvas for soft feathered alpha compositing (eliminates hard oval seam!)
        const scratch = document.createElement('canvas');
        scratch.width = 220;
        scratch.height = 170;

        return { upCanvas, loCanvas, scratch, angle };
      });
    }

    getPoseAssets() {
      if (this.poseKey === 'stretch') {
        return { body: this.assets.stretchBody, tail: this.assets.stretchTail };
      }
      if (this.poseKey === 'side') {
        return { body: this.assets.sideBody, tail: this.assets.sideTail };
      }
      return { body: this.assets.portraitBody, tail: null };
    }

    applyPoseLayout(resetTail = false) {
      const cfg = POSES[this.poseKey];
      const { body, tail } = this.getPoseAssets();
      if (!body) return;

      const aspect = body.width / body.height;
      const h = STAGE_H * cfg.baseHeight * this.catScale;
      const w = h * aspect;
      const x = STAGE_W * cfg.cx - w * 0.5;
      const y = STAGE_H * cfg.cy - h * 0.5;
      this.bodyRect = { x, y, w, h };

      if (cfg.hasTail && cfg.tailSocket) {
        const rx = x + cfg.tailSocket.u * w;
        const ry = y + cfg.tailSocket.v * h;
        const length = w * cfg.tailLengthRatio;
        const width = length * (tail.height / tail.width) * cfg.tailWidthScale;
        this.tail.configure(
          rx,
          ry,
          length,
          width,
          cfg.tailRestAngle,
          cfg.tailCurve,
          cfg.tailRootTaper
        );
        if (resetTail) this.tail.reset();
      }
    }

    selectPose(key) {
      if (!POSES[key] || key === this.poseKey) return;
      this.poseKey = key;
      this.furTrails = [];
      this.tail.strokeActive = false;
      this.poseButtons.forEach((btn) => {
        btn.setAttribute('aria-pressed', String(btn.dataset.pose === key));
      });
      this.applyPoseLayout(true);
      this.notice.textContent = `已切換為：${POSES[key].label}`;
      this.audio.chirp();
      try { localStorage.setItem('pet-my-cat-pose', key); } catch {}
    }

    loadSavedPrefs() {
      try {
        const params = new URLSearchParams(location.search);
        const requestedPose = params.get('pose');
        const requestedSquint = params.get('squint');
        if (requestedSquint !== null && !Number.isNaN(parseFloat(requestedSquint))) {
          this.squintOverride = clamp(parseFloat(requestedSquint), 0, 1);
          this.squint = this.squintL = this.squintR = this.squintOverride;
        }
        const savedPose = requestedPose || localStorage.getItem('pet-my-cat-pose');
        if (savedPose && POSES[savedPose]) {
          this.poseKey = savedPose;
          this.poseButtons.forEach((btn) => {
            btn.setAttribute('aria-pressed', String(btn.dataset.pose === savedPose));
          });
        }
        const savedProp = JSON.parse(localStorage.getItem('pet-my-cat-prop') || 'null');
        if (savedProp) {
          if (Number.isInteger(savedProp.size)) {
            this.sizeInput.value = String(clamp(savedProp.size, 0, 10));
          }
          if (Number.isInteger(savedProp.width)) {
            this.widthInput.value = String(clamp(savedProp.width, 0, 10));
          }
        }
      } catch {}
      this.syncProportions();
      this.syncThemeButton();
    }

    syncProportions() {
      const size = parseInt(this.sizeInput.value, 10);
      const width = parseInt(this.widthInput.value, 10);
      const si = clamp(Number.isNaN(size) ? 5 : size, 0, 10);
      const wi = clamp(Number.isNaN(width) ? 5 : width, 0, 10);
      this.catScale = this.sizeStops[si];
      this.catChonk = this.widthStops[wi];
      this.applyPoseLayout(false);
    }

    syncThemeButton() {
      const dark = document.documentElement.dataset.theme === 'dark';
      this.themeBtn.setAttribute('aria-checked', String(dark));
      document.querySelector('meta[name="theme-color"]').content = dark ? '#101722' : '#fbf5ec';
    }

    bindUI() {
      window.addEventListener('resize', () => this.resize());

      // Theme toggle
      this.themeBtn.addEventListener('click', () => {
        const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
        document.documentElement.dataset.theme = next;
        this.syncThemeButton();
        try { localStorage.setItem('pet-my-cat-theme', next); } catch {}
      });

      // Pose selector
      this.poseButtons.forEach((btn) => {
        btn.addEventListener('click', () => this.selectPose(btn.dataset.pose));
      });

      // Proportions panel
      this.propToggle.addEventListener('click', (e) => {
        e.stopPropagation();
        const open = this.propPanel.hidden;
        this.propPanel.hidden = !open;
        this.propToggle.setAttribute('aria-expanded', String(open));
      });

      const onPropChange = () => {
        this.syncProportions();
        try {
          localStorage.setItem('pet-my-cat-prop', JSON.stringify({
            size: parseInt(this.sizeInput.value, 10),
            width: parseInt(this.widthInput.value, 10)
          }));
        } catch {}
      };
      this.sizeInput.addEventListener('input', onPropChange);
      this.widthInput.addEventListener('input', onPropChange);

      document.addEventListener('pointerdown', (e) => {
        if (!this.propPanel.hidden && !this.propPanel.contains(e.target) && e.target !== this.propToggle) {
          this.propPanel.hidden = true;
          this.propToggle.setAttribute('aria-expanded', 'false');
        }
      });

      // Sound toggle
      this.soundBtn.addEventListener('click', () => {
        const next = !this.audio.enabled;
        this.audio.setEnabled(next);
        this.soundBtn.setAttribute('aria-checked', String(next));
        if (next) this.audio.chirp();
      });

      // Fullscreen toggle
      const updateFullIcon = () => {
        const isFull = !!document.fullscreenElement || this.viewer.classList.contains('is-full');
        this.expandBtn.setAttribute('aria-pressed', String(isFull));
        this.expandBtn.querySelector('use').setAttribute('href', isFull ? '#exit' : '#full');
        setTimeout(() => this.resize(), 60);
      };
      this.expandBtn.addEventListener('click', async () => {
        if (document.fullscreenElement) {
          await document.exitFullscreen().catch(() => {});
        } else if (this.viewer.classList.contains('is-full')) {
          this.viewer.classList.remove('is-full');
        } else if (this.viewer.requestFullscreen) {
          try {
            await this.viewer.requestFullscreen();
          } catch {
            this.viewer.classList.add('is-full');
          }
        } else {
          this.viewer.classList.add('is-full');
        }
        updateFullIcon();
      });
      document.addEventListener('fullscreenchange', updateFullIcon);

      // Stage pointer events
      const stagePoint = (e) => {
        const rect = this.stage.getBoundingClientRect();
        const lift = e.pointerType === 'touch' ? 42 : 0;
        const x = ((e.clientX - rect.left) / rect.width) * STAGE_W;
        const y = ((e.clientY - rect.top - lift) / rect.height) * STAGE_H;
        return { x, y };
      };

      const markInteracted = () => {
        if (!this.hasInteracted) {
          this.hasInteracted = true;
          this.hintEl.classList.add('hidden');
        }
      };

      this.stage.addEventListener('pointerenter', (e) => {
        if (e.pointerType === 'mouse') {
          this.pointerType = 'mouse';
          this.pointerOver = true;
          this.pointer = stagePoint(e);
          this.stage.dataset.over = 'true';
        }
      });

      this.stage.addEventListener('pointerleave', (e) => {
        if (e.pointerType === 'mouse' && !this.pointerDown) {
          this.pointerOver = false;
          this.stage.dataset.over = 'false';
        }
      });

      this.stage.addEventListener('pointerdown', (e) => {
        if (e.button && e.button !== 0) return;
        e.preventDefault();
        markInteracted();
        this.autoStroke = null;
        this.pointerType = e.pointerType || 'mouse';
        this.pointerOver = true;
        this.pointerDown = true;
        this.pointer = stagePoint(e);
        this.stage.dataset.over = 'true';
        this.stage.dataset.pressed = 'true';
        try { this.stage.setPointerCapture(e.pointerId); } catch {}

        // Snap hand gently near arrival on touch
        if (this.pointerType === 'touch' && this.hand.presence < 0.2) {
          this.hand.x = this.pointer.x + 120;
          this.hand.y = this.pointer.y + 180;
        }

        // Check if user grabbed/touched the tail
        const cfg = POSES[this.poseKey];
        if (cfg.hasTail) {
          const hit = this.tail.hitTest(this.pointer.x, this.pointer.y);
          // The buried attachment belongs to rump petting, not tail dragging
          if (hit.hit && (hit.t > 0.12 || !this.isInsideBody(this.pointer.x, this.pointer.y))) {
            this.tail.strokeActive = true;
          }
        }

        // Unlock audio context if sound enabled
        if (this.audio.enabled && this.audio.ctx && this.audio.ctx.state === 'suspended') {
          this.audio.ctx.resume().catch(() => {});
        }
      });

      this.stage.addEventListener('pointermove', (e) => {
        if (!this.pointerOver && !this.pointerDown) return;
        const p = stagePoint(e);
        this.pointer = p;

        // Allow smoothly sliding onto the tail during an active stroke
        const cfg = POSES[this.poseKey];
        if (this.pointerDown && cfg.hasTail && !this.tail.strokeActive) {
          const hit = this.tail.hitTest(p.x, p.y);
          if (hit.hit && hit.t > 0.12) {
            this.tail.strokeActive = true;
          }
        }
        // If user slides back onto the body past the tail root, return smoothly to body petting
        if (this.pointerDown && this.tail.strokeActive && this.isInsideBody(p.x, p.y)) {
          const distRoot = Math.hypot(p.x - this.tail.rootX, p.y - this.tail.rootY);
          const distCenter = Math.hypot(
            p.x - (this.bodyRect.x + this.bodyRect.w * 0.5),
            p.y - (this.bodyRect.y + this.bodyRect.h * 0.5)
          );
          if (distCenter < distRoot * 1.15) {
            this.tail.strokeActive = false;
          }
        }
      });

      const endPointer = (e) => {
        if (!this.pointerDown) return;
        this.pointerDown = false;
        this.tail.strokeActive = false;
        this.stage.dataset.pressed = 'false';
        if (this.pointerType === 'touch') {
          this.pointerOver = false;
          this.stage.dataset.over = 'false';
        }
        try { this.stage.releasePointerCapture(e.pointerId); } catch {}
      };
      this.stage.addEventListener('pointerup', endPointer);
      this.stage.addEventListener('pointercancel', endPointer);

      // Keyboard controls (Space = stroke back, T = stroke tail, 1/2/3 = pose, M = sound, L = moonlight)
      window.addEventListener('keydown', (e) => {
        if (e.target && e.target.tagName === 'INPUT') return;
        if (e.code === 'Space' || e.key === 'Enter') {
          if (document.activeElement === this.stage || document.activeElement === document.body) {
            e.preventDefault();
            markInteracted();
            this.autoStroke = { mode: 'back', t: 0 };
          }
        } else if (e.key === 't' || e.key === 'T') {
          if (POSES[this.poseKey].hasTail) {
            markInteracted();
            this.autoStroke = { mode: 'tail', t: 0 };
          }
        } else if (e.key === '1') {
          this.selectPose('stretch');
        } else if (e.key === '2') {
          this.selectPose('side');
        } else if (e.key === '3') {
          this.selectPose('portrait');
        } else if (e.key === 'm' || e.key === 'M') {
          this.soundBtn.click();
        } else if (e.key === 'l' || e.key === 'L') {
          this.themeBtn.click();
        }
      });
    }

    resize() {
      const rect = this.stage.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.max(1, Math.round(rect.width * dpr));
      this.canvas.height = Math.max(1, Math.round(rect.height * dpr));
      this.view = {
        w: rect.width,
        h: rect.height,
        dpr,
        scaleX: this.canvas.width / STAGE_W,
        scaleY: this.canvas.height / STAGE_H
      };
    }

    isInsideBody(px, py) {
      const r = this.bodyRect;
      const u = (px - r.x) / r.w;
      const v = (py - r.y) / r.h;
      if (u < 0.04 || u > 0.96 || v < 0.04 || v > 0.96) return false;
      // Approximate soft ellipsoid silhouette per pose
      if (this.poseKey === 'stretch') {
        const dx = (u - 0.56) / 0.44;
        const dy = (v - 0.42) / 0.34;
        return dx * dx + dy * dy <= 1.25;
      }
      if (this.poseKey === 'side') {
        const dx = (u - 0.47) / 0.40;
        const dy = (v - 0.44) / 0.38;
        return dx * dx + dy * dy <= 1.25;
      }
      // Portrait
      const dx = (u - 0.46) / 0.44;
      const dy = (v - 0.50) / 0.46;
      return dx * dx + dy * dy <= 1.25;
    }

    updateAutoStroke(dt) {
      if (!this.autoStroke) return;
      this.autoStroke.t += dt;
      const dur = 1.45;
      const p = clamp(this.autoStroke.t / dur, 0, 1);
      const ease = p * p * (3 - 2 * p);
      const r = this.bodyRect;

      if (this.autoStroke.mode === 'tail' && POSES[this.poseKey].hasTail) {
        const pt = this.tail.pointAt(0.12 + 0.85 * ease);
        this.pointer = { x: pt.x, y: pt.y };
        this.tail.strokeActive = true;
      } else {
        if (this.poseKey === 'stretch') {
          this.pointer = { x: r.x + lerp(0.84, 0.28, ease) * r.w, y: r.y + (0.34 + 0.05 * Math.sin(ease * Math.PI)) * r.h };
        } else if (this.poseKey === 'side') {
          this.pointer = { x: r.x + lerp(0.70, 0.26, ease) * r.w, y: r.y + lerp(0.20, 0.48, ease) * r.h };
        } else {
          this.pointer = { x: r.x + lerp(0.32, 0.54, ease) * r.w, y: r.y + (0.20 + 0.04 * Math.sin(ease * Math.PI)) * r.h };
        }
      }

      if (this.autoStroke.t >= dur) {
        this.autoStroke = null;
        this.tail.strokeActive = false;
      }
    }

    update(dt) {
      this.time += dt;
      this.updateAutoStroke(dt);

      const activeDown = this.pointerDown || !!this.autoStroke;
      const visible = this.pointerOver || activeDown;
      const cfg = POSES[this.poseKey];

      // Update hand spring kinematics
      this.hand.presence = damp(this.hand.presence, visible ? 1 : 0, visible ? 9.5 : 6.0, dt);
      const targetX = visible ? this.pointer.x : STAGE_W * 1.15;
      const targetY = visible ? this.pointer.y : STAGE_H * 1.15;

      const prevX = this.hand.x;
      const prevY = this.hand.y;
      const followRate = activeDown ? 24 : 15;
      this.hand.x = damp(this.hand.x, targetX, followRate, dt);
      this.hand.y = damp(this.hand.y, targetY, followRate, dt);

      const instVx = (this.hand.x - prevX) / Math.max(dt, 0.004);
      const instVy = (this.hand.y - prevY) / Math.max(dt, 0.004);
      this.hand.vx = damp(this.hand.vx, clamp(instVx, -1600, 1600), 14, dt);
      this.hand.vy = damp(this.hand.vy, clamp(instVy, -1600, 1600), 14, dt);

      const onBody = this.isInsideBody(this.hand.x, this.hand.y);
      const onTail = cfg.hasTail && this.tail.strokeActive;
      this.hand.onCat = onBody || onTail;

      const wantPress = activeDown && this.hand.onCat ? 1 : 0;
      this.hand.press = damp(this.hand.press, wantPress, wantPress ? 18 : 11, dt);

      // Natural wrist yaw following horizontal velocity & edge position
      let desiredAngle = clamp(this.hand.vx * 0.00028, -0.26, 0.26) - clamp(this.hand.vy * 0.00012, -0.10, 0.10);
      if (onTail) {
        // Angle slightly to follow the tail direction
        desiredAngle += clamp((this.tail.strokeTargetAngle - Math.PI) * 0.25, -0.35, 0.35);
      }
      this.hand.angle = damp(this.hand.angle, desiredAngle, 10, dt);

      // Update body-space contact coordinates & skin drag
      const r = this.bodyRect;
      this.hand.contactU = (this.hand.x - r.x) / r.w;
      this.hand.contactV = (this.hand.y - r.y) / r.h;

      const speed = Math.hypot(this.hand.vx, this.hand.vy);
      const isStroking = this.hand.press > 0.25 && speed > 22;

      if (this.hand.press > 0.15 && onBody && !onTail) {
        this.hand.dragX = damp(this.hand.dragX, clamp(this.hand.vx * 0.028, -26, 26) * this.hand.press, 14, dt);
        this.hand.dragY = damp(this.hand.dragY, clamp(this.hand.vy * 0.024, -20, 20) * this.hand.press, 14, dt);
      } else {
        this.hand.dragX = damp(this.hand.dragX, 0, 9, dt);
        this.hand.dragY = damp(this.hand.dragY, 0, 9, dt);
      }

      // Add subtle directional fur-nap trail when stroking across the body
      if (isStroking && onBody && !onTail) {
        const last = this.furTrails[this.furTrails.length - 1];
        if (!last || Math.hypot(this.hand.x - last.x, this.hand.y - last.y) > 16) {
          this.furTrails.push({
            x: this.hand.x,
            y: this.hand.y,
            angle: Math.atan2(this.hand.vy, this.hand.vx),
            life: 1.0
          });
          if (this.furTrails.length > 26) this.furTrails.shift();
        }
      }
      for (let i = this.furTrails.length - 1; i >= 0; i--) {
        this.furTrails[i].life -= dt * 0.45;
        if (this.furTrails[i].life <= 0) this.furTrails.splice(i, 1);
      }

      // Comfort / Purring mood accumulation
      const pettingRate = isStroking ? 0.34 : (this.hand.press > 0.25 ? 0.14 : -0.11);
      this.comfort = clamp(this.comfort + pettingRate * dt, 0, 1);

      // Anatomical sweet spots: head / ears / chin / belly
      const cu = this.hand.contactU;
      const cv = this.hand.contactV;
      let nearHead = false;
      let hoverNearFace = false;
      if (cfg.head) {
        const dh = Math.hypot((cu - cfg.head.u) / cfg.head.rx, (cv - cfg.head.v) / cfg.head.ry);
        if (this.hand.presence > 0.3 && dh < 1.35) {
          hoverNearFace = true;
        }
        if (this.hand.press > 0.2 && dh < 1.35) {
          nearHead = true;
          this.comfort = clamp(this.comfort + 0.16 * dt, 0, 1);
          // Head leans gently toward the petting hand
          this.headLeanX = damp(this.headLeanX, clamp((cu - cfg.head.u) * 30, -13, 13), 6, dt);
          this.headLeanY = damp(this.headLeanY, clamp((cv - cfg.head.v) * 24, -10, 13), 6, dt);
          if (isStroking && Math.random() < dt * 1.3) {
            this.earTwitch = 1.0;
          }
        }
      }
      if (!nearHead) {
        this.headLeanX = damp(this.headLeanX, 0, 4, dt);
        this.headLeanY = damp(this.headLeanY, 0, 4, dt);
      }
      this.earTwitch = damp(this.earTwitch, 0, 8, dt);

      // Chin sweet spot (Portrait) -> gentle chin lift + extra blissful squint + soft chirp
      let nearChin = false;
      if (this.hand.press > 0.25 && cfg.chin) {
        const dc = Math.hypot((cu - cfg.chin.u) / cfg.chin.rx, (cv - cfg.chin.v) / cfg.chin.ry);
        if (dc < 1.25) {
          nearChin = true;
          this.comfort = clamp(this.comfort + 0.22 * dt, 0, 1);
          if (isStroking && this.comfort > 0.45) this.audio.chirp();
        }
      }
      this.chinLift = damp(this.chinLift, nearChin ? 1 : 0, nearChin ? 5.5 : 3.2, dt);

      // Relaxed happy ear droop when enjoying head/chin pets
      const wantEarRelax = (nearHead || nearChin) ? clamp(0.45 + 0.55 * this.comfort, 0, 1) : this.comfort * 0.45;
      this.earRelax = damp(this.earRelax, wantEarRelax, 3.8, dt);

      // Belly sweet spot (Side-lying) -> gentle playful paw twitch
      if (this.hand.press > 0.25 && cfg.belly && isStroking) {
        const db = Math.hypot((cu - cfg.belly.u) / cfg.belly.rx, (cv - cfg.belly.v) / cfg.belly.ry);
        if (db < 1.2) {
          this.pawTwitch = damp(this.pawTwitch, Math.sin(this.time * 14) * 0.8 + 0.5, 10, dt);
        } else {
          this.pawTwitch = damp(this.pawTwitch, 0, 6, dt);
        }
      } else {
        this.pawTwitch = damp(this.pawTwitch, 0, 6, dt);
      }

      // Lifelike feline eye expression: anticipation squint, stroke-linked heavy lids & slow-blink ("cat kiss")
      const isPettingHead = this.hand.press > 0.22 && (nearHead || nearChin);
      if (this.wasPetting && !isPettingHead && this.comfort > 0.35 && this.blinkTime < 0) {
        // Trigger an affectionate slow-blink right after petting stops
        this.blinkTime = 0;
        this.blinkDur = 1.25;
      }
      this.wasPetting = isPettingHead;

      this.blinkTimer -= dt;
      if (this.blinkTimer <= 0 && this.blinkTime < 0) {
        this.blinkTime = 0;
        // Slower, sleepier blink when relaxed
        this.blinkDur = this.comfort > 0.3 ? 1.18 : 0.72;
        this.blinkTimer = 3.8 + Math.random() * 4.4;
      }
      let blinkCurve = 0;
      if (this.blinkTime >= 0) {
        this.blinkTime += dt;
        const p = this.blinkTime / this.blinkDur;
        if (p >= 1) {
          this.blinkTime = -1;
        } else if (p < 0.32) {
          // Gentle close
          blinkCurve = smoothstep(0, 0.32, p);
        } else if (p < 0.52) {
          // Cozy brief closed hold
          blinkCurve = 1.0;
        } else {
          // Slow lazy feline reopen
          blinkCurve = 1.0 - smoothstep(0.52, 1.0, p);
        }
      }

      if (this.squintOverride !== null) {
        this.squint = this.squintOverride;
        this.squintL = this.squintOverride;
        this.squintR = this.squintOverride;
      } else {
        // Anticipation squint when hand approaches face; rhythmic deep squint during active strokes;
        // dreamy half-lidded gaze between strokes
        const approachSquint = hoverNearFace && !this.hand.press ? 0.26 : 0;
        const strokeWave = isStroking ? (0.86 + 0.14 * Math.sin(this.time * 2.4)) : 0;
        const restingBliss = smoothstep(0.14, 0.85, this.comfort) * (nearChin ? 0.88 : (nearHead ? 0.74 : 0.54));
        const activeSquint = isPettingHead
          ? Math.max(restingBliss, isStroking ? strokeWave : 0.58 + 0.26 * this.comfort)
          : Math.max(approachSquint, restingBliss);
        const targetSquint = clamp(Math.max(blinkCurve, activeSquint), 0, 1);

        // Faster close when hand presses down, lazier dreamy reopen when lifting hand
        const rate = targetSquint > this.squint ? 5.6 : 2.8;
        this.squint = damp(this.squint, targetSquint, rate, dt);

        // Subtle organic left/right eye asymmetry (natural living cat feel)
        const handBias = hoverNearFace || isPettingHead ? clamp((cu - 0.31) * 0.22, -0.06, 0.06) : 0;
        const microWave = Math.sin(this.time * 1.15) * 0.018 * (1 - Math.abs(this.squint - 0.5) * 1.6);
        this.squintL = clamp(this.squint - handBias + microWave, 0, 1);
        this.squintR = clamp(this.squint + handBias - microWave, 0, 1);
      }

      // Compute the body first so its mesh and tail socket use the SAME frame/state
      this.computeDeformedMesh();

      // Update articulated tail only after attaching it to the deformed rump
      if (cfg.hasTail) {
        this.updateTailAttachment(cfg);
        this.tail.update(dt, this.comfort, this.pointer, activeDown);
      }

      // Subtle floating purr warmth particles when deeply relaxed
      this.particleCooldown -= dt;
      if (this.comfort > 0.55 && isStroking && this.particleCooldown <= 0) {
        this.particleCooldown = 0.75 + Math.random() * 0.75;
        this.particles.push({
          x: this.hand.x + (Math.random() - 0.5) * 70,
          y: this.hand.y - 25 + (Math.random() - 0.5) * 30,
          vy: -26 - Math.random() * 18,
          vx: (Math.random() - 0.5) * 14,
          size: 7 + Math.random() * 6,
          life: 1.0
        });
      }
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.life -= dt * 0.52;
        if (pt.life <= 0) this.particles.splice(i, 1);
      }

      // Update Purr Audio & Subtle Pill Badge
      this.audio.update(dt, this.comfort, isStroking || this.hand.press > 0.25);
      if (this.comfort > 0.28) {
        this.purrBadge.classList.add('active');
        this.purrLabel.textContent = this.comfort > 0.75 ? '超舒服呼嚕中…' : '呼嚕呼嚕…';
      } else {
        this.purrBadge.classList.remove('active');
      }
    }

    getDeformedMeshPoint(u, v) {
      // Match the actual rendered triangle (00->11 diagonal), not an approximate warp
      const gu = clamp(u, 0, 1) * this.cols;
      const gv = clamp(v, 0, 1) * this.rows;
      const i = Math.min(this.cols - 1, Math.floor(gu));
      const j = Math.min(this.rows - 1, Math.floor(gv));
      const fu = gu - i;
      const fv = gv - j;
      const idx = j * (this.cols + 1) + i;
      const p00 = this.meshVerts[idx];
      const p10 = this.meshVerts[idx + 1];
      const p01 = this.meshVerts[idx + this.cols + 1];
      const p11 = this.meshVerts[idx + this.cols + 2];
      const p1 = fv <= fu ? p10 : p01;
      const w00 = fv <= fu ? 1 - fu : 1 - fv;
      const w1 = fv <= fu ? fu - fv : fv - fu;
      const w11 = fv <= fu ? fv : fu;
      return {
        x: p00.x * w00 + p1.x * w1 + p11.x * w11,
        y: p00.y * w00 + p1.y * w1 + p11.y * w11
      };
    }

    updateTailAttachment(cfg) {
      const socket = cfg.tailSocket;
      const r = this.bodyRect;
      const root = this.getDeformedMeshPoint(socket.u, socket.v);
      const cos = Math.cos(cfg.tailRestAngle);
      const sin = Math.sin(cfg.tailRestAngle);
      const probe = Math.max(8, r.h * 0.065);
      const guide = this.getDeformedMeshPoint(
        socket.u + cos * probe / r.w,
        socket.v + sin * probe / r.h
      );
      // Local tangent and normal inherit breathing, fullness and tactile skin drag
      const angle = Math.atan2(guide.y - root.y, guide.x - root.x);
      const halfProbe = this.tail.baseWidth * 0.25;
      const edgeA = this.getDeformedMeshPoint(socket.u - sin * halfProbe / r.w, socket.v + cos * halfProbe / r.h);
      const edgeB = this.getDeformedMeshPoint(socket.u + sin * halfProbe / r.w, socket.v - cos * halfProbe / r.h);
      const widthScale = Math.hypot(edgeA.x - edgeB.x, edgeA.y - edgeB.y) / (2 * halfProbe);
      this.tail.setAttachment(root.x, root.y, angle, widthScale);
    }

    deformPoint(u, v, breathWave, breathAmp) {
      const cfg = POSES[this.poseKey];
      const r = this.bodyRect;
      const cu = this.hand.contactU;
      const cv = this.hand.contactV;
      const press = this.hand.press;

      let x = r.x + u * r.w;
      let y = r.y + v * r.h;

      // 1. Body chonkiness / torso fullness (preserves head & ears naturally)
      const dtU = (u - cfg.torso.u) / cfg.torso.rx;
      const dtV = (v - cfg.torso.v) / cfg.torso.ry;
      const torsoW = Math.exp(-(dtU * dtU * 0.9 + dtV * dtV * 0.9));
      const chonkDelta = (this.catChonk - 1.0) * torsoW;
      if (this.poseKey === 'portrait') {
        x += (u - cfg.torso.u) * r.w * chonkDelta * 0.55;
      } else {
        y += (v - cfg.torso.v) * r.h * chonkDelta * 0.65;
        x += (u - cfg.torso.u) * r.w * chonkDelta * 0.16;
      }

      // 2. Breathing expansion along torso
      const bFactor = torsoW * breathWave * breathAmp;
      y += (v - cfg.torso.v) * bFactor * 1.15 - torsoW * Math.max(0, breathWave) * breathAmp * 0.25;
      if (cfg.breathAxis === 'xy') {
        x += (u - cfg.torso.u) * bFactor * 0.45;
      }

      // 3. Tactile petting press + local skin drag
      if (press > 0.01 && !this.tail.strokeActive) {
        const du = (u - cu) * (r.w / 165);
        const dv = (v - cv) * (r.h / 165);
        const d2 = du * du + dv * dv;
        if (d2 < 6.5) {
          const env = Math.exp(-d2 * 0.85) * press;
          y += env * 12.0 + dv * env * 4.5;
          x += du * env * 4.0;
          x += this.hand.dragX * env * 0.82;
          y += this.hand.dragY * env * 0.82;
        }
      }

      // 4. Head lean, chin lift, relaxed ear droop & ear twitch
      if (cfg.head) {
        const dhU = (u - cfg.head.u) / (cfg.head.rx * 1.4);
        const dhV = (v - cfg.head.v) / (cfg.head.ry * 1.4);
        const headW = Math.exp(-(dhU * dhU + dhV * dhV));
        x += this.headLeanX * headW;
        y += (this.headLeanY - this.chinLift * 10.5) * headW;
      }

      if (cfg.ears) {
        for (const ear of cfg.ears) {
          const deU = (u - ear.u) / (ear.rx * 1.25);
          const deV = (v - ear.v) / (ear.ry * 1.25);
          const earW = Math.exp(-(deU * deU + deV * deV));
          if (this.earTwitch > 0.01) {
            const flick = Math.sin(this.time * 42) * 5.2 * this.earTwitch * earW;
            x += flick * 0.7;
            y += Math.abs(flick) * 0.85;
          }
          if (this.poseKey === 'portrait' && this.earRelax > 0.01 && ear.side) {
            // Soft contented airplane-ear relaxation outward & slightly down
            x += ear.side * this.earRelax * 10.5 * earW;
            y += this.earRelax * 8.0 * earW;
          }
        }
      }

      // 5. Portrait facial musculature around the eyes (brow weight & happy cheek lift)
      if (this.poseKey === 'portrait' && cfg.eyes && this.squint > 0.01) {
        for (let k = 0; k < cfg.eyes.length; k++) {
          const eye = cfg.eyes[k];
          const sq = k === 0 ? this.squintL : this.squintR;
          if (sq < 0.01) continue;
          const eu = (u - eye.center.u) / (eye.rx * 1.85);
          const ev = (v - eye.center.v) / (eye.ry * 2.15);
          const d2 = eu * eu + ev * ev;
          if (d2 < 4.5) {
            const w = Math.exp(-d2 * 0.85) * sq;
            // Upper brow subtly relaxes downward; lower cheek rises subtly upward (happy puffy squint!)
            if (ev < 0) {
              y += w * 7.5 * Math.min(1, -ev * 1.3);
            } else {
              y -= w * 5.5 * Math.min(1, ev * 1.3);
            }
            // Outer eye corner gently softens outward/upward
            x += eye.side * w * 2.4;
          }
        }
      }

      // 6. Playful paw twitch when belly is tickled (Pose 2)
      if (cfg.paws && Math.abs(this.pawTwitch) > 0.01) {
        for (const paw of cfg.paws) {
          const dpU = (u - paw.u) / paw.rx;
          const dpV = (v - paw.v) / paw.ry;
          const pawW = Math.exp(-(dpU * dpU + dpV * dpV));
          y -= this.pawTwitch * 7.5 * pawW;
          x += this.pawTwitch * 4.0 * pawW;
        }
      }

      return { x, y };
    }

    computeDeformedMesh() {
      const { body } = this.getPoseAssets();
      const r = this.bodyRect;
      const cols = this.cols;
      const rows = this.rows;

      const breathFreq = 1.9 - 0.35 * this.comfort;
      this.breathWave = Math.sin(this.time * breathFreq);
      this.breathAmp = (0.014 + 0.008 * this.comfort) * r.h;

      for (let j = 0; j <= rows; j++) {
        const v = j / rows;
        for (let i = 0; i <= cols; i++) {
          const u = i / cols;
          const pt = this.deformPoint(u, v, this.breathWave, this.breathAmp);
          const idx = j * (cols + 1) + i;
          const vert = this.meshVerts[idx];
          vert.x = pt.x;
          vert.y = pt.y;
          vert.u = u * body.width;
          vert.v = v * body.height;
        }
      }
    }

    drawPortraitEyelids(ctx) {
      if (this.poseKey !== 'portrait' || !this.eyeLids) return;
      const cfg = POSES.portrait;
      const bw = this.breathWave || 0;
      const ba = this.breathAmp || 0;

      for (let k = 0; k < cfg.eyes.length; k++) {
        const eye = cfg.eyes[k];
        const close = clamp(k === 0 ? this.squintL : this.squintR, 0, 1);
        if (close < 0.015) continue;

        const lidTex = this.eyeLids[k];

        // Transform the exact anatomical eye socket corners through the SAME mesh warp
        const pOuter = this.deformPoint(eye.outer.u, eye.outer.v, bw, ba);
        const pInner = this.deformPoint(eye.inner.u, eye.inner.v, bw, ba);
        const pTop = this.deformPoint(eye.top.u, eye.top.v, bw, ba);
        const pBot = this.deformPoint(eye.bot.u, eye.bot.v, bw, ba);

        const pL = eye.side === -1 ? pOuter : pInner;
        const pR = eye.side === -1 ? pInner : pOuter;
        const cx = (pL.x + pR.x) * 0.5;
        const cy = (pL.y + pR.y) * 0.5;
        const angle = Math.atan2(pR.y - pL.y, pR.x - pL.x);
        const halfW = Math.hypot(pR.x - pL.x, pR.y - pL.y) * 0.5;

        const cosA = Math.cos(-angle), sinA = Math.sin(-angle);
        const toLocal = (p) => {
          const dx = p.x - cx, dy = p.y - cy;
          return { x: dx * cosA - dy * sinA, y: dx * sinA + dy * cosA };
        };
        const lTop = toLocal(pTop);
        const lBot = toLocal(pBot);
        // Tight anatomical eye opening matching the actual dark eye rim (never protrudes onto the forehead!)
        const topY = Math.min(-halfW * 0.36, lTop.y);
        const botY = Math.max(halfW * 0.34, lBot.y);
        const eyeH = botY - topY;

        const ctrlTopOpen = topY * 1.96;
        const ctrlBotOpen = botY * 1.96;
        const ctrlMeet = eyeH * 0.24; // gentle soft happy feline almond curve

        const cUpper = lerp(ctrlTopOpen, ctrlMeet, smoothstep(0, 1, close));
        const cLower = lerp(ctrlBotOpen, ctrlMeet, smoothstep(0.08, 1, close));
        const upperMidY = cUpper * 0.5;
        const lowerMidY = cLower * 0.5;

        // Render eyelids onto the per-eye scratch canvas and feather the outer almond alpha edge so there is ZERO cutout seam!
        const sc = lidTex.scratch;
        const sg = sc.getContext('2d');
        const sw = sc.width, sh = sc.height;
        const scx = sw * 0.5, scy = sh * 0.5;
        sg.clearRect(0, 0, sw, sh);

        sg.save();
        sg.translate(scx, scy);

        // 1. Soft ambient shadow cast by descending upper lid onto glossy eyeball underneath
        if (close < 0.96) {
          sg.save();
          const shDepth = eyeH * (0.28 + 0.16 * close);
          const shGrad = sg.createLinearGradient(0, upperMidY - 3, 0, upperMidY + shDepth);
          shGrad.addColorStop(0, `rgba(14, 10, 7, ${0.52 * Math.min(1, close * 1.6)})`);
          shGrad.addColorStop(0.55, `rgba(16, 12, 8, ${0.18 * Math.min(1, close * 1.4)})`);
          shGrad.addColorStop(1, 'rgba(16, 12, 8, 0)');
          sg.fillStyle = shGrad;
          sg.beginPath();
          sg.moveTo(-halfW * 1.15, 0);
          sg.quadraticCurveTo(0, cUpper, halfW * 1.15, 0);
          sg.lineTo(halfW * 1.15, upperMidY + shDepth + eyeH * 0.3);
          sg.lineTo(-halfW * 1.15, upperMidY + shDepth + eyeH * 0.3);
          sg.closePath();
          sg.fill();
          sg.restore();
        }

        const drawW = halfW * 3.15;
        const drawH = eyeH * 1.55;

        // 2. Real-Fur Upper Eyelid (crisp unstretched brow fur!)
        sg.save();
        sg.beginPath();
        sg.moveTo(-halfW * 1.30, topY - eyeH * 1.1);
        sg.lineTo(halfW * 1.30, topY - eyeH * 1.1);
        sg.lineTo(halfW * 1.30, 0.6);
        sg.lineTo(halfW * 1.04, 0.6);
        sg.quadraticCurveTo(0, cUpper + 1.2, -halfW * 1.04, 0.6);
        sg.lineTo(-halfW * 1.30, 0.6);
        sg.closePath();
        sg.clip();

        const upTexY = upperMidY + 2 - drawH;
        sg.drawImage(lidTex.upCanvas, -drawW * 0.5, upTexY, drawW, drawH);

        // Subtle curved eyelid depth shading
        const foldGrad = sg.createLinearGradient(0, topY - eyeH * 0.1, 0, upperMidY + 3);
        foldGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
        foldGrad.addColorStop(0.50, `rgba(255, 234, 204, ${0.06 * close})`);
        foldGrad.addColorStop(0.84, `rgba(42, 26, 14, ${0.18 * close})`);
        foldGrad.addColorStop(1, `rgba(20, 13, 8, ${0.38 * close})`);
        sg.fillStyle = foldGrad;
        sg.fillRect(-halfW * 1.35, topY - eyeH, halfW * 2.7, eyeH * 2.5);
        sg.restore();

        // 3. Real-Fur Lower Eyelid (crisp unstretched creamy under-eye fur!)
        if (close > 0.08) {
          sg.save();
          sg.beginPath();
          sg.moveTo(-halfW * 1.30, -0.6);
          sg.lineTo(-halfW * 1.04, -0.6);
          sg.quadraticCurveTo(0, cLower - 1.2, halfW * 1.04, -0.6);
          sg.lineTo(halfW * 1.30, -0.6);
          sg.lineTo(halfW * 1.30, botY + eyeH * 1.1);
          sg.lineTo(-halfW * 1.30, botY + eyeH * 1.1);
          sg.closePath();
          sg.clip();

          const loTexY = lowerMidY - 2;
          sg.drawImage(lidTex.loCanvas, -drawW * 0.5, loTexY, drawW, drawH);
          sg.restore();
        }

        // 4. Organic feline eyelid crease (tapers cleanly to transparent at both corners)
        const seamGrad = sg.createLinearGradient(-halfW * 0.96, 0, halfW * 0.96, 0);
        seamGrad.addColorStop(0, 'rgba(26, 17, 10, 0)');
        seamGrad.addColorStop(0.14, `rgba(26, 17, 10, ${0.38 + 0.30 * close})`);
        seamGrad.addColorStop(0.5, `rgba(22, 14, 8, ${0.48 + 0.36 * close})`);
        seamGrad.addColorStop(0.86, `rgba(26, 17, 10, ${0.38 + 0.30 * close})`);
        seamGrad.addColorStop(1, 'rgba(26, 17, 10, 0)');

        sg.save();
        sg.lineCap = 'round';
        sg.beginPath();
        sg.moveTo(-halfW * 0.95, 0.4);
        sg.quadraticCurveTo(0, cUpper + 1.0, halfW * 0.95, 0.4);
        sg.strokeStyle = seamGrad;
        sg.lineWidth = Math.max(2.8, eyeH * 0.09);
        sg.globalAlpha = 0.40;
        sg.filter = 'blur(1.4px)';
        sg.stroke();

        sg.filter = 'none';
        sg.globalAlpha = 1.0;
        sg.beginPath();
        sg.moveTo(-halfW * 0.92, 0.15);
        sg.quadraticCurveTo(0, cUpper + 0.3, halfW * 0.92, 0.15);
        sg.strokeStyle = seamGrad;
        sg.lineWidth = Math.max(1.3, eyeH * 0.042);
        sg.stroke();
        sg.restore();

        // 5. Soft feathered almond mask (destination-in with blur) — melts eyelid fur invisibly into brow & cheek!
        sg.globalCompositeOperation = 'destination-in';
        sg.filter = 'blur(4.2px)';
        sg.fillStyle = '#000';
        sg.beginPath();
        sg.moveTo(-halfW * 1.05, 0);
        sg.quadraticCurveTo(0, ctrlTopOpen * 1.02, halfW * 1.05, 0);
        sg.quadraticCurveTo(0, ctrlBotOpen * 1.02, -halfW * 1.05, 0);
        sg.closePath();
        sg.fill();
        sg.restore();

        // Composite the softly feathered eyelid onto the cat's face
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(angle);
        ctx.drawImage(sc, -scx, -scy);
        ctx.restore();
      }
    }

    drawFurSheen(ctx) {
      if (this.furTrails.length === 0) return;
      ctx.save();
      for (const tr of this.furTrails) {
        const a = tr.life * 0.14;
        ctx.save();
        ctx.translate(tr.x, tr.y);
        ctx.rotate(tr.angle);
        const grad = ctx.createRadialGradient(0, -5, 2, 0, 0, 44);
        grad.addColorStop(0, `rgba(255, 236, 205, ${a})`);
        grad.addColorStop(0.5, `rgba(92, 62, 34, ${a * 0.45})`);
        grad.addColorStop(1, 'rgba(92, 62, 34, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(0, 0, 46, 22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    drawHand(ctx) {
      if (this.hand.presence < 0.01 || !this.assets.hand) return;
      const cfg = POSES[this.poseKey];
      const img = this.assets.hand;
      const hScale = cfg.handScale * (1 - 0.055 * this.hand.press);
      const drawW = img.width * hScale;
      const drawH = img.height * hScale;

      // Fingertip / palm contact anchor inside hand-open.png (index/middle fingertips upper-left)
      const anchorX = drawW * 0.21;
      const anchorY = drawH * 0.13;

      const lift = (1 - this.hand.press) * 28;
      const hx = this.hand.x + lift * 0.55;
      const hy = this.hand.y - lift * 0.85;

      // 1. Soft dynamic cast shadow onto the cat's fur
      ctx.save();
      ctx.globalAlpha = this.hand.presence * (0.14 + 0.18 * this.hand.press);
      const shOffX = 10 + (1 - this.hand.press) * 26;
      const shOffY = 14 + (1 - this.hand.press) * 32;
      ctx.translate(hx + shOffX, hy + shOffY);
      ctx.rotate(this.hand.angle);
      const sgrad = ctx.createRadialGradient(drawW * 0.08, drawH * 0.08, 12, drawW * 0.12, drawH * 0.14, drawW * 0.36);
      sgrad.addColorStop(0, 'rgba(34, 22, 12, 0.65)');
      sgrad.addColorStop(1, 'rgba(34, 22, 12, 0)');
      ctx.fillStyle = sgrad;
      ctx.beginPath();
      ctx.ellipse(drawW * 0.08, drawH * 0.12, drawW * 0.34, drawH * 0.20, -0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 2. Photographic Overhead Hand
      ctx.save();
      ctx.globalAlpha = this.hand.presence;
      ctx.translate(hx, hy);
      ctx.rotate(this.hand.angle);
      // Slight gentle press foreshortening when stroking into the coat
      ctx.scale(1 + 0.025 * this.hand.press, 1 - 0.03 * this.hand.press);
      ctx.drawImage(img, -anchorX, -anchorY, drawW, drawH);
      ctx.restore();
    }

    drawParticles(ctx) {
      if (this.particles.length === 0) return;
      const dark = document.documentElement.dataset.theme === 'dark';
      ctx.save();
      for (const p of this.particles) {
        const alpha = Math.sin(p.life * Math.PI) * 0.55;
        ctx.fillStyle = dark ? `rgba(180, 217, 250, ${alpha})` : `rgba(224, 134, 92, ${alpha})`;
        const s = p.size * (0.7 + 0.35 * (1 - p.life));
        ctx.save();
        ctx.translate(p.x, p.y);
        // Minimal delicate heart silhouette
        ctx.beginPath();
        ctx.moveTo(0, s * 0.35);
        ctx.bezierCurveTo(-s, -s * 0.35, -s * 0.6, -s * 1.1, 0, -s * 0.45);
        ctx.bezierCurveTo(s * 0.6, -s * 1.1, s, -s * 0.35, 0, s * 0.35);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    render() {
      const ctx = this.ctx;
      const cfg = POSES[this.poseKey];
      const { body, tail } = this.getPoseAssets();
      if (!body || !this.assets.room) return;

      ctx.save();
      ctx.scale(this.view.scaleX, this.view.scaleY);

      // 1. Cozy Room Background
      if (this.poseKey === 'portrait' && this.portraitBgCanvas) {
        ctx.drawImage(this.portraitBgCanvas, 0, 0, STAGE_W, STAGE_H);
      } else {
        ctx.drawImage(this.assets.room, 0, 0, STAGE_W, STAGE_H);
      }

      // 2. Soft Contact Shadow underneath cat body & tail
      const r = this.bodyRect;
      ctx.save();
      const shX = r.x + r.w * 0.52;
      const shY = r.y + r.h * (0.55 + cfg.shadowOffsetY);
      const shRx = r.w * 0.48 * cfg.shadowScaleX;
      const shRy = r.h * 0.44 * cfg.shadowScaleY * (1 + 0.04 * this.hand.press);
      const shGrad = ctx.createRadialGradient(shX, shY, shRy * 0.15, shX, shY, Math.max(shRx, shRy));
      shGrad.addColorStop(0, 'rgba(40, 26, 15, 0.34)');
      shGrad.addColorStop(0.65, 'rgba(40, 26, 15, 0.16)');
      shGrad.addColorStop(1, 'rgba(40, 26, 15, 0)');
      ctx.fillStyle = shGrad;
      ctx.save();
      ctx.translate(shX, shY);
      ctx.scale(shRx / Math.max(shRx, shRy), shRy / Math.max(shRx, shRy));
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(shRx, shRy), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.restore();

      if (cfg.hasTail && tail) {
        this.tail.drawShadow(ctx);
      }

      // 3. Articulated Real Cat Tail (drawn slightly behind rump root so the fur seam melts seamlessly!)
      if (cfg.hasTail && tail) {
        this.tail.draw(ctx, tail);
      }

      // 4. Deformable Real Cat Body Mesh
      // Already computed in update(), before the attached tail's physics step
      const cols = this.cols;
      const rows = this.rows;
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const i00 = j * (cols + 1) + i;
          const i10 = i00 + 1;
          const i01 = i00 + (cols + 1);
          const i11 = i01 + 1;
          drawTexturedTriangle(ctx, body, this.meshVerts[i00], this.meshVerts[i10], this.meshVerts[i11]);
          drawTexturedTriangle(ctx, body, this.meshVerts[i00], this.meshVerts[i11], this.meshVerts[i01]);
        }
      }

      // 5. Portrait Happy Eyelid Squint & Directional Fur Nap Sheen
      this.drawPortraitEyelids(ctx);
      this.drawFurSheen(ctx);

      // 6. Subtle Floating Warmth Particles
      this.drawParticles(ctx);

      // 7. Realistic Overhead Petting Hand
      this.drawHand(ctx);

      // 8. Moonlight Night Mode Filter (multiply + soft dark screen lift)
      if (document.documentElement.dataset.theme === 'dark') {
        ctx.save();
        ctx.globalCompositeOperation = 'multiply';
        ctx.drawImage(this.moonCanvas, 0, 0, STAGE_W, STAGE_H);
        ctx.globalCompositeOperation = 'screen';
        ctx.fillStyle = '#070d19';
        ctx.fillRect(0, 0, STAGE_W, STAGE_H);
        ctx.restore();
      }

      ctx.restore();
    }

    loop(now) {
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.update(dt);
      this.render();
      requestAnimationFrame((t) => this.loop(t));
    }
  }

  new PetMyCatApp();
})();
