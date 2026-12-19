"""Transactional desktop storage with a separate, profile-scoped access and undo log."""
import io
import json
import os
import re
import sqlite3
import sys
import uuid
from contextlib import closing, contextmanager
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image

from board import edit

MAX_IMAGE = 16 * 1024 * 1024
FORMATS = {"PNG": "png", "JPEG": "jpg", "WEBP": "webp"}


def support():
    if sys.platform == "win32":
        return Path(os.environ["LOCALAPPDATA"])
    if sys.platform == "darwin":
        return Path.home() / "Library/Application Support"
    return Path.home() / ".local/share"


def now():
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def checked_image(path):
    if path.is_symlink() or not path.is_file() or path.stat().st_size > MAX_IMAGE:
        raise ValueError("Expected a regular image file up to 16 MiB")
    with path.open("rb") as f:
        raw = f.read(MAX_IMAGE + 1)
    if len(raw) > MAX_IMAGE:
        raise ValueError("Image too large")
    with Image.open(io.BytesIO(raw), formats=list(FORMATS)) as im:
        if im.width * im.height > 25000000 or getattr(im, "is_animated", False):
            raise ValueError("Expected a still image up to 25 megapixels")
        ext = FORMATS[im.format]
        im.verify()
    with Image.open(io.BytesIO(raw), formats=list(FORMATS)) as im:
        im.load()
    return raw, ext


