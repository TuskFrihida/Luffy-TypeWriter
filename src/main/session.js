'use strict';
/**
 * The active plan. Owns the in-memory copy of the Markdown + progress sidecar and all the rules for
 * changing them. The renderer only ever receives a plain "view" object.
 *
 * Data-safety model:
 *  - every change is applied in memory first, then written to the vault.
 *  - if the write fails the change is KEPT in memory, `dirty` becomes true, and the caller is told
 *    the truth ("not saved"). The next operation (or retrySave) writes the whole state again.
 *  - when not dirty we re-read from disk before each change so edits made in Obsidian aren't clobbered.
 */
const md = require('../shared/markdown');
const { VaultError } = require('./store');

class Session {
  constructor(vault) {
    this.vault = vault;
    this.reset();
  }

  reset() {
    this.rel = null;
    this.lines = null;
    this.eol = '\n';
    this.title = '';
    this.tasks = []; // [{text, section, line, done, at}]
    this.completedAt = null;
    this.dirty = false;
    this.warnings = [];
  }

  get active() { return !!this.rel; }

  /* ---------- building state ---------- */

  /**
   * Combine parsed Markdown with the sidecar. Sidecar wins when its task count matches;
   * otherwise (missing / malformed / count mismatch) progress is rebuilt from the checkboxes.
   */
  _adopt(parsed, sidecar, problem) {
    const warnings = [];
    let states;
    let completedAt = null;
    let needSidecarWrite = false;
    if (sidecar && sidecar.tasks.length === parsed.tasks.length) {
      states = sidecar.tasks.map((t) => ({ done: t.done, at: t.at }));
      completedAt = sidecar.completedAt;
    } else {
      states = parsed.tasks.map((t) => ({ done: t.done, at: t.done ? t.doneAt || new Date().toISOString() : null }));
      needSidecarWrite = true;
      if (sidecar) warnings.push('The plan was edited outside Luffy-TypeWriter (task count changed), so progress was rebuilt from its checkboxes.');
      else if (problem === 'malformed') warnings.push('The progress file was damaged. I kept a copy and rebuilt progress from the plan.');
      else if (problem === 'missing') warnings.push('The progress file was missing, so I rebuilt it from the plan.');
    }
    this.title = parsed.title;
    this.lines = parsed.lines;
    this.eol = parsed.eol;
    this.tasks = parsed.tasks.map((t, i) => ({ text: t.text, section: t.section, line: t.line, done: states[i].done, at: states[i].at }));
    this.completedAt = completedAt;
    this.warnings = warnings;
    return needSidecarWrite;
  }

  /** Make the Markdown agree with the (authoritative) sidecar. Returns true if any line changed. */
  _syncMarkdownToTasks() {
    let changed = false;
    const checked = (line) => /\[[xX]\]/.test(line.slice(0, line.indexOf(']') + 1));
    for (const t of this.tasks) {
      const line = this.lines[t.line];
      if (checked(line) !== t.done) {
        this.lines[t.line] = md.setTaskLine(line, t.done, t.at ? new Date(t.at) : new Date());
        changed = true;
      }
    }
    return changed;
  }

  _mdText() { return this.lines.join(this.eol); }
  _sidecar() {
    return { tasks: this.tasks.map((t) => ({ done: t.done, at: t.done ? t.at : null })), completedAt: this.completedAt };
  }

  async _persist() {
    await this.vault.writePlanFiles(this.rel, this._mdText(), this._sidecar());
    this.dirty = false;
  }

  /* ---------- opening / creating ---------- */

