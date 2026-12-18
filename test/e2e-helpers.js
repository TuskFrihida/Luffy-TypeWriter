'use strict';
/** Shared helpers for driving the real Electron app with playwright-core. Uses temp dirs only. */
const { _electron: electron } = require('playwright-core');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');

function tmp(prefix) { return fs.mkdtempSync(path.join(os.tmpdir(), prefix)); }

async function launch({ userData, vault, folder = 'Luffy-TypeWriter', configure = true, extraConfig = {}, args = [] } = {}) {
  userData = userData || tmp('pip-ud-');
  const cfg = path.join(userData, 'config.json');
  if (configure && vault && !fs.existsSync(cfg)) { // seed once; relaunches must see the app's own saved config
    fs.mkdirSync(userData, { recursive: true });
    fs.writeFileSync(cfg, JSON.stringify({ vaultPath: vault, folder, sound: true, ...extraConfig }));
  }
  const app = await electron.launch({
    executablePath: require('electron'),
    args: [ROOT, ...args],
    env: { ...process.env, LUFFY_USER_DATA: userData, LUFFY_DEBUG: '' },
  });
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(500);
  return { app, page, userData };
}

const bounds = (app) => app.evaluate(({ BrowserWindow }) => {
  const w = BrowserWindow.getAllWindows()[0];
  return { ...w.getBounds(), onTop: w.isAlwaysOnTop(), frame: !w.isMenuBarVisible, resizable: w.isResizable() };
});

module.exports = { launch, tmp, bounds, ROOT };
