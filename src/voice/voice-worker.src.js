// Speech-to-text worker: Whisper running locally on WebAssembly (nothing is uploaded; only the
// one-time model download touches the network). Runs off the UI thread so the widget never freezes.
import { pipeline, env } from '@huggingface/transformers';

env.allowLocalModels = false;
env.useBrowserCache = true; // the model is cached in the app's profile after the first download
env.backends.onnx.wasm.wasmPaths = new URL('./', self.location.href).href;
env.backends.onnx.wasm.numThreads = Math.max(1, Math.min(4, (self.navigator.hardwareConcurrency || 2) - 1));

const MODELS = { tiny: 'onnx-community/whisper-tiny', base: 'onnx-community/whisper-base', small: 'onnx-community/whisper-small' };
let asr = null;
let loaded = '';

async function load(model, id) {
  if (asr && loaded === model) return;
  asr = null;
  const files = new Map();
  asr = await pipeline('automatic-speech-recognition', MODELS[model], {
    dtype: 'q8', // 8-bit weights: about half the download and much faster on CPU
    device: 'wasm',
    progress_callback: (p) => {
      if (p.status === 'progress' && p.total) {
        files.set(p.file, { loaded: p.loaded, total: p.total });
        let l = 0; let t = 0;
        for (const f of files.values()) { l += f.loaded; t += f.total; }
        self.postMessage({ id, type: 'progress', pct: t ? Math.round((l / t) * 100) : 0, mb: Math.round(t / 1e6) });
      }
    },
  });
  loaded = model;
}

self.onmessage = async ({ data }) => {
  const { id, type } = data;
  try {
    if (type === 'load') {
      await load(data.model, id);
      self.postMessage({ id, type: 'ready' });
    } else if (type === 'transcribe') {
      await load(data.model, id);
      const opts = { task: 'transcribe', chunk_length_s: 30, stride_length_s: 5 };
      if (data.lang && data.lang !== 'auto') opts.language = data.lang;
      const t0 = performance.now();
      const out = await asr(data.audio, opts);
      self.postMessage({ id, type: 'result', text: (out.text || '').trim(), ms: Math.round(performance.now() - t0) });
    }
  } catch (e) {
    self.postMessage({ id, type: 'error', message: String((e && e.message) || e) });
  }
};