  /** Load an existing stored plan (startup restore). Throws VaultError PLAN_MISSING / VAULT_UNAVAILABLE. */
  async open(rel) {
    await this.vault.ensure();
    const text = await this.vault.readPlan(rel);
    const parsed = md.parsePlan(text);
    if (!parsed.ok) throw new VaultError('PLAN_INVALID', 'The stored plan no longer reads as a valid plan (it needs a # title and at least one task).');
    const { data, problem } = await this.vault.readSidecar(rel);
    if (problem === 'malformed') await this.vault.quarantineSidecar(rel);
    this.rel = rel;
    const rebuilt = this._adopt(parsed, data, problem);
    const mdChanged = this._syncMarkdownToTasks();
    if (rebuilt || mdChanged) {
      try { await this._persist(); } catch (e) { this.dirty = true; this.warnings.push(e.message); }
    }
    return this.view();
  }

  /**
   * Create a stored plan from text. `kind` is 'written' | 'imported'.
   * Validation happens BEFORE touching the vault, so a bad plan never disturbs anything.
   */
  async create(text, { kind, originalName } = {}) {
    if (this.active) throw new VaultError('PLAN_ACTIVE', 'Finish or put away the current plan first.');
    const parsed = md.parsePlan(text);
    if (!parsed.ok) { const e = new VaultError('INVALID_PLAN', "Couldn't read this plan :("); e.reason = parsed.error; throw e; }
    let stem;
    if (kind === 'imported') {
      const n = md.safeImportName(originalName);
      stem = n ? n.replace(/\.md$/i, '') : '';
    } else {
      stem = md.slugify(parsed.title);
    }
    if (!stem) stem = `plan-${md.fileStamp()}`;
    const rel = await this.vault.createPlan(stem, text); // wx: never overwrites
    this.rel = rel;
    this._adopt(parsed, null, null);
    this.warnings = [];
    // Plans imported with ticked boxes keep them; give every sidecar entry a timestamp.
    try { await this.vault.writeSidecarOnly(rel, this._sidecar()); } catch (e) { this.dirty = true; this.warnings.push(e.message); }
    try {
      await this.vault.log(`${kind === 'imported' ? '📥 Plan imported' : '📝 Plan created'}: ${this.vault.link(rel, this.title)} (${this.tasks.length} tasks)`);
    } catch (e) { this.warnings.push(e.message); }
    return this.view();
  }

  /* ---------- changing ---------- */

  async _fresh() {
    if (this.dirty) return; // unsaved memory is the truth until it is written
    const text = await this.vault.readPlan(this.rel);
    const parsed = md.parsePlan(text);
    if (!parsed.ok) return; // keep memory; the next write restores a valid file
    const { data } = await this.vault.readSidecar(this.rel);
    this._adopt(parsed, data, null); // sidecar wins when its count matches, else rebuilt from checkboxes
    this._syncMarkdownToTasks();
  }

  /** Run `mutate` in memory then persist; returns { view, saved, error }. */
  async _change(mutate) {
    if (!this.active) throw new VaultError('NO_PLAN', 'There is no active plan.');
    try { await this._fresh(); } catch (e) {
      // can't re-read (vault gone): continue from memory, mark dirty so we report honestly
      this.dirty = true;
    }
    mutate();
    try {
      await this._persist();
      return { view: this.view(), saved: true };
    } catch (e) {
      this.dirty = true;
      return { view: this.view(), saved: false, error: e };
    }
  }

  async toggle(index) {
    if (!Number.isInteger(index) || index < 0 || index >= this.tasks.length) throw new VaultError('BAD_INDEX', 'Unknown task.');
    let completedNow = false;
    let completionLog = null;
    const res = await this._change(() => {
      const t = this.tasks[index];
      const now = new Date();
      t.done = !t.done;
      t.at = t.done ? now.toISOString() : null;
      this.lines[t.line] = md.setTaskLine(this.lines[t.line], t.done, now);
      const all = this.tasks.every((x) => x.done);
      if (all && !this.completedAt) { this.completedAt = now.toISOString(); completedNow = true; }
      if (!all) this.completedAt = null;
    });
    if (completedNow) {
      try {
        await this.vault.log(`✅ Plan completed: ${this.vault.link(this.rel, this.title)} (${this.tasks.length}/${this.tasks.length})`);
      } catch (e) { completionLog = e; }
    }
    return { ...res, justCompleted: completedNow, ...(completionLog && !res.error ? { error: completionLog, saved: false } : {}) };
  }

