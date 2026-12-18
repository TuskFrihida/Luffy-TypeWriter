// Real end-to-end speech test: a synthesized voice is fed in as the "microphone".
//   node test/voice-check.js <path-to-wav> [tiny|base] [lang]
const { launch, tmp } = require('./e2e-helpers');
(async () => {
  const [wav, model = 'tiny', lang = 'en'] = process.argv.slice(2);
  const vault = tmp('pip-vault-');
  const { app, page } = await launch({ vault, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wav}`] });
  page.on('console', (m) => console.log('  [page]', m.text().slice(0, 200)));
  page.on('pageerror', (e) => console.log('  [pageerror]', e.message));
  console.log('crossOriginIsolated:', await page.evaluate(() => crossOriginIsolated), '| origin:', await page.evaluate(() => location.origin));
  await page.evaluate(() => Voice.start(() => {}));
  await page.waitForTimeout(9000);
  const t0 = Date.now();
  const r = await page.evaluate(async ([model, lang]) => {
    const { audio, seconds } = await Voice.stop();
    let last = -1;
    const out = await Voice.transcribe(audio, { model, lang }, (p) => { if (p.pct !== last && p.pct % 25 === 0) { last = p.pct; console.log('download', p.pct + '% of ' + p.mb + 'MB'); } });
    return { seconds: +seconds.toFixed(1), ...out };
  }, [model, lang]);
  console.log('RESULT', JSON.stringify(r), 'total ms', Date.now() - t0);
  await app.close();
})().catch((e) => { console.error('FAILED', e.message); process.exit(1); });
