"""Print a portable stdio configuration for the Python environment running this file."""
import argparse
import json
import re
import sys
import uuid
from pathlib import Path


def config(profile, allow):
    if not re.fullmatch(r"[a-z][a-z0-9_-]{0,39}", profile):
        raise ValueError("Choose a lowercase name, for example cursor or notes")
    args = [str(Path(__file__).resolve().with_name("server.py")), "--profile", profile]
    for board_id in allow:
        args.extend(["--allow-board", str(uuid.UUID(board_id))])
    return {"mcpServers": {"flumind": {"command": sys.executable, "args": args}}}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("profile")
    parser.add_argument("--allow-board", action="append", default=[])
    args = parser.parse_args()
    print(json.dumps(config(args.profile, args.allow_board), ensure_ascii=False, indent=2))
