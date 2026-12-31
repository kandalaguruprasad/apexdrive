const { app, BrowserWindow, Tray, Menu, ipcMain, nativeImage, nativeTheme, clipboard, Notification } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const QRCode = require('qrcode');
const { Bridge } = require('./bridge');

// Only one copy may run. A second one must stop here, before it opens ports or windows.
if (!app.requestSingleInstanceLock()) { app.exit(0); return; }

// The windows only ever show the app's own files: no other page may open in them.
app.on('web-contents-created', (_e, wc) => {
  wc.on('will-navigate', (e) => e.preventDefault());
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
});

// Windows only says "on" when it is asked with the same arguments the entry was made with.
const LOGIN = { args: ['--hidden'] };
nativeTheme.themeSource = 'dark';

const ICON = path.join(__dirname, 'assets', 'apexdrive.ico');
let win, tray, bridge, settings = {}, settingsFile, quitting = false;
let driver = { mode: 'monitor', error: '' }; // mode actually running: 'controller' | 'monitor'
let portError = ''; // kept apart from the driver's message, so switching modes cannot hide it
let wasConnected = false;

function loadSettings() { try { settings = JSON.parse(fs.readFileSync(settingsFile, 'utf8')); } catch { settings = {}; } }
function saveSettings() { try { fs.writeFileSync(settingsFile, JSON.stringify(settings)); } catch {} }
const newCode = () => 100000 + crypto.randomInt(900000);

function lanIps() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) if (a.family === 'IPv4' && !a.internal) out.push(a.address);
  const rank = (ip) => (/^192\.168\./.test(ip) ? 0 : /^10\./.test(ip) ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ? 2 : 3);
  out.sort((a, b) => rank(a) - rank(b));
  return out.length ? out : ['127.0.0.1'];
}
const currentIp = () => { const ips = lanIps(); return ips.includes(settings.ip) ? settings.ip : ips[0]; };
const pairingUrl = () => `apexdrive://pair?ip=${currentIp()}&code=${settings.code}`;

async function buildState() {
  return {
    ips: lanIps(), ip: currentIp(), code: settings.code, pairing: pairingUrl(),
    qr: await QRCode.toDataURL(pairingUrl(), { margin: 1, width: 300, color: { dark: '#16191e', light: '#ffffff' } }),
    wantMode: settings.mode || 'controller', mode: driver.mode, driverError: [portError, driver.error].filter(Boolean).join(' '),
    autostart: app.getLoginItemSettings(LOGIN).openAtLogin, version: app.getVersion(), host: os.hostname(),
  };
}
async function pushState() { const s = await buildState(); if (win && !win.isDestroyed()) win.webContents.send('state', s); updateTray(s); }

function updateTray(s) {
  if (!tray) return;
  tray.setToolTip('ApexDrive - ' + (wasConnected ? 'phone connected' : 'waiting for phone') + (s.mode === 'controller' ? '' : ' (monitor only)'));
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'ApexDrive', enabled: false },
    { label: s.mode === 'controller' ? 'Virtual Xbox controller active' : 'Monitor only (no controller)', enabled: false },
    { type: 'separator' },
    { label: 'Open', click: showWindow },
    { label: 'Start with Windows', type: 'checkbox', checked: s.autostart, click: (m) => setAutostart(m.checked) },
    { type: 'separator' },
    { label: 'Quit (stops the bridge)', click: () => { quitting = true; app.quit(); } },
  ]));
}
function showWindow() { if (!win || win.isDestroyed()) createWindow(); if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
function setAutostart(on) { app.setLoginItemSettings({ openAtLogin: !!on, ...LOGIN }); pushState(); }

function createWindow() {
  win = new BrowserWindow({
    width: 940, height: 700, minWidth: 820, minHeight: 600, show: false, backgroundColor: '#16191e', icon: ICON,
    title: 'ApexDrive', autoHideMenuBar: true,
    titleBarStyle: 'hidden', titleBarOverlay: { color: '#16191e', symbolColor: '#9aa4ad', height: 40 },
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true },
  });
  win.loadFile(path.join(__dirname, 'ui', 'index.html'));
  win.once('ready-to-show', () => { if (!process.argv.includes('--hidden')) win.show(); });
  win.on('close', (e) => { if (!quitting) { e.preventDefault(); win.hide(); } }); // keep running in the tray
}

// Create (or drop) the virtual Xbox controller according to the chosen mode.
function applyMode() {
  const want = settings.mode || 'controller';
  if (want === 'controller') {
    try {
      const { Gamepad } = require('./vigem');
      bridge.setBackend(new Gamepad());
      driver = { mode: 'controller', error: '' };
    } catch (e) {
      bridge.setBackend(null);
      driver = { mode: 'monitor', error: String(e.message || e) };
    }
  } else { bridge.setBackend(null); driver = { mode: 'monitor', error: '' }; }
}

async function startBridge() {
  bridge = new Bridge({ code: settings.code });
  bridge.on('state', (s) => {
    if (win && !win.isDestroyed() && win.isVisible()) win.webContents.send('live', s);
    if (s.connected !== wasConnected) {
      wasConnected = s.connected; pushState();
      if (s.connected && Notification.isSupported() && (!win || !win.isVisible())) new Notification({ title: 'ApexDrive', body: 'Phone connected', silent: true }).show();
    }
  });
  bridge.on('error', (e) => { driver.error = String(e.message || e); pushState(); });
  try { await bridge.start(); }
  catch (e) { portError = e.code === 'EADDRINUSE' ? 'UDP port 27990 is already in use. Close the old ApexDrive bridge and restart this app.' : 'Could not start: ' + e.message; }
  applyMode();
}

ipcMain.handle('state:get', buildState);
ipcMain.on('ip:set', (_e, ip) => { settings.ip = ip; saveSettings(); pushState(); });
ipcMain.on('mode:set', (_e, m) => { settings.mode = m === 'monitor' ? 'monitor' : 'controller'; saveSettings(); applyMode(); pushState(); });
ipcMain.on('autostart:set', (_e, on) => setAutostart(on));
ipcMain.on('code:new', () => { settings.code = newCode(); saveSettings(); bridge.setCode(settings.code); pushState(); });
ipcMain.on('pairing:copy', () => clipboard.writeText(pairingUrl()));

app.on('second-instance', showWindow);
app.whenReady().then(async () => {
  settingsFile = path.join(app.getPath('userData'), 'settings.json');
  loadSettings();
  if (!(settings.code >= 100000 && settings.code <= 999999)) { settings.code = newCode(); saveSettings(); } // stays the same between launches: pair once
  tray = new Tray(nativeImage.createFromPath(ICON));
  tray.on('click', showWindow);
  createWindow();
  await startBridge();
  pushState();
});
app.on('window-all-closed', () => {});
app.on('before-quit', () => { quitting = true; if (bridge) bridge.stop(); });
