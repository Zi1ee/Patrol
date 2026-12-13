'use strict';

const { app, BrowserWindow, Menu, dialog, protocol } = require('electron');
const { readFile } = require('node:fs/promises');
const { createHash } = require('node:crypto');
const { join } = require('node:path');

const gameURL = 'patrol://game/index.html';
const hiddenTest = app.commandLine.hasSwitch('patrol-hidden-test');
let window;

app.setName('Patrol');
app.setAppUserModelId('io.github.zi1ee.patrol');
const testProfile = app.commandLine.getSwitchValue('user-data-dir');
if (hiddenTest && testProfile) app.setPath('userData', testProfile);

protocol.registerSchemesAsPrivileged([
  { scheme: 'patrol', privileges: { standard: true, secure: true, supportFetchAPI: true } }
]);

function registerGame(html) {
  const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(([, script]) =>
    "'sha256-" + createHash('sha256').update(script).digest('base64') + "'"
  );
  const policy = [
    "default-src 'none'",
    'script-src ' + hashes.join(' '),
    "style-src 'unsafe-inline'",
    'font-src data:',
    'worker-src blob:',
    "base-uri 'none'",
    "form-action 'none'"
  ].join('; ');

  protocol.handle('patrol', request => {
    if (request.url !== gameURL) return new Response(null, { status: 404 });
    return new Response(html, {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Security-Policy': policy
      }
    });
  });
}

async function openGame() {
  const gameFile = app.isPackaged ? join(process.resourcesPath, 'Patrol.html') : join(__dirname, '../dist/Patrol.html');
  const iconFile = join(app.isPackaged ? process.resourcesPath : __dirname, 'icon.ico');
  const html = (await readFile(gameFile, 'utf8')).replace(/\r\n?/g, '\n');
  registerGame(html);
  Menu.setApplicationMenu(null);

  window = new BrowserWindow({
    title: 'Patrol',
    icon: iconFile,
    width: 1280,
    height: 800,
    minWidth: 390,
    minHeight: 520,
    show: false,
    backgroundColor: '#18161c',
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: !hiddenTest
    }
  });

  const { webContents } = window;
  webContents.on('will-navigate', event => event.preventDefault());
  webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  const allowPointerLock = (contents, permission) =>
    contents === webContents && permission === 'pointerLock' && webContents.getURL() === gameURL;
  webContents.session.setPermissionRequestHandler((contents, permission, respond) => respond(allowPointerLock(contents, permission)));
  webContents.session.setPermissionCheckHandler(allowPointerLock);

  if (!hiddenTest) window.once('ready-to-show', () => window?.show());
  window.on('closed', () => { window = null; });
  await window.loadURL(gameURL);
}

if (app.requestSingleInstanceLock()) {
  app.on('second-instance', () => {
    if (!window || hiddenTest) return;
    if (window.isMinimized()) window.restore();
    window.show();
    window.focus();
  });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(openGame).catch(error => {
    console.error(error);
    if (!hiddenTest) dialog.showErrorBox('Patrol', error.message);
    app.exit(1);
  });
} else app.quit();
