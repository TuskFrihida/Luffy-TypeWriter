'use strict';
/**
 * End-to-end acceptance run against the real Electron app, using a temp vault and temp userData.
 *   node test/e2e.js [screenshotDir]
 */
const fs = require('node:fs');
const path = require('node:path');
const { launch, tmp, bounds } = require('./e2e-helpers');

const shots = process.argv[2];
let pass = 0; const failures = [];
const ok = (cond, msg) => { if (cond) { pass++; console.log('  PASS', msg); } else { failures.push(msg); console.log('  FAIL', msg); } };
const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), `${msg}${JSON.stringify(a) === JSON.stringify(b) ? '' : `  (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`}`);
const shot = async (page, name) => { if (shots) await page.screenshot({ path: path.join(shots, `${name}.png`) }); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const section = (t) => console.log(`\n== ${t}`);

const PLAN = `# Today's Plan

## University
- [ ] Review lecture notes
- [ ] Finish network assignment

## AI & Development
- [ ] Work on my project
- [ ] Study an AI research paper

## Personal
- [ ] Exercise
- [ ] Read for 30 minutes
`;

(async () => {
  const vault = tmp('pip-vault-');
  const userData = tmp('pip-ud-');
  const base = path.join(vault, 'Luffy-TypeWriter');
  const plans = path.join(base, 'Plans');
  const read = (p) => fs.readFileSync(p, 'utf8');
  const sidecar = (n = 'today\'s-plan') => JSON.parse(read(path.join(plans, `${n}.progress.json`)));
  const cfgFile = path.join(userData, 'config.json');

  let { app, page } = await launch({ userData, vault });
  const errors = [];
  const watch = (pg) => { pg.on('pageerror', (e) => errors.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); };
  watch(page);
  const relaunchWith = async (ud, v) => { await app.close(); ({ app, page } = await launch({ userData: ud, vault: v })); watch(page); };
  const relaunch = async () => { await app.close(); ({ app, page } = await launch({ userData, vault })); watch(page); };
  const phase = () => page.evaluate(() => document.body.dataset.phase);
  const count = () => page.textContent('#count-n');
  const clickTask = () => page.click('.task');

  section('Window');
  let b = await bounds(app);
  eq([b.width, b.height], [380, 600], 'focused size 380x600');
  ok(b.onTop, 'always on top'); ok(!b.resizable, 'not user-resizable');
  const posBefore = { x: b.x, y: b.y };
  eq(await phase(), 'idle', 'idle on first configured launch');
  await shot(page, '10-idle');

  section('Invalid plans');
  await page.fill('#editor', 'no heading here\n- [ ] a task');
  await page.click('#btn-load');
  ok((await page.textContent('#plan-error')).includes("Couldn't read this plan :("), 'friendly error text');
  ok(await page.evaluate(() => document.querySelector('#editor-box').classList.contains('shake')), 'shake animation');
  eq(fs.existsSync(plans) ? fs.readdirSync(plans) : [], [], 'nothing written to the vault');
  await shot(page, '11-invalid');
  await page.fill('#editor', '# Title only\n\nno tasks');
  await page.click('#btn-load');
  ok((await page.textContent('#plan-error')).includes('at least one task'), 'no-task hint');

  section('Create plan by typing');
  await page.fill('#editor', PLAN);
  await page.click('#btn-load');
  await page.waitForSelector('.task');
  eq(await phase(), 'plan', 'plan phase'); eq(await count(), '0/6', 'count 0/6');
  ok(fs.existsSync(path.join(plans, "today's-plan.md")), 'markdown saved as today\'s-plan.md');
  eq(sidecar().tasks.length, 6, 'sidecar has 6 tasks');
  ok(read(path.join(base, 'Activity Log.md')).includes('Plan created: [[Luffy-TypeWriter/Plans/today\'s-plan|Today\'s Plan]]'), 'activity log: created + wiki link');
  eq(JSON.parse(read(cfgFile)).activePlan, "Plans/today's-plan.md", 'active-plan pointer in userData config');
  ok(!read(cfgFile).includes('Plans/today\'s-plan.progress'), 'no records in config');
  await page.waitForTimeout(800);
  await shot(page, '12-focus');
  eq(await page.textContent('.sec .name'), 'University', 'focus: section label');
  eq(await page.textContent('.task .txt'), 'Review lecture notes', 'focus: first task shown');
  eq(await page.locator('.task').count(), 1, 'focus: exactly one task');

  section('Checking a task');
  await clickTask();
  await page.waitForTimeout(60);
  ok(await page.evaluate(() => document.querySelector('.task').classList.contains('done')), 'row marked done at once');
  eq(sidecar().tasks[0].done, true, 'sidecar persisted immediately');
  ok(/^\d{4}-\d\d-\d\dT/.test(sidecar().tasks[0].at), 'ISO completion timestamp');
  ok(/- \[x\] Review lecture notes \(done \d{4}-\d\d-\d\d \d\d:\d\d\)/.test(read(path.join(plans, "today's-plan.md"))), 'markdown line updated with (done …)');
  await page.waitForTimeout(250);
  await shot(page, '13-check-anim');
  eq(await page.textContent('.task .txt'), 'Review lecture notes', 'still showing it during the 750ms hold');
  await page.waitForTimeout(900);
  eq(await page.textContent('.task .txt'), 'Finish network assignment', 'advanced to next incomplete task');
  eq(await count(), '1/6', 'count 1/6');

  section('Section stamp');
  await clickTask();
  await page.waitForTimeout(350);
  ok(await page.locator('.sec .stamp').count() === 1, 'done! stamp revealed when section completes');
  await shot(page, '14-stamp');
  await page.waitForTimeout(800);
  eq(await page.textContent('.sec .name'), 'AI & Development', 'moved to next section');

  section('Full-list mode');
  await page.click('#key-view');
  await page.waitForTimeout(400);
  b = await bounds(app);
  eq([b.width, b.height], [380, 820], 'list size 380x820');
  eq(await page.locator('.task').count(), 6, 'all tasks listed');
  ok(!(await page.evaluate(() => document.querySelector('#paper').classList.contains('paper-in'))), 'no load animation replayed on mode switch');
  eq(await page.locator('.list-scroll .stamp').count(), 1, 'completed section stamped');
  await shot(page, '15-list');
  // uncheck one in the stamped section
  await page.click('.task[data-i="0"]');
  await page.waitForTimeout(200);
  eq(sidecar().tasks[0], { done: false, at: null }, 'sidecar uncheck: done false, at null');
  ok(/- \[ \] Review lecture notes\n/.test(read(path.join(plans, "today's-plan.md"))), 'markdown unchecked and suffix removed');
  eq(await page.locator('.list-scroll .stamp').count(), 0, 'stamp removed when section incomplete');
  await page.click('.task[data-i="0"]'); await page.waitForTimeout(200);
  await page.click('#key-view');
  await page.waitForTimeout(500);
  b = await bounds(app); eq([b.width, b.height], [380, 600], 'back to 380x600');
  eq(await page.textContent('.task .txt'), 'Work on my project', 'focus shows first incomplete task');

  section('Add a task');
  await page.click('#key-add');
  await page.fill('#add-input', 'Water the plants');
  await page.press('#add-input', 'Enter');
  await page.waitForTimeout(300);
  const mdNow = read(path.join(plans, "today's-plan.md"));
  ok(/## Read for|## Personal[\s\S]*Read for 30 minutes\n\n## Quick Tasks\n- \[ \] Water the plants\n$/.test(mdNow), 'appended under ## Quick Tasks, formatting intact');
  eq(sidecar().tasks.length, 7, 'sidecar grew to 7');
  eq(sidecar().tasks.slice(0, 2).map((t) => t.done), [true, true], 'existing progress kept');
  eq(await count(), '2/7', 'count 2/7');
  await page.press('#add-input', 'Escape');

  section('Abort popup: Ctrl+C / Escape / Cancel');
  await page.click('#brand'); // non-editable
  await page.keyboard.press('Control+c');
  await page.waitForSelector('#modal:not([hidden])');
  eq(await page.textContent('#modal-title'), '✕ ABORT PLAN?', 'abort title');
  await shot(page, '16-abort');
  await page.keyboard.press('Escape');
  ok(await page.evaluate(() => document.querySelector('#modal').hidden), 'Escape closes popup');
  await page.keyboard.press('Control+c'); await page.click('#modal-actions >> text=CANCEL');
  ok(await page.evaluate(() => document.querySelector('#modal').hidden), 'Cancel closes popup');
  eq(await count(), '2/7', 'cancel changed nothing');
  await page.click('#key-add');
  await page.keyboard.press('Control+c');
  ok(await page.evaluate(() => document.querySelector('#modal').hidden), 'Ctrl+C inside an input does NOT open abort (normal copy)');
  await page.press('#add-input', 'Escape');

  section('Restart restores the active plan');
  await relaunch();
  await page.waitForSelector('.task');
  eq(await count(), '2/7', 'restored 2/7');
  eq(await page.textContent('.task .txt'), 'Work on my project', 'restored focus task');

  section('Plan completion, once');
  for (let i = 0; i < 5; i++) { await clickTask(); await page.waitForTimeout(i < 4 ? 1000 : 150); }
  await page.waitForTimeout(700);
  ok(await page.evaluate(() => !document.querySelector('#celebrate').hidden), 'celebration shown');
  await shot(page, '17-celebrate');
  await page.waitForTimeout(450);
  await shot(page, '17b-celebrate');
  await page.waitForSelector('#modal:not([hidden])', { timeout: 3000 });
  eq(await page.textContent('#modal-title'), '✓ PLAN COMPLETE!', 'completion popup title');
  eq(await page.textContent('#modal-text'), 'What did you accomplish today?', 'completion popup text');
  await shot(page, '18-complete-popup');
  ok(read(path.join(base, 'Activity Log.md')).includes('Plan completed'), 'activity log: completed');

  section('Restart while complete: no celebration, no popup');
  await relaunch();
  await page.waitForTimeout(800);
  ok(await page.evaluate(() => document.querySelector('#celebrate').hidden && document.querySelector('#modal').hidden), 'no celebration / popup on restore');
  ok(await page.locator('.wrapup').count() === 1, 'calm "all done" card shown');
  eq(await count(), '7/7', 'restored 7/7');
  await shot(page, '19-restored-complete');
  const completedLogs = (read(path.join(base, 'Activity Log.md')).match(/Plan completed/g) || []).length;
  eq(completedLogs, 1, 'completion logged only once');

  section('Save + New Plan');
  await page.click('text=WRAP UP');
  await page.fill('#modal-note', 'Learned a lot; networks were hard.');
  await page.click('#modal-actions >> text=SAVE + NEW PLAN');
  await page.waitForTimeout(900);
  eq(await phase(), 'idle', 'idle restored'); eq(await count(), '0/0', 'reset to 0/0');
  b = await bounds(app); eq([b.width, b.height], [380, 600], 'focused dimensions');
  ok(/\n---\n\n\*\*Session note \(\d{4}-\d\d-\d\d \d\d:\d\d\):\*\* Learned a lot; networks were hard\.\n$/.test(read(path.join(plans, "today's-plan.md"))), 'session note appended to plan');
  ok(read(path.join(base, 'Activity Log.md')).includes('Session note saved: [[Luffy-TypeWriter/Plans/today\'s-plan|Today\'s Plan]]'), 'activity log: session note with link');
  ok(fs.existsSync(path.join(plans, "today's-plan.progress.json")), 'sidecar kept');
  eq(JSON.parse(read(cfgFile)).activePlan, '', 'active pointer cleared');
  await shot(page, '20-after-save');
  await relaunch();
  eq(await phase(), 'idle', 'stays idle after restart');

  section('Skip');
  await page.fill('#editor', '# Quick\n- [ ] only task');
  await page.click('#btn-load'); await page.waitForSelector('.task');
  await clickTask();
  await page.waitForSelector('#modal:not([hidden])', { timeout: 5000 });
  await page.click('#modal-actions >> text=SKIP');
  await page.waitForTimeout(700);
  eq(await phase(), 'idle', 'Skip returns to idle');
  ok(fs.existsSync(path.join(plans, 'quick.md')), 'skipped plan kept');
  ok(!/Session note/.test(read(path.join(plans, 'quick.md'))), 'no note when skipped');

  section('Abort: Log it / Discard');
  await page.fill('#editor', '# Logme\n- [ ] a\n- [ ] b');
  await page.click('#btn-load'); await page.waitForSelector('.task');
  await clickTask(); await page.waitForTimeout(1000);
  await page.click('#brand'); await page.keyboard.press('Control+c');
  await page.click('#modal-actions >> text=LOG IT'); await page.waitForTimeout(800);
  eq(await phase(), 'idle', 'Log it resets'); eq(await count(), '0/0', 'counter reset');
  ok(fs.existsSync(path.join(plans, 'logme.md')) && fs.existsSync(path.join(plans, 'logme.progress.json')), 'plan + sidecar kept');
  ok(/Plan put away: \[\[Luffy-TypeWriter\/Plans\/logme\|Logme\]\] — 1\/2 done/.test(read(path.join(base, 'Activity Log.md'))), 'log entry with progress');
  fs.writeFileSync(path.join(plans, 'someone-elses.md'), 'precious');
  await page.fill('#editor', '# Dump\n- [ ] a');
  await page.click('#btn-load'); await page.waitForSelector('.task');
  await page.click('#brand'); await page.keyboard.press('Control+c');
  await page.click('#modal-actions >> text=DISCARD'); await page.waitForTimeout(800);
  ok(!fs.existsSync(path.join(plans, 'dump.md')) && !fs.existsSync(path.join(plans, 'dump.progress.json')), 'discard deleted plan + sidecar');
  ok(fs.existsSync(path.join(plans, 'someone-elses.md')) && fs.existsSync(path.join(plans, 'logme.md')), 'nothing else deleted');
  eq(await phase(), 'idle', 'discard resets');

  section('Drag & drop import');
  const external = tmp('pip-ext-'); const orig = path.join(external, 'My Uni Plan.md');
  const origText = '# Uni\n\n## Lectures\n- [ ] Week 1\n- [x] Week 2\n';
  fs.writeFileSync(orig, origText);
  const drop = (name, text) => page.evaluate(({ name, text }) => {
    const dt = new DataTransfer(); dt.items.add(new File([text], name, { type: 'text/markdown' }));
    document.dispatchEvent(new DragEvent('dragenter', { dataTransfer: dt, bubbles: true }));
    document.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  }, { name, text });
  await drop('My Uni Plan.md', read(orig));
  await page.waitForSelector('.task');
  ok(fs.existsSync(path.join(plans, 'My-Uni-Plan.md')), 'copied into vault with its filename (spaces made safe)');
  eq(read(orig), origText, 'external original untouched');
  eq(await count(), '1/2', 'pre-checked task counted');
  await page.click('#brand'); await page.keyboard.press('Control+c'); await page.click('#modal-actions >> text=LOG IT'); await page.waitForTimeout(700);
  await drop('My Uni Plan.md', read(orig));
  await page.waitForSelector('.task');
  const uni = fs.readdirSync(plans).filter((f) => /^My-Uni-Plan.*\.md$/.test(f));
  eq(uni.length, 2, 'collision → second copy with timestamp suffix'); ok(uni.some((f) => /^My-Uni-Plan-\d{8}-\d{6}\.md$/.test(f)), 'suffix format');
  eq(read(path.join(plans, 'My-Uni-Plan.md')), origText, 'first copy not overwritten');
  await page.click('#brand'); await page.keyboard.press('Control+c'); await page.click('#modal-actions >> text=DISCARD'); await page.waitForTimeout(700);

  section('Paste with Ctrl+V');
  await page.evaluate(() => { document.activeElement.blur(); });
  await page.evaluate(async (t) => { await navigator.clipboard.writeText(t); }, '# Pasted\n- [ ] one').catch(() => {});
  await page.focus('#editor');
  await page.evaluate(() => { document.querySelector('#editor').value = ''; });
  await page.keyboard.insertText('# Pasted\n- [ ] one');
  await page.click('#btn-load'); await page.waitForSelector('.task');
  eq(await page.textContent('.paper-head h2'), 'Pasted', 'pasted markdown loads');
  await page.click('#brand'); await page.keyboard.press('Control+c'); await page.click('#modal-actions >> text=DISCARD'); await page.waitForTimeout(700);

  section('Sound toggle');
  await page.click('#key-sound');
  eq(JSON.parse(read(cfgFile)).sound, false, 'mute persisted'); ok((await page.textContent('#key-sound')).includes('✕'), 'shows ✕ when muted');
  await page.click('#key-sound');
  eq(JSON.parse(read(cfgFile)).sound, true, 'unmute persisted');

  section('Window drag + remembered position');
  const before = await bounds(app);
  const box = await page.locator('#brand').boundingBox();
  await page.mouse.move(box.x + 60, box.y + 30);
  await page.mouse.down(); await page.mouse.move(box.x + 120, box.y + 80, { steps: 8 }); await page.mouse.up();
  await page.waitForTimeout(600);
  const after = await bounds(app);
  ok(after.x !== before.x || after.y !== before.y, `dragged from non-interactive surface (${before.x},${before.y}) → (${after.x},${after.y})`);
  eq([after.width, after.height], [380, 600], 'size unchanged by drag');
  // dragging from a button must not move the window
  const kb = await page.locator('#key-add').boundingBox();
  await page.mouse.move(kb.x + 20, kb.y + 20); await page.mouse.down(); await page.mouse.move(kb.x + 80, kb.y - 60, { steps: 6 }); await page.mouse.up();
  await page.waitForTimeout(300);
  const stuck = await bounds(app);
  eq([stuck.x, stuck.y], [after.x, after.y], 'dragging a button does not move the window');
  await relaunch();
  const re = await bounds(app);
  eq([re.x, re.y], [after.x, after.y], 'position remembered after restart');

  section('Vault unavailable → honest error, nothing stored elsewhere');
  await page.fill('#editor', '# Fragile\n- [ ] one\n- [ ] two'); await page.click('#btn-load'); await page.waitForSelector('.task');
  const away = `${vault}-away`;
  fs.renameSync(vault, away);
  await clickTask(); await page.waitForTimeout(500);
  const bannerTxt = await page.textContent('#banner-text');
  ok(/Not saved to Obsidian/.test(bannerTxt), `banner says not saved: "${bannerTxt.slice(0, 80)}…"`);
  await shot(page, '21-vault-down');
  ok(!fs.existsSync(vault), 'vault was not recreated elsewhere');
  eq(await count(), '1/2', 'in-memory state preserved');
  fs.renameSync(away, vault);
  await page.click('#banner-act'); await page.waitForTimeout(500);
  ok(/Saved to Obsidian/.test(await page.textContent('#banner-text')), 'retry saves once vault is back');
  eq(sidecar('fragile').tasks[0].done, true, 'retried progress is on disk');

  section('Missing plan file at launch');
  await app.close();
  fs.rmSync(path.join(plans, 'fragile.md')); fs.rmSync(path.join(plans, 'fragile.progress.json'));
  ({ app, page } = await launch({ userData, vault })); watch(page);
  eq(await phase(), 'idle', 'idle when stored plan is gone');
  ok(/no longer in the vault/.test(await page.textContent('#banner-text')), 'tells you why');


  section('Tutorial: shown once, skippable, replayable');
  await app.close();
  {
    const ud2 = tmp('pip-ud-'); const v2 = tmp('pip-vault-');
    ({ app, page } = await launch({ userData: ud2, vault: v2, extraConfig: { tutorialDone: false } })); watch(page);
    await page.waitForSelector('#tour:not([hidden])');
    eq(await page.textContent('#tour-title'), 'Ahoy, captain!', 'tutorial opens on first run');
    await shot(page, '30-tour-1');
    eq(await page.locator('#tour-dots i').count(), 5, 'five steps');
    await page.click('#tour-next'); await page.click('#tour-next');
    eq(await page.textContent('#tour-title'), 'One task at a time', 'next advances');
    await page.click('#tour-back');
    eq(await page.textContent('#tour-title'), 'Write your plan', 'back goes back');
    await shot(page, '31-tour-2');
    await page.click('#tour-skip');
    ok(await page.evaluate(() => document.querySelector('#tour').hidden), 'skip closes it');
    eq(JSON.parse(read(path.join(ud2, 'config.json'))).tutorialDone, true, 'skip remembered');
    await relaunchWith(ud2, v2);
    ok(await page.evaluate(() => document.querySelector('#tour').hidden), 'not shown again after restart');
    await page.click('#btn-help');
    ok(await page.evaluate(() => !document.querySelector('#tour').hidden), '? replays the tutorial');
    for (let i = 0; i < 4; i++) await page.click('#tour-next');
    eq(await page.textContent('#tour-next'), "LET'S GO!", 'last step button');
    await page.click('#tour-next');
    ok(await page.evaluate(() => document.querySelector('#tour').hidden), 'finishing closes it');
  }

  section("The user's own mascot picture");
  {
    await app.close();
    const ud4 = tmp('pip-ud-'); const v4 = tmp('pip-vault-'); const pics = tmp('pip-pics-');
    const pic = path.join(pics, 'mine.png'); const bad = path.join(pics, 'bad.png');
    fs.copyFileSync(path.join(__dirname, '..', 'build', 'icon.png'), pic); fs.writeFileSync(bad, 'not a picture');
    const before = fs.readFileSync(pic);
    const pick = (file) => app.evaluate(({ dialog }, f) => { dialog.showOpenDialog = async () => (f ? { canceled: false, filePaths: [f] } : { canceled: true, filePaths: [] }); }, file);
    const drawn = () => page.evaluate(() => [...document.querySelectorAll('#mascot-mini img, #mascot-idle img, #mascot-cheer img')].filter((i) => i.complete && i.naturalWidth > 0).length);
    ({ app, page } = await launch({ userData: ud4, vault: v4, extraConfig: { tutorialDone: true } })); watch(page);
    await page.click('#btn-settings');
    ok(await page.evaluate(() => document.querySelector('#mascot-reset').hidden), 'built-in mascot by default');
    await pick(null); await page.click('#mascot-choose'); await page.waitForTimeout(200);
    eq(await drawn(), 0, 'cancelling the picker changes nothing');
    await pick(bad); await page.click('#mascot-choose'); await page.waitForSelector('#setup-error:not([hidden])');
    ok(/can't read that picture/.test(await page.textContent('#setup-error')), 'unreadable picture is refused with a reason');
    ok(!fs.existsSync(path.join(ud4, 'mascot.png')), 'nothing saved for a bad picture');
    await pick(pic); await page.click('#mascot-choose'); await page.waitForSelector('#mascot-reset:not([hidden])');
    await page.waitForFunction(() => [...document.querySelectorAll('#mascot-mini img, #mascot-idle img, #mascot-cheer img')].filter((i) => i.naturalWidth > 0).length === 3);
    ok(true, 'picture shown in the header, start screen and celebration');
    await shot(page, '34-own-mascot-settings');
    ok(before.equals(fs.readFileSync(pic)), 'original picture untouched');
    ok(!fs.existsSync(path.join(v4, 'mascot.png')), 'picture is not written to the vault');
    await relaunchWith(ud4, v4);
    await page.waitForFunction(() => document.querySelector('#mascot-idle img')?.naturalWidth > 0);
    ok(true, 'picture remembered after restart');
    await page.click('#btn-help');
    ok(await page.locator('#tour-art img').count() === 1, 'tutorial uses it too');
    await page.click('#tour-skip');
    await page.click('#btn-settings'); await page.click('#mascot-reset');
    await page.waitForSelector('#mascot-idle svg.mascot', { state: 'attached' });
    ok(!fs.existsSync(path.join(ud4, 'mascot.png')) && fs.existsSync(pic), 'BUILT-IN restores the character and keeps the original file');
  }

  if (process.platform === 'win32') {
    section('Voice input (synthesized voice as the microphone)');
    const wav = path.join(tmp('pip-wav-'), 'speech.wav');
    require('node:child_process').execFileSync('powershell', ['-NoProfile', '-Command',
      `Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.SetOutputToWaveFile('${wav}'); $s.Speak('Review the lecture notes. Finish the network assignment. Go for a run.'); $s.Dispose()`]);
    await app.close();
    const ud3 = tmp('pip-ud-'); const v3 = tmp('pip-vault-');
    ({ app, page } = await launch({ userData: ud3, vault: v3, extraConfig: { tutorialDone: true, voice: { lang: 'en', model: 'tiny' } },
      args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wav}`] })); watch(page);
    await page.click('#mic-editor');
    await page.waitForSelector('#voice-bar.rec');
    ok(/Recording/.test(await page.textContent('#voice-text')), 'recording indicator shown');
    await shot(page, '32-recording');
    await page.waitForTimeout(7000);
    await page.click('#mic-editor');
    await page.waitForFunction(() => /lecture/i.test(document.querySelector('#editor').value), null, { timeout: 120000 });
    const typed = await page.inputValue('#editor');
    ok(/^# Today's Plan/.test(typed), 'plan title added automatically');
    ok(/- \[ \] Review the lecture notes/i.test(typed), 'sentence became a task: "Review the lecture notes"');
    ok(/- \[ \] Finish the network assignment/i.test(typed), 'second sentence became its own task');
    await shot(page, '33-dictated');
    ok(await page.evaluate(() => document.querySelector('#voice-bar').hidden), 'voice bar cleared');
    await page.click('#btn-load'); await page.waitForSelector('.task');
    ok((await page.textContent('#count-n')).startsWith('0/'), 'dictated plan loads as a real plan');
    ok(fs.readdirSync(path.join(v3, 'Luffy-TypeWriter', 'Plans')).some((f) => f.endsWith('.md')), 'dictated plan saved to the vault');
  }

  section('Hygiene');
  eq(errors, [], 'no renderer errors/exceptions');
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : /\.(js|html|css|json)$/.test(e.name) ? [path.join(d, e.name)] : []));
  const srcHits = walk(path.join(__dirname, '..', 'src')).filter((f) => /[A-Za-z]:\\(Users|Vaults)|medta/i.test(fs.readFileSync(f, 'utf8')));
  eq(srcHits, [], 'no developer-specific absolute paths in src');

  await app.close();
  console.log(`\n${pass} passed, ${failures.length} failed`);
  if (failures.length) { console.log(failures.map((f) => ` - ${f}`).join('\n')); process.exit(1); }
})().catch((e) => { console.error('E2E crashed:', e); process.exit(2); });
