// Desktop (downloadable) version: a window that loads the same game from your game server,
// so desktop and browser players meet in the same world.
const { app, BrowserWindow, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

function readServerUrl() {
  if (process.env.GAME_SERVER_URL) return process.env.GAME_SERVER_URL;
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8'));
    if (cfg.serverUrl) return cfg.serverUrl;
  } catch { /* use default */ }
  return 'http://localhost:3000';
}

const SERVER_URL = readServerUrl();
const SERVER_ORIGIN = new URL(SERVER_URL).origin;

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#0a1230',
    title: 'Bharat Explorer',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Only the game server is loaded inside the app; other links open in the normal browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith('file://')) return;
    if (new URL(url).origin !== SERVER_ORIGIN) event.preventDefault();
  });
  win.webContents.on('did-fail-load', (_e, _code, _desc, url, isMainFrame) => {
    if (isMainFrame && !url.startsWith('file://')) {
      win.loadFile(path.join(__dirname, 'offline.html'), { query: { server: SERVER_URL } });
    }
  });

  win.loadURL(SERVER_URL);
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
