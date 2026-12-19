'use strict';
/**
 * Electron main process: window, IPC, config. All file work is delegated to store.js / session.js.
 */
const { app, BrowserWindow, ipcMain, dialog, screen, shell, session: electronSession, Menu, protocol, net, systemPreferences, nativeImage } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');

const APP_NAME = 'Luffy-TypeWriter';
app.setName(APP_NAME);
// Tests (and curious people) can point config somewhere else without touching the real one.
if (process.env.LUFFY_USER_DATA) app.setPath('userData', process.env.LUFFY_USER_DATA);

// The renderer is served from a secure custom origin (luffy://app/) instead of file://.
// That gives it a real origin, so the speech model can be cached, workers and WebAssembly work, and
// the sender check below is exact.
protocol.registerSchemesAsPrivileged([
  { scheme: 'luffy', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } },
]);

const { Config } = require('./config');
const { Vault, VaultError, friendly } = require('./store');
const { Session } = require('./session');
const { MAX_PLAN_BYTES } = require('../shared/markdown');

const WIDTH = 380;
const HEIGHTS = { focus: 600, list: 820 };
const RENDERER_DIR = path.join(__dirname, '..', 'renderer');
const ORIGIN = 'luffy://app/';
/** True only for frames loaded from our own app origin. */
const trusted = (e) => !!(e && e.senderFrame && e.senderFrame.url.startsWith(ORIGIN));

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.wasm': 'application/wasm', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml' };

/* A picture the user picked as mascot. It is a private copy in the app-data folder, never part of the app or the vault. */
const USER_MASCOT_URL = '/user-mascot.png';
const MAX_MASCOT_BYTES = 25 * 1024 * 1024;
const MASCOT_HEIGHT = 1000; // plenty for the largest place it is drawn, even on high-density screens
const userMascotFile = () => path.join(app.getPath('userData'), 'mascot.png');
/** URL of the user's mascot (changes whenever the picture does, so it is never served stale), or '' for the built-in one. */
function userMascotUrl() {
  try { return `${USER_MASCOT_URL}?v=${Math.round(fs.statSync(userMascotFile()).mtimeMs)}`; } catch { return ''; }
}

/** Serve files from the renderer folder only (no path traversal). Cross-origin isolation headers enable multi-threaded WebAssembly for speech-to-text. */
function serveRenderer(request) {
  const { pathname } = new URL(request.url);
  const rel = decodeURIComponent(pathname === '/' ? '/index.html' : pathname);
  let file;
  if (rel === USER_MASCOT_URL) { // the one file served from outside the renderer folder: the user's own mascot picture
    file = userMascotFile();
    if (!fs.existsSync(file)) return new Response('Not found', { status: 404 });
  } else {
    file = path.resolve(RENDERER_DIR, '.' + rel);
    const inside = path.relative(RENDERER_DIR, file);
    if (!inside || inside.startsWith('..') || path.isAbsolute(inside)) return new Response('Not found', { status: 404 });
  }
  return net.fetch(pathToFileURL(file).href).then((r) => new Response(r.body, {
    status: r.status,
    headers: {
      'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'cross-origin-opener-policy': 'same-origin',
      'cross-origin-embedder-policy': 'require-corp',
      'cross-origin-resource-policy': 'same-origin',
    },
  }));
}

let win = null;
let config = null;
let vault = null; // Vault | null
let plan = null; // Session | null
let mode = 'focus';
let drag = null;
let saveTimer = null;

/* ------------------------------------------------------------------ window */

function visibleBounds(x, y, h) {
  // is the saved top-left still on some display?
  return screen.getAllDisplays().some((d) => {
    const a = d.workArea;
    return x + 60 > a.x && x < a.x + a.width - 60 && y + 40 > a.y && y < a.y + a.height - 40;
  }) && h > 0;
}

function initialPosition() {
  const saved = config.get('window');
  if (saved && visibleBounds(saved.x, saved.y, HEIGHTS.focus)) return saved;
  const a = screen.getPrimaryDisplay().workArea;
  return { x: a.x + a.width - WIDTH - 24, y: a.y + Math.max(16, Math.round((a.height - HEIGHTS.focus) / 2)) };
}

