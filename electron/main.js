import { app, BrowserWindow, Menu, Tray, nativeImage, globalShortcut, ipcMain, screen } from 'electron';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const directory = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(directory);
const development = !app.isPackaged && process.argv.includes('--dev');
const presets = ['apple', 'karaoke', 'neon', 'minimal'];
const labels = ['Apple Music Blur', 'Kinetic Karaoke', 'Neon Cyber', 'Minimal Subtitle'];
const token = randomBytes(32).toString('hex');
let window, tray, bridge, hitTimer, hitRegion, retryTimer;
let quitting = false;
let ignoring = false;
let bridgeStatus = { state: 'starting', message: 'Starting Windows bridge…' };
let settings = { preset: 'karaoke', offset: 0, mode: 'overlay', locked: true };
let settingsPath;
let floatingBounds;

function notify(channel, payload) {
  if (window && !window.isDestroyed()) window.webContents.send(channel, payload);
}
function status(state, message) {
  bridgeStatus = { state, message };
  notify('bridge-status', bridgeStatus);
}
function stopBridge() {
  clearTimeout(retryTimer);
  const child = bridge;
  bridge = null;
  if (child) {
    child.stdin?.end();
    const kill = setTimeout(() => { if (child.exitCode === null) child.kill(); }, 1500);
    kill.unref();
  }
}
function startBridge() {
  if (bridge || quitting) return;
  if (process.platform !== 'win32') {
    status('error', 'Live Spotify requires Windows 10/11. Use the browser demo to preview styles.');
    return;
  }
  const executable = app.isPackaged
    ? path.join(process.resourcesPath, 'bridge', 'python', 'python.exe')
    : process.env.VOXEL_PYTHON || path.join(root, '.venv', 'Scripts', 'python.exe');
  const args = ['-u', app.isPackaged ? path.join(process.resourcesPath, 'bridge', 'bridge.py') : path.join(root, 'bridge.py')];
  status('starting', 'Starting Windows bridge…');
  const child = spawn(executable, args, {
    cwd: app.isPackaged ? process.resourcesPath : root,
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, VOXEL_BRIDGE_TOKEN: token, VOXEL_MANAGED: '1' },
  });
  bridge = child;
  child.stdout.on('data', (chunk) => console.log('[bridge]', chunk.toString().trim()));
  child.stderr.on('data', (chunk) => {
    const message = chunk.toString().trim();
    console.log('[bridge]', message);
    if (message.includes('Ready at')) status('ready', 'Bridge connected');
  });
  child.on('error', (error) => status('error', app.isPackaged ? `Could not start the bundled media bridge (${error.code}). Extract or download the app again, then retry.` : `Could not start Python bridge (${error.code}). Install .venv dependencies; then retry.`));
  child.on('exit', (code) => {
    if (bridge !== child) return;
    bridge = null;
    if (!quitting) {
      status('error', `Bridge exited (${code}). Check Python dependencies or port 8765; then retry.`);
    }
  });
}
function placeWindow() {
  if (!window) return;
  if (settings.mode === 'desktop') {
    floatingBounds = window.getBounds();
    const { workArea } = screen.getDisplayMatching(floatingBounds);
    const width = Math.min(1000, workArea.width);
    const height = Math.min(620, workArea.height);
    window.setBounds({ x: Math.round(workArea.x + (workArea.width - width) / 2), y: workArea.y + workArea.height - height, width, height });
    window.setAlwaysOnTop(false);
    window.moveBottom();
  } else {
    window.setAlwaysOnTop(true, 'floating');
    if (floatingBounds) window.setBounds(floatingBounds);
  }
}
function updateSettings(patch) {
  const oldMode = settings.mode;
  if (presets.includes(patch?.preset)) settings.preset = patch.preset;
  if (Number.isFinite(patch?.offset)) settings.offset = Math.round(Math.max(-2, Math.min(2, patch.offset)) * 10) / 10;
  if (['overlay', 'desktop'].includes(patch?.mode)) settings.mode = patch.mode;
  if (typeof patch?.locked === 'boolean') settings.locked = patch.locked;
  try { fs.writeFileSync(settingsPath, JSON.stringify(settings)); } catch (error) { console.error('Settings could not be saved:', error.message); }
  if (oldMode !== settings.mode) placeWindow();
  notify('settings', settings);
  refreshTray();
  return settings;
}
function refreshTray() {
  if (!tray) return;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Voxel Verse', enabled: false },
    { label: 'Click-through lock   Ctrl+Shift+L', type: 'checkbox', checked: settings.locked, click: () => updateSettings({ locked: !settings.locked }) },
    { label: 'Animation', submenu: presets.map((preset, index) => ({ label: labels[index], type: 'radio', checked: settings.preset === preset, click: () => updateSettings({ preset }) })) },
    { label: 'Desktop mode', type: 'checkbox', checked: settings.mode === 'desktop', click: () => updateSettings({ mode: settings.mode === 'desktop' ? 'overlay' : 'desktop' }) },
    { label: 'Center overlay', click: () => { window.center(); window.showInactive(); } },
    { label: 'Restart media bridge', click: () => { stopBridge(); retryTimer = setTimeout(startBridge, 1800); } },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() },
  ]));
}
function trusted(event) { return window && event.sender === window.webContents; }

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => window?.showInactive());
  app.whenReady().then(() => {
    settingsPath = path.join(app.getPath('userData'), 'settings.json');
    try {
      const saved = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
      updateSettings(saved);
    } catch { /* First launch uses the defaults above. */ }
    const { workArea } = screen.getPrimaryDisplay();
    window = new BrowserWindow({
      width: Math.min(1000, workArea.width), height: Math.min(700, workArea.height),
      transparent: true, frame: false, alwaysOnTop: true, skipTaskbar: true,
      hasShadow: false, resizable: false, backgroundColor: '#00000000', show: false,
      webPreferences: { preload: path.join(directory, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false },
    });
    window.setMenu(null);
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.webContents.on('will-navigate', (event) => event.preventDefault());
    window.on('ready-to-show', () => { placeWindow(); window.showInactive(); });
    window.on('closed', () => { window = null; app.quit(); });
    if (development) window.loadURL('http://127.0.0.1:5173');
    else window.loadFile(path.join(root, 'dist', 'index.html'));
    // Native cursor hit testing also works while the rest of the window ignores input.
    hitTimer = setInterval(() => {
      if (!window || window.isDestroyed()) return;
      const cursor = screen.getCursorScreenPoint();
      const bounds = window.getBounds();
      const x = cursor.x - bounds.x, y = cursor.y - bounds.y;
      const overPill = hitRegion && x >= hitRegion.x && x <= hitRegion.x + hitRegion.width && y >= hitRegion.y && y <= hitRegion.y + hitRegion.height;
      const next = settings.locked && !overPill;
      if (next !== ignoring) { window.setIgnoreMouseEvents(next, { forward: true }); ignoring = next; }
    }, 40);
    tray = new Tray(nativeImage.createFromPath(path.join(directory, 'icon.png')).resize({ width: 24, height: 24 }));
    tray.setToolTip('Voxel Verse · Ctrl+Shift+L to unlock');
    tray.on('double-click', () => { updateSettings({ locked: false }); window.show(); });
    refreshTray();
    if (!globalShortcut.register('CommandOrControl+Shift+L', () => updateSettings({ locked: !settings.locked }))) {
      console.warn('Shortcut unavailable; use the tray to unlock.');
    }
    ipcMain.handle('config:get', (event) => trusted(event) ? { settings, token, bridgeStatus } : null);
    ipcMain.handle('settings:set', (event, patch) => trusted(event) ? updateSettings(patch) : null);
    ipcMain.handle('bridge:retry', (event) => { if (trusted(event)) { stopBridge(); retryTimer = setTimeout(startBridge, 1800); } });
    ipcMain.on('app:quit', (event) => { if (trusted(event)) app.quit(); });
    ipcMain.on('hit-region', (event, rect) => {
      if (trusted(event) && rect && ['x', 'y', 'width', 'height'].every(key => Number.isFinite(rect[key]))) {
        hitRegion = { x: rect.x, y: rect.y, width: Math.min(1100, Math.max(0, rect.width)), height: Math.min(700, Math.max(0, rect.height)) };
      }
    });
    ipcMain.handle('lyrics:fetch', async (event, query, search) => {
      if (!trusted(event) || typeof query !== 'object' || query === null) throw new Error('Invalid lyrics request');
      const url = new URL(`https://lrclib.net/api/${search === true ? 'search' : 'get'}`);
      for (const key of ['track_name', 'artist_name', 'album_name', 'duration']) {
        if (query[key] !== undefined) url.searchParams.set(key, String(query[key]).slice(0, 500));
      }
      const response = await fetch(url, { signal: AbortSignal.timeout(10000), headers: { 'User-Agent': 'VoxelVerse/1.0.0 (desktop lyrics overlay)' } });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error(`LRCLIB returned ${response.status}`);
      return response.json();
    });
    startBridge();
  });
}
app.on('before-quit', (event) => {
  if (quitting) return;
  quitting = true;
  clearInterval(hitTimer);
  globalShortcut.unregisterAll();
  tray?.destroy();
  const child = bridge;
  if (!child || child.exitCode !== null) { stopBridge(); return; }
  // Let the bridge release its DLLs before a portable launcher removes its temporary files.
  event.preventDefault();
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    clearTimeout(deadline);
    if (child.exitCode === null) child.kill();
    app.quit();
  };
  const deadline = setTimeout(finish, 2500);
  child.once('exit', finish);
  child.once('error', finish);
  stopBridge();
});
app.on('window-all-closed', () => app.quit());
