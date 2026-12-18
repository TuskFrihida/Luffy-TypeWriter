'use strict';
/** Lightweight effects: speed-line bursts and canvas confetti. Nothing runs unless triggered. */
const Fx = (() => {
  const NS = 'http://www.w3.org/2000/svg';

  /** Manga-style radiating action lines + impact star, played once on `host` (an element). */
  function burst(host, { size = 84, colors = ['#C1443C', '#F4C542', '#171717'] } = {}) {
    if (!host) return;
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '-50 -50 100 100');
    svg.setAttribute('class', 'burst');
    svg.style.width = svg.style.height = `${size}px`;
    const n = 14;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.2;
      const r1 = 16 + Math.random() * 4;
      const r2 = 34 + Math.random() * 14;
      const l = document.createElementNS(NS, 'line');
      l.setAttribute('x1', Math.cos(a) * r1); l.setAttribute('y1', Math.sin(a) * r1);
      l.setAttribute('x2', Math.cos(a) * r2); l.setAttribute('y2', Math.sin(a) * r2);
      l.setAttribute('stroke', colors[i % colors.length]);
      l.setAttribute('stroke-width', i % 3 === 0 ? 4 : 2.6);
      l.setAttribute('stroke-linecap', 'round');
      svg.appendChild(l);
    }
    host.appendChild(svg);
    svg.addEventListener('animationend', () => svg.remove());
    setTimeout(() => svg.remove(), 900); // safety net if animations are disabled
  }

  /** Horizontal streaks that whip across a row. */
  function streaks(host) {
    if (!host) return;
    const s = document.createElement('div');
    s.className = 'streaks';
    for (let i = 0; i < 4; i++) {
      const b = document.createElement('i');
      b.style.top = `${12 + i * 22 + Math.random() * 8}%`;
      b.style.animationDelay = `${i * 30}ms`;
      b.style.width = `${40 + Math.random() * 40}%`;
      s.appendChild(b);
    }
    host.appendChild(s);
    setTimeout(() => s.remove(), 700);
  }

  let raf = 0;
  /** Confetti in the palette. Draws on `canvas` for `ms`, then clears and stops its own loop. */
  function confetti(canvas, ms = 3200) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth; const h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    const g = canvas.getContext('2d');
    g.scale(dpr, dpr);
    const colors = ['#F4C542', '#C1443C', '#FFD700', '#FF8080', '#4B91B8', '#F5EDE0'];
    const bits = [];
    for (let i = 0; i < 90; i++) {
      const fromLeft = i % 2 === 0;
      bits.push({
        x: fromLeft ? -10 : w + 10, y: h * (0.55 + Math.random() * 0.2),
        vx: (fromLeft ? 1 : -1) * (3 + Math.random() * 6), vy: -(7 + Math.random() * 9),
        r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4,
        w: 6 + Math.random() * 6, h: 3 + Math.random() * 5, c: colors[(Math.random() * colors.length) | 0],
        star: Math.random() < 0.18,
      });
    }
    const t0 = performance.now();
    cancelAnimationFrame(raf);
    const step = (now) => {
      const age = now - t0;
      g.clearRect(0, 0, w, h);
      for (const b of bits) {
        b.vy += 0.28; b.vx *= 0.992; b.x += b.vx; b.y += b.vy; b.r += b.vr;
        g.save();
        g.translate(b.x, b.y); g.rotate(b.r);
        g.globalAlpha = Math.max(0, Math.min(1, (ms - age) / 600));
        g.fillStyle = b.c; g.strokeStyle = '#171717'; g.lineWidth = 1.2;
        if (b.star) { // little four-point sparkle
          g.beginPath();
          for (let k = 0; k < 8; k++) { const rr = k % 2 ? 2.4 : 7; const a = (k / 8) * Math.PI * 2; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
          g.closePath(); g.fill(); g.stroke();
        } else { g.fillRect(-b.w / 2, -b.h / 2, b.w, b.h); g.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h); }
        g.restore();
      }
      if (age < ms) raf = requestAnimationFrame(step); else g.clearRect(0, 0, w, h);
    };
    raf = requestAnimationFrame(step);
  }
  function stopConfetti(canvas) {
    cancelAnimationFrame(raf);
    const g = canvas.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
  }

  return { burst, streaks, confetti, stopConfetti };
})();
