'use strict';
/**
 * The ONLY bridge between the UI and the system. Every method maps to one fixed IPC channel;
 * the renderer never gets ipcRenderer, Node, or a path to read/write.
 */
const { contextBridge, ipcRenderer } = require('electron');

const invoke = (ch, arg) => ipcRenderer.invoke(ch, arg);

contextBridge.exposeInMainWorld('pip', {
  init: () => invoke('app:init'),
  setVault: (cfg) => invoke('vault:set', cfg),
  browseVault: () => invoke('vault:browse'),
  createPlan: (text) => invoke('plan:create', { text }),
  importPlan: (name, text) => invoke('plan:import', { name, text }),
  toggle: (index) => invoke('plan:toggle', { index }),
  addTask: (text) => invoke('plan:addTask', { text }),
  retrySave: () => invoke('plan:retry'),
  finish: (note) => invoke('plan:finish', { note }),
  abort: (mode) => invoke('plan:abort', { mode }),
  setMode: (mode) => invoke('win:mode', { mode }),
  setSound: (on) => invoke('config:sound', { on }),
  setTutorialDone: (done) => invoke('config:tutorial', { done }),
  setVoice: (voice) => invoke('config:voice', voice),
  chooseMascot: () => invoke('mascot:choose'),
  resetMascot: () => invoke('mascot:reset'),
  micAccess: () => invoke('voice:access'),
  openFolder: () => invoke('vault:openFolder'),
  minimize: () => ipcRenderer.send('win:minimize'),
  close: () => ipcRenderer.send('win:close'),
  // manual window dragging (so drop targets keep working everywhere)
  dragStart: () => invoke('win:dragStart'),
  dragMove: (dx, dy) => ipcRenderer.send('win:dragMove', { dx, dy }),
  dragEnd: () => ipcRenderer.send('win:dragEnd'),
});
