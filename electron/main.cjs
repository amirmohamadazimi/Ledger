const { app, BrowserWindow, ipcMain, Menu, nativeImage, shell, Tray } = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const DIST_DIR = path.join(__dirname, '..', 'dist');
const ICON_PATH = path.join(__dirname, '..', 'public', 'pwa-512x512.png');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};

let mainWindow = null;
let miniWindow = null;
let tray = null;
let staticServer = null;
let isQuitting = false;
let latestSnapshot = {
  displayText: '50:00',
  modeLabel: 'Focus · 50m',
  taskTitle: 'Program Ledger',
  accentHex: '#2557d6',
  isPaused: false,
  progressPct: 0,
  running: false,
};

function startStaticServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const safeRel = path.normalize(urlPath).replace(/^(\.\.(\/|\\|$))+/, '');
      let filePath = path.join(DIST_DIR, safeRel === '/' || safeRel === '\\' ? 'index.html' : safeRel);

      if (!filePath.startsWith(DIST_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(DIST_DIR, 'index.html');
      }

      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      staticServer = server;
      resolve(`http://localhost:${addr.port}`);
    });
  });
}

function isAllowedExternalUrl(raw) {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function createMiniTimerWindow() {
  if (miniWindow && !miniWindow.isDestroyed()) {
    miniWindow.show();
    miniWindow.focus();
    pushSnapshotToMini();
    return;
  }

  miniWindow = new BrowserWindow({
    width: 312,
    height: 162,
    frame: false,
    resizable: false,
    alwaysOnTop: true,
    skipTaskbar: false,
    backgroundColor: '#0c0f14',
    title: 'Program Ledger Timer',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  miniWindow.setAlwaysOnTop(true, 'floating');
  miniWindow.loadFile(path.join(__dirname, 'mini-timer.html'));

  miniWindow.webContents.on('did-finish-load', () => {
    pushSnapshotToMini();
  });

  miniWindow.on('closed', () => {
    miniWindow = null;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('mini-timer:closed');
    }
  });
}

function pushSnapshotToMini() {
  if (miniWindow && !miniWindow.isDestroyed()) {
    miniWindow.webContents.send('mini-timer:snapshot', latestSnapshot);
  }
}

function createTray() {
  if (tray) return;
  const img = fs.existsSync(ICON_PATH)
    ? nativeImage.createFromPath(ICON_PATH).resize({ width: 16, height: 16 })
    : nativeImage.createEmpty();

  tray = new Tray(img);
  tray.setToolTip('Program Ledger');

  const menu = Menu.buildFromTemplate([
    {
      label: 'Open Program Ledger',
      click: () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.show();
          mainWindow.focus();
        }
      },
    },
    {
      label: 'Show Floating Timer',
      click: () => createMiniTimerWindow(),
    },
    { type: 'separator' },
    {
      label: 'Quit Program Ledger',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(menu);
  tray.on('click', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

async function createMainWindow() {
  const startUrl = process.env.PROGRAM_LEDGER_URL || (await startStaticServer());

  mainWindow = new BrowserWindow({
    width: 1220,
    height: 820,
    minWidth: 420,
    minHeight: 620,
    backgroundColor: '#f7f7f5',
    icon: fs.existsSync(ICON_PATH) ? ICON_PATH : undefined,
    title: 'Program Ledger',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.loadURL(startUrl);

  // Open external links in default browser, while allowing Firebase/Google auth popups
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (
      url.includes('accounts.google.com') ||
      url.includes('firebaseapp.com/__/auth') ||
      url.includes('googleapis.com')
    ) {
      return { action: 'allow' };
    }
    if (isAllowedExternalUrl(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  // Keep floating mini-timer alive on Windows when closing the main window while a timer is running
  mainWindow.on('close', (event) => {
    if (!isQuitting && latestSnapshot.running) {
      event.preventDefault();
      mainWindow.hide();
      createMiniTimerWindow();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// IPC bridge between main renderer and floating mini-timer window
ipcMain.on('mini-timer:open', () => {
  createMiniTimerWindow();
});

ipcMain.on('mini-timer:close', () => {
  if (miniWindow && !miniWindow.isDestroyed()) {
    miniWindow.close();
  }
});

ipcMain.on('mini-timer:update', (_event, snapshot) => {
  if (!snapshot || typeof snapshot !== 'object') return;
  latestSnapshot = {
    displayText: String(snapshot.displayText || '50:00').slice(0, 16),
    modeLabel: String(snapshot.modeLabel || 'Focus · 50m').slice(0, 40),
    taskTitle: String(snapshot.taskTitle || 'Program Ledger').slice(0, 120),
    accentHex: /^#[0-9a-fA-F]{6}$/.test(String(snapshot.accentHex || ''))
      ? snapshot.accentHex
      : '#2557d6',
    isPaused: Boolean(snapshot.isPaused),
    progressPct: Math.min(100, Math.max(0, Number(snapshot.progressPct) || 0)),
    running: Boolean(snapshot.running),
  };
  pushSnapshotToMini();
});

ipcMain.on('mini-timer:action', (_event, action) => {
  if (action === 'restore') {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
      mainWindow.focus();
    }
    return;
  }
  if (
    (action === 'toggle-pause' || action === 'complete' || action === 'relax') &&
    mainWindow &&
    !mainWindow.isDestroyed()
  ) {
    mainWindow.webContents.send('mini-timer:action', action);
  }
});

app.whenReady().then(async () => {
  createTray();
  await createMainWindow();
});

app.on('before-quit', () => {
  isQuitting = true;
  if (staticServer) {
    staticServer.close();
    staticServer = null;
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && isQuitting) {
    app.quit();
  }
});
