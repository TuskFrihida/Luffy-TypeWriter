'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const SP = require('../src/renderer/smartplan');
const { parsePlan } = require('../src/shared/markdown');

const texts = (a) => a.tasks.map((t) => t.text);

test('splits a rambling sentence, strips filler and lead-ins', () => {
  const a = SP.arrange("Um, so I need to review the lecture notes and finish the network assignment, then go for a run, and also buy groceries.");
  assert.deepEqual(texts(a), ['Review the lecture notes', 'Finish the network assignment', 'Go for a run', 'Buy groceries']);
});

test('does not split nouns joined by "and"', () => {
  assert.deepEqual(texts(SP.arrange('Buy salt and pepper. Call mom and dad.')), ['Buy salt and pepper', 'Call mom and dad']);
});

test('comma lists of actions are split, other commas are kept', () => {
  assert.deepEqual(texts(SP.arrange('Clean the kitchen, do the laundry, and water the plants.')), ['Clean the kitchen', 'Do the laundry', 'Water the plants']);
  assert.deepEqual(texts(SP.arrange('Email the professor, it is urgent.')), ['Email the professor, it is urgent']);
});

test('priority, first and last cues reorder tasks', () => {
  const a = SP.arrange('Water the plants. Finally call the bank. First review the notes. Fix the bug asap.', { sections: false });
  assert.deepEqual(texts(a), ['Fix the bug asap', 'Review the notes', 'Water the plants', 'Call the bank']);
});

test('times sort chronologically within the slots they occupy', () => {
  const a = SP.arrange('Go for a run at 6 pm. Review notes. Dentist at 9 am. Call mom at noon.', { sections: false });
  assert.deepEqual(texts(a), ['Dentist at 9 am', 'Review notes', 'Call mom at noon', 'Go for a run at 6 pm']);
  assert.equal(SP.timeOf('meet at 6'), 18 * 60);          // bare small hours read as evening
  assert.equal(SP.timeOf('standup at 9:30 am'), 9 * 60 + 30);
  assert.equal(SP.timeOf('lunch with Sam'), 12 * 60 + 30);
  assert.equal(SP.timeOf('rendez-vous à 18h30'), 18 * 60 + 30);
  assert.equal(SP.timeOf('read for 30 minutes'), null);
});

test('groups into sections by topic when there are several topics and enough tasks', () => {
  const a = SP.arrange('Review the lecture notes. Finish the network assignment. Go for a run. Buy groceries. Email the client.');
  assert.deepEqual(a.sections.map((s) => s.name), ['University', 'Health', 'Home & Errands', 'Work']);
  assert.match(a.markdown, /## University\n- \[ \] Review the lecture notes\n- \[ \] Finish the network assignment\n\n## Health\n- \[ \] Go for a run/);
});

test('stays flat when the plan is short or single-topic', () => {
  assert.deepEqual(SP.arrange('Review notes. Go for a run.').sections.map((s) => s.name), ['']);
  assert.ok(!SP.arrange('Review notes. Go for a run.').markdown.includes('## '));
});

test('spoken sections override topics', () => {
  const a = SP.arrange('Section university. Review the notes. Finish the assignment. New section chores. Buy milk. Clean the kitchen.');
  assert.deepEqual(a.sections.map((s) => [s.name, texts(s)]), [['University', ['Review the notes', 'Finish the assignment']], ['Chores', ['Buy milk', 'Clean the kitchen']]]);
});

test('title detection and tomorrow', () => {
  assert.equal(SP.arrange('My plan for Monday. Review notes.').title, 'Plan for Monday');
  assert.equal(SP.arrange('Tomorrow I need to review notes and call mom.').title, "Tomorrow's Plan");
  assert.equal(SP.arrange('Review notes.').title, "Today's Plan");
});

test('removes duplicates and ignores lone filler', () => {
  assert.deepEqual(texts(SP.arrange('Review notes. Okay. Review notes. That is it.')), ['Review notes', 'That is it']);
  assert.deepEqual(texts(SP.arrange("Review notes. Yeah. Review notes. That's it.")), ['Review notes']);
});

test('French speech', () => {
  const a = SP.arrange("Demain je dois réviser le cours et finir le devoir, ensuite aller courir à 18h, puis acheter du pain.");
  assert.equal(a.title, 'Plan de demain');
  assert.deepEqual(texts(a), ['Réviser le cours', 'Finir le devoir', 'Aller courir à 18h', 'Acheter du pain']);
});

test('output is always a valid plan for the app parser', () => {
  for (const s of ['Review notes.', 'Um okay so I have to buy milk and clean and call the doctor at 9. Then read for thirty minutes.']) {
    const a = SP.arrange(s);
    const p = parsePlan(a.markdown);
    assert.equal(p.ok, true, s);
    assert.equal(p.tasks.length, a.tasks.length);
  }
});

test('merge: reuses sections, adds new ones, Quick Tasks for loose tasks, adds missing title', () => {
  const existing = "# Mine\n\n## Health\n- [ ] Stretch\n\n## Work\n- [ ] Inbox zero\n";
  const a = SP.arrange('Go for a run. Email the client. Buy groceries. Call the bank. Review the notes.');
  const merged = SP.merge(existing, a);
  const p = parsePlan(merged);
  assert.equal(p.ok, true);
  assert.equal(p.title, 'Mine');
  const sec = (n) => p.tasks.filter((t) => t.section === n).map((t) => t.text);
  assert.deepEqual(sec('Health'), ['Stretch', 'Go for a run']);
  assert.ok(sec('Work').includes('Email the client') && sec('Work').includes('Inbox zero'));
  assert.ok(sec('Home & Errands').includes('Buy groceries'));
  const loose = SP.merge('## A\n- [ ] x\n', SP.arrange('Review the notes. Go for a run.'));
  assert.match(loose, /^# Today's Plan/);
  assert.match(loose, /## Quick Tasks\n- \[ \] Review the notes\n- \[ \] Go for a run/);
  assert.equal(SP.merge('', a), a.markdown);
});

test('spoken ramble with a priority cue inside a comma list is split, titled and ordered', () => {
  const r = SP.arrange('Um, so tomorrow I need to finish the report, call the dentist at 4 pm, and urgent: send the invoice. Also buy groceries at the end.', { lang: 'en' });
  assert.equal(r.title, "Tomorrow's Plan");
  const all = r.tasks.map((t) => t.text);
  assert.deepEqual(all.slice().sort(), ['Buy groceries', 'Call the dentist at 4 pm', 'Finish the report', 'Send the invoice']);
  assert.equal(all[0], 'Send the invoice');
  assert.equal(all[all.length - 1], 'Buy groceries');
});

test('leading "Oh and" and French "finalement" are handled', () => {
  const a = SP.arrange('Review the notes. Oh and email the professor, it is urgent.', { lang: 'en' });
  assert.equal(a.tasks[0].text, 'Email the professor, it is urgent');
  const b = SP.arrange('Demain je dois réviser le cours, appeler le dentiste à 16h et finalement acheter du pain.', { lang: 'fr' });
  assert.equal(b.title, 'Plan de demain');
  assert.deepEqual(b.tasks.map((t) => t.text), ['Réviser le cours', 'Appeler le dentiste à 16h', 'Acheter du pain']);
});
