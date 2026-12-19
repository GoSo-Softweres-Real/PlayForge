'use strict';

/**
 * PlayForge desktop shell.
 * Boots the bundled PlayForge server on a free local port, then loads the
 * web client in a hardened Electron window. Progress is stored inside the
 * app's userData folder so it survives updates.
 */

const path = require('path');
const fs = require('fs');
const { app, BrowserWindow, shell, Menu, dialog } = require('electron');

const APP_NAME = 'PlayForge';
let mainWindow = null;
let serverCtx = null;
let shuttingDown = false;

app.setName(APP_NAME);
app.setAppUserModelId('com.playforge.app');

// Keep a single instance; focus the existing window instead.
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });
}

function iconPath() {
  const candidates = [
    path.join(__dirname, '..', 'build', 'icon.png'),
    path.join(__dirname, '..', 'build', 'icon.ico'),
    path.join(__dirname, '..', 'web', 'assets', 'icons', 'icon-512.png')
  ];
  for (const file of candidates) {
    try {
      if (fs.existsSync(file)) return file;
    } catch {}
  }
  return undefined;
}

function isExternal(url) {
  try {
    const target = new URL(url);
    if (!serverCtx) return true;
    return target.origin !== new URL(serverCtx.url).origin;
  } catch {
    return true;
  }
}

function openExternal(url) {
  if (!/^https?:/i.test(String(url || ''))) return;
  shell.openExternal(url).catch(() => {});
}

function createWindow() {
  if (!serverCtx) return;
  const icon = iconPath();
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 900,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#070812',
    title: APP_NAME,
    icon,
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      devTools: !app.isPackaged,
      spellcheck: false,
      backgroundThrottling: false
    }
  });

  if (process.platform !== 'darwin') Menu.setApplicationMenu(null);

  mainWindow.once('ready-to-show', () => {
    mainWindow.maximize();
    mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isExternal(url)) openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (isExternal(url)) {
      event.preventDefault();
      openExternal(url);
    }
  });

  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    if (shuttingDown) return;
    dialog.showErrorBox(APP_NAME, 'The PlayForge window stopped unexpectedly (' + (details?.reason || 'unknown') + ').');
    app.quit();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.loadURL(serverCtx.url).catch((err) => {
    dialog.showErrorBox(APP_NAME, 'Could not load the PlayForge client.\n\n' + (err?.message || err));
    app.quit();
  });
}

async function boot() {
  let startServer;
  try {
    ({ startServer } = require('../server/index.js'));
  } catch (err) {
    dialog.showErrorBox(APP_NAME, 'The bundled PlayForge server is missing.\n\n' + (err?.message || err));
    app.quit();
    return;
  }

  try {
    serverCtx = await startServer({
      port: 0,
      host: '127.0.0.1',
      dataDir: path.join(app.getPath('userData'), 'data'),
      quiet: true
    });
  } catch (err) {
    dialog.showErrorBox(APP_NAME, 'PlayForge could not start its local server.\n\n' + (err?.message || err));
    app.quit();
    return;
  }

  createWindow();
}

app.whenReady().then(boot);

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
  else if (mainWindow) mainWindow.show();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  try {
    serverCtx?.shutdown();
  } catch {}
  serverCtx = null;
}

app.on('before-quit', shutdown);
process.on('exit', shutdown);
process.on('SIGINT', () => {
  shutdown();
  process.exit(0);
});
process.on('SIGTERM', () => {
  shutdown();
  process.exit(0);
});
