// Starts the packaged app (dist/win-unpacked) against a temp vault, attaches over the debugging port,
// creates + ticks a plan and confirms the speech-engine files shipped inside the package.
const { chromium } = require('playwright-core');
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
(async () => {
  const vault = fs.mkdtempSync(path.join(os.tmpdir(), 'pip-vault-')), ud = fs.mkdtempSync(path.join(os.tmpdir(), 'pip-ud-'));
  fs.writeFileSync(path.join(ud, 'config.json'), JSON.stringify({ vaultPath: vault, folder: 'Luffy-TypeWriter', tutorialDone: true }));
  const exe = path.join(__dirname, '..', 'dist', 'win-unpacked', 'Luffy-TypeWriter.exe');
  const child = spawn(exe, ['--remote-debugging-port=9444'], { env: { ...process.env, LUFFY_USER_DATA: ud }, stdio: 'ignore' });
  try {
    let browser;
    for (let i = 0; i < 30 && !browser; i++) { try { browser = await chromium.connectOverCDP('http://127.0.0.1:9444'); } catch { await new Promise((r) => setTimeout(r, 500)); } }
    const page = browser.contexts()[0].pages()[0];
    await page.waitForSelector('#editor');
    await page.fill('#editor', '# Packaged\n- [ ] works'); await page.click('#btn-load'); await page.waitForSelector('.task'); await page.click('.task'); await page.waitForTimeout(400);
    const side = JSON.parse(fs.readFileSync(path.join(vault, 'Luffy-TypeWriter', 'Plans', 'packaged.progress.json'), 'utf8'));
    const files = await page.evaluate(() => Promise.all(['vendor/voice-worker.js', 'vendor/ort-wasm-simd-threaded.asyncify.wasm', 'vendor/ort-wasm-simd-threaded.asyncify.mjs'].map((f) => fetch(f).then((r) => r.status))));
    console.log('title:', await page.title(), '| origin:', await page.evaluate(() => location.origin), '| voice files:', files.join(','));
    console.log(side.tasks[0].done && files.every((s) => s === 200) ? 'PACKAGED APP OK' : 'PACKAGED APP FAILED');
    await browser.close();
  } finally { child.kill(); }
})().catch((e) => { console.error('FAILED', e.message); process.exit(1); });
