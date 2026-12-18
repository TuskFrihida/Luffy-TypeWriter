'use strict';
/**
 * Pure Markdown helpers for plans. No filesystem, no Electron: easy to unit test.
 *
 * A plan is:   # Title            (first H1 = required title)
 *              ## Section          (optional)
 *              - [ ] Task / - [x] Done task (done 2026-12-18 14:32)
 *
 * Tasks are numbered by their position in the file (flattened, zero-based).
 * Everything else in the file is preserved byte-for-byte on edit.
 */

const TASK_RE = /^(\s*)([-*+])\s+\[([ xX])\][ \t]?(.*)$/;
const DONE_SUFFIX_RE = /\s*\(done (\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})\)\s*$/;
const FENCE_RE = /^\s*(```|~~~)/;
const H1_RE = /^#[ \t]+(.+?)[ \t]*#*[ \t]*$/;
const H2_RE = /^##[ \t]+(.+?)[ \t]*#*[ \t]*$/;
/** Everything from a session note onwards is record-keeping, never tasks. */
const NOTE_RE = /^\*\*Session note \(/;

const QUICK_SECTION = 'Quick Tasks';
const MAX_PLAN_BYTES = 1024 * 1024;

const pad = (n) => String(n).padStart(2, '0');

/** Local "YYYY-MM-DD HH:MM". */
function fmtStamp(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function fmtDay(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function fmtTime(d = new Date()) {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
/** Compact local timestamp for filename suffixes: YYYYMMDD-HHMMSS. */
function fileStamp(d = new Date()) {
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

/** Split into lines, remembering the dominant line ending so we can write the file back unchanged. */
function splitLines(text) {
  const clean = text.replace(/^\uFEFF/, '');
  const crlf = (clean.match(/\r\n/g) || []).length;
  const lf = (clean.match(/(?<!\r)\n/g) || []).length;
  const eol = crlf > lf ? '\r\n' : '\n';
  return { lines: clean.split(/\r?\n/), eol };
}

/**
 * Parse a plan. Returns { ok:true, title, tasks, lines, eol } or { ok:false, error }.
 * Task: { index, line, text, section, done, doneAt (ISO|null) }
 */
function parsePlan(text) {
  if (typeof text !== 'string' || !text.trim()) return { ok: false, error: 'empty' };
  if (Buffer.byteLength(text, 'utf8') > MAX_PLAN_BYTES) return { ok: false, error: 'too-big' };
  const { lines, eol } = splitLines(text);
  let title = null;
  let section = '';
  let inFence = false;
  const tasks = [];
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (NOTE_RE.test(raw)) break;
    if (FENCE_RE.test(raw)) { inFence = !inFence; continue; }
    if (inFence) continue;
    let m;
    if ((m = H1_RE.exec(raw))) {
      if (title === null) title = m[1].trim();
      continue;
    }
    if ((m = H2_RE.exec(raw))) { section = m[1].trim(); continue; }
    if ((m = TASK_RE.exec(raw))) {
      const done = m[3] !== ' ';
      let body = m[4];
      let doneAt = null;
      const d = DONE_SUFFIX_RE.exec(body);
      if (d) {
        body = body.slice(0, d.index);
        const dt = new Date(+d[1], +d[2] - 1, +d[3], +d[4], +d[5]);
        if (!isNaN(dt)) doneAt = dt.toISOString();
      }
      body = body.trim();
      if (!body) continue; // "- [ ]" with nothing after it isn't a task
      tasks.push({ index: tasks.length, line: i, text: body, section, done, doneAt });
    }
  }
  if (!title) return { ok: false, error: 'no-title' };
  if (!tasks.length) return { ok: false, error: 'no-tasks' };
  return { ok: true, title, tasks, lines, eol };
}

/** Rewrite one task line: flip [ ]/[x] and add/remove the "(done …)" suffix. Nothing else changes. */
function setTaskLine(line, done, when = new Date()) {
  let out = line.replace(/\[[ xX]\]/, done ? '[x]' : '[ ]');
  out = out.replace(DONE_SUFFIX_RE, '');
  if (done) out = `${out.replace(/\s+$/, '')} (done ${fmtStamp(when)})`;
  return out;
}

/** Collapse a user-typed task into a safe single line. */
function normalizeTaskText(text) {
  return String(text || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/^\s*[-*+]\s+(\[[ xX]\]\s*)?/, '')
    .replace(DONE_SUFFIX_RE, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300);
}

/**
 * Append a task under "## Quick Tasks" (creating that section if needed).
 * Returns { lines, line } where `line` is the index of the new task line.
 * Existing content/formatting is untouched; the new text is inserted before any session note.
 */
function insertTask(lines, text, eolIsCrlf = false) {
  const out = lines.slice();
  // end of the task region = start of a trailing session note (and the '---' before it)
  let end = out.length;
  const noteAt = out.findIndex((l) => NOTE_RE.test(l));
  if (noteAt !== -1) {
    end = noteAt;
    while (end > 0 && out[end - 1].trim() === '') end--;
    if (end > 0 && out[end - 1].trim() === '---') end--;
    while (end > 0 && out[end - 1].trim() === '') end--;
  } else {
    while (end > 0 && out[end - 1].trim() === '') end--;
  }
  const newLine = `- [ ] ${text}`;

  // find an existing Quick Tasks section (outside code fences, inside the task region)
  let secStart = -1;
  let inFence = false;
  for (let i = 0; i < end; i++) {
    if (FENCE_RE.test(out[i])) { inFence = !inFence; continue; }
    if (inFence) continue;
    const m = H2_RE.exec(out[i]);
    if (m && m[1].trim().toLowerCase() === QUICK_SECTION.toLowerCase()) secStart = i;
  }
  if (secStart !== -1) {
    let secEnd = end;
    inFence = false;
    for (let i = secStart + 1; i < end; i++) {
      if (FENCE_RE.test(out[i])) { inFence = !inFence; continue; }
      if (!inFence && /^#{1,2}[ \t]/.test(out[i])) { secEnd = i; break; }
    }
    let at = secEnd;
    while (at > secStart + 1 && out[at - 1].trim() === '') at--;
    out.splice(at, 0, newLine);
    return { lines: out, line: at };
  }
  // no such section: add one at the end of the task region
  const block = ['', `## ${QUICK_SECTION}`, newLine];
  if (end === 0) block.shift();
  out.splice(end, 0, ...block);
  return { lines: out, line: end + block.length - 1 };
}

