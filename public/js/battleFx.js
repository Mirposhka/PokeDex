// Lightweight Canvas 2D move VFX, Pokeball send-out, & Web Audio retro SFX for /battle.
// Zero dependencies, 0% idle CPU (RAF runs only during active battle animations).
(function () {
  'use strict';

  const TYPE_COLORS = {
    normal: ['#a8a77a', '#f5f5dc'],
    fire: ['#f97316', '#fde047'],
    water: ['#3b82f6', '#bae6fd'],
    electric: ['#eab308', '#fef9c3'],
    grass: ['#22c55e', '#bbf7d0'],
    ice: ['#38bdf8', '#e0f2fe'],
    fighting: ['#dc2626', '#fca5a5'],
    poison: ['#a855f7', '#e9d5ff'],
    ground: ['#d97706', '#fde68a'],
    flying: ['#60a5fa', '#e0f2fe'],
    psychic: ['#ec4899', '#fbcfe8'],
    bug: ['#84cc16', '#ecfccb'],
    rock: ['#a16207', '#fef3c7'],
    ghost: ['#6366f1', '#c7d2fe'],
    dragon: ['#4f46e5', '#a5b4fc'],
    dark: ['#334155', '#94a3b8'],
    steel: ['#64748b', '#e2e8f0'],
    fairy: ['#f472b6', '#fce7f3']
  };

  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let audioCtx = null;
  function getCtx() {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) {
      return null;
    }
    if (!audioCtx) {
      audioCtx = new Ctor();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function tone(
    ctx,
    { type = 'triangle', startFreq, endFreq, start = 0, dur = 0.12, gain = 0.12 }
  ) {
    const now = ctx.currentTime + start;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function noiseBurst(ctx, { start = 0, dur = 0.09, gain = 0.1, freq = 900 }) {
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const g = ctx.createGain();
    const now = ctx.currentTime + start;
    g.gain.setValueAtTime(gain, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(ctx.destination);
    src.start(now);
  }

  function playSound(kind, muted) {
    if (muted) {
      return;
    }
    try {
      const ctx = getCtx();
      if (!ctx) {
        return;
      }
      if (kind === 'charge') {
        tone(ctx, { type: 'sine', startFreq: 220, endFreq: 540, dur: 0.13, gain: 0.07 });
      } else if (kind === 'sendout') {
        tone(ctx, { type: 'sine', startFreq: 380, endFreq: 760, dur: 0.12, gain: 0.09 });
        tone(ctx, {
          type: 'triangle',
          startFreq: 660,
          endFreq: 980,
          start: 0.08,
          dur: 0.1,
          gain: 0.07
        });
      } else if (kind === 'hit') {
        noiseBurst(ctx, { dur: 0.09, gain: 0.13, freq: 700 });
        tone(ctx, { type: 'sawtooth', startFreq: 190, endFreq: 65, dur: 0.11, gain: 0.11 });
      } else if (kind === 'se') {
        noiseBurst(ctx, { dur: 0.14, gain: 0.16, freq: 1200 });
        tone(ctx, { type: 'square', startFreq: 340, endFreq: 120, dur: 0.12, gain: 0.11 });
        tone(ctx, {
          type: 'square',
          startFreq: 520,
          endFreq: 780,
          start: 0.07,
          dur: 0.13,
          gain: 0.09
        });
      } else if (kind === 'crit') {
        noiseBurst(ctx, { dur: 0.16, gain: 0.18, freq: 1500 });
        tone(ctx, { type: 'square', startFreq: 640, endFreq: 1120, dur: 0.1, gain: 0.11 });
        tone(ctx, {
          type: 'sawtooth',
          startFreq: 240,
          endFreq: 60,
          start: 0.05,
          dur: 0.18,
          gain: 0.14
        });
      } else if (kind === 'resisted') {
        tone(ctx, { type: 'triangle', startFreq: 140, endFreq: 80, dur: 0.1, gain: 0.09 });
      } else if (kind === 'miss') {
        tone(ctx, { type: 'sine', startFreq: 300, endFreq: 160, dur: 0.14, gain: 0.06 });
      } else if (kind === 'faint') {
        tone(ctx, { type: 'sawtooth', startFreq: 320, endFreq: 55, dur: 0.36, gain: 0.1 });
      } else if (kind === 'win') {
        [523, 659, 784, 1046].forEach((f, i) =>
          tone(ctx, {
            type: 'triangle',
            startFreq: f,
            endFreq: f * 1.02,
            start: i * 0.09,
            dur: 0.16,
            gain: 0.09
          })
        );
      }
    } catch {
      // audio unavailable
    }
  }

  function prepCanvas(canvas) {
    const rect = canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, rect };
  }

  function centerInArena(el, arenaRect) {
    const r = el.getBoundingClientRect();
    return {
      x: r.left - arenaRect.left + r.width / 2,
      y: r.top - arenaRect.top + r.height / 2
    };
  }

  function drawPokeball(ctx, x, y, r, angle) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.arc(0, 0, r, Math.PI, 0);
    ctx.fillStyle = '#dc2626';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#18181b';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-r, 0);
    ctx.lineTo(r, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function playSendout({ canvas, targets = [] }) {
    if (reducedMotion() || !canvas || !targets.length) {
      return Promise.resolve();
    }
    const { ctx, rect } = prepCanvas(canvas);
    const items = targets
      .filter((t) => t?.el)
      .map((t) => {
        const dest = centerInArena(t.el, rect);
        const startX = t.fromLeft
          ? Math.max(16, dest.x - 130)
          : Math.min(rect.width - 16, dest.x + 130);
        return { startX, startY: dest.y + 18, dest };
      });
    if (!items.length) {
      return Promise.resolve();
    }

    const TOTAL_MS = 440;
    const POP_AT = 0.52;
    const startTs = performance.now();

    return new Promise((resolve) => {
      function frame(now) {
        const p = Math.min(1, (now - startTs) / TOTAL_MS);
        ctx.clearRect(0, 0, rect.width, rect.height);

        items.forEach(({ startX, startY, dest }) => {
          if (p < POP_AT) {
            const tp = p / POP_AT;
            const x = startX + (dest.x - startX) * tp;
            const y = startY + (dest.y - startY) * tp - Math.sin(tp * Math.PI) * 58;
            drawPokeball(ctx, x, y, 12, tp * Math.PI * 3.5);
          } else {
            const bp = (p - POP_AT) / (1 - POP_AT);
            ctx.save();
            const grad = ctx.createRadialGradient(
              dest.x,
              dest.y,
              2,
              dest.x,
              dest.y,
              68 * (0.4 + bp)
            );
            grad.addColorStop(0, `rgba(255, 255, 255, ${(1 - bp) * 0.95})`);
            grad.addColorStop(0.5, `rgba(56, 189, 248, ${(1 - bp) * 0.55})`);
            grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(dest.x, dest.y, 72, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 4 * (1 - bp);
            ctx.globalAlpha = 1 - bp;
            ctx.beginPath();
            ctx.arc(dest.x, dest.y, 14 + bp * 54, 0, Math.PI * 2);
            ctx.stroke();

            for (let i = 0; i < 8; i++) {
              const ang = (Math.PI * 2 * i) / 8 + bp * 0.5;
              const d = 14 + bp * 52;
              ctx.beginPath();
              ctx.moveTo(dest.x + Math.cos(ang) * (d * 0.55), dest.y + Math.sin(ang) * (d * 0.55));
              ctx.lineTo(dest.x + Math.cos(ang) * d, dest.y + Math.sin(ang) * d);
              ctx.stroke();
            }
            ctx.restore();
          }
        });

        if (p < 1) {
          requestAnimationFrame(frame);
        } else {
          ctx.clearRect(0, 0, rect.width, rect.height);
          resolve();
        }
      }
      requestAnimationFrame(frame);
    });
  }

  function playMove({
    canvas,
    fromEl,
    toEl,
    move,
    eff = 1,
    crit = false,
    muted = false,
    onImpact
  }) {
    if (reducedMotion() || !canvas || !fromEl || !toEl) {
      if (onImpact) {
        onImpact();
      }
      return Promise.resolve();
    }

    const { ctx, rect: arenaRect } = prepCanvas(canvas);
    const from = centerInArena(fromEl, arenaRect);
    const to = centerInArena(toEl, arenaRect);
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const baseAngle = Math.atan2(dy, dx);
    const mType = move?.type || 'normal';
    const [c1, c2] = TYPE_COLORS[mType] || TYPE_COLORS.normal;
    const isPhysical = move?.cls === 'Physical';

    playSound('charge', muted);

    const particleCount = crit ? 32 : eff >= 2 ? 24 : 16;
    const sparks = Array.from({ length: particleCount }, (_, i) => {
      const ang = (Math.PI * 2 * i) / particleCount + (Math.random() - 0.5) * 0.45;
      const spd = 48 + Math.random() * (crit ? 110 : 80);
      return {
        ang,
        spd,
        size: 3.2 + Math.random() * 5,
        color: i % 2 === 0 ? c1 : c2
      };
    });

    const motes = Array.from({ length: 14 }, (_, i) => ({
      offset: i * 0.032,
      spread: (Math.random() - 0.5) * 34,
      spin: (i % 2 === 0 ? 1 : -1) * (3 + Math.random() * 4),
      size: 6 + Math.random() * 8,
      color: i % 2 === 0 ? c1 : c2
    }));

    const TOTAL_MS = 640;
    const CHARGE_END = 0.24;
    const IMPACT_AT = 0.52;
    let impactFired = false;
    const startTs = performance.now();

    return new Promise((resolve) => {
      function frame(now) {
        const p = Math.min(1, (now - startTs) / TOTAL_MS);
        ctx.clearRect(0, 0, arenaRect.width, arenaRect.height);

        if (p >= IMPACT_AT && !impactFired) {
          impactFired = true;
          if (onImpact) {
            onImpact();
          }
        }

        // Phase 1: Attacker wind-up aura & converging charge motes
        if (p <= CHARGE_END + 0.08) {
          const cp = Math.min(1, p / CHARGE_END);
          ctx.save();
          ctx.strokeStyle = c1;
          ctx.lineWidth = 3 * (1 - cp * 0.4);
          ctx.globalAlpha = Math.sin(cp * Math.PI) * 0.8;
          ctx.beginPath();
          ctx.ellipse(from.x, from.y + 36, 22 + cp * 26, 7 + cp * 7, 0, 0, Math.PI * 2);
          ctx.stroke();

          for (let i = 0; i < 6; i++) {
            const a = (Math.PI * 2 * i) / 6 + cp * 2.4;
            const rad = 42 * (1 - cp * 0.72);
            ctx.fillStyle = i % 2 === 0 ? c1 : c2;
            ctx.beginPath();
            ctx.arc(from.x + Math.cos(a) * rad, from.y + Math.sin(a) * rad, 3.8, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }

        // Phase 2: Elemental or Physical Attack Travel
        if (isPhysical) {
          if (p >= 0.14 && p <= 0.62) {
            const tp = Math.min(1, (p - 0.14) / 0.38);
            ctx.save();
            [-10, 0, 10].forEach((perp, idx) => {
              const nx = -Math.sin(baseAngle) * perp;
              const ny = Math.cos(baseAngle) * perp;
              ctx.strokeStyle = idx === 1 ? c2 : c1;
              ctx.lineWidth = idx === 1 ? 6 : 3.5;
              ctx.lineCap = 'round';
              ctx.globalAlpha = (1 - tp * 0.65) * 0.85;
              ctx.beginPath();
              ctx.moveTo(
                from.x + nx + dx * Math.max(0, tp - 0.35),
                from.y + ny + dy * Math.max(0, tp - 0.35)
              );
              ctx.lineTo(from.x + nx + dx * tp, from.y + ny + dy * tp);
              ctx.stroke();
            });
            ctx.restore();
          }
          // Crossed X-claw / impact slash on target
          if (p >= 0.44 && p <= 0.88) {
            const sp = (p - 0.44) / 0.44;
            const reach = 38 * Math.min(1, sp * 2.4);
            ctx.save();
            ctx.lineCap = 'round';
            ctx.globalAlpha = Math.sin(sp * Math.PI);
            [
              [-1, -1, 1, 1],
              [1, -1, -1, 1]
            ].forEach(([sx, sy, ex, ey], idx) => {
              ctx.strokeStyle = idx === 0 ? c1 : c2;
              ctx.lineWidth = crit ? 8 : 6;
              ctx.beginPath();
              ctx.moveTo(to.x + sx * 30, to.y + sy * 30);
              ctx.lineTo(to.x + sx * 30 + ex * reach * 1.55, to.y + sy * 30 + ey * reach * 1.55);
              ctx.stroke();
            });
            ctx.restore();
          }
        } else if (mType === 'electric') {
          // Twin jagged lightning bolts + static cage around defender
          if (p >= 0.16 && p <= 0.76) {
            const reach = Math.min(1, (p - 0.16) / 0.34);
            ctx.save();
            ctx.globalAlpha = p < 0.6 ? 0.96 : 1 - (p - 0.6) / 0.16;
            ctx.lineJoin = 'round';
            ctx.lineCap = 'round';
            for (let b = 0; b < 2; b++) {
              const segs = 8;
              ctx.beginPath();
              ctx.moveTo(from.x, from.y);
              for (let i = 1; i <= segs; i++) {
                const t = (i / segs) * reach;
                const jit = i === segs ? 0 : (Math.random() - 0.5) * (b === 0 ? 38 : 24);
                ctx.lineTo(from.x + dx * t + jit, from.y + dy * t - jit * 0.7);
              }
              ctx.strokeStyle = b === 0 ? c1 : c2;
              ctx.lineWidth = b === 0 ? 8 : 3.5;
              ctx.stroke();
            }
            ctx.restore();
          }
        } else if (['dragon', 'steel', 'normal'].includes(mType)) {
          // High-energy laser beam + plasma sheath
          if (p >= 0.18 && p <= 0.78) {
            const bp = (p - 0.18) / 0.6;
            const reach = Math.min(1, bp * 2.2);
            const fade = bp < 0.65 ? 1 : 1 - (bp - 0.65) / 0.35;
            ctx.save();
            ctx.lineCap = 'round';
            ctx.globalAlpha = fade * 0.55;
            ctx.strokeStyle = c1;
            ctx.lineWidth = 22 + Math.sin(bp * 24) * 5;
            ctx.beginPath();
            ctx.moveTo(from.x, from.y);
            ctx.lineTo(from.x + dx * reach, from.y + dy * reach);
            ctx.stroke();

            ctx.globalAlpha = fade * 0.95;
            ctx.strokeStyle = c2;
            ctx.lineWidth = 8;
            ctx.stroke();
            ctx.restore();
          }
        } else if (['rock', 'ground'].includes(mType)) {
          // Sequential seismic earth pillars erupting toward target
          if (p >= 0.16 && p <= 0.82) {
            const steps = 6;
            for (let i = 0; i < steps; i++) {
              const sp = (p - 0.16 - i * 0.055) / 0.28;
              if (sp <= 0 || sp >= 1) {
                continue;
              }
              const t = (i + 1) / steps;
              const px = from.x + dx * t;
              const py = from.y + dy * t + 26;
              const h = Math.sin(sp * Math.PI) * (26 + i * 5);
              ctx.save();
              ctx.fillStyle = i % 2 === 0 ? c1 : c2;
              ctx.strokeStyle = '#18181b';
              ctx.lineWidth = 1.6;
              ctx.globalAlpha = Math.sin(sp * Math.PI);
              ctx.beginPath();
              ctx.moveTo(px - 14, py);
              ctx.lineTo(px - 6, py - h);
              ctx.lineTo(px + 7, py - h * 0.88);
              ctx.lineTo(px + 14, py);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
              ctx.restore();
            }
          }
        } else if (['psychic', 'ghost', 'fairy', 'dark'].includes(mType)) {
          // Hypnotic warp rings travelling & twisting to defender
          if (p >= 0.14 && p <= 0.78) {
            for (let i = 0; i < 5; i++) {
              const rp = (p - 0.14 - i * 0.065) / 0.42;
              if (rp <= 0 || rp >= 1) {
                continue;
              }
              const rx = from.x + dx * rp;
              const ry = from.y + dy * rp;
              ctx.save();
              ctx.translate(rx, ry);
              ctx.rotate(baseAngle + rp * 2);
              ctx.strokeStyle = i % 2 === 0 ? c1 : c2;
              ctx.lineWidth = 4;
              ctx.globalAlpha = 1 - rp * 0.85;
              ctx.beginPath();
              ctx.ellipse(0, 0, 10 + rp * 24, 18 + rp * 30, 0, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }
          }
        } else {
          // Tailored elemental stream: Fire cones, Razor Leaves (grass), Ice diamonds, Water/Poison/Bug bursts
          ctx.save();
          motes.forEach((o) => {
            const tp = (p - 0.14 - o.offset) / 0.42;
            if (tp <= 0 || tp >= 1) {
              return;
            }
            const ox = from.x + dx * tp;
            const oy =
              from.y +
              dy * tp +
              Math.sin(tp * Math.PI) * o.spread -
              (mType === 'fire' ? tp * tp * 18 : 0);
            ctx.save();
            ctx.translate(ox, oy);
            ctx.rotate(baseAngle + tp * o.spin);
            ctx.globalAlpha = Math.sin(tp * Math.PI) * 0.94;
            ctx.fillStyle = o.color;
            if (mType === 'grass') {
              // Spinning razor leaf blade
              ctx.beginPath();
              ctx.ellipse(0, 0, o.size * 1.45, o.size * 0.5, 0, 0, Math.PI * 2);
              ctx.fill();
            } else if (mType === 'ice') {
              // Crystalline diamond shard
              const s = o.size * 1.15;
              ctx.beginPath();
              ctx.moveTo(s, 0);
              ctx.lineTo(0, s * 0.55);
              ctx.lineTo(-s, 0);
              ctx.lineTo(0, -s * 0.55);
              ctx.closePath();
              ctx.fill();
            } else {
              const r =
                mType === 'fire' ? o.size * (0.55 + tp * 1.05) : o.size * (0.65 + tp * 0.55);
              ctx.beginPath();
              ctx.arc(0, 0, r, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          });
          ctx.restore();
        }

        // Phase 3: Impact flash, shockwave rings & burst particles
        if (p >= IMPACT_AT && eff > 0) {
          const ip = (p - IMPACT_AT) / (1 - IMPACT_AT);
          ctx.save();

          if ((crit || eff >= 2) && ip < 0.28) {
            const flashAlpha = (1 - ip / 0.28) * (crit ? 0.34 : 0.22);
            ctx.fillStyle = crit ? '#fef08a' : c2;
            ctx.globalAlpha = flashAlpha;
            ctx.fillRect(0, 0, arenaRect.width, arenaRect.height);
          }

          // Dual expanding shockwaves
          [1, 0.62].forEach((scale, idx) => {
            ctx.strokeStyle = crit ? '#facc15' : idx === 0 ? c1 : c2;
            ctx.lineWidth = (crit ? 6.5 : 4.5) * (1 - ip);
            ctx.globalAlpha = 1 - ip;
            ctx.beginPath();
            ctx.arc(to.x, to.y, (12 + ip * (crit ? 78 : 56)) * scale, 0, Math.PI * 2);
            ctx.stroke();
          });

          // Ice frost spikes on impact
          if (mType === 'ice') {
            ctx.strokeStyle = c2;
            ctx.lineWidth = 3 * (1 - ip);
            for (let i = 0; i < 6; i++) {
              const a = (Math.PI * 2 * i) / 6;
              ctx.beginPath();
              ctx.moveTo(to.x, to.y);
              ctx.lineTo(to.x + Math.cos(a) * (18 + ip * 48), to.y + Math.sin(a) * (18 + ip * 48));
              ctx.stroke();
            }
          }

          sparks.forEach((s) => {
            const dist = s.spd * ip;
            const sx = to.x + Math.cos(s.ang) * dist;
            const sy = to.y + Math.sin(s.ang) * dist + ip * ip * 18;
            ctx.fillStyle = crit && Math.random() > 0.5 ? '#fde047' : s.color;
            ctx.globalAlpha = 1 - ip;
            ctx.beginPath();
            ctx.arc(sx, sy, s.size * (1 - ip * 0.5), 0, Math.PI * 2);
            ctx.fill();
          });
          ctx.restore();
        }

        if (p < 1) {
          requestAnimationFrame(frame);
        } else {
          ctx.clearRect(0, 0, arenaRect.width, arenaRect.height);
          resolve();
        }
      }

      requestAnimationFrame(frame);
    });
  }

  function playVictory({ canvas }) {
    if (reducedMotion() || !canvas) {
      return Promise.resolve();
    }
    const { ctx, rect } = prepCanvas(canvas);
    const palette = ['#facc15', '#ef4444', '#38bdf8', '#4ade80', '#f472b6', '#a855f7'];
    const pieces = Array.from({ length: 42 }, (_, i) => ({
      x: rect.width * (0.15 + Math.random() * 0.7),
      y: rect.height * 0.45,
      vx: (Math.random() - 0.5) * 260,
      vy: -110 - Math.random() * 170,
      rot: Math.random() * Math.PI,
      vrot: (Math.random() - 0.5) * 8,
      w: 6 + Math.random() * 5,
      color: palette[i % palette.length]
    }));

    const TOTAL_MS = 920;
    const startTs = performance.now();
    return new Promise((resolve) => {
      function frame(now) {
        const dt = (now - startTs) / 1000;
        const p = Math.min(1, (now - startTs) / TOTAL_MS);
        ctx.clearRect(0, 0, rect.width, rect.height);
        pieces.forEach((c) => {
          const x = c.x + c.vx * dt;
          const y = c.y + c.vy * dt + 290 * dt * dt;
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(c.rot + c.vrot * dt);
          ctx.globalAlpha = 1 - Math.max(0, (p - 0.6) / 0.4);
          ctx.fillStyle = c.color;
          ctx.fillRect(-c.w / 2, -c.w * 0.35, c.w, c.w * 0.7);
          ctx.restore();
        });
        if (p < 1) {
          requestAnimationFrame(frame);
        } else {
          ctx.clearRect(0, 0, rect.width, rect.height);
          resolve();
        }
      }
      requestAnimationFrame(frame);
    });
  }

  window.BattleFX = { playMove, playSendout, playVictory, playSound };
})();
