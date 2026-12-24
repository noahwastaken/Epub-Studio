'use strict';
const { app, BrowserWindow, Menu, session, dialog } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const smoke = process.argv.includes('--smoke-test');
let win;
let testDir;
if (smoke) {
  testDir = fs.mkdtempSync(path.join(os.tmpdir(), 'epub-studio-test-'));
  fs.mkdirSync(path.join(testDir, 'profile'));
  app.setPath('userData', path.join(testDir, 'profile'));
}

function installMenu() {
  const click = id => () => {
    if (win && !win.isDestroyed()) {
      win.webContents.executeJavaScript(`document.getElementById(${JSON.stringify(id)})?.click()`, true).catch(console.error);
    }
  };
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'File', submenu: [
      { label: 'Open EPUB…', accelerator: 'Ctrl+O', click: click('openBtn') },
      { label: 'Add Files…', accelerator: 'Ctrl+Shift+O', click: click('newBtn') },
      { label: 'Save EPUB As…', accelerator: 'Ctrl+S', click: click('saveBtn') },
      { type: 'separator' }, { role: 'quit' }
    ] },
    { label: 'Edit', submenu: [{ role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
    { label: 'View', submenu: [
      { label: 'Book Tools', click: click('toolsToggle') },
      { label: 'Toggle Preview', click: click('previewToggle') },
      { type: 'separator' }, { role: 'togglefullscreen' }
    ] }
  ]));
}

async function smokeTest(downloaded) {
  const contents = win.webContents;
  // Build a tiny EPUB inside the actual packaged editor, import it, edit it,
  // export it using its normal Blob download and verify the resulting ZIP.
  await contents.executeJavaScript(`(async () => {
    const logo = document.querySelector('svg.brand-mark');
    if (!logo || !logo.querySelector('path') || logo.getBoundingClientRect().width === 0) throw new Error('Studio icon did not render');
    if (typeof JSZip !== 'function' || typeof CodeMirror !== 'function') throw new Error('Editor libraries missing');
    const zip = new JSZip();
    zip.file('mimetype', 'application/epub+zip', {compression:'STORE'});
    zip.file('Chapter1.xhtml', '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Chapter 1</title></head><body><h1>Chapter 1</h1><p>Original text</p></body></html>');
    const bytes = await zip.generateAsync({type:'uint8array'});
    await openBook(new File([bytes], 'smoke.epub', {type:'application/epub+zip'}));
    if (!state.loaded || !state.files.has('Chapter1.xhtml')) throw new Error('Import failed');
    setText('Chapter1.xhtml', (await getText('Chapter1.xhtml')).replace('Original text','Edited text'));
    await saveBook();
  })()`, true);
  const exported = await downloaded;
  const encoded = fs.readFileSync(exported).toString('base64');
  await contents.executeJavaScript(`(async () => {
    const zip = await JSZip.loadAsync(${JSON.stringify(encoded)}, {base64:true});
    if ((await zip.file('mimetype').async('string')) !== 'application/epub+zip') throw new Error('Invalid EPUB MIME type');
    if (!(await zip.file('Chapter1.xhtml').async('string')).includes('Edited text')) throw new Error('Edited text not exported');
  })()`);
}

app.whenReady().then(async () => {
  const ses = session.defaultSession;
  // EPUB content is untrusted. The interface is bundled and has no need for network access.
  ses.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (_details, callback) => callback({ cancel: true }));
  ses.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  ses.setPermissionCheckHandler(() => false);
  app.setAppUserModelId('com.noahwastaken.epubstudio');
  win = new BrowserWindow({
    title: 'EPUB Studio', width: 1400, height: 900, minWidth: 840, minHeight: 560,
    show: !smoke, autoHideMenuBar: false,
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true }
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', event => event.preventDefault());
  win.webContents.on('will-prevent-unload', event => {
    const choice = dialog.showMessageBoxSync(win, { type: 'warning', title: 'EPUB Studio', message: 'Close the editor?', detail: 'Any unsaved changes will be lost. Export your EPUB before closing.', buttons: ['Keep editing', 'Close'], defaultId: 0, cancelId: 0 });
    if (choice === 1) event.preventDefault();
  });
  win.webContents.on('will-attach-webview', event => event.preventDefault());
  installMenu();
  let resolveDownload, rejectDownload;
  const downloaded = smoke ? new Promise((resolve, reject) => { resolveDownload = resolve; rejectDownload = reject; }) : null;
  if (downloaded) downloaded.catch(() => {});
  ses.on('will-download', (_event, item, source) => {
    if (source !== win.webContents) { item.cancel(); return; }
    if (smoke) {
      const target = path.join(testDir, 'export.epub');
      item.setSavePath(target);
      item.once('done', (_e, state) => state === 'completed' ? resolveDownload(target) : rejectDownload(new Error(`Download ${state}`)));
    } else {
      item.setSaveDialogOptions({ defaultPath: path.join(app.getPath('downloads'), path.basename(item.getFilename())), filters: [{name:'EPUB book', extensions:['epub']}] });
      item.once('done', (_e, state) => {
        if (state === 'interrupted' && !win.isDestroyed()) dialog.showErrorBox('EPUB Studio', 'Export was interrupted. Please try saving again.');
      });
    }
  });
  if (smoke) setTimeout(() => app.exit(1), 60000).unref();
  await win.loadFile(path.join(__dirname, 'EPUB_Studio.html'));
  if (smoke) { await smokeTest(downloaded); console.log('EPUB import, edit and export passed.'); app.exit(0); }
}).catch(error => {
  console.error(error);
  if (!smoke) dialog.showErrorBox('EPUB Studio', String(error));
  app.exit(1);
});
app.on('window-all-closed', () => app.quit());
