"""Offline overview export. The desktop app remains the fidelity renderer."""
import io
from pathlib import Path
from uuid import uuid4

from PIL import Image, ImageDraw, ImageFont, ImageOps

from board import height
from store import checked_image

COLORS = dict(default="#ffffff", green="#cbf8d6", red="#ffdcda", blue="#d2e4ff",
              yellow="#fff3bd", purple="#e5dafa", lime="#e8f9b9", sky="#dbf5ff",
              mint="#cdf7eb", orange="#ffe2c1", lavender="#efebff", coral="#ffddd3")


def font(size):
    for file in ("/System/Library/Fonts/STHeiti Light.ttc", "C:/Windows/Fonts/msyh.ttc",
                 "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"):
        if Path(file).is_file():
            return ImageFont.truetype(file, size)
    return ImageFont.load_default(size)


def render(store, row, max_side):
    data = row["data"]
    cards = {c["id"]: c for c in data["cards"]}
    if not cards:
        raise ValueError("Empty board")
    rect = {i: (c["x"], c["y"], c["x"] + c["width"], c["y"] + height(c)) for i, c in cards.items()}
    x0 = min(r[0] for r in rect.values()) - 56
    y0 = min(r[1] for r in rect.values()) - 80
    w = max(r[2] for r in rect.values()) + 56 - x0
    h = max(r[3] for r in rect.values()) + 56 - y0
    s = min(2, max_side / max(w, h))
    px = lambda n: max(1, round(n*s))
    canvas = Image.new("RGB", (px(w), px(h)), "#f7f8fb")
    draw = ImageDraw.Draw(canvas)
    title, content = font(px(16)), font(px(14))
    boxes = {i: tuple(round((v - (x0 if j % 2 == 0 else y0))*s) for j, v in enumerate(r))
             for i, r in rect.items()}
    for group in data.get("cardGroups", []):
        selection = [boxes[i] for i in group["cardIds"] if i in boxes]
        if not selection:
            continue
        a, b, c, d = zip(*selection)
        l, t = min(a)-px(18), min(b)-px(18)
        draw.rounded_rectangle((l, t, max(c)+px(18), max(d)+px(18)), px(18),
                               outline="#a6bfdb", width=px(2))
        draw.text((l, t-px(26)), group["label"], font=title, fill="#526b87")

    def port(i, side):
        l, t, r, b = boxes[i]
        return {"top": ((l+r)//2, t), "bottom": ((l+r)//2, b),
                "left": (l, (t+b)//2), "right": (r, (t+b)//2)}[side]

    for edge in data["connections"]:
        if edge["from"] in boxes and edge["to"] in boxes:
            draw.line([port(edge["from"], edge.get("fromPosition") or "right"),
                       port(edge["to"], edge.get("toPosition") or "left")], "#a3acb5", px(2))
    for i, card in cards.items():
        l, t, r, b = boxes[i]
        draw.rounded_rectangle((l, t, r, b), px(14), COLORS.get(card["color"], "#fff"), "#dfe4ec", px(1))
        x, y = l+px(14), t+px(12)
        space = r-l-px(28)
        if space < 8 or b-t < 8:
            continue
        url = card.get("image")
        if url:
            raw, _ = checked_image(store.image_path(url[0] if isinstance(url, list) else url))
            with Image.open(io.BytesIO(raw)) as source:
                img = ImageOps.exif_transpose(source).convert("RGBA")
                img.thumbnail((space, max(1, b-y-px(38 if card.get("title") else 10))))
                canvas.paste(img, ((l+r-img.width)//2, y), img)
                y += img.height + px(6)
        for text, face, ink in [(card["title"], title, "#172f39"), (card["content"], content, "#394758")]:
            for line in text.splitlines():
                if y+px(20) > b:
                    break
                buf = ""
                for char in line:
                    if face.getlength(buf + char) > space:
                        draw.text((x, y), buf, font=face, fill=ink)
                        y += px(22)
                        buf = ""
                        if y+px(20) > b:
                            break
                    buf += char
                draw.text((x, y), buf, font=face, fill=ink)
                y += px(22)
    output = store.exports / f"flumind-{uuid4()}.png"
    with output.open("xb") as f:
        canvas.save(f, "PNG")
    return dict(path=str(output), width=canvas.width, height=canvas.height, version=row["version"])
