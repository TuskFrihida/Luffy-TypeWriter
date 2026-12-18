'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const md = require('../src/shared/markdown');
const { Vault, VaultError, splitFolder } = require('../src/main/store');
const { Session } = require('../src/main/session');

const PLAN = `# Today's Plan

Some unrelated intro text.

## University
- [ ] Review lecture notes
- [x] Finish network assignment (done 2026-12-01 09:30)

\`\`\`
- [ ] not a task, inside a fence
\`\`\`

## Personal
- [X] Exercise
- [ ] Read for 30 minutes
- loose bullet, not a task
`;

function tmpVault() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pip-test-'));
  const vault = new Vault({ vaultPath: dir, folder: 'Productivity/Luffy-TypeWriter' });
  return { dir, vault };
}

/* ------------------------------------------------------------------ parser */
test('parses title, sections, tasks, ignores fences/other markdown', () => {
  const p = md.parsePlan(PLAN);
  assert.equal(p.ok, true);
  assert.equal(p.title, "Today's Plan");
  assert.deepEqual(p.tasks.map((t) => t.text), ['Review lecture notes', 'Finish network assignment', 'Exercise', 'Read for 30 minutes']);
  assert.deepEqual(p.tasks.map((t) => t.done), [false, true, true, false]);
  assert.deepEqual(p.tasks.map((t) => t.section), ['University', 'University', 'Personal', 'Personal']);
  assert.ok(p.tasks[1].doneAt, 'timestamp suffix parsed');
});

test('tasks without a section are allowed; title & task required', () => {
  assert.equal(md.parsePlan('# T\n- [ ] a').tasks[0].section, '');
  assert.equal(md.parsePlan('- [ ] a').error, 'no-title');
  assert.equal(md.parsePlan('# T\n\njust text').error, 'no-tasks');
  assert.equal(md.parsePlan('   ').error, 'empty');
  assert.equal(md.parsePlan('# T\n- [ ]   ').error, 'no-tasks');
});

test('session note at the end is never parsed as tasks', () => {
  const p = md.parsePlan('# T\n- [x] a\n\n---\n\n**Session note (2026-01-01 10:00):** did it\n- [ ] ghost\n');
  assert.equal(p.tasks.length, 1);
});

test('setTaskLine toggles marker and suffix, preserving the rest', () => {
  const on = md.setTaskLine('- [ ] Do **it** now', true, new Date(2026, 11, 18, 14, 5));
  assert.equal(on, '- [x] Do **it** now (done 2026-12-18 14:05)');
  assert.equal(md.setTaskLine(on, false), '- [ ] Do **it** now');
  assert.equal(md.setTaskLine('  * [X] nested (done 2026-01-01 00:00)', false), '  * [ ] nested');
});

test('insertTask: new Quick Tasks section, reuse, and before a session note', () => {
  const a = md.insertTask(['# T', '', '## A', '- [ ] one'], 'two');
  assert.deepEqual(a.lines, ['# T', '', '## A', '- [ ] one', '', '## Quick Tasks', '- [ ] two']);
  const b = md.insertTask(a.lines, 'three');
  assert.deepEqual(b.lines.slice(-3), ['## Quick Tasks', '- [ ] two', '- [ ] three']);
  const withNote = ['# T', '- [x] a', '', '---', '', '**Session note (2026-01-01 10:00):** hi', ''];
  const c = md.insertTask(withNote, 'late');
  assert.ok(c.lines.indexOf('- [ ] late') < c.lines.findIndex((l) => l.startsWith('**Session note')));
  assert.equal(md.parsePlan(c.lines.join('\n')).tasks.length, 2);
});

test('filenames: slugify, windows-invalid chars, reserved names, import names', () => {
  assert.equal(md.slugify("Today's Plan"), "today's-plan");
  assert.equal(md.slugify('a<b>c:d"e/f\\g|h?i*j'), 'a-b-c-d-e-f-g-h-i-j');
  assert.equal(md.slugify('???'), '');
  assert.equal(md.slugify('CON'), '_con');
  assert.equal(md.safeImportName('C:\\x\\My Plan.md'), 'My-Plan.md');
  assert.equal(md.safeImportName('...'), '');
});

