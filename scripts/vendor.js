// Prepares the speech-to-text runtime into src/renderer/vendor (generated; not committed to git):
//   - voice-worker.js : the Whisper worker, bundled with transformers.js into ONE self-contained file
//   - ort-wasm-simd-threaded.{mjs,wasm} : the ONNX WebAssembly runtime it loads at run time
// Runs automatically after `npm install`.
const fs = require('fs'); const path = require('path');
const root = path.join(__dirname, '..');
const out = path.join(root, 'src', 'renderer', 'vendor');
fs.mkdirSync(out, { recursive: true });

let ok = true;
for (const f of ['ort-wasm-simd-threaded.asyncify.mjs', 'ort-wasm-simd-threaded.asyncify.wasm']) {
  const s = path.join(root, 'node_modules', 'onnxruntime-web', 'dist', f);
  if (fs.existsSync(s)) fs.copyFileSync(s, path.join(out, f)); else { console.warn('vendor: missing', f); ok = false; }
}
try {
  require('esbuild').buildSync({
    entryPoints: [path.join(root, 'src', 'voice', 'voice-worker.src.js')],
    bundle: true, format: 'esm', platform: 'browser', target: 'chrome120', minify: true,
    outfile: path.join(out, 'voice-worker.js'), logLevel: 'warning',
    define: { 'process.env.NODE_ENV': '"production"' },
  });
} catch (e) { console.warn('vendor: bundling the voice worker failed:', e.message); ok = false; }
console.log(ok ? 'vendor: speech runtime ready' : 'vendor: incomplete (voice input will be unavailable)');
