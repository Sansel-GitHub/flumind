"""Flumind desktop snapshot format. All mutations happen on a private copy."""
from __future__ import annotations

import math
import re
import unicodedata
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

Color = Literal["default", "red", "blue", "green", "yellow", "purple", "lime",
                "sky", "mint", "orange", "lavender", "coral"]
Side = Literal["left", "right", "top", "bottom"]
Layout = Literal["tree", "grid", "manual"]
CardID = Annotated[str, Field(pattern=r"^card-[1-9][0-9]{0,7}$")]
Coordinate = Annotated[int, Field(ge=-1000000, le=1000000)]
BoardTitle = Annotated[str, Field(min_length=1, max_length=120, pattern=r"^[^<>\x00\r\n]+$")]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class Card(Input):
    """For add: assign a unique card-N. For patch: only supplied fields change."""
    id: CardID
    title: str = Field(default="", max_length=300)
    content: str = Field(default="", max_length=32000)
    color: Color = "default"
    emoji: Literal["", "⭐", "🔴", "✅", "⚡", "💡", "❓"] = ""
    image: str | None = Field(default=None, max_length=240, description="Inbox filename. Null removes the image.")
    x: Coordinate | None = None
    y: Coordinate | None = None
    width: int = Field(default=256, ge=100, le=1200)
    height: Literal["auto"] | Annotated[int, Field(ge=42, le=2400)] = "auto"

    @model_validator(mode="after")
    def valid(self):
        if (self.x is None) != (self.y is None) or (self.x is None and {"x", "y"} & self.model_fields_set):
            raise ValueError("Provide both x and y or omit both")
        if "\0" in self.title + self.content or "<" in self.title or ">" in self.title:
            raise ValueError("Use plain text for titles and no NUL characters")
        return self


class Link(Input):
    source: CardID
    target: CardID
    start: Side | None = None
    end: Side | None = None


class Group(Input):
    label: Annotated[str, Field(min_length=1, max_length=64, pattern=r"^[^<>\x00\r\n]+$")]
    cards: list[CardID] = Field(min_length=2, max_length=500)
    color: Literal["blue", "green", "purple", "orange", "pink", "gray"] = "blue"


class View(Input):
    scale: float = Field(ge=0.1, le=3, default=1)
    offsetX: Coordinate = 0
    offsetY: Coordinate = 0


def from_outline(text: str):
    cards, links, parents = [], [], []
    colors = ["mint", "sky", "lavender", "orange", "green", "yellow"]
    branch = -1
    for n, line in enumerate(text.expandtabs(2).splitlines(), 1):
        if not line.strip():
            continue
        spaces = len(line) - len(line.lstrip(" "))
        depth = spaces // 2
        if spaces % 2 or depth > len(parents):
            raise ValueError(f"Line {n}: use two spaces per level, without skipped levels")
        title = re.sub(r"^[-*+] +", "", line.strip())
        cid = f"card-{len(cards)+1}"
        if len(cards) == 500:
            raise ValueError("Split outlines larger than 500 cards across boards")
        if depth == 1:
            branch += 1
        color = "green" if not depth else colors[branch % len(colors)]
        cards.append(Card(id=cid, title=title, color=color, emoji="💡" if not depth else ""))
        if depth:
            links.append(Link(source=parents[depth-1], target=cid))
        parents[depth:] = [cid]
    return cards, links


def height(card):
    if isinstance(card["height"], (int, float)):
        return card["height"]
    def rows(text):
        if not text:
            return 0
        return sum(max(1, math.ceil(sum(2 if unicodedata.east_asian_width(c) in "WF" else 1
                                        for c in line) * 8 / max(60, card["width"] - 40)))
                   for line in text.split("\n"))
    return 48 + 24 * (rows(card["title"]) + rows(card["content"])) + (card["width"] if card.get("image") else 0)