function createWindow() {
  const pos = initialPosition();
  win = new BrowserWindow({
    x: pos.x, y: pos.y, width: WIDTH, height: HEIGHTS.focus,
    frame: false, transparent: true, backgroundColor: '#00000000', hasShadow: false,
    resizable: false, maximizable: false, fullscreenable: false, minimizable: true,
    alwaysOnTop: true, skipTaskbar: false, show: false, title: APP_NAME,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false,
      devTools: !!process.env.LUFFY_DEBUG,
    },
  });
  win.setAlwaysOnTop(true, 'floating');
  win.setMenuBarVisibility(false);
  // macOS: keep the widget visible on every desktop and above full-screen apps
  if (process.platform === 'darwin') win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.loadURL(ORIGIN + 'index.html');
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault()); // dropping a file must never navigate
  win.on('closed', () => { win = null; });
}

function savePositionSoon() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    if (!win) return;
    const [x, y] = win.getPosition();
    config.set({ window: { x, y } });
  }, 250);
}

/** Resize to the focus/list height, keeping the top edge in place unless that would push it off-screen. */
function applyMode(next) {
  mode = next;
  if (!win) return;
  const b = win.getBounds();
  const h = HEIGHTS[mode];
  const area = screen.getDisplayMatching(b).workArea;
  let y = b.y;
  if (y + h > area.y + area.height) y = Math.max(area.y, area.y + area.height - h);
  win.setBounds({ x: b.x, y, width: WIDTH, height: h });
  savePositionSoon();
}

/* ------------------------------------------------------------------ vault helpers */

function detectVaults() {
  // read-only peek at Obsidian's own vault registry, so the setup screen can offer your vaults
  try {
    const f = path.join(app.getPath('appData'), 'obsidian', 'obsidian.json');
    const j = JSON.parse(fs.readFileSync(f, 'utf8'));
    return Object.values(j.vaults || {})
      .map((v) => v && v.path)
      .filter((p) => typeof p === 'string' && fs.existsSync(p));
  } catch { return []; }
}

function buildVault() {
  const vaultPath = config.get('vaultPath');
  if (!vaultPath) return null;
  return new Vault({ vaultPath, folder: config.get('folder') });
}

const fail = (e) => {
  const err = e instanceof VaultError ? e : friendly(e);
  return { ok: false, code: err.code, message: err.message, reason: e && e.reason };
};

function planResult(res) {
  // res: { view, saved, error?, justCompleted?, newIndex? }
  return {
    ok: true,
    plan: res.view,
    saved: res.saved !== false,
    saveError: res.error ? (res.error.message || String(res.error)) : null,
    justCompleted: !!res.justCompleted,
    newIndex: res.newIndex,
  };
}

/* ------------------------------------------------------------------ IPC */

// One operation at a time: file changes never interleave.
let queue = Promise.resolve();
function handle(channel, fn) {
  ipcMain.handle(channel, (event, arg) => {
    if (!trusted(event)) return { ok: false, code: 'FORBIDDEN', message: 'Untrusted sender.' };
    const run = queue.then(() => fn(arg || {})).catch((e) => fail(e));
    queue = run.catch(() => {});
    return run;
  });
}

const isStr = (s, max = 4096) => typeof s === 'string' && s.length <= max;

handle('app:init', async () => {
  const detected = detectVaults();
  const base = { ok: true, sound: config.get('sound'), detected, folder: config.get('folder'), vaultPath: config.get('vaultPath'), notice: config.loadError, platform: process.platform, tutorialDone: config.get('tutorialDone'), voice: config.get('voice'), mascot: userMascotUrl(), appName: APP_NAME };
  if (!config.get('vaultPath')) return { ...base, state: 'setup' };
  try {
    vault = buildVault();
    await vault.ensure();
  } catch (e) {
    vault = null;
    const f = fail(e);
    return { ...base, state: 'error', error: f.message };
  }
  plan = new Session(vault);
  const rel = config.get('activePlan');
  let notice = base.notice;
  let view = null;
  if (rel) {
    try {
      view = await plan.open(rel);
    } catch (e) {
      if (e.code === 'VAULT_UNAVAILABLE' || e.code === 'PERMISSION' || e.code === 'BUSY') return { ...base, state: 'error', error: fail(e).message };
      // the plan file is gone or unreadable: forget the pointer (files are left untouched)
      config.set({ activePlan: '' });
      notice = e.code === 'PLAN_MISSING' ? 'Your last plan file is no longer in the vault, so I started fresh.' : fail(e).message;
      plan = new Session(vault);
    }
  }
  return { ...base, state: 'ready', plan: view, notice, vaultLabel: vault.root };
});

