import Cocoa
import WebKit

// Only the dedicated, non-persistent demo web view is captured. No desktop or microphone access.
private let demo = Capture()
private final class Capture: NSObject, WKScriptMessageHandlerWithReply {
    let folder = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
    var active = false
    var pausedAt: Double?
    var excludedTime = 0.0
    var times = [Double]()
    var pending = DispatchGroup()
    var lastError: String?
    let queue = DispatchQueue(label: "demo-frames", qos: .userInitiated, attributes: .concurrent)
    let capacity = DispatchSemaphore(value: 5)
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard let web = message.webView, let name = message.body as? String else { return replyHandler(nil, "Bad capture") }
        switch name {
        case "begin":
            active = true
            frame(web)
            replyHandler(true, nil)
        case "end":
            active = false
            replyHandler(true, nil)
        case "pause":
            pausedAt = ProcessInfo.processInfo.systemUptime
            replyHandler(true, nil)
        case "resume":
            if let start = pausedAt {
                excludedTime += ProcessInfo.processInfo.systemUptime - start
                pausedAt = nil
            }
            replyHandler(true, nil)
        case "map", "dark", "focus", "edit", "preview":
            let config = WKSnapshotConfiguration()
            config.snapshotWidth = NSNumber(value: 960)
            web.takeSnapshot(with: config) { image, error in
                guard let cg = image?.cgImage(forProposedRect: nil, context: nil, hints: nil) else {
                    return replyHandler(nil, "Snapshot failed")
                }
                do {
                    let data = NSBitmapImageRep(cgImage: cg).representation(using: .png, properties: [:])!
                    try data.write(to: self.folder.appendingPathComponent(name + ".png"))
                    replyHandler(true, nil)
                } catch { replyHandler(nil, error.localizedDescription) }
            }
        default: replyHandler(nil, "Unknown capture name")
        }
    }
    func frame(_ view: WKWebView) {
        guard active else { return }
        if pausedAt != nil {
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.015) { self.frame(view) }
            return
        }
        let start = ProcessInfo.processInfo.systemUptime
        let config = WKSnapshotConfiguration()
        config.snapshotWidth = NSNumber(value: 960)
        config.afterScreenUpdates = false
        view.takeSnapshot(with: config) { image, error in
            guard self.active else { return }
            guard let cg = image?.cgImage(forProposedRect: nil, context: nil, hints: nil) else {
                self.lastError = "Frame capture failed"
                return
            }
            let index = self.times.count
            self.times.append(start - self.excludedTime)
            self.capacity.wait()
            self.queue.async(group: self.pending) {
                defer { self.capacity.signal() }
                let path = self.folder.appendingPathComponent(String(format: "%05d.png", index))
                let data = NSBitmapImageRep(cgImage: cg).representation(using: .png, properties: [:])!
                do { try data.write(to: path) } catch { DispatchQueue.main.async { self.lastError = error.localizedDescription } }
            }
            let remaining = max(0, 1.0/30 - (ProcessInfo.processInfo.systemUptime - start))
            DispatchQueue.main.asyncAfter(deadline: .now() + remaining) { self.frame(view) }
        }
    }
    func finish(_ status: String) {
        active = false
        pending.notify(queue: .main) {
            var list = "ffconcat version 1.0\n"
            for i in self.times.indices {
                let duration = i + 1 < self.times.count ? self.times[i+1] - self.times[i] : 1.0/30
                list += String(format: "file %05d.png\noption framerate 1000\nduration %.6f\n", i, duration)
            }
            try! list.write(to: self.folder.appendingPathComponent("frames.ffconcat"), atomically: true, encoding: .utf8)
            print(status, "Frames", self.times.count, self.lastError ?? "")
            exit(status.hasPrefix("PASS") && self.lastError == nil ? 0 : 1)
        }
    }
}

func configureTests(_ config: WKWebViewConfiguration) {
    config.websiteDataStore = .nonPersistent()
    config.userContentController.addScriptMessageHandler(demo, contentWorld: .page, name: "demo")
    DispatchQueue.main.asyncAfter(deadline: .now() + 100) { print("Capture timeout"); exit(1) }
}

func runTests(_ view: WKWebView) {
    view.window?.setContentSize(NSSize(width: 1344, height: 756))
    view.window?.center()
    let source = try! String(contentsOfFile: CommandLine.arguments[2], encoding: .utf8)
    view.callAsyncJavaScript(source, arguments: ["preview": CommandLine.arguments.contains("--preview")], in: nil, in: .page) { result in
        switch result {
        case .success(let value): demo.finish(String(describing: value))
        case .failure(let error): demo.finish("FAIL \((error as NSError).userInfo)")
        }
    }
}
