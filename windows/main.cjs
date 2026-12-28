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
    { label: 'Edit', submenu: [{ role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { label: 'Select All', accelerator: 'Ctrl+A', click: async () => {
      if (!win || win.isDestroyed()) return;
      try {
        const handled = await win.webContents.executeJavaScript(`(() => {
          const pane = document.getElementById('fileList');
          const focused = document.activeElement;
          if (!pane || !focused || !pane.contains(focused)) return false;
          focused.dispatchEvent(new KeyboardEvent('keydown', {key:'a', ctrlKey:true, bubbles:true, cancelable:true}));
          return true;
        })()`, true);
        if (!handled && !win.isDestroyed()) win.webContents.selectAll();
      } catch (error) { console.error(error); }
    } }] },
    { label: 'View', submenu: [
      { label: 'Book Tools', click: click('toolsToggle') },
      { label: 'Toggle Preview', click: click('previewToggle') },
      { type: 'separator' }, { role: 'togglefullscreen' }
    ] }
  ]));
}

async function smokeTest(downloaded) {
  const contents = win.webContents;
  if (process.env.APP_VERSION && app.getVersion() !== process.env.APP_VERSION) throw new Error('Packaged app version mismatch: ' + app.getVersion());
  // Build a tiny EPUB inside the actual packaged editor, import it, edit it,
  // export it using its normal Blob download and verify the resulting ZIP.
  const result = await contents.executeJavaScript(`(async () => { try {
    const logo = document.querySelector('svg.brand-mark');
    if (!logo || !logo.querySelector('path') || logo.getBoundingClientRect().width === 0) throw new Error('Studio icon did not render');
    if (typeof JSZip !== 'function' || typeof CodeMirror !== 'function') throw new Error('Editor libraries missing');
    const zip = new JSZip();
    zip.file('mimetype', 'application/epub+zip', {compression:'STORE'});
    zip.file('Chapter1.xhtml', '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Chapter 1</title></head><body><h1>Chapter 1</h1><p>Original text</p></body></html>');
    zip.file('META-INF/container.xml', '<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
    zip.file('OEBPS/content.opf', '<package xmlns="http://www.idpf.org/2007/opf" version="2.0"><metadata/><manifest><item id="one" href="../Chapter1.xhtml" media-type="application/xhtml+xml"/><item id="missing" href="../Missing.xhtml" media-type="application/xhtml+xml"/><item id="toc" href="toc.ncx" media-type="application/x-dtbncx+xml"/></manifest><spine toc="toc"><itemref idref="missing"/><itemref idref="one"/></spine></package>');
    zip.file('OEBPS/toc.ncx', '<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/"><navMap><navPoint id="missing" playOrder="1"><navLabel><text>Missing</text></navLabel><content src="../Missing.xhtml"/></navPoint><navPoint id="one" playOrder="2"><navLabel><text>Chapter 1</text></navLabel><content src="../Chapter1.xhtml"/></navPoint></navMap></ncx>');
    const bytes = await zip.generateAsync({type:'uint8array'});
    await openBook(new File([bytes], 'smoke.epub', {type:'application/epub+zip'}));
    if (!state.loaded || !state.files.has('Chapter1.xhtml')) throw new Error('Import failed');
    setText('Chapter1.xhtml', (await getText('Chapter1.xhtml')).replace('Original text','Edited text'));
    // Exercise the real Add files and Rename button handlers, including Cancel.
    const until = async (predicate) => {
      for (let i=0;i<240;i++) { if (predicate()) return; await new Promise(r=>setTimeout(r,50)); }
      throw new Error('Dialog operation timed out');
    };
    // Repair the intentionally dangling package and NCX references through the UI.
    const initialIssues = (await inspectStructure()).issues.length;
    if (initialIssues !== 2) throw new Error('Unexpected structure fixture issue count: '+initialIssues);
    document.getElementById('fixStructure').click();
    await until(()=>document.getElementById('structureRepairDialog').open);
    document.getElementById('cancelStructureRepair').click();
    await until(()=>!state.busy);
    if ((await inspectStructure()).issues.length !== 2) throw new Error('Canceled structure repair changed files');
    document.getElementById('fixStructure').click();
    await until(()=>document.getElementById('structureRepairDialog').open);
    document.getElementById('confirmStructureRepair').click();
    await until(()=>!state.busy);
    if ((await inspectStructure()).issues.length !== 0) throw new Error('Structure repair did not clear dangling references');
    if ((await getText('OEBPS/content.opf')).includes('Missing.xhtml') || (await getText('OEBPS/toc.ncx')).includes('Missing.xhtml')) throw new Error('Broken reference remained');
    await historyStep('undo');
    if ((await inspectStructure()).issues.length !== 2) throw new Error('Structure repair undo failed');
    await historyStep('redo');
    if ((await inspectStructure()).issues.length !== 0) throw new Error('Structure repair redo failed');
    const showImport = (files) => {
      const input = document.getElementById('addInput');
      const dt = new DataTransfer();
      for (const file of files) dt.items.add(file);
      input.files = dt.files;
      input.dispatchEvent(new Event('change', {bubbles:true}));
    };
    const extra = new File(['<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Chapter 2</title></head><body><h1>Chapter 2</h1><p>Imported text</p></body></html>'], '0002_Chapter2.xhtml', {type:'application/xhtml+xml'});
    const extra3 = new File(['<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Chapter 3</title></head><body><h1>Chapter 3</h1><p>Another chapter</p></body></html>'], '0003_Chapter3.xhtml', {type:'application/xhtml+xml'});
    const dialog = document.getElementById('pathDialog');
    const field = document.getElementById('pathDialogInput');
    const confirm = document.getElementById('pathDialogConfirm');
    const cancel = document.getElementById('pathDialogCancel');
    showImport([extra, extra3]);
    await until(()=>dialog.open);
    if(field.value!=='OEBPS/Text/') throw new Error('Default import directory not prefilled: '+field.value);
    cancel.click();
    await until(()=>!state.busy);
    if(state.files.has('OEBPS/Text/0002_Chapter2.xhtml')) throw new Error('Canceled import added a file');
    showImport([extra, extra3]);
    await until(()=>dialog.open);
    confirm.click();
    await until(()=>!state.busy);
    if(!state.files.has('OEBPS/Text/0002_Chapter2.xhtml')||!state.files.has('OEBPS/Text/0003_Chapter3.xhtml')) throw new Error('Add files dialog failed to import multiple files');
    // Reimport a duplicate: no replacement or extra entry.
    const count = state.files.size;
    showImport([extra]);
    await until(()=>dialog.open);
    confirm.click();
    await until(()=>!state.busy);
    if(state.files.size!==count) throw new Error('Duplicate import changed file count');
    selectFile('OEBPS/Text/0002_Chapter2.xhtml');
    await until(()=>!document.getElementById('editor').disabled);
    document.getElementById('renameBtn').click();
    await until(()=>dialog.open);
    if(field.value!=='OEBPS/Text/0002_Chapter2.xhtml') throw new Error('Rename input not prefilled');
    cancel.click();
    await until(()=>!state.busy);
    if(!state.files.has('OEBPS/Text/0002_Chapter2.xhtml')) throw new Error('Canceled rename changed file');
    document.getElementById('renameBtn').click();
    await until(()=>dialog.open);
    field.value='OEBPS/Text/0002_Renamed.xhtml';
    confirm.click();
    await until(()=>!state.busy);
    if(state.files.has('OEBPS/Text/0002_Chapter2.xhtml')||!state.files.has('OEBPS/Text/0002_Renamed.xhtml')) throw new Error('Rename dialog failed');
    // Verify file-list multi-selection, cancel, deletion, and one-step undo.
    const firstPath = 'OEBPS/Text/0002_Renamed.xhtml', secondPath = 'OEBPS/Text/0003_Chapter3.xhtml';
    const fileRow = path => Array.from(document.querySelectorAll('#fileList .file')).find(row => row.dataset.path === path);
    fileRow(firstPath).click();
    fileRow(secondPath).dispatchEvent(new MouseEvent('click', {ctrlKey:true, bubbles:true, cancelable:true}));
    if (state.selectedFiles.size !== 2 || !state.selectedFiles.has(firstPath) || !state.selectedFiles.has(secondPath)) throw new Error('Multi-file selection failed');
    document.getElementById('deleteBtn').click();
    await until(()=>document.getElementById('deleteFilesDialog').open);
    document.getElementById('cancelDeleteFiles').click();
    await until(()=>!state.busy);
    if (!state.files.has(firstPath) || !state.files.has(secondPath)) throw new Error('Cancel deleted files');
    document.getElementById('deleteBtn').click();
    await until(()=>document.getElementById('deleteFilesDialog').open);
    document.getElementById('confirmDeleteFiles').click();
    await until(()=>!state.busy);
    if (state.files.has(firstPath) || state.files.has(secondPath)) throw new Error('Bulk deletion failed');
    await historyStep('undo');
    if (!state.files.has(firstPath) || !state.files.has(secondPath)) throw new Error('Bulk undo failed');
    // Search the source directly: repeated Find Next selects the next occurrence
    // and crosses chapters, Previous navigates back to the first file.
    if (!await selectFile('Chapter1.xhtml')) throw new Error('Could not load search fixture chapter');
    const cm = window.epubStudioCodeEditor;
    const query = document.getElementById('findText');
    document.getElementById('replaceCurrentOnly').checked = false;
    document.getElementById('wrapSearch').checked = false;
    document.getElementById('caseSensitive').checked = true;
    query.value = 'Chapter';
    query.dispatchEvent(new Event('input', {bubbles:true}));
    cm.setCursor({line:0,ch:0});
    document.getElementById('findNext').click();
    await until(()=>!state.busy);
    if (state.current !== 'Chapter1.xhtml' || cm.getSelection() !== 'Chapter') throw new Error('Find Next did not select first source match');
    const firstIndex = cm.indexFromPos(cm.getCursor('from'));
    document.getElementById('findNext').click();
    await until(()=>!state.busy);
    if (state.current !== 'Chapter1.xhtml' || cm.getSelection() !== 'Chapter' || cm.indexFromPos(cm.getCursor('from')) <= firstIndex) throw new Error('Find Next did not advance within source');
    query.value = 'text';
    query.dispatchEvent(new Event('input', {bubbles:true}));
    cm.setCursor({line:0,ch:0});
    document.getElementById('findNext').click();
    await until(()=>!state.busy);
    if (state.current !== 'Chapter1.xhtml' || cm.getSelection() !== 'text') throw new Error('First search hit not selected');
    document.getElementById('findNext').click();
    await until(()=>!state.busy);
    if (state.current !== firstPath || cm.getSelection() !== 'text') throw new Error('Find Next did not cross chapter boundary');
    document.getElementById('findPrev').click();
    await until(()=>!state.busy);
    if (state.current !== 'Chapter1.xhtml' || cm.getSelection() !== 'text') throw new Error('Previous did not return to earlier chapter');
    await saveBook();
    return {ok:true};
    } catch (error) { return {error:String(error.stack || error)}; }
  })()`, true);
  if (!result?.ok) throw new Error(result?.error || 'Renderer smoke test failed');
  const exported = await downloaded;
  const encoded = fs.readFileSync(exported).toString('base64');
  await contents.executeJavaScript(`(async () => {
    const zip = await JSZip.loadAsync(${JSON.stringify(encoded)}, {base64:true});
    if ((await zip.file('mimetype').async('string')) !== 'application/epub+zip') throw new Error('Invalid EPUB MIME type');
    if (!(await zip.file('Chapter1.xhtml').async('string')).includes('Edited text')) throw new Error('Edited text not exported');
    if ((await zip.file('OEBPS/content.opf').async('string')).includes('Missing.xhtml') || (await zip.file('OEBPS/toc.ncx').async('string')).includes('Missing.xhtml')) throw new Error('Structural repair not exported');
    if (!(await zip.file('OEBPS/Text/0002_Renamed.xhtml').async('string')).includes('Imported text')) throw new Error('Renamed import not exported');
    if (!(await zip.file('OEBPS/Text/0003_Chapter3.xhtml').async('string')).includes('Another chapter')) throw new Error('Second import not exported');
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
    title: 'EPUB Studio v' + app.getVersion(), width: 1400, height: 900, minWidth: 840, minHeight: 560,
    show: !smoke, autoHideMenuBar: false,
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true }
  });
  win.on('page-title-updated', event => event.preventDefault());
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
  if (smoke && process.env.EPUB_SMOKE_LOG) fs.writeFileSync(process.env.EPUB_SMOKE_LOG, String(error.stack || error));
  if (!smoke) dialog.showErrorBox('EPUB Studio', String(error));
  app.exit(1);
});
app.on('window-all-closed', () => app.quit());
