import Cocoa
import WebKit

func configureTests(_ config: WKWebViewConfiguration) {
    config.websiteDataStore = .nonPersistent()
    let source = """
        window.failures = [];
        addEventListener('error', e => failures.push(String(e.message) + ' at ' + e.lineno + ':' + e.colno));
        addEventListener('unhandledrejection', e => failures.push(String(e.reason)));
        console.error = (...args) => failures.push(args.map(String).join(' '));
    """
    config.userContentController.addUserScript(WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    DispatchQueue.main.asyncAfter(deadline: .now() + 30) {
        print("FAIL: WebKit timeout")
        exit(1)
    }
}

func runTests(_ view: WKWebView) {
    let script = try! String(contentsOfFile: CommandLine.arguments[2], encoding: .utf8)
    view.callAsyncJavaScript(script, arguments: ["phase": CommandLine.arguments[3]], in: nil, in: .page) { result in
        switch result {
        case .success(let value):
            print(value)
            let passed = (value as? String)?.hasPrefix("PASS") == true
            let snapshot = WKSnapshotConfiguration()
            if CommandLine.arguments[3] == "interactions" {
                snapshot.rect = NSRect(x: 95, y: 170, width: 620, height: 230)
            }
            view.takeSnapshot(with: snapshot) { image, _ in
                if let bytes = image?.tiffRepresentation, let bmp = NSBitmapImageRep(data: bytes) {
                    let path = CommandLine.arguments[1] + "/Window-" + CommandLine.arguments[3] + ".png"
                    try? bmp.representation(using: .png, properties: [:])?.write(to: URL(fileURLWithPath: path))
                }
                exit(passed ? 0 : 1)
            }
        case .failure(let error):
            print((error as NSError).userInfo)
            exit(1)
        }
    }
}
