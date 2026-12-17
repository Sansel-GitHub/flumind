import Cocoa
import WebKit
import UniformTypeIdentifiers

final class WebBridge: NSObject, WKURLSchemeHandler, WKScriptMessageHandlerWithReply {
    private let store: Store
    private let webRoot: URL
    private let queue = DispatchQueue(label: "flumind.local.database")
    #if SMOKE
    var testDirectory: URL?
    #endif

    init(store: Store, webRoot: URL) {
        self.store = store
        self.webRoot = webRoot
    }

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        do {
            guard let url = task.request.url, url.host == "app" else { throw URLError(.badURL) }
            let file: URL
            let path = url.path
            if path == "/index.html" {
                file = webRoot.appendingPathComponent("index.html")
            } else if path.range(of: #"^/assets/[A-Za-z0-9_-]+\.[A-Za-z0-9]+$"#, options: .regularExpression) != nil {
                file = webRoot.appendingPathComponent("assets").appendingPathComponent(url.lastPathComponent)
            } else if path.range(of: #"^/images/[A-F0-9-]{36}\.(png|jpg|webp)$"#, options: .regularExpression) != nil {
                file = store.images.appendingPathComponent(url.lastPathComponent)
            } else {
                throw URLError(.resourceUnavailable)
            }
            let bytes = try Data(contentsOf: file, options: .mappedIfSafe)
            let mime = ["js": "text/javascript", "css": "text/css", "html": "text/html",
                        "woff2": "font/woff2", "webp": "image/webp"][file.pathExtension]
                ?? UTType(filenameExtension: file.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
            let response = URLResponse(url: url, mimeType: mime, expectedContentLength: bytes.count,
                                       textEncodingName: mime.hasPrefix("text/") ? "utf-8" : nil)
            task.didReceive(response)
            task.didReceive(bytes)
            task.didFinish()
        } catch {
            task.didFailWithError(error)
        }
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame,
              message.frameInfo.request.url?.absoluteString == "flumind://app/index.html",
              let args = message.body as? [String: String] else {
            replyHandler(nil, "无法识别请求")
            return
        }
        if args["op"] == "fullscreen" {
            message.webView?.window?.toggleFullScreen(nil)
            replyHandler(true, nil)
        } else if args["op"] == "export" {
            do {
                guard let encoded = args["data"], encoded.hasPrefix("data:image/png;base64,"),
                      let data = Data(base64Encoded: String(encoded.dropFirst(22))),
                      data.starts(with: [137, 80, 78, 71, 13, 10, 26, 10]) else { throw StoreError("PNG 格式错误") }
                #if SMOKE
                if let directory = testDirectory {
                    try data.write(to: directory.appendingPathComponent("Export.png"), options: .atomic)
                    replyHandler(true, nil)
                    return
                }
                #endif
                let panel = NSSavePanel()
                panel.allowedContentTypes = [.png]
                panel.canCreateDirectories = true
                panel.nameFieldStringValue = (args["filename"] as NSString?)?.lastPathComponent ?? "Flumind.png"
                if panel.runModal() == .OK, let url = panel.url {
                    try data.write(to: url, options: .atomic)
                    replyHandler(true, nil)
                } else {
                    replyHandler(false, nil)
                }
            } catch {
                replyHandler(nil, error.localizedDescription)
            }
        } else {
            queue.async { [store] in
                do {
                    let result = try store.perform(args)
                    DispatchQueue.main.async { replyHandler(result, nil) }
                } catch {
                    DispatchQueue.main.async { replyHandler(nil, error.localizedDescription) }
                }
            }
        }
    }
}