  async addTask(text) {
    const clean = md.normalizeTaskText(text);
    if (!clean) throw new VaultError('EMPTY_TASK', 'Type a task first.');
    let newIndex = -1;
    const res = await this._change(() => {
      const { lines, line } = md.insertTask(this.lines, clean);
      this.lines = lines;
      this._reindexAfterInsert(line, clean);
      newIndex = this.tasks.findIndex((t) => t.line === line);
      if (this.completedAt) this.completedAt = null; // no longer complete
    });
    return { ...res, newIndex };
  }

  /** After inserting Markdown, rebuild task line numbers and slot the new task into the flattened order. */
  _reindexAfterInsert(newLine, text) {
    const parsed = md.parsePlan(this._mdText());
    if (!parsed.ok) throw new VaultError('IO', 'Could not add the task.');
    const old = this.tasks;
    const at = parsed.tasks.findIndex((t) => t.line === newLine);
    const merged = [];
    let oi = 0;
    parsed.tasks.forEach((pt, i) => {
      if (i === at) merged.push({ text: pt.text || text, section: pt.section, line: pt.line, done: false, at: null });
      else { const o = old[oi++]; merged.push({ text: o.text, section: pt.section, line: pt.line, done: o.done, at: o.at }); }
    });
    this.tasks = merged;
  }

  async retrySave() {
    if (!this.active) return { view: null, saved: true };
    try { await this._persist(); return { view: this.view(), saved: true }; } catch (e) {
      this.dirty = true;
      return { view: this.view(), saved: false, error: e };
    }
  }

  /** Completed plan: optionally append a session note, keep files, forget the plan. */
  async finish(note) {
    const text = String(note || '').trim().slice(0, 20000);
    let error = null;
    if (text) {
      const stamp = md.fmtStamp();
      try {
        if (!this.dirty) await this._fresh();
        const sep = this.lines.length && this.lines[this.lines.length - 1].trim() === '' ? [] : [''];
        this.lines = [...this.lines, ...sep, '---', '', `**Session note (${stamp}):** ${text}`, ''];
        await this._persist();
        await this.vault.log(`🗒️ Session note saved: ${this.vault.link(this.rel, this.title)} — ${text.replace(/\s+/g, ' ').slice(0, 140)}${text.length > 140 ? '…' : ''}`);
      } catch (e) { error = e; }
    }
    if (error) return { saved: false, error };
    this.reset();
    return { saved: true };
  }

  /** Abort: 'log' keeps the plan and records progress; 'discard' deletes the plan + sidecar only. */
  async abort(mode) {
    const done = this.tasks.filter((t) => t.done).length;
    const total = this.tasks.length;
    try {
      if (mode === 'log') {
        if (this.dirty) await this._persist();
        await this.vault.log(`⏸️ Plan put away: ${this.vault.link(this.rel, this.title)} — ${done}/${total} done`);
      } else if (mode === 'discard') {
        // log first (link text only; the file is about to go), then delete
        await this.vault.log(`🗑️ Plan discarded: "${this.title.replace(/[\[\]|]/g, ' ')}" — ${done}/${total} done`);
        await this.vault.deletePlan(this.rel);
      } else throw new VaultError('BAD_MODE', 'Unknown abort choice.');
    } catch (e) { return { saved: false, error: e }; }
    this.reset();
    return { saved: true };
  }

  /* ---------- view ---------- */

  view() {
    if (!this.active) return null;
    const done = this.tasks.filter((t) => t.done).length;
    return {
      title: this.title,
      rel: this.rel,
      tasks: this.tasks.map((t, i) => ({ i, text: t.text, section: t.section, done: t.done, at: t.at })),
      done,
      total: this.tasks.length,
      complete: this.tasks.length > 0 && done === this.tasks.length,
      dirty: this.dirty,
      warnings: this.warnings.slice(),
    };
  }
}

module.exports = { Session };