class Store:
    def __init__(self, data, state, profile, inbox=None, allowed=()):
        if not re.fullmatch(r"[a-z][a-z0-9_-]{0,39}", profile):
            raise ValueError("Use a lowercase profile name")
        self.data = data.resolve()
        self.db = self.data / "Boards.sqlite"
        self.images = self.data / "Images"
        self.state = state.resolve() / profile
        self.inbox = (inbox or self.state / "Inbox").resolve()
        self.exports = self.state / "Exports"
        self.allowed = {str(uuid.UUID(i)).lower() for i in allowed}
        self.prefix = "https://flumind.invalid/images/" if sys.platform == "win32" else "flumind://app/images/"
        for directory in (self.inbox, self.exports):
            directory.mkdir(mode=0o700, parents=True, exist_ok=True)
        if not self.db.is_file():
            raise ValueError("Open Flumind desktop once before starting the MCP")
        with self.connect() as con:
            con.execute("SELECT id,title,data,version,updatedAt FROM boards LIMIT 0")
            con.execute("CREATE TABLE IF NOT EXISTS meta.owned(db TEXT,id TEXT,PRIMARY KEY(db,id))")
            con.execute("""CREATE TABLE IF NOT EXISTS meta.history(
                db TEXT,id TEXT,version INTEGER,data TEXT,PRIMARY KEY(db,id,version))""")

    @contextmanager
    def connect(self):
        with closing(sqlite3.connect(self.db.as_uri() + "?mode=rw", uri=True, timeout=5)) as con:
            con.row_factory = sqlite3.Row
            con.execute("PRAGMA trusted_schema=OFF")
            con.execute("ATTACH DATABASE ? AS meta", (str(self.state / "access.sqlite"),))
            with con:
                yield con

    def visible(self):
        ids = ",".join("?" for _ in self.allowed)
        return (f"""(id IN (SELECT id FROM meta.owned WHERE db=?) OR lower(id) IN ({ids}))""",
                [str(self.db), *self.allowed])

    def listing(self, query, limit, offset):
        where, params = self.visible()
        with self.connect() as con:
            rows = con.execute(f"""SELECT id,title,updatedAt,version FROM boards WHERE {where}
                AND (instr(lower(title),lower(?)) OR instr(lower(data),lower(?)))
                ORDER BY updatedAt DESC,rowid DESC LIMIT ? OFFSET ?""", params + [query, query, limit, offset])
            return [dict(r) for r in rows]

    def row(self, con, board_id):
        where, params = self.visible()
        row = con.execute(f"SELECT * FROM boards WHERE id=? AND {where}", [board_id, *params]).fetchone()
        if not row:
            raise ValueError("Board unavailable to this profile")
        return dict(row)

    def read(self, board_id):
        with self.connect() as con:
            row = self.row(con, board_id)
        row["data"] = json.loads(row["data"])
        return row

    def image_path(self, url):
        if not isinstance(url, str) or not url.startswith(self.prefix):
            raise ValueError("Expected a local Flumind image")
        name = url[len(self.prefix):]
        if not re.fullmatch(r"[a-fA-F0-9-]{36}\.(png|jpg|webp)", name):
            raise ValueError("Invalid Flumind image name")
        if self.images.is_symlink() or (self.images / name).is_symlink():
            raise ValueError("Image links are not supported")
        return self.images / name

    def write(self, *, title=None, board_id=None, expected=None, add=(), patch=(),
              links=(), groups=(), layout="keep", view=None, undo=False):
        created = []
        cache = {}

        def import_image(name):
            if name in cache:
                return cache[name]
            if (not name or name in (".", "..") or re.search(r'[/\\:\x00-\x1f]', name)
                    or Path(name).suffix.lower() not in (".png", ".webp", ".jpg", ".jpeg")
                    or self.inbox.is_symlink() or self.images.is_symlink()):
                raise ValueError("Use a PNG, JPEG or WebP filename from the inbox")
            raw, ext = checked_image(self.inbox / name)
            if sum(p.stat().st_size for p in created) + len(raw) > 64 * 1024 * 1024:
                raise ValueError("Limit per batch: 64 MiB of images")
            self.images.mkdir(exist_ok=True, mode=0o700)
            leaf = f"{str(uuid.uuid4()).upper()}.{ext}"
            path = self.images / leaf
            with path.open("xb") as out:
                created.append(path)
                out.write(raw)
            cache[name] = self.prefix + leaf
            return cache[name]

        new = board_id is None
        if new:
            if not title or not title.strip():
                raise ValueError("Provide a board title")
            board_id = str(uuid.uuid4()).upper()
            version = 1
            data = dict(cards=[], connections=[], cardGroups=[], canvas=dict(scale=1, offsetX=0, offsetY=0))
        else:
            if not any((add, patch, links, groups, view, undo)) and layout == "keep":
                raise ValueError("No changes requested")
            old = self.read(board_id)
            if expected != old["version"]:
                raise ValueError("Version conflict. Read the latest board before editing.")
            data = old["data"]
            version = expected + 1

        # Validate and copy images before taking the desktop database write lock.
        key = (str(self.db), board_id)
        try:
            if not undo:
                data = edit(data, add, patch, links, groups, layout, view, import_image)
                raw = json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
                if len(raw.encode()) > 8 * 1024 * 1024:
                    raise ValueError("Limit per snapshot: 8 MiB")
            with self.connect() as con:
                con.execute("BEGIN IMMEDIATE")
                if new:
                    con.execute("INSERT INTO boards(id,title,data,updatedAt,version) VALUES(?,?,?,?,1)",
                                (board_id, title, raw, now()))
                    con.execute("INSERT INTO meta.owned VALUES(?,?)", key)
                else:
                    current = self.row(con, board_id)
                    if current["version"] != expected:
                        raise ValueError("Version conflict. No changes saved.")
                    if undo:
                        backup = con.execute("SELECT data FROM meta.history WHERE db=? AND id=? AND version=?",
                                             (*key, expected)).fetchone()
                        if not backup:
                            raise ValueError("No reversible MCP edit at this version")
                        raw = backup["data"]
                        data = json.loads(raw)
                    con.execute("INSERT INTO meta.history VALUES(?,?,?,?)", (*key, version, current["data"]))
                    con.execute("DELETE FROM meta.history WHERE db=? AND id=? AND version<=?", (*key, version-20))
                    result = con.execute("UPDATE boards SET data=?,updatedAt=?,version=version+1 WHERE id=? AND version=?",
                                         (raw, now(), board_id, expected))
                    if result.rowcount != 1:
                        raise ValueError("Version conflict. No changes saved.")
        except Exception:
            for path in created:
                path.unlink(missing_ok=True)
            raise
        return dict(board_id=board_id, version=version, cards=len(data["cards"]),
                    links=len(data["connections"]), groups=len(data.get("cardGroups", [])))