handle('vault:browse', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Choose your Obsidian vault folder', properties: ['openDirectory'] });
  return { ok: true, path: r.canceled ? null : r.filePaths[0] };
});

handle('vault:set', async ({ vaultPath, folder }) => {
  if (!isStr(vaultPath, 1024) || !isStr(folder, 256) || !vaultPath.trim()) return { ok: false, message: 'Enter the vault location.' };
  if (plan && plan.active) return { ok: false, message: 'Finish or put away the current plan before changing the vault.' };
  let v;
  try {
    v = new Vault({ vaultPath: vaultPath.trim().replace(/^"|"$/g, ''), folder: folder.trim() });
  } catch { return { ok: false, message: 'That folder name is not valid. Use something like "Luffy-TypeWriter" or "Productivity/Luffy-TypeWriter".' }; }
  if (!path.isAbsolute(v.vaultPath)) return { ok: false, message: 'Use the full path to your vault folder (copy it from your file manager).' };
  await v.ensure();
  vault = v;
  plan = new Session(vault);
  config.set({ vaultPath: v.vaultPath, folder: v.folderParts.join('/'), activePlan: '' });
  return { ok: true, vaultLabel: vault.root };
});

handle('vault:openFolder', async () => {
  if (!vault) return { ok: false, message: 'No vault set.' };
  await vault.ensure();
  const err = await shell.openPath(vault.root);
  return err ? { ok: false, message: err } : { ok: true };
});

function needPlanSession() {
  if (!vault || !plan) throw new VaultError('NO_VAULT', 'Choose your Obsidian vault first.');
  return plan;
}

async function startPlan(text, opts) {
  const s = needPlanSession();
  if (!isStr(text, MAX_PLAN_BYTES)) throw new VaultError('INVALID_PLAN', "Couldn't read this plan :(");
  const view = await s.create(text, opts);
  config.set({ activePlan: s.rel });
  return { ok: true, plan: view, saved: !view.dirty, saveError: view.warnings.length ? view.warnings[view.warnings.length - 1] : null, justCompleted: false };
}

handle('plan:create', ({ text }) => startPlan(text, { kind: 'written' }));
handle('plan:import', ({ name, text }) => (isStr(name, 512) ? startPlan(text, { kind: 'imported', originalName: name }) : fail(new VaultError('INVALID_PLAN', "Couldn't read this plan :("))));

handle('plan:toggle', async ({ index }) => planResult(await needPlanSession().toggle(index)));
handle('plan:addTask', async ({ text }) => {
  if (!isStr(text, 2000)) return { ok: false, message: 'That task is too long.' };
  return planResult(await needPlanSession().addTask(text));
});
handle('plan:retry', async () => planResult(await needPlanSession().retrySave()));

handle('plan:finish', async ({ note }) => {
  const s = needPlanSession();
  const r = await s.finish(isStr(note, 20000) ? note : '');
  if (!r.saved) return { ok: false, message: r.error.message, code: r.error.code };
  config.set({ activePlan: '' });
  applyMode('focus');
  return { ok: true };
});

handle('plan:abort', async ({ mode: how }) => {
  const s = needPlanSession();
  const r = await s.abort(how);
  if (!r.saved) return { ok: false, message: r.error.message, code: r.error.code };
  config.set({ activePlan: '' });
  applyMode('focus');
  return { ok: true };
});

handle('win:mode', ({ mode: m }) => {
  if (m !== 'focus' && m !== 'list') return { ok: false };
  applyMode(m);
  return { ok: true };
});

handle('config:sound', ({ on }) => { config.set({ sound: !!on }); return { ok: true }; });
handle('config:tutorial', ({ done }) => { config.set({ tutorialDone: !!done }); return { ok: true }; });

const VOICE_LANGS = ['auto', 'en', 'fr', 'ar', 'es', 'de', 'it', 'pt'];
const VOICE_MODELS = ['tiny', 'base', 'small'];
handle('config:voice', ({ lang, model }) => {
  const cur = config.get('voice');
  const next = { lang: VOICE_LANGS.includes(lang) ? lang : cur.lang, model: VOICE_MODELS.includes(model) ? model : cur.model };
  config.set({ voice: next });
  return { ok: true, voice: next };
});

