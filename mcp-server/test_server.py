"""End-to-end tests use real stdio clients and disposable databases."""
import base64
import json
import sqlite3
import sys
import tempfile
import unittest
from contextlib import asynccontextmanager, closing
from pathlib import Path

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client
from PIL import Image


SCHEMA = """CREATE TABLE boards(id TEXT PRIMARY KEY,title TEXT NOT NULL,data TEXT NOT NULL,
            updatedAt TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 1)"""


@asynccontextmanager
async def client(profile, path, *extra):
    server = Path(__file__).resolve().with_name("server.py")
    params = StdioServerParameters(command=sys.executable, args=[
        str(server), "--data-dir", str(path), "--state-dir", str(path / "state"),
        "--profile", profile, *extra])
    async with stdio_client(params) as (reader, writer), ClientSession(reader, writer) as session:
        await session.initialize()
        yield session


async def call(session, name, error=False, **args):
    result = await session.call_tool("flumind_" + name, args)
    if result.isError != error:
        raise AssertionError(f"{name} unexpected result {result.content[0].text[:260]}")
    if not error:
        assert result.structuredContent == json.loads(result.content[0].text)
        return result.structuredContent


class DesktopTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name)
        self.db = self.path / "Boards.sqlite"
        with closing(sqlite3.connect(self.db)) as db:
            db.execute(SCHEMA)
        self.inbox = self.path / "state" / "one" / "Inbox"
        self.inbox.mkdir(parents=True)
        Image.new("RGB", (120, 40), "purple").save(self.inbox / "test.png")

    async def test_board(self):
        async with client("one", self.path) as s:
            self.assertEqual(len((await s.list_tools()).tools), 9)
            self.assertEqual((await call(s, "list_images"))["files"], ["test.png"])
            created = await call(s, "create_board", title="读书",
                cards=[dict(id="card-1", title="启程", color="sky", emoji="⭐", image="test.png"),
                       dict(id="card-2", title="手记", content="初见")],
                links=[dict(source="card-1", target="card-2")],
                groups=[dict(label="旅途", cards=["card-1", "card-2"])])
            board = created["board_id"]
            first = await call(s, "get_board", board_id=board)
            self.assertEqual(len((await call(s, "list_boards", query="初见"))["boards"]), 1)
            img = await s.call_tool("flumind_read_image", dict(board_id=board, card_id="card-1"))
            self.assertEqual(base64.b64decode(img.content[0].data), (self.inbox / "test.png").read_bytes())
            png = await call(s, "export_png", board_id=board, max_side=750)
            with Image.open(png["path"]) as im:
                self.assertEqual(max(im.size), 750)
            await call(s, "update_board", board_id=board, expected_version=1,
                       patch=[dict(id="card-1", content="启程前")],
                       add=[dict(id="card-3", title="再见")],
                       links=[dict(source="card-2", target="card-3")])
            updated = await call(s, "get_board", board_id=board)
            self.assertEqual(updated["data"]["cards"][0],
                             dict(first["data"]["cards"][0], content="启程前"))
            self.assertEqual(updated["data"]["cards"][1], first["data"]["cards"][1])
            self.assertEqual(updated["data"]["cardIdCounter"], 4)
            await call(s, "update_board", error=True, board_id=board, expected_version=1, layout="grid")
            await call(s, "undo", board_id=board, expected_version=2)
            restored = await call(s, "get_board", board_id=board)
            self.assertEqual(restored["data"], first["data"])
            self.assertEqual(restored["version"], 3)
            with closing(sqlite3.connect(self.db)) as db:
                db.execute("UPDATE boards SET version=4 WHERE id=?", (board,))
                db.commit()
            await call(s, "undo", board_id=board, expected_version=4, error=True)

    async def test_scope(self):
        async with client("one", self.path) as s:
            result = await call(s, "create_from_outline", title="outline", outline="root\n  one\n    two\n  three")
            board = result["board_id"]
            self.assertEqual((result["cards"], result["links"]), (4, 3))
            await call(s, "create_from_outline", title="skip", outline="root\n    skip", error=True)
        async with client("two", self.path) as s:
            self.assertEqual((await call(s, "list_boards"))["boards"], [])
            await call(s, "get_board", board_id=board, error=True)
            await call(s, "update_board", board_id=board, expected_version=1, layout="grid", error=True)
            await call(s, "read_image", board_id=board, card_id="card-1", error=True)
        async with client("two", self.path, "--allow-board", board) as s:
            self.assertEqual((await call(s, "get_board", board_id=board))["total_cards"], 4)
            await call(s, "update_board", board_id=board, expected_version=1, layout="grid")
            self.assertEqual((await call(s, "get_board", board_id=board))["version"], 2)

    async def test_rollback(self):
        if sys.platform != "win32":
            (self.inbox / "link.png").symlink_to(self.inbox / "test.png")
        async with client("one", self.path) as s:
            for bad in ["../test.png", "link.png", "C:\\test.png", "https://a", "absent.png"]:
                await call(s, "create_board", title="bad", error=True,
                           cards=[dict(id="card-1", image="test.png"), dict(id="card-2", image=bad)])
            await call(s, "create_board", title="bad link", error=True, cards=[dict(id="card-1", image="test.png")],
                       links=[dict(source="card-1", target="card-2")])
            await call(s, "create_board", title="bad field", error=True, cards=[dict(id="card-1", aiConfig="x")])
            self.assertEqual((await call(s, "list_boards"))["boards"], [])
            self.assertFalse(list((self.path / "Images").iterdir()))

    async def test_boundary(self):
        async with client("one", self.path) as s:
            cards = [dict(id=f"card-{i}", title=f"节点 {i}") for i in range(1, 501)]
            result = await call(s, "create_board", title="batch", cards=cards, layout="grid")
            self.assertEqual(result["cards"], 500)
            board = result["board_id"]
            await call(s, "update_board", board_id=board, expected_version=1, error=True,
                       add=[dict(id="card-501", title="extra")])
            last = await call(s, "get_board", board_id=board, offset=499)
            self.assertEqual(last["version"], 1)
            self.assertEqual(last["data"]["cards"][0]["title"], "节点 500")


if __name__ == "__main__":
    unittest.main()