test('folder splitting rejects traversal and absolute paths', () => {
  assert.deepEqual(splitFolder('Productivity/Luffy-TypeWriter'), ['Productivity', 'Luffy-TypeWriter']);
  assert.deepEqual(splitFolder('..\\evil'), []);
  assert.deepEqual(splitFolder('C:\\evil'), []);
  assert.deepEqual(splitFolder(''), []);
});

/* ------------------------------------------------------------------ vault / session */
test('create -> toggle -> sidecar + markdown + log stay consistent', async () => {
  const { dir, vault } = tmpVault();
  const s = new Session(vault);
  const v = await s.create('# My Plan\n## A\n- [ ] one\n- [ ] two\n', { kind: 'written' });
  assert.equal(v.rel, 'Plans/my-plan.md');
  const base = path.join(dir, 'Productivity', 'Luffy-TypeWriter');
  assert.ok(fs.existsSync(path.join(base, 'Plans', 'my-plan.progress.json')));

  const r1 = await s.toggle(0);
  assert.equal(r1.saved, true);
  const side = JSON.parse(fs.readFileSync(path.join(base, 'Plans', 'my-plan.progress.json'), 'utf8'));
  assert.equal(side.tasks[0].done, true);
  assert.match(side.tasks[0].at, /^\d{4}-\d\d-\d\dT/);
  assert.equal(side.tasks[1].at, null);
  assert.equal(side.plan, 'Plans/my-plan.md');
  assert.match(fs.readFileSync(path.join(base, 'Plans', 'my-plan.md'), 'utf8'), /- \[x\] one \(done \d{4}-\d\d-\d\d \d\d:\d\d\)\n- \[ \] two/);

  const r2 = await s.toggle(1);
  assert.equal(r2.justCompleted, true);
  const log = fs.readFileSync(path.join(base, 'Activity Log.md'), 'utf8');
  assert.match(log, /Plan created: \[\[Productivity\/Luffy-TypeWriter\/Plans\/my-plan\|My Plan\]\]/);
  assert.match(log, /Plan completed/);

  await s.toggle(1); // uncheck
  const txt = fs.readFileSync(path.join(base, 'Plans', 'my-plan.md'), 'utf8');
  assert.match(txt, /- \[ \] two\n/);
  assert.equal(s.view().done, 1);
});

test('restore: sidecar is authoritative; completed plan does not re-fire completion', async () => {
  const { vault } = tmpVault();
  const s1 = new Session(vault);
  await s1.create('# P\n- [ ] a\n- [ ] b\n', { kind: 'written' });
  await s1.toggle(0);
  const done = await s1.toggle(1);
  assert.equal(done.justCompleted, true);
  const s2 = new Session(vault);
  const v = await s2.open('Plans/p.md');
  assert.equal(v.complete, true);
  assert.equal(v.done, 2);
  // restoring must not report a completion; only a real uncheck -> re-check transition does
  const undo = await s2.toggle(1); assert.equal(undo.justCompleted, false);
  const redo = await s2.toggle(1); assert.equal(redo.justCompleted, true);
});

test('malformed / missing sidecar, and count mismatch, are repaired safely', async () => {
  const { dir, vault } = tmpVault();
  const base = path.join(dir, 'Productivity', 'Luffy-TypeWriter', 'Plans');
  const s = new Session(vault);
  await s.create('# P\n- [x] a\n- [ ] b\n', { kind: 'written' });
  fs.writeFileSync(path.join(base, 'p.progress.json'), '{ not json');
  const v = new Session(vault); const view = await v.open('Plans/p.md');
  assert.equal(view.done, 1);
  assert.ok(view.warnings.length);
  assert.ok(fs.readdirSync(base).some((f) => /progress\.bad-/.test(f)), 'damaged sidecar kept');
  fs.rmSync(path.join(base, 'p.progress.json'));
  const view2 = await new Session(vault).open('Plans/p.md');
  assert.equal(view2.done, 1);
  // mismatch: edit the md in "Obsidian" to add a task
  fs.appendFileSync(path.join(base, 'p.md'), '- [ ] c\n');
  const view3 = await new Session(vault).open('Plans/p.md');
  assert.equal(view3.total, 3);
  assert.ok(view3.warnings.length);
});

