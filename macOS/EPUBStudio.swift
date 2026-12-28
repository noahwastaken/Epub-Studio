import AppKit
import WebKit

/// A native macOS window around the repository's offline EPUB Studio editor.
/// The embedded HTML (including JSZip) is loaded from the app bundle.
final class EPUBStudioApp: NSObject, NSApplicationDelegate, NSWindowDelegate, WKUIDelegate, WKNavigationDelegate, WKDownloadDelegate {
    private var window: NSWindow!
    private var webView: WKWebView!

    func applicationDidFinishLaunching(_ notification: Notification) {
        let configuration = WKWebViewConfiguration()
        configuration.preferences.javaScriptCanOpenWindowsAutomatically = false

        webView = WKWebView(frame: .zero, configuration: configuration)
        webView.uiDelegate = self
        webView.navigationDelegate = self
        webView.allowsBackForwardNavigationGestures = false

        window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 1400, height: 900),
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        window.title = "EPUB Studio v" + (Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "0.0.0")
        window.minSize = NSSize(width: 840, height: 560)
        window.center()
        window.contentView = webView
        window.delegate = self
        window.makeKeyAndOrderFront(nil)
        setupMenus()

        guard let editor = Bundle.main.url(forResource: "EPUB_Studio", withExtension: "html") else {
            showError("EPUB_Studio.html is missing from the application bundle.")
            return
        }
        webView.loadFileURL(editor, allowingReadAccessTo: editor.deletingLastPathComponent())
        NSApp.activate(ignoringOtherApps: true)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    private func setupMenus() {
        let menu = NSMenu()
        NSApp.mainMenu = menu

        let appItem = NSMenuItem()
        menu.addItem(appItem)
        let appMenu = NSMenu(title: "EPUB Studio")
        appItem.submenu = appMenu
        appMenu.addItem(withTitle: "About EPUB Studio", action: #selector(showAbout), keyEquivalent: "")
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "Quit EPUB Studio", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")

        let fileItem = NSMenuItem()
        menu.addItem(fileItem)
        let fileMenu = NSMenu(title: "File")
        fileItem.submenu = fileMenu
        addMenuItem("Open EPUB…", to: fileMenu, action: #selector(openBook), key: "o")
        addMenuItem("Add Files…", to: fileMenu, action: #selector(addFiles), key: "")
        addMenuItem("Save EPUB As…", to: fileMenu, action: #selector(saveBook), key: "s")

        let editItem = NSMenuItem()
        menu.addItem(editItem)
        let editMenu = NSMenu(title: "Edit")
        editItem.submenu = editMenu
        addMenuItem("Undo", to: editMenu, action: #selector(undoEdit), key: "z")
        let redoItem = editMenu.addItem(withTitle: "Redo", action: #selector(redoEdit), keyEquivalent: "z")
        redoItem.keyEquivalentModifierMask = [.command, .shift]
        redoItem.target = self
        editMenu.addItem(.separator())
        // WebKit expects the standard AppKit edit actions in the main menu.
        // Leave their targets nil so the focused native/WebKit responder handles them.
        editMenu.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        editMenu.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        editMenu.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        addMenuItem("Select All", to: editMenu, action: #selector(selectAll), key: "a")
        editMenu.addItem(.separator())
        addMenuItem("Find…", to: editMenu, action: #selector(findText), key: "f")

        let viewItem = NSMenuItem()
        menu.addItem(viewItem)
        let viewMenu = NSMenu(title: "View")
        viewItem.submenu = viewMenu
        addMenuItem("Book Tools", to: viewMenu, action: #selector(showTools), key: "t")
        addMenuItem("Toggle Preview", to: viewMenu, action: #selector(togglePreview), key: "p")
    }

    private func addMenuItem(_ title: String, to menu: NSMenu, action: Selector, key: String) {
        let item = menu.addItem(withTitle: title, action: action, keyEquivalent: key)
        item.target = self
    }

    private func click(_ id: String) {
        // All element IDs are constants controlled by this application.
        webView.evaluateJavaScript("document.getElementById('\(id)')?.click()")
    }

    @objc private func openBook() { click("openBtn") }
    @objc private func addFiles() { click("addInput") }
    @objc private func saveBook() { click("saveBtn") }
    // Use the book's history for source edits and file operations, but leave
    // the native undo/redo behavior intact for search and other input fields.
    private func editHistory(_ redo: Bool) {
        let action = Selector(redo ? "redo:" : "undo:")
        webView.evaluateJavaScript("""
            (() => {
                const field = document.activeElement;
                const editor = window.epubStudioCodeEditor;
                if (field && !editor?.getWrapperElement().contains(field) &&
                    (field.matches('input, textarea') || field.isContentEditable)) return false;
                document.getElementById('\(redo ? "redoBtn" : "undoBtn")')?.click();
                return true;
            })()
            """) { result, error in
            if error == nil, (result as? Bool) == false {
                NSApp.sendAction(action, to: nil, from: self)
            }
        }
    }

    @objc private func undoEdit() { editHistory(false) }
    @objc private func redoEdit() { editHistory(true) }

    @objc private func selectAll() {
        // Command+A selects files only while the file list has focus.
        // Everywhere else, let AppKit/WebKit select the focused text normally.
        webView.evaluateJavaScript("""
            (() => {
                const pane = document.getElementById('fileList');
                const focused = document.activeElement;
                if (pane && focused && pane.contains(focused)) {
                    focused.dispatchEvent(new KeyboardEvent('keydown', {
                        key: 'a', metaKey: true, bubbles: true, cancelable: true
                    }));
                    return true;
                }
                const editor = window.epubStudioCodeEditor;
                if (editor && editor.hasFocus()) {
                    editor.execCommand('selectAll');
                    return true;
                }
                return false;
            })()
            """) { result, error in
            if error == nil, (result as? Bool) == false {
                NSApp.sendAction(#selector(NSText.selectAll(_:)), to: nil, from: self)
            }
        }
    }

    @objc private func findText() { webView.evaluateJavaScript("setSearchVisible(true)") }
    @objc private func showTools() { click("toolsToggle") }
    @objc private func togglePreview() { click("previewToggle") }

    @objc private func showAbout() {
        let alert = NSAlert()
        alert.messageText = "EPUB Studio"
        alert.informativeText = "Version " + (Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "0.0.0") + "\n\nA local macOS desktop version of EPUB Studio. EPUBs are edited on your computer."
        alert.runModal()
    }

    // Browser file inputs open a native macOS file picker. This covers both
    // opening EPUBs and importing several chapter files at once.
    func webView(_ webView: WKWebView,
                 runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo,
                 completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.canChooseFiles = true
        panel.canChooseDirectories = parameters.allowsDirectories
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.beginSheetModal(for: window) { result in
            completionHandler(result == .OK ? panel.urls : nil)
        }
    }

    // EPUB Studio generates a Blob URL and clicks a download link. WebKit
    // routes that download to a macOS Save dialog rather than to a browser.
    func webView(_ webView: WKWebView,
                 decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if navigationAction.shouldPerformDownload {
            decisionHandler(.download)
        } else {
            decisionHandler(.allow)
        }
    }

    func webView(_ webView: WKWebView,
                 navigationAction: WKNavigationAction,
                 didBecome download: WKDownload) {
        download.delegate = self
    }

    func webView(_ webView: WKWebView,
                 navigationResponse: WKNavigationResponse,
                 didBecome download: WKDownload) {
        download.delegate = self
    }

    func download(_ download: WKDownload,
                  decideDestinationUsing response: URLResponse,
                  suggestedFilename: String,
                  completionHandler: @escaping (URL?) -> Void) {
        let panel = NSSavePanel()
        let name = suggestedFilename.lowercased().hasSuffix(".epub") ? suggestedFilename : suggestedFilename + ".epub"
        panel.nameFieldStringValue = name
        panel.canCreateDirectories = true
        panel.beginSheetModal(for: window) { result in
            completionHandler(result == .OK ? panel.url : nil)
        }
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        if (error as NSError).code != NSUserCancelledError {
            showError("Export failed: \(error.localizedDescription)")
        }
    }

    private func showError(_ message: String) {
        let alert = NSAlert()
        alert.messageText = "EPUB Studio"
        alert.informativeText = message
        alert.alertStyle = .warning
        if let window = window {
            alert.beginSheetModal(for: window)
        } else {
            alert.runModal()
        }
    }
}

let app = NSApplication.shared
app.setActivationPolicy(.regular)
let delegate = EPUBStudioApp()
app.delegate = delegate
app.run()
