"""Export transparent story sprites and two sizes of unoccupied scene artwork."""
from pathlib import Path
import json

import numpy as np
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1] / "assets" / "story-art"
CATALOG = json.loads((ROOT / "catalog.json").read_text(encoding="utf-8"))
RESAMPLE = Image.Resampling.LANCZOS


def gutter(projection):
    """Locate the emptiest axis next to the centre of the four-cell sheet."""
    mid = len(projection) // 2
    radius = len(projection) // 9
    candidates = range(mid - radius, mid + radius + 1)
    return min(candidates, key=lambda i: (int(projection[i]), abs(i - mid)))


def write_sheet(sheet, entries):
    with Image.open(ROOT / "masters" / f"sheet-{sheet}.png") as source:
        art = source.convert("RGBA")
    alpha = np.asarray(art.getchannel("A"))
    if np.mean(alpha < 12) < 0.12:
        raise ValueError(f"{sheet}: missing transparent background")
    opaque = alpha > 44
    cross_y = gutter(opaque.sum(axis=1))
    for row in range(2):
        top, bottom = (0, cross_y) if row == 0 else (cross_y, art.height)
        cross_x = gutter(opaque[top:bottom].sum(axis=0))
        for col in range(2):
            key = entries[row * 2 + col]["id"]
            left, right = (0, cross_x) if col == 0 else (cross_x, art.width)
            tile = art.crop((left, top, right, bottom))
            mask = np.array(tile.getchannel("A"))
            # Ignore almost transparent fringe when trimming the source gutter.
            solid = mask > 36
            yy, xx = np.where(solid)
            if not len(xx):
                raise ValueError(f"{key}: empty cell")
            if xx.min() == 0 or yy.min() == 0 or xx.max() >= tile.width - 1 or yy.max() >= tile.height - 1:
                print(f"Check cell boundary: {key}")
            bounds = (max(0, int(xx.min()) - 3), max(0, int(yy.min()) - 3),
                      min(tile.width, int(xx.max()) + 4), min(tile.height, int(yy.max()) + 4))
            obj = ImageOps.contain(tile.crop(bounds), (356, 356), RESAMPLE)
            canvas = Image.new("RGBA", (384, 384))
            canvas.alpha_composite(obj, ((384 - obj.width) // 2, (384 - obj.height) // 2))
            canvas.save(ROOT / "props" / f"{key}.webp", quality=94, method=5)


def write_place(key):
    with Image.open(ROOT / "masters" / f"bg-{key}.png") as source:
        if source.width <= source.height:
            raise ValueError(f"{key}: expected landscape art")
        frame = ImageOps.fit(source.convert("RGB"), (1440, 810), RESAMPLE)
    frame.save(ROOT / "places" / f"{key}.webp", quality=89, method=5)
    frame.resize((512, 288), RESAMPLE).save(ROOT / "thumbs" / f"{key}.webp", quality=84, method=5)


if __name__ == "__main__":
    for directory in ("places", "props", "thumbs"):
        (ROOT / directory).mkdir(exist_ok=True)
    for sheet, entries in CATALOG["sheets"].items():
        write_sheet(sheet, entries)
    for place in CATALOG["places"]:
        write_place(place)
