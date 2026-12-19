import Cocoa
import WebKit

final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate {
    var window: NSWindow!
    var webView: WKWebView!
    var quitting = false
    var ready = false

    func applicationDidFinishLaunching(_ notification: Notification) {
        do {
            #if SMOKE
            let data = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
            #else
            let library = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask,
                                                     appropriateFor: nil, create: true)
            let data = library.appendingPathComponent("Flumind", isDirectory: true)
            #endif
            let store = try Store(directory: data)
            let root = Bundle.main.resourceURL!.appendingPathComponent("Web")
            let bridge = WebBridge(store: store, webRoot: root)
            let config = WKWebViewConfiguration()
            config.setURLSchemeHandler(bridge, forURLScheme: "flumind")
            config.userContentController.addScriptMessageHandler(bridge, contentWorld: .page, name: "storage")
            #if SMOKE
            bridge.testDirectory = data
            configureTests(config)
            #endif

            installMenus()
            let size = NSSize(width: 1320, height: 830)
            window = NSWindow(contentRect: NSRect(origin: .zero, size: size),
                styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
            window.minSize = NSSize(width: 900, height: 560)
            window.title = "Flumind"
            window.delegate = self
            window.isReleasedWhenClosed = false
            window.center()
            #if !SMOKE
            window.setFrameAutosaveName("FlumindMain")
            #endif
            webView = WKWebView(frame: window.contentView!.bounds, configuration: config)
            webView.navigationDelegate = self
            webView.uiDelegate = self
            webView.autoresizingMask = [.width, .height]
            window.contentView = webView
            window.makeKeyAndOrderFront(nil)
            window.makeFirstResponder(webView)
            #if !SMOKE
            NSApp.activate(ignoringOtherApps: true)
            #endif
            webView.load(URLRequest(url: URL(string: "flumind://app/index.html")!))
        } catch {
            report(error.localizedDescription)
            NSApp.terminate(nil)
        }
    }

    func installMenus() {
        let bar = NSMenu()
        func submenu(_ title: String) -> NSMenu {
            let item = NSMenuItem()
            let menu = NSMenu(title: title)
            bar.addItem(item)
            item.submenu = menu
            return menu
        }
        let app = submenu("Flumind")
        app.addItem(withTitle: "关于 Flumind", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        app.addItem(.separator())
        app.addItem(withTitle: "隐藏 Flumind", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        app.addItem(withTitle: "退出 Flumind", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let file = submenu("文件")
        file.addItem(withTitle: "保存", action: #selector(saveBoard), keyEquivalent: "s").target = self
        file.addItem(withTitle: "导出 PNG…", action: #selector(exportPNG), keyEquivalent: "e").target = self
        file.addItem(withTitle: "关闭窗口", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        let edit = submenu("编辑")
        edit.addItem(withTitle: "剪切", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        edit.addItem(withTitle: "复制", action: #selector(copySelection), keyEquivalent: "c").target = self
        for (label, key, action) in [("粘贴","v","paste:"), ("全选","a","selectAll:")] {
            edit.addItem(withTitle: label, action: Selector(action), keyEquivalent: key)
        }
        let windows = submenu("窗口")
        windows.addItem(withTitle: "最小化", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windows.addItem(withTitle: "缩放", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: "")
        windows.addItem(withTitle: "切换全屏", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f")
            .keyEquivalentModifierMask = [.control, .command]
        NSApp.windowsMenu = windows
        NSApp.mainMenu = bar
    }

    @objc func copySelection() {
        // Preserve standard text copying in input fields and the rename dialog.
        guard NSApp.keyWindow === window else {
            NSApp.sendAction(#selector(NSText.copy(_:)), to: nil, from: nil)
            return
        }
        // A physical shortcut may immediately follow a drag. A menu copy request alone
        // does not establish that the user pressed Command.
        let commandKeyDown = NSApp.currentEvent?.type == .keyDown &&
            CGEventSource.flagsState(.hidSystemState).contains(.maskCommand)
        webView.evaluateJavaScript("window.flumindCopy(\(commandKeyDown))") { value, _ in
            if value as? Bool == false { return }
            if let text = value as? String {
                NSPasteboard.general.clearContents()
                NSPasteboard.general.setString(text, forType: .string)
            } else {
                NSApp.sendAction(#selector(NSText.copy(_:)), to: nil, from: nil)
            }
        }
    }

    @objc func saveBoard() { webView.evaluateJavaScript("document.getElementById('saveCloudBtn').click()") }
    @objc func exportPNG() { webView.evaluateJavaScript("document.getElementById('exportBtn').click()") }

    func windowShouldClose(_ sender: NSWindow) -> Bool {
        NSApp.terminate(nil)
        return false
    }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        guard ready else { return .terminateNow }
        if quitting { return .terminateLater }
        quitting = true
        webView.callAsyncJavaScript("return await window.flumindFlush()", arguments: [:], in: nil, in: .page) { result in
            let saved = (try? result.get() as? Bool) == true
            var allow = saved
            if !saved {
                let dialog = NSAlert()
                dialog.messageText = "白板还没有保存完成"
                dialog.informativeText = "请等待图片处理或整理结束，检查磁盘可用空间后再试。强制退出会丢失未保存的修改。"
                dialog.addButton(withTitle: "返回白板")
                dialog.addButton(withTitle: "放弃未保存的修改并退出")
                allow = dialog.runModal() == .alertSecondButtonReturn
            }
            self.quitting = false
            sender.reply(toApplicationShouldTerminate: allow)
        }
        return .terminateLater
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if let url = action.request.url {
            if url.absoluteString == "flumind://app/index.html" || (url.absoluteString == "about:blank" && action.targetFrame?.isMainFrame == false) {
                decisionHandler(.allow)
                return
            }
            if action.navigationType == .linkActivated, ["https", "http"].contains(url.scheme) {
                NSWorkspace.shared.open(url)
            }
        }
        decisionHandler(.cancel)
    }

    func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) {
        ready = true
        #if SMOKE
        runTests(view)
        #endif
    }

    func webView(_ view: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        report(error.localizedDescription)
    }

    func webViewWebContentProcessDidTerminate(_ view: WKWebView) {
        ready = false
        report("白板进程意外结束，将恢复上次保存的内容。")
        view.reload()
    }

    func report(_ message: String) {
        #if SMOKE
        print("FAIL", message)
        exit(1)
        #else
        let alert = NSAlert()
        alert.messageText = "Flumind"
        alert.informativeText = message
        alert.runModal()
        #endif
    }

    func webView(_ view: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        report(message)
        completionHandler()
    }

    func webView(_ view: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = NSAlert()
        alert.messageText = message
        alert.addButton(withTitle: "确定")
        alert.addButton(withTitle: "取消")
        completionHandler(alert.runModal() == .alertFirstButtonReturn)
    }

    func webView(_ view: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        let alert = NSAlert()
        alert.messageText = prompt
        let input = NSTextField(frame: NSRect(x: 0, y: 0, width: 320, height: 25))
        input.stringValue = defaultText ?? ""
        alert.accessoryView = input
        alert.window.initialFirstResponder = input
        alert.addButton(withTitle: "确定")
        alert.addButton(withTitle: "取消")
        completionHandler(alert.runModal() == .alertFirstButtonReturn ? input.stringValue : nil)
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