/* ---------- filenames ---------- */

const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

/** Make a single path segment safe on Windows. Returns '' when nothing usable remains. */
function safeSegment(s, { keepCase = false } = {}) {
  let t = String(s || '')
    .normalize('NFKC')
    .replace(/[\u0000-\u001f<>:"/\\|?*]/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '');
  if (!keepCase) t = t.toLowerCase();
  if (RESERVED.test(t)) t = `_${t}`;
  return t.slice(0, 80).replace(/[-.]+$/g, '');
}

/** "Today's Plan" -> "today's-plan" ; '' when the title has nothing usable. */
function slugify(title) {
  return safeSegment(title);
}

/** Keep an imported file's name recognisable; force a .md extension. */
function safeImportName(name) {
  const base = String(name || '').split(/[\\/]/).pop();
  const stem = base.replace(/\.(md|markdown|txt)$/i, '');
  // keepCase + spaces->'-' keeps the name recognisable ("Uni Plan.md" -> "Uni-Plan.md")
  const s = safeSegment(stem, { keepCase: true });
  return s ? `${s}.md` : '';
}

module.exports = {
  parsePlan, setTaskLine, insertTask, normalizeTaskText, splitLines,
  slugify, safeImportName, safeSegment,
  fmtStamp, fmtDay, fmtTime, fileStamp,
  QUICK_SECTION, MAX_PLAN_BYTES, NOTE_RE, DONE_SUFFIX_RE,
};