handle('mascot:choose', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Choose a mascot picture', properties: ['openFile'], filters: [{ name: 'Pictures', extensions: ['png', 'jpg', 'jpeg'] }] });
  if (r.canceled || !r.filePaths[0]) return { ok: true, canceled: true, mascot: userMascotUrl() };
  const src = r.filePaths[0];
  if (fs.statSync(src).size > MAX_MASCOT_BYTES) return { ok: false, message: 'That picture is too big (25 MB at most).' };
  let img = nativeImage.createFromBuffer(fs.readFileSync(src));
  if (img.isEmpty()) return { ok: false, message: "I can't read that picture. Use a PNG or JPG." };
  if (img.getSize().height > MASCOT_HEIGHT) img = img.resize({ height: MASCOT_HEIGHT, quality: 'best' });
  const dest = userMascotFile();
  const tmp = `${dest}.${process.pid}.tmp`;
  try { fs.writeFileSync(tmp, img.toPNG()); fs.renameSync(tmp, dest); } catch (e) { fs.rmSync(tmp, { force: true }); throw e; }
  return { ok: true, mascot: userMascotUrl() };
});
handle('mascot:reset', () => { fs.rmSync(userMascotFile(), { force: true }); return { ok: true, mascot: '' }; });

// macOS asks the user for microphone access the first time; Windows/Linux just return true.
handle('voice:access', async () => {
  if (process.platform !== 'darwin') return { ok: true, granted: true };
  const status = systemPreferences.getMediaAccessStatus('microphone');
  if (status === 'granted') return { ok: true, granted: true };
  if (status === 'denied' || status === 'restricted') return { ok: true, granted: false, denied: true };
  return { ok: true, granted: await systemPreferences.askForMediaAccess('microphone') };
});

// --- manual window drag: renderer reports pointer deltas while a non-interactive surface is held
ipcMain.handle('win:dragStart', (e) => {
  if (!win || !trusted(e)) return false;
  const [x, y] = win.getPosition();
  drag = { x, y, w: WIDTH, h: HEIGHTS[mode] };
  return true;
});
ipcMain.on('win:dragMove', (e, { dx, dy } = {}) => {
  if (!win || !drag || !trusted(e)) return;
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
  // setBounds (not setPosition) keeps the size fixed under fractional display scaling
  win.setBounds({ x: Math.round(drag.x + dx), y: Math.round(drag.y + dy), width: drag.w, height: drag.h });
});
ipcMain.on('win:dragEnd', (e) => {
  if (!trusted(e)) return;
  drag = null;
  savePositionSoon();
});
ipcMain.on('win:minimize', (e) => { if (trusted(e) && win) win.minimize(); });
ipcMain.on('win:close', (e) => { if (trusted(e)) app.quit(); });

/** The app used to be called "Pip": carry its settings over once so nobody has to set up again. */
function migrateOldConfig() {
  try {
    const dest = path.join(app.getPath('userData'), 'config.json');
    if (fs.existsSync(dest)) return;
    const old = path.join(app.getPath('appData'), 'Pip', 'config.json');
    if (!fs.existsSync(old)) return;
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(old, dest);
  } catch { /* first-run setup will simply appear */ }
}

/* ------------------------------------------------------------------ lifecycle */

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    migrateOldConfig();
    config = new Config(app.getPath('userData'));
    // macOS routes Cmd+C / Cmd+V / Cmd+Q through the app menu, so it needs one; elsewhere no menu at all.
    Menu.setApplicationMenu(process.platform === 'darwin'
      ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }])
      : null);
    protocol.handle('luffy', serveRenderer);
    // The only permission we ever grant: microphone (audio only) to our own pages, for voice memos.
    const micOnly = (wc, permission, details) => permission === 'media'
      && !!wc && wc.getURL().startsWith(ORIGIN)
      && (!details || !details.mediaTypes || details.mediaTypes.every((t) => t === 'audio'));
    electronSession.defaultSession.setPermissionRequestHandler((wc, permission, cb, details) => cb(micOnly(wc, permission, details)));
    electronSession.defaultSession.setPermissionCheckHandler((wc, permission, _origin, details) => micOnly(wc, permission, details));
    createWindow();
  });
  app.on('before-quit', () => {
    if (win && config) { const [x, y] = win.getPosition(); config.set({ window: { x, y } }); }
  });
  app.on('window-all-closed', () => app.quit());
}
