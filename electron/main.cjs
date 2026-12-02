const { app, BrowserWindow, ipcMain, Menu, nativeImage, session, shell, Tray } = require('electron');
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

const AUTH_CALLBACK_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Program Ledger — Sign-In Complete</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #f7f7f5; color: #16181d; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; }
    .card { max-width: 360px; background: #fff; border: 1px solid #e2e4e9; border-radius: 10px; padding: 24px; text-align: center; }
    h1 { font-size: 18px; margin: 0 0 8px; }
    p { font-size: 14px; color: #5b6270; margin: 0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="card">
    <h1 id="title">Completing sign-in…</h1>
    <p id="msg">Sending your session back to Program Ledger.</p>
  </div>
  <script>
    (async () => {
      const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const idToken = hash.get('id_token') || '';
      const accessToken = hash.get('access_token') || '';
      const state = hash.get('state') || '';
      window.history.replaceState(null, '', '/auth-callback');
      try {
        const res = await fetch('/auth-callback-complete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken, accessToken, state }),
        });
        if (!res.ok) throw new Error('Callback rejected');
        document.getElementById('title').textContent = 'Signed in to Program Ledger';
        document.getElementById('msg').textContent = 'You can close this browser tab and return to the app.';
        window.close();
      } catch (e) {
        document.getElementById('title').textContent = 'Could not finish sign-in';
        document.getElementById('msg').textContent = 'Please return to Program Ledger and try again.';
      }
    })();
  </script>
</body>
</html>`;

let mainWindow = null;
let miniWindow = null;
let tray = null;
let staticServer = null;
let serverPort = 0;
let isQuitting = false;
let pendingExternalAuth = null;

let latestSnapshot = {
  displayText: '50:00',
  modeLabel: 'Focus · 50m',
  taskTitle: 'Program Ledger',
  accentHex: '#2557d6',
  isPaused: false,
  progressPct: 0,
  running: false,
};

function getCleanChromeUserAgent() {
  const base = app.userAgentFallback || '';
  const cleaned = base
    .replace(/\s*Electron\/[^\s]+/gi, '')
    .replace(/\s*Program[- ]Ledger\/[^\s]+/gi, '')
    .replace(/\s*react-example\/[^\s]+/gi, '')
    .trim();
  return (
    cleaned ||
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
  );
}

function isAuthPopupUrl(raw) {
  if (!raw || raw === 'about:blank') return true;
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'accounts.google.com' ||
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.endsWith('.firebaseapp.com') ||
      host.endsWith('.google.com') ||
      host.endsWith('.googleapis.com') ||
      host.endsWith('.gstatic.com')
    );
  } catch {
    return false;
  }
}

function startStaticServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);

      if (req.method === 'GET' && urlPath === '/auth-callback') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(AUTH_CALLBACK_HTML);
        return;
      }

      if (req.method === 'POST' && urlPath === '/auth-callback-complete') {
        let body = '';
        req.on('data', (chunk) => {
          body += chunk;
          if (body.length > 64 * 1024) {
            req.destroy();
          }
        });
        req.on('end', () => {
          try {
            const payload = JSON.parse(body || '{}');
            if (
              !pendingExternalAuth ||
              !payload.idToken ||
              payload.state !== pendingExternalAuth.state
            ) {
              res.writeHead(400, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ ok: false }));
              return;
            }
            const resolver = pendingExternalAuth;
            pendingExternalAuth = null;
            clearTimeout(resolver.timer);
            resolver.resolve({
              idToken: String(payload.idToken),
              accessToken: payload.accessToken ? String(payload.accessToken) : null,
              state: String(payload.state),
            });
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.show();
              mainWindow.focus();
            }
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true }));
          } catch {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: false }));
          }
        });
        return;
      }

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
      serverPort = addr.port;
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

  // Allow Firebase signInWithPopup (which opens about:blank first, then redirects to firebaseapp.com & accounts.google.com)
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isAuthPopupUrl(url)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 520,
          height: 680,
          autoHideMenuBar: true,
          webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: true,
          },
        },
      };
    }
    if (isAllowedExternalUrl(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('did-create-window', (childWindow) => {
    childWindow.setMenuBarVisibility(false);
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

// External system-browser OAuth fallback using local loopback callback
ipcMain.handle('auth:external', async (_event, payload) => {
  const bridgeBaseUrl = String(payload?.bridgeBaseUrl || '').trim().replace(/\/+$/, '');
  const state = String(payload?.state || '').trim();
  if (!bridgeBaseUrl || !isAllowedExternalUrl(bridgeBaseUrl) || !state || !serverPort) {
    throw new Error('External browser auth is not configured.');
  }

  if (pendingExternalAuth) {
    clearTimeout(pendingExternalAuth.timer);
    pendingExternalAuth.reject(new Error('Replaced by a newer sign-in attempt.'));
    pendingExternalAuth = null;
  }

  const returnUrl = `http://localhost:${serverPort}/auth-callback`;
  const authUrl = `${bridgeBaseUrl}/?nativeAuth=1&returnUrl=${encodeURIComponent(returnUrl)}&state=${encodeURIComponent(state)}`;

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      if (pendingExternalAuth && pendingExternalAuth.state === state) {
        pendingExternalAuth = null;
        reject(new Error('Browser sign-in timed out.'));
      }
    }, 3 * 60 * 1000);

    pendingExternalAuth = { state, resolve, reject, timer };
    shell.openExternal(authUrl).catch((err) => {
      clearTimeout(timer);
      pendingExternalAuth = null;
      reject(err);
    });
  });
});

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
  const cleanUa = getCleanChromeUserAgent();
  app.userAgentFallback = cleanUa;
  session.defaultSession.setUserAgent(cleanUa);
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
