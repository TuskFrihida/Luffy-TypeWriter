'use strict';
/**
 * App configuration (NOT records). Lives in Electron's userData dir as config.json:
 *   vaultPath, folder, activePlan (path relative to the app's vault folder), sound, window {x,y}
 * Plans, sidecars and logs never go here: those belong in the vault.
 */
const fs = require('node:fs');
const path = require('node:path');

const DEFAULTS = { vaultPath: '', folder: 'Luffy-TypeWriter', activePlan: '', sound: true, window: null, tutorialDone: false, voice: { lang: 'auto', model: 'base' } };

class Config {
  constructor(dir) {
    this.file = path.join(dir, 'config.json');
    this.data = { ...DEFAULTS };
    this.loadError = null;
    this._load();
  }

  _load() {
    let raw;
    try { raw = fs.readFileSync(this.file, 'utf8'); } catch { return; } // first run
    try {
      const j = JSON.parse(raw);
      if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error('not an object');
      this.data = {
        vaultPath: typeof j.vaultPath === 'string' ? j.vaultPath : '',
        folder: typeof j.folder === 'string' && j.folder ? j.folder : DEFAULTS.folder,
        activePlan: typeof j.activePlan === 'string' ? j.activePlan : '',
        sound: j.sound !== false,
        // existing users (installed before the tutorial existed) shouldn't be walked through it
        tutorialDone: j.tutorialDone === undefined ? !!j.vaultPath : !!j.tutorialDone,
        voice: {
          lang: j.voice && ['auto', 'en', 'fr', 'ar', 'es', 'de', 'it', 'pt'].includes(j.voice.lang) ? j.voice.lang : 'auto',
          model: j.voice && ['tiny', 'base', 'small'].includes(j.voice.model) ? j.voice.model : 'base',
        },
        window: j.window && Number.isFinite(j.window.x) && Number.isFinite(j.window.y) ? { x: Math.round(j.window.x), y: Math.round(j.window.y) } : null,
      };
    } catch (e) {
      // keep the damaged file for inspection, start fresh
      try { fs.renameSync(this.file, this.file.replace(/\.json$/, `.bad-${Date.now()}.json`)); } catch { /* ignore */ }
      this.loadError = 'Settings file was damaged; starting fresh.';
    }
  }

  get(k) { return this.data[k]; }

  set(patch) {
    Object.assign(this.data, patch);
    this._save();
  }

  _save() {
    const tmp = `${this.file}.${process.pid}.tmp`;
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf8');
      fs.renameSync(tmp, this.file);
    } catch (e) {
      try { fs.rmSync(tmp, { force: true }); } catch { /* ignore */ }
      console.error('config save failed', e.message);
    }
  }
}

module.exports = { Config };
