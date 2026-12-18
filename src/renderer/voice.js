'use strict';
/**
 * Voice input: record from the microphone, convert to 16 kHz mono, and have the worker turn it into text.
 * Audio never leaves the machine and is never written to disk; only the transcript is used.
 */
const Voice = (() => {
  const MAX_MS = 120000; // a memo is capped at 2 minutes
  let worker = null;
  let seq = 0;
  const waiting = new Map();
  let stream = null; let recorder = null; let chunks = []; let ctx = null; let analyser = null; let timer = 0;

  function getWorker() {
    if (worker) return worker;
    worker = new Worker('vendor/voice-worker.js', { type: 'module' });
    worker.onmessage = ({ data }) => {
      const w = waiting.get(data.id);
      if (!w) return;
      if (data.type === 'progress') w.onProgress && w.onProgress(data);
      else { waiting.delete(data.id); data.type === 'error' ? w.reject(new Error(data.message)) : w.resolve(data); }
    };
    worker.onerror = (e) => { for (const w of waiting.values()) w.reject(new Error(e.message || 'Speech engine failed to start')); waiting.clear(); worker = null; };
    return worker;
  }
  function call(msg, onProgress, transfer = []) {
    return new Promise((resolve, reject) => {
      const id = ++seq;
      waiting.set(id, { resolve, reject, onProgress });
      getWorker().postMessage({ id, ...msg }, transfer);
    });
  }

  /** Download/prepare the model (cached after the first time). */
  const prepare = (model, onProgress) => call({ type: 'load', model }, onProgress);

  /** Begin recording. `onLevel(0..1)` is called ~20x/second for the meter. */
  async function start(onLevel) {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    ctx = new AudioContext();
    const src = ctx.createMediaStreamSource(stream);
    analyser = ctx.createAnalyser(); analyser.fftSize = 512;
    src.connect(analyser);
    const buf = new Uint8Array(analyser.fftSize);
    timer = setInterval(() => {
      analyser.getByteTimeDomainData(buf);
      let peak = 0; for (const v of buf) peak = Math.max(peak, Math.abs(v - 128));
      onLevel && onLevel(Math.min(1, peak / 60));
    }, 50);
    chunks = [];
    recorder = new MediaRecorder(stream);
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    recorder.start(250);
  }

  function release() {
    clearInterval(timer);
    if (stream) stream.getTracks().forEach((t) => t.stop());
    if (ctx && ctx.state !== 'closed') ctx.close();
    stream = null; ctx = null; recorder = null; analyser = null;
  }
  function cancel() { try { recorder && recorder.state !== 'inactive' && recorder.stop(); } catch { /* ignore */ } chunks = []; release(); }

  /** Stop and return mono Float32 PCM at 16 kHz (what Whisper expects), plus its length in seconds. */
  async function stop() {
    const rec = recorder;
    if (!rec) throw new Error('Not recording');
    const done = new Promise((r) => { rec.onstop = r; });
    rec.stop(); await done;
    release();
    const blob = new Blob(chunks, { type: rec.mimeType });
    chunks = [];
    return decode(await blob.arrayBuffer());
  }

  async function decode(arrayBuffer) {
    const ac = new AudioContext();
    const decoded = await ac.decodeAudioData(arrayBuffer);
    await ac.close();
    const length = Math.max(1, Math.ceil(decoded.duration * 16000));
    const off = new OfflineAudioContext(1, length, 16000);
    const s = off.createBufferSource(); s.buffer = decoded; s.connect(off.destination); s.start();
    const out = await off.startRendering();
    return { audio: out.getChannelData(0).slice(), seconds: decoded.duration };
  }

  /** audio: Float32Array (16 kHz mono). Resolves { text, ms }. */
  const transcribe = (audio, { model = 'base', lang = 'auto' } = {}, onProgress) =>
    call({ type: 'transcribe', audio, model, lang }, onProgress, [audio.buffer]);

  /** Turn a spoken transcript into plan lines: one "- [ ] task" per sentence. */
  function toTasks(text) {
    const parts = text.replace(/\s+/g, ' ').trim().split(/(?<=[.!?؟。])\s+|\s*;\s*|\n+/).map((x) => x.replace(/[.!?؟。]+$/, '').trim()).filter(Boolean);
    return parts.map((p) => `- [ ] ${p.charAt(0).toUpperCase()}${p.slice(1)}`);
  }

  return { MAX_MS, prepare, start, stop, cancel, transcribe, toTasks, get recording() { return !!recorder; } };
})();
