'use strict';
/**
 * Vault persistence: every record lives as plain files under  <vault>/<folder>/ .
 *
 *   <vault>/<folder>/Plans/<name>.md
 *   <vault>/<folder>/Plans/<name>.progress.json
 *   <vault>/<folder>/Activity Log.md
 *
 * Rules enforced here (and nowhere else):
 *  - the vault directory must already exist; we never create a vault.
 *  - every path we touch is verified to stay inside the app's vault folder.
 *  - writes are atomic (temp file + rename); new files never overwrite (flag 'wx').
 *  - failures are thrown as VaultError with a user-facing message; we never fall back
 *    to storing records anywhere else.
 */
const fs = require('node:fs/promises');
const path = require('node:path');
const { fmtDay, fmtTime, fileStamp, safeSegment } = require('../shared/markdown');

class VaultError extends Error {
  constructor(code, message, cause) {
    super(message);
    this.name = 'VaultError';
    this.code = code;
    this.cause = cause;
  }
}

/** Turn a raw fs error into something a person can act on. */
function friendly(e, what = 'save') {
  if (e instanceof VaultError) return e;
  const c = e && e.code;
  if (c === 'ENOENT') return new VaultError('VAULT_UNAVAILABLE', `Can't reach your Obsidian folder, so I couldn't ${what}. Is the vault drive connected?`, e);
  if (c === 'EACCES' || c === 'EPERM') return new VaultError('PERMISSION', `Windows won't let me write there (permission denied), so I couldn't ${what}.`, e);
  if (c === 'EBUSY') return new VaultError('BUSY', `That file is locked by another program, so I couldn't ${what}. Try again in a moment.`, e);
  if (c === 'ENOSPC') return new VaultError('DISK_FULL', `The disk is full, so I couldn't ${what}.`, e);
  if (c === 'EEXIST') return new VaultError('EXISTS', `A file with that name already exists.`, e);
  return new VaultError('IO', `Couldn't ${what}: ${(e && e.message) || e}`, e);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Vault {
  /** @param {{vaultPath:string, folder:string}} cfg */
  constructor({ vaultPath, folder }) {
    this.vaultPath = path.resolve(vaultPath);
    this.folderParts = splitFolder(folder);
    if (!this.folderParts.length) throw new VaultError('BAD_FOLDER', 'Folder name is empty or invalid.');
    this.root = path.join(this.vaultPath, ...this.folderParts);
    this.plansDir = path.join(this.root, 'Plans');
    this.logPath = path.join(this.root, 'Activity Log.md');
  }

  /** Vault must exist; the app's folders are created on demand. */
  async ensure() {
    let st;
    try { st = await fs.stat(this.vaultPath); } catch (e) { throw friendly(e, 'open the vault'); }
    if (!st.isDirectory()) throw new VaultError('VAULT_UNAVAILABLE', 'The vault path is not a folder.');
    try { await fs.mkdir(this.plansDir, { recursive: true }); } catch (e) { throw friendly(e, 'create the app folder'); }
  }

  /** Resolve a plan path (relative to the app folder, e.g. "Plans/foo.md") and refuse anything outside Plans/. */
  planPath(rel) {
    if (typeof rel !== 'string' || !rel || path.isAbsolute(rel) || rel.includes('\0')) throw new VaultError('BAD_PATH', 'Invalid plan path.');
    const abs = path.resolve(this.root, rel);
    const within = path.relative(this.plansDir, abs);
    if (!within || within.startsWith('..') || path.isAbsolute(within) || within.includes(path.sep)) {
      throw new VaultError('BAD_PATH', 'Plan path is outside the Plans folder.');
    }
    if (!abs.toLowerCase().endsWith('.md')) throw new VaultError('BAD_PATH', 'Plan must be a .md file.');
    return abs;
  }
  sidecarPath(rel) { return this.planPath(rel).replace(/\.md$/i, '.progress.json'); }
  relOf(name) { return `Plans/${name}`; }

  async exists(p) { try { await fs.access(p); return true; } catch { return false; } }
  async planExists(rel) { return this.exists(this.planPath(rel)); }

  /** Atomic replace. Retries briefly because Obsidian/AV may hold the target open on Windows. */
  async atomicWrite(file, data) {
    const tmp = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.${Date.now()}.tmp`);
    try {
      await fs.writeFile(tmp, data, 'utf8');
      let lastErr;
      for (let i = 0; i < 4; i++) {
        try { await fs.rename(tmp, file); return; } catch (e) {
          lastErr = e;
          if (!['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) break;
          await sleep(60 * (i + 1));
        }
      }
      throw lastErr;
    } catch (e) {
      await fs.rm(tmp, { force: true }).catch(() => {});
      throw friendly(e, 'save');
    }
  }

  /**
   * Create a brand-new plan file without ever overwriting. `stem` is the desired name without extension.
   * On collision (md OR a leftover sidecar) a timestamp suffix is added. Returns the relative path.
   */
  async createPlan(stem, text) {
    await this.ensure();
    const tries = [stem, `${stem}-${fileStamp()}`];
    for (let n = 2; n < 50; n++) tries.push(`${stem}-${fileStamp()}-${n}`);
    for (const t of tries) {
      const rel = this.relOf(`${t}.md`);
      const file = this.planPath(rel);
      if (await this.exists(this.sidecarPath(rel))) continue;
      try {
        await fs.writeFile(file, text, { encoding: 'utf8', flag: 'wx' });
        return rel;
      } catch (e) {
        if (e.code === 'EEXIST') continue;
        throw friendly(e, 'save the plan');
      }
    }
    throw new VaultError('EXISTS', 'Could not find a free file name for this plan.');
  }

  async readPlan(rel) {
    const file = this.planPath(rel);
    try { return await fs.readFile(file, 'utf8'); } catch (e) {
      if (e.code === 'ENOENT') {
        // distinguish "plan was deleted" from "vault is gone"
        if (!(await this.exists(this.vaultPath))) throw friendly(e, 'read the plan');
        throw new VaultError('PLAN_MISSING', 'That plan file no longer exists.', e);
      }
      throw friendly(e, 'read the plan');
    }
  }

  /** Returns { data|null, problem|null }. Never throws for missing/malformed sidecars. */
  async readSidecar(rel) {
    let raw;
    try { raw = await fs.readFile(this.sidecarPath(rel), 'utf8'); } catch (e) {
      if (e.code === 'ENOENT') return { data: null, problem: 'missing' };
      throw friendly(e, 'read progress');
    }
    try {
      const j = JSON.parse(raw);
      if (!j || !Array.isArray(j.tasks)) return { data: null, problem: 'malformed' };
      const tasks = j.tasks.map((t) => ({
        done: !!(t && t.done),
        at: t && t.done && typeof t.at === 'string' && !isNaN(Date.parse(t.at)) ? t.at : null,
      }));
      return { data: { plan: j.plan, tasks, completedAt: typeof j.completedAt === 'string' ? j.completedAt : null }, problem: null };
    } catch {
      return { data: null, problem: 'malformed' };
    }
  }

  /** Keep a damaged sidecar for inspection before we replace it. */
  async quarantineSidecar(rel) {
    const f = this.sidecarPath(rel);
    await fs.rename(f, f.replace(/\.json$/, `.bad-${fileStamp()}.json`)).catch(() => {});
  }

  async writePlanFiles(rel, mdText, sidecar) {
    await this.ensure();
    // Markdown first, then sidecar: a crash in between leaves the sidecar (authoritative) one step behind,
    // which the next load repairs by re-syncing the Markdown.
    await this.atomicWrite(this.planPath(rel), mdText);
    await this.atomicWrite(this.sidecarPath(rel), JSON.stringify({ plan: rel, ...sidecar }, null, 2) + '\n');
  }
  async writeSidecarOnly(rel, sidecar) {
    await this.atomicWrite(this.sidecarPath(rel), JSON.stringify({ plan: rel, ...sidecar }, null, 2) + '\n');
  }
  async writeMarkdownOnly(rel, mdText) {
    await this.atomicWrite(this.planPath(rel), mdText);
  }

  /** Delete exactly one plan and its sidecar. Nothing else, ever. */
  async deletePlan(rel) {
    const md = this.planPath(rel);
    const sc = this.sidecarPath(rel);
    for (const f of [md, sc]) {
      try { await fs.unlink(f); } catch (e) { if (e.code !== 'ENOENT') throw friendly(e, 'delete the plan'); }
    }
  }

  /** Obsidian wiki-link to a plan, using the vault-relative path so it is unambiguous. */
  link(rel, title) {
    const vaultRel = [...this.folderParts, ...rel.replace(/\.md$/i, '').split('/')].join('/');
    const label = String(title || '').replace(/[\[\]|#^]/g, ' ').replace(/\s+/g, ' ').trim();
    return label ? `[[${vaultRel}|${label}]]` : `[[${vaultRel}]]`;
  }

  /** Append one bullet to the activity log, under a "## YYYY-MM-DD" heading. */
  async log(text, when = new Date()) {
    await this.ensure();
    let cur = '';
    try { cur = await fs.readFile(this.logPath, 'utf8'); } catch (e) { if (e.code !== 'ENOENT') throw friendly(e, 'update the activity log'); }
    if (!cur.trim()) cur = '# Luffy-TypeWriter Activity Log\n\nA running record written by Luffy-TypeWriter. Plans are linked so you can jump straight to them.\n';
    const nl = cur.includes('\r\n') ? '\r\n' : '\n';
    const day = fmtDay(when);
    let out = cur.replace(/\s+$/, '') + nl;
    const headings = [...cur.matchAll(/^## (\d{4}-\d{2}-\d{2})\s*$/gm)];
    const last = headings.length ? headings[headings.length - 1][1] : null;
    if (last !== day) out += `${nl}## ${day}${nl}${nl}`;
    out += `- ${fmtTime(when)} — ${text.replace(/\r?\n/g, ' ')}${nl}`;
    await this.atomicWrite(this.logPath, out);
  }
}

/** "Productivity/Luffy-TypeWriter" -> ['Productivity','Luffy-TypeWriter']; rejects traversal and absolute paths. */
function splitFolder(folder) {
  if (typeof folder !== 'string') return [];
  const parts = folder.split(/[\\/]+/).map((p) => p.trim()).filter(Boolean);
  if (parts.some((p) => p === '..' || p === '.' || /^[a-zA-Z]:$/.test(p))) return [];
  return parts.map((p) => safeSegment(p, { keepCase: true }) || '').filter(Boolean).length === parts.length
    ? parts.map((p) => safeSegment(p, { keepCase: true }))
    : [];
}

module.exports = { Vault, VaultError, friendly, splitFolder };
