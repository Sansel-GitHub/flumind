using System;
using System.Collections.Generic;
using System.IO;
using System.Globalization;
using System.Linq;
using Microsoft.Data.Sqlite;
using Newtonsoft.Json.Linq;

namespace Flumind {
    // The UI sends snapshots sequentially. SQL version checks also guard two open processes.
    sealed class Store : IDisposable {
        readonly SqliteConnection db;
        public readonly string Images;

        public Store(string folder) {
            Images = Directory.CreateDirectory(Path.Combine(folder, "Images")).FullName;
            SQLitePCL.Batteries_V2.Init();
            db = new SqliteConnection(new SqliteConnectionStringBuilder {
                DataSource = Path.Combine(folder, "Boards.sqlite"), Pooling = false
            }.ToString());
            db.Open();
            db.DefaultTimeout = 3;
            using (var cmd = Query(@"CREATE TABLE IF NOT EXISTS boards (
                id TEXT PRIMARY KEY, title TEXT NOT NULL, data TEXT NOT NULL,
                updatedAt TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1)")) cmd.ExecuteNonQuery();
        }

        SqliteCommand Query(string sql, params object[] args) {
            var cmd = db.CreateCommand();
            cmd.CommandText = sql;
            for (int i = 0; i < args.Length; i++) cmd.Parameters.AddWithValue("$p" + i, args[i]);
            return cmd;
        }

        List<Dictionary<string,string>> Rows(string sql, params object[] args) {
            var rows = new List<Dictionary<string,string>>();
            using (var cmd = Query(sql, args))
            using (var reader = cmd.ExecuteReader()) {
                while (reader.Read()) {
                    var row = new Dictionary<string,string>();
                    for (int i = 0; i < reader.FieldCount; i++) row[reader.GetName(i)] = reader.GetValue(i).ToString();
                    rows.Add(row);
                }
            }
            return rows;
        }

        void Update(string sql, params object[] args) {
            using (var cmd = Query(sql, args))
                if (cmd.ExecuteNonQuery() != 1) throw new InvalidOperationException("白板已更新或被删除，本次未覆盖。");
        }

        static string Board(string raw) {
            var obj = JObject.Parse(raw);
            if (!(obj["cards"] is JArray) || !(obj["connections"] is JArray))
                throw new InvalidDataException("无效的白板数据");
            return raw;
        }

        static string Title(string title) {
            if (String.IsNullOrWhiteSpace(title) || title.Contains("\0")) throw new InvalidDataException("无效的标题");
            return title;
        }

        public static byte[] Decode(string data, out string extension) {
            int comma = data.IndexOf(',');
            if (comma < 0) throw new InvalidDataException("无效的图片");
            switch (data.Substring(0, comma)) {
                case "data:image/png;base64": extension = "png"; break;
                case "data:image/jpeg;base64": extension = "jpg"; break;
                case "data:image/webp;base64": extension = "webp"; break;
                default: throw new InvalidDataException("不支持这种图片格式");
            }
            var bytes = Convert.FromBase64String(data.Substring(comma + 1));
            if (bytes.Length == 0 || (extension == "png" && !bytes.Take(8).SequenceEqual(new byte[]{137,80,78,71,13,10,26,10})))
                throw new InvalidDataException("图片数据不完整");
            return bytes;
        }

        public object Perform(JObject message) {
            string id = (string)message["id"] ?? "";
            string data = (string)message["data"] ?? "";
            string now = DateTime.UtcNow.ToString("o", CultureInfo.InvariantCulture);
            switch ((string)message["op"]) {
                case "list":
                    return Rows("SELECT id,title,updatedAt FROM boards ORDER BY updatedAt DESC,rowid DESC");
                case "create":
                    id = Guid.NewGuid().ToString();
                    Update("INSERT INTO boards(id,title,data,updatedAt) VALUES($p0,$p1,$p2,$p3)",
                        id, Title((string)message["title"] ?? "未命名白板"), Board(data), now);
                    goto case "get";
                case "get":
                    return Rows("SELECT * FROM boards WHERE id=$p0", id).First();
                case "save":
                    if (!long.TryParse((string)message["version"], out long version) || version < 1 || version == long.MaxValue)
                        throw new InvalidDataException("无效的白板版本");
                    Update("UPDATE boards SET data=$p0,updatedAt=$p1,version=version+1 WHERE id=$p2 AND version=$p3",
                        Board(data), now, id, version);
                    return new {version = (version + 1).ToString()};
                case "rename":
                    Update("UPDATE boards SET title=$p0,updatedAt=$p1 WHERE id=$p2", Title((string)message["title"]), now, id);
                    return true;
                case "delete":
                    Update("DELETE FROM boards WHERE id=$p0", id);
                    return true;
                case "image":
                    var bytes = Decode(data, out string ext);
                    var name = Guid.NewGuid() + "." + ext;
                    File.WriteAllBytes(Path.Combine(Images, name), bytes);
                    return MainWindow.Origin + "/images/" + name;
                default: throw new InvalidOperationException("不支持的操作");
            }
        }
        public void Dispose() => db.Dispose();
    }
}
