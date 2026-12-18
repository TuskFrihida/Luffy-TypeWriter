'use strict';
/**
 * Original synthesized sound effects (Web Audio, no asset files, nothing borrowed).
 * The AudioContext is created lazily on first use (a click/keypress), and every call is a
 * no-op while muted.
 */
const Sfx = (() => {
  let ctx = null;
  let master = null;
  let noiseBuf = null;
  const api = { enabled: true };

  function ready() {
    if (!api.enabled) return false;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.32;
      const comp = ctx.createDynamicsCompressor();
      master.connect(comp); comp.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
    return true;
  }

  function tone(t, { f = 440, f2 = null, dur = 0.12, type = 'sine', vol = 0.4, attack = 0.005 }) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  function noise(t, { dur = 0.06, f = 2000, f2 = null, q = 1, vol = 0.3, type = 'bandpass' }) {
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    const flt = ctx.createBiquadFilter();
    flt.type = type; flt.Q.value = q;
    flt.frequency.setValueAtTime(f, t);
    if (f2) flt.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(flt); flt.connect(g); g.connect(master);
    s.start(t, Math.random() * 0.2); s.stop(t + dur + 0.02);
  }

  /** One typewriter key strike. */
  function clack(t, v = 1) {
    noise(t, { dur: 0.03, f: 2400 + Math.random() * 900, q: 0.8, vol: 0.28 * v });
    tone(t, { f: 150 + Math.random() * 30, f2: 70, dur: 0.05, type: 'triangle', vol: 0.3 * v });
  }

  api.print = () => { // paper feeding in: run of keys + carriage bell
    if (!ready()) return;
    const t = ctx.currentTime;
    for (let i = 0; i < 7; i++) clack(t + i * 0.06 + Math.random() * 0.012, 0.6 + Math.random() * 0.4);
    noise(t + 0.45, { dur: 0.22, f: 500, f2: 3000, q: 0.7, vol: 0.12 }); // paper whoosh
    tone(t + 0.5, { f: 1760, dur: 0.5, vol: 0.14 }); tone(t + 0.5, { f: 2637, dur: 0.35, vol: 0.05 });
  };
  api.check = () => { // quick "whip + pop + sparkle"
    if (!ready()) return;
    const t = ctx.currentTime;
    noise(t, { dur: 0.14, f: 500, f2: 5000, q: 1.2, vol: 0.22 });
    tone(t, { f: 260, f2: 880, dur: 0.1, type: 'square', vol: 0.12 });
    tone(t + 0.09, { f: 660, f2: 440, dur: 0.07, type: 'sine', vol: 0.3 });
    tone(t + 0.13, { f: 988, dur: 0.1, type: 'triangle', vol: 0.22 });
    tone(t + 0.2, { f: 1480, dur: 0.16, type: 'triangle', vol: 0.2 });
  };
  api.uncheck = () => {
    if (!ready()) return;
    const t = ctx.currentTime;
    tone(t, { f: 520, f2: 300, dur: 0.14, type: 'sine', vol: 0.18 });
    tone(t + 0.06, { f: 390, f2: 240, dur: 0.12, type: 'sine', vol: 0.1 });
  };
  api.stamp = () => {
    if (!ready()) return;
    const t = ctx.currentTime;
    tone(t, { f: 110, f2: 45, dur: 0.22, type: 'sine', vol: 0.6 });
    noise(t, { dur: 0.05, f: 1200, q: 0.6, vol: 0.3 });
  };
  api.pop = () => {
    if (!ready()) return;
    tone(ctx.currentTime, { f: 600, f2: 900, dur: 0.06, type: 'sine', vol: 0.18 });
  };
  api.error = () => {
    if (!ready()) return;
    const t = ctx.currentTime;
    tone(t, { f: 220, dur: 0.09, type: 'square', vol: 0.1 });
    tone(t + 0.11, { f: 165, dur: 0.14, type: 'square', vol: 0.1 });
  };
  api.fanfare = () => { // short original adventure-style brass-ish flourish
    if (!ready()) return;
    const t = ctx.currentTime;
    const n = (time, f, dur, vol = 0.16) => {
      tone(time, { f, dur, type: 'sawtooth', vol: vol * 0.55 });
      tone(time, { f: f * 2, dur, type: 'square', vol: vol * 0.25 });
      tone(time, { f: f / 2, dur: dur * 1.1, type: 'triangle', vol: vol * 0.6 });
    };
    // C  E  G  C^  . G  C^  E^----
    [[523, 0], [659, 0.1], [784, 0.2], [1047, 0.3]].forEach(([f, d]) => n(t + d, f, 0.11));
    n(t + 0.5, 784, 0.12); n(t + 0.62, 1047, 0.12);
    n(t + 0.76, 1319, 0.7, 0.2); n(t + 0.76, 1047, 0.7, 0.14); n(t + 0.76, 784, 0.7, 0.12);
    noise(t + 0.76, { dur: 0.6, f: 7000, q: 0.5, vol: 0.12, type: 'highpass' }); // cymbal shimmer
    tone(t + 0.76, { f: 98, f2: 60, dur: 0.4, type: 'sine', vol: 0.5 });
  };

  return api;
})();