test('missing plan file is reported, not invented', async () => {
  const { vault } = tmpVault();
  await vault.ensure();
  await assert.rejects(new Session(vault).open('Plans/ghost.md'), (e) => e.code === 'PLAN_MISSING');
});

test('filename collisions never overwrite; imports keep their name', async () => {
  const { dir, vault } = tmpVault();
  const a = new Session(vault); await a.create('# Same\n- [ ] 1\n', { kind: 'written' });
  const original = fs.readFileSync(path.join(dir, 'Productivity/Luffy-TypeWriter/Plans/same.md'), 'utf8');
  const b = new Session(vault); const vb = await b.create('# Same\n- [ ] 2\n', { kind: 'written' });
  assert.notEqual(vb.rel, 'Plans/same.md');
  assert.match(vb.rel, /^Plans\/same-\d{8}-\d{6}\.md$/);
  assert.equal(fs.readFileSync(path.join(dir, 'Productivity/Luffy-TypeWriter/Plans/same.md'), 'utf8'), original);
  const c = new Session(vault); const vc = await c.create('# Uni\n- [ ] x\n', { kind: 'imported', originalName: 'Uni Plan.md' });
  assert.equal(vc.rel, 'Plans/Uni-Plan.md');
});

test('invalid plan does not touch active plan or vault', async () => {
  const { dir, vault } = tmpVault();
  const s = new Session(vault);
  await s.create('# P\n- [ ] a\n', { kind: 'written' });
  await s.toggle(0);
  const s2 = new Session(vault);
  await assert.rejects(s2.create('no title here', { kind: 'written' }), (e) => e.code === 'INVALID_PLAN');
  assert.equal(fs.readdirSync(path.join(dir, 'Productivity/Luffy-TypeWriter/Plans')).length, 2);
  await assert.rejects(s.create('# X\n- [ ] y', { kind: 'written' }), (e) => e.code === 'PLAN_ACTIVE');
});

