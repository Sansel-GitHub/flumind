import Foundation
import SQLite3

struct StoreError: LocalizedError {
    let errorDescription: String?
    init(_ message: String) { errorDescription = message }
}

// Used only from the bridge's serial queue. No user-selected file paths enter this store.
final class Store {
    private var db: OpaquePointer?
    let images: URL
    private let timestamp = ISO8601DateFormatter()

    init(directory: URL) throws {
        images = directory.appendingPathComponent("Images", isDirectory: true)
        try FileManager.default.createDirectory(at: images, withIntermediateDirectories: true)
        let path = directory.appendingPathComponent("Boards.sqlite").path
        guard sqlite3_open_v2(path, &db, SQLITE_OPEN_CREATE | SQLITE_OPEN_READWRITE, nil) == SQLITE_OK else {
            throw StoreError("无法打开白板数据库")
        }
        sqlite3_busy_timeout(db, 3000)
        try query("""
            CREATE TABLE IF NOT EXISTS boards (
                id TEXT PRIMARY KEY, title TEXT NOT NULL, data TEXT NOT NULL,
                updatedAt TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1
            )
            """)
        timestamp.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    }

    deinit { sqlite3_close(db) }

    private var failure: StoreError { StoreError(String(cString: sqlite3_errmsg(db))) }

    @discardableResult
    private func query(_ sql: String, _ values: [String] = []) throws -> [[String: String]] {
        var statement: OpaquePointer?
        guard sqlite3_prepare_v2(db, sql, -1, &statement, nil) == SQLITE_OK else { throw failure }
        defer { sqlite3_finalize(statement) }
        for (index, value) in values.enumerated() {
            let transient = unsafeBitCast(-1, to: sqlite3_destructor_type.self)
            guard sqlite3_bind_text(statement, Int32(index + 1), value, -1, transient) == SQLITE_OK else { throw failure }
        }
        var rows = [[String: String]]()
        while true {
            switch sqlite3_step(statement) {
            case SQLITE_ROW:
                var row = [String: String]()
                for column in 0..<sqlite3_column_count(statement) {
                    if let text = sqlite3_column_text(statement, column) {
                        row[String(cString: sqlite3_column_name(statement, column))] = String(cString: text)
                    }
                }
                rows.append(row)
            case SQLITE_DONE: return rows
            default: throw failure
            }
        }
    }

    private func get(_ id: String) throws -> [String: String] {
        guard let row = try query("SELECT * FROM boards WHERE id = ?", [id]).first else {
            throw StoreError("找不到这张白板")
        }
        return row
    }

    private func validated(_ string: String?) throws -> String {
        guard let text = string,
              let obj = try JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any],
              obj["cards"] is [Any], obj["connections"] is [Any] else { throw StoreError("无效的白板数据") }
        return text
    }

    func perform(_ args: [String: String]) throws -> Any {
        let id = args["id"] ?? ""
        let now = timestamp.string(from: Date())
        switch args["op"] {
        case "list":
            return try query("SELECT id, title, updatedAt FROM boards ORDER BY updatedAt DESC, rowid DESC")
        case "get":
            return try get(id)
        case "create":
            let newID = UUID().uuidString
            let data = try validated(args["data"])
            try query("INSERT INTO boards(id, title, data, updatedAt) VALUES(?, ?, ?, ?)",
                      [newID, args["title"] ?? "未命名白板", data, now])
            return try get(newID)
        case "save":
            let data = try validated(args["data"])
            guard let version = Int(args["version"] ?? ""), version > 0, version < Int.max else {
                throw StoreError("无效的白板版本")
            }
            try query("UPDATE boards SET data = ?, updatedAt = ?, version = version + 1 WHERE id = ? AND version = ?",
                      [data, now, id, String(version)])
            guard sqlite3_changes(db) == 1 else { throw StoreError("白板已在别处修改，本次未覆盖") }
            return ["version": String(version + 1)]
        case "rename":
            guard let title = args["title"], !title.isEmpty, !title.contains("\0") else { throw StoreError("无效的标题") }
            try query("UPDATE boards SET title = ?, updatedAt = ? WHERE id = ?", [title, now, id])
            guard sqlite3_changes(db) == 1 else { throw StoreError("白板不存在") }
            return true
        case "delete":
            try query("DELETE FROM boards WHERE id = ?", [id])
            return true
        case "image":
            guard let url = args["data"], let comma = url.firstIndex(of: ","),
                  let ext = ["data:image/png;base64": "png", "data:image/webp;base64": "webp",
                             "data:image/jpeg;base64": "jpg"][String(url[..<comma])],
                  let bytes = Data(base64Encoded: String(url[url.index(after: comma)...])), !bytes.isEmpty else {
                throw StoreError("无法读取图片")
            }
            let name = UUID().uuidString + "." + ext
            try bytes.write(to: images.appendingPathComponent(name), options: .atomic)
            return "flumind://app/images/" + name
        default:
            throw StoreError("不支持的操作")
        }
    }
}
