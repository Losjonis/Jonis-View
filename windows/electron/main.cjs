const { app, BrowserWindow, ipcMain, session, powerSaveBlocker, screen } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const page = pathToFileURL(path.join(__dirname, '../src/index.html')).href;
let win, blocker;
function keepAwake(active) {
  if (active && blocker === undefined) blocker = powerSaveBlocker.start('prevent-display-sleep');
  if (!active && blocker !== undefined) { powerSaveBlocker.stop(blocker); blocker = undefined; }
}
app.whenReady().then(() => {
  session.defaultSession.setPermissionCheckHandler((wc, permission) => wc === win?.webContents && wc.getURL() === page && ['media', 'speaker-selection'].includes(permission));
  session.defaultSession.setPermissionRequestHandler((wc, permission, callback) => callback(wc === win?.webContents && wc.getURL() === page && ['media', 'speaker-selection'].includes(permission)));
  win = new BrowserWindow({ width: 1180, height: 760, minWidth: 680, minHeight: 440, backgroundColor: '#1c191d', title: 'Jonis View', show: false, autoHideMenuBar: true, webPreferences: { additionalArguments: ['--jonis-locale='+((!app.isPackaged && process.env.JONIS_TEST_LOCALE) || app.getPreferredSystemLanguages()[0] || app.getLocale())], preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false } });
  win.once('ready-to-show', () => win.show()); // no empty or half-drawn window
  win.setMenu(null);
  win.setIcon(path.join(__dirname, '../src/icon.ico'));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, url) => { if (url !== page) event.preventDefault(); });
  win.on('enter-full-screen', () => win.webContents.send('fullscreen', true));
  win.on('leave-full-screen', () => win.webContents.send('fullscreen', false));
  win.on('closed', () => keepAwake(false));
  ipcMain.handle('fullscreen', (event, value) => { if (event.sender !== win.webContents) return; win.setFullScreen(Boolean(value)); return win.isFullScreen(); });
  ipcMain.handle('awake', (event, value) => { if (event.sender === win.webContents) keepAwake(Boolean(value)); });
  // Always on top and the compact mini window (bottom-right corner, 16:9, always on top).
  let pinned = false, restore = null;
  const MIN = [680, 440];
  ipcMain.handle('window:pin', (event, value) => { if (event.sender !== win.webContents) return pinned; pinned = Boolean(value); if (!restore) win.setAlwaysOnTop(pinned, 'floating'); return pinned; });
  ipcMain.handle('window:mini', (event, value) => {
    if (event.sender !== win.webContents) return Boolean(restore);
    if (value && !restore) {
      if (win.isFullScreen()) win.setFullScreen(false);
      if (win.isMaximized()) win.unmaximize();
      restore = win.getBounds();
      const { workArea } = screen.getDisplayMatching(restore);
      win.setMinimumSize(320, 180);
      win.setContentSize(480, 270);
      const [width, height] = win.getSize(), [inner, innerHeight] = win.getContentSize();
      win.setAspectRatio(16 / 9, { width: width - inner, height: height - innerHeight }); // 16:9 picture, title bar excluded
      win.setContentSize(480, 270);
      win.setPosition(workArea.x + workArea.width - width - 24, workArea.y + workArea.height - height - 24);
      win.setAlwaysOnTop(true, 'floating');
    } else if (!value && restore) {
      win.setAspectRatio(0);
      win.setMinimumSize(...MIN);
      win.setBounds(restore); restore = null;
      win.setAlwaysOnTop(pinned, 'floating');
    }
    return Boolean(restore);
  });
  const testing = !app.isPackaged;
  const presence = require('./discord.cjs').createPresence({
    ...(testing && process.env.JONIS_DISCORD_CLIENT_ID ? { clientId: process.env.JONIS_DISCORD_CLIENT_ID } : {}),
    pipeBase: testing ? process.env.JONIS_DISCORD_PIPE : undefined,
    onStatus: status => { if (!win.isDestroyed()) win.webContents.send('presence:status', status); }
  });
  ipcMain.handle('presence', (event, input) => {
    if (event.sender !== win.webContents || typeof input !== 'object' || !input) return presence.status;
    const text = value => typeof value === 'string' ? value : '';
    presence.update({ enabled: input.enabled === true, mode: input.mode === 'game' ? 'game' : 'app', details: text(input.details), state: text(input.state), since: Number(input.since) || 0 });
    return presence.status;
  });
  ipcMain.handle('presence:refresh', event => { if (event.sender === win.webContents) presence.refresh(); return presence.status; });
  win.on('closed', () => presence.destroy());
  const capture = require('./capture-service.cjs')(() => win);
  capture.attach(win);
  win.loadURL(page);
});
app.on('window-all-closed', () => app.quit());