test('addTask: appends under Quick Tasks, keeps indices of existing progress', async () => {
  const { dir, vault } = tmpVault();
  const s = new Session(vault);
  await s.create('# P\n## A\n- [ ] one\n- [ ] two\n', { kind: 'written' });
  await s.toggle(1);
  const r = await s.addTask('  - [ ] brand new  ');
  assert.equal(r.newIndex, 2);
  const text = fs.readFileSync(path.join(dir, 'Productivity/Luffy-TypeWriter/Plans/p.md'), 'utf8');
  assert.match(text, /## Quick Tasks\n- \[ \] brand new\n$/);
  const side = JSON.parse(fs.readFileSync(path.join(dir, 'Productivity/Luffy-TypeWriter/Plans/p.progress.json'), 'utf8'));
  assert.deepEqual(side.tasks.map((t) => t.done), [false, true, false]);
  // add into a Quick Tasks section that sits in the middle: following tasks shift, progress stays attached
  const s2 = new Session(vault);
  await s2.create('# M\n## Quick Tasks\n- [ ] q1\n## Later\n- [ ] l1\n', { kind: 'written' });
  await s2.toggle(1); // l1 done
  await s2.addTask('q2');
  assert.deepEqual(s2.view().tasks.map((t) => [t.text, t.done]), [['q1', false], ['q2', false], ['l1', true]]);
});

test('finish with note appends session note + log; keeps files; plan cleared', async () => {
  const { dir, vault } = tmpVault();
  const s = new Session(vault);
  await s.create('# P\n- [ ] a\n', { kind: 'written' });
  await s.toggle(0);
  const r = await s.finish('It went well.');
  assert.equal(r.saved, true);
  assert.equal(s.active, false);
  const base = path.join(dir, 'Productivity/Luffy-TypeWriter');
  assert.match(fs.readFileSync(path.join(base, 'Plans/p.md'), 'utf8'), /\n---\n\n\*\*Session note \(\d{4}-\d\d-\d\d \d\d:\d\d\):\*\* It went well\.\n$/);
  assert.match(fs.readFileSync(path.join(base, 'Activity Log.md'), 'utf8'), /Session note saved: \[\[Productivity\/Luffy-TypeWriter\/Plans\/p\|P\]\]/);
  assert.ok(fs.existsSync(path.join(base, 'Plans/p.progress.json')));
  // the note doesn't disturb a later reopen
  const v = await new Session(vault).open('Plans/p.md');
  assert.equal(v.total, 1);
});

test('abort: log keeps files; discard deletes only that plan + sidecar', async () => {
  const { dir, vault } = tmpVault();
  const base = path.join(dir, 'Productivity/Luffy-TypeWriter');
  const keepFile = path.join(base, 'Plans', 'unrelated.md');
  const a = new Session(vault); await a.create('# Keep\n- [ ] a\n', { kind: 'written' });
  fs.writeFileSync(keepFile, 'mine');
  assert.equal((await a.abort('log')).saved, true);
  assert.ok(fs.existsSync(path.join(base, 'Plans/keep.md')));
  const b = new Session(vault); await b.create('# Gone\n- [ ] a\n', { kind: 'written' });
  assert.equal((await b.abort('discard')).saved, true);
  assert.ok(!fs.existsSync(path.join(base, 'Plans/gone.md')));
  assert.ok(!fs.existsSync(path.join(base, 'Plans/gone.progress.json')));
  assert.ok(fs.existsSync(keepFile), 'unrelated file untouched');
  const log = fs.readFileSync(path.join(base, 'Activity Log.md'), 'utf8');
  assert.match(log, /Plan put away: .*0\/1/); assert.match(log, /Plan discarded/);
});

test('path validation refuses anything outside Plans/', () => {
  const { vault } = tmpVault();
  for (const bad of ['../x.md', 'Plans/../../x.md', 'Plans/sub/x.md', '/etc/x.md', 'C:\\x.md', 'Plans/x.txt', '', 'Activity Log.md']) {
    assert.throws(() => vault.planPath(bad), VaultError, bad);
  }
  assert.doesNotThrow(() => vault.planPath('Plans/ok.md'));
});

test('vault unavailable: honest failure, memory kept, retry succeeds, nothing stored elsewhere', async () => {
  const { dir, vault } = tmpVault();
  const s = new Session(vault);
  await s.create('# P\n- [ ] a\n- [ ] b\n', { kind: 'written' });
  const moved = dir + '-away';
  fs.renameSync(dir, moved); // the vault "disappears"
  const r = await s.toggle(0);
  assert.equal(r.saved, false);
  assert.ok(r.error instanceof VaultError);
  assert.equal(r.view.tasks[0].done, true, 'state kept in memory');
  assert.equal(r.view.dirty, true);
  assert.ok(!fs.existsSync(dir), 'did not recreate the vault somewhere');
  fs.renameSync(moved, dir); // it comes back
  const retry = await s.retrySave();
  assert.equal(retry.saved, true);
  const side = JSON.parse(fs.readFileSync(path.join(dir, 'Productivity/Luffy-TypeWriter/Plans/p.progress.json'), 'utf8'));
  assert.equal(side.tasks[0].done, true);
});

test('CRLF files keep their line endings', async () => {
  const { dir, vault } = tmpVault();
  const s = new Session(vault);
  await s.create('# P\r\n- [ ] a\r\n- [ ] b\r\n', { kind: 'written' });
  await s.toggle(0);
  const t = fs.readFileSync(path.join(dir, 'Productivity/Luffy-TypeWriter/Plans/p.md'), 'utf8');
  assert.ok(!/[^\r]\n/.test(t), 'no bare LF introduced');
});