def arrange(cards, links, layout):
    if layout == "grid":
        y = 100
        columns = math.ceil(math.sqrt(len(cards)))
        for i in range(0, len(cards), columns):
            row = list(cards.values())[i:i+columns]
            x = 88
            for c in row:
                c.update(x=x, y=y)
                x += c["width"] + 96
            y += max(map(height, row)) + 92
        return
    # Build a spanning forest for placement only. Keep cross-links and cycles in the snapshot.
    successors = {i: [] for i in cards}
    targets = set()
    for link in links:
        successors[link["from"]].append(link["to"])
        targets.add(link["to"])
    visited = set()
    y = 100

    def place(i, x):
        nonlocal y
        visited.add(i)
        c = cards[i]
        top = y
        for child in successors[i]:
            if child not in visited:
                place(child, x + c["width"] + 116)
        y = max(y, top + height(c) + 72)
        c.update(x=x, y=round((top + y - 72 - height(c)) / 2))

    for i in [k for k in cards if k not in targets] + list(cards):
        if i not in visited:
            place(i, 88)
            y += 36


def edit(data, add, patch, links, groups, layout, view, import_image):
    cards = {c["id"]: c for c in data["cards"]}
    edges = data["connections"]
    sets = data.setdefault("cardGroups", data.pop("groups", []))
    if len(cards) + len(add) > 500 or len(edges) + len(links) > 1500:
        raise ValueError("Limit per board: 500 cards and 1500 links")
    seen = set()
    bottom = max((c["y"] + height(c) for c in cards.values()), default=30) + 70
    for is_new, items in [(True, add), (False, patch)]:
        for spec in items:
            if spec.id in seen or (spec.id in cards) == is_new:
                raise ValueError(f"Duplicate or missing card: {spec.id}")
            seen.add(spec.id)
            if is_new:
                if layout == "manual" and spec.x is None:
                    raise ValueError("Manual layout needs x,y for every new card")
                c = cards[spec.id] = {"size": "medium", "manuallyResized": True}
                data["cards"].append(c)
            else:
                c = cards[spec.id]
            fields = spec.model_dump(exclude_unset=not is_new)
            if fields.get("image") is not None:
                fields["image"] = import_image(fields["image"])
            c.update(fields)
            if not (c["title"].strip() or c["content"].strip() or c.get("image")):
                raise ValueError(f"Empty card: {spec.id}")
            if {"image", "title", "content"} & fields.keys():
                c.pop("type", None)  # desktop recomputes the card type on open
            if {"width", "height"} & fields.keys():
                c["manuallyResized"] = True
            if is_new and spec.x is None:
                c.update(x=88, y=bottom)
            bottom = max(bottom, c["y"] + height(c) + 70)
    if not cards:
        raise ValueError("Provide at least one card")

    def next_id(items, prefix, field):
        return max([data.get(field, 1)] + [int(x["id"][len(prefix):]) + 1 for x in items
                                            if re.fullmatch(prefix + r"[0-9]+", x["id"])])

    conn = next_id(edges, "conn-", "connIdCounter")
    pairs = {(e["from"], e["to"]) for e in edges}
    for link in links:
        a, b = link.source, link.target
        if a not in cards or b not in cards or a == b or (a, b) in pairs:
            raise ValueError(f"Invalid or duplicate link: {a} -> {b}")
        pairs.add((a, b))
        edges.append(dict(id=f"conn-{conn}", **{"from": a, "to": b},
                          fromPosition=link.start or "right", toPosition=link.end or "left"))
        conn += 1
    group = next_id(sets, "group-", "groupIdCounter")
    grouped = {i for g in sets for i in g["cardIds"]}
    for g in groups:
        ids = set(g.cards)
        if len(ids) != len(g.cards) or not ids <= cards.keys() or grouped & ids:
            raise ValueError("Groups require distinct, existing, ungrouped cards")
        sets.append(dict(id=f"group-{group}", label=g.label, color=g.color, cardIds=g.cards,
                         glow=False, borderWidth="medium"))
        grouped.update(ids)
        group += 1
    if layout in ("tree", "grid"):
        arrange(cards, edges, layout)
        root = min(cards.values(), key=lambda c: (c["x"], c["y"]))
        data["canvas"] = View(offsetY=round(min(0, 340 - root["y"]))).model_dump()
    if view:
        data["canvas"] = view.model_dump()
    data.update(cardIdCounter=next_id(data["cards"], "card-", "cardIdCounter"),
                connIdCounter=conn, groupIdCounter=group)
    return data
