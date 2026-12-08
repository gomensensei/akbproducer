"""Build 4x3 art reference boards and sample palette/spacing from named portraits."""
import argparse
import json
from pathlib import Path

import cv2
import numpy as np
import onnxruntime as ort
from insightface.model_zoo.retinaface import RetinaFace
from PIL import Image, ImageDraw


def reference(profile, photo, detector):
    rgb = np.array(Image.open(photo).convert("RGB"))
    boxes, points = detector.detect(cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR))
    if len(boxes) != 1:
        raise ValueError(f"{photo.name}: expected one portrait, found {len(boxes)}")
    left, top, right, bottom = boxes[0][:4]
    a, b, nose, lip_l, lip_r = points[0]
    w, h = right - left, bottom - top
    patches = []
    for eye in (a, b):
        x, y = np.round([eye[0], eye[1] * .28 + nose[1] * .72]).astype(int)
        d = max(2, int(.045 * w))
        patches.append(rgb[y-d:y+d, x-d:x+d].reshape(-1, 3))
    cheek = np.median(np.concatenate(patches), axis=0)
    crop = (int(left-.47*w), int(top-.58*h), int(right+.47*w), int(bottom+.78*h))
    face = Image.fromarray(rgb).crop(crop)
    face.thumbnail((245, 268))
    metrics = {
        "id": profile["id"], "name": profile["name_ja"], "generation": profile["generation"],
        "portrait": profile["image"], "referenceFile": photo.name,
        "faceBox": [int(left), int(top), int(right), int(bottom)],
        "cheekRgb": [int(v) for v in cheek],
        "faceRatio": round(float(w/h), 3),
        "eyeSpacing": round(float(np.linalg.norm(a-b)/w), 3),
        "mouthWidth": round(float(np.linalg.norm(lip_r-lip_l)/w), 3),
        "noseDepth": round(float((nose[1]-(a[1]+b[1])/2)/h), 3),
    }
    return face, metrics


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ("canonical", "penlight", "portraits", "new_portraits", "detector", "output"):
        parser.add_argument(arg, type=Path)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    read = lambda p: json.loads(p.read_text(encoding="utf-8-sig"))
    profiles = [m["profile"] for m in read(args.canonical)]
    profiles += [dict(m, generation=m["ki"]) for m in read(args.penlight) if m["genNum"] == 22]
    profiles = sorted(profiles, key=lambda m: int(m["id"]))
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 2
    session = ort.InferenceSession(str(args.detector), opts, providers=["CPUExecutionProvider"])
    detector = RetinaFace(str(args.detector), session=session)
    detector.prepare(ctx_id=-1, input_size=(640, 640))
    rows, tiles = [], []
    for profile in profiles:
        if profile["id"] in {"4", "15", "16", "17", "43", "44"}:
            continue
        folder = args.new_portraits if profile["generation"] == "22期生" else args.portraits
        photo = folder / (profile["name_en"] + ".jpg")
        tile, row = reference(profile, photo, detector)
        rows.append(row)
        if profile["id"] != "1":
            tiles.append((tile, row))
    for start in range(0, len(tiles), 12):
        board = Image.new("RGB", (1000, 864), "#eee9e2")
        draw = ImageDraw.Draw(board)
        for idx, (tile, row) in enumerate(tiles[start:start+12]):
            x, y = (idx % 4)*250, (idx//4)*288
            board.paste(tile, (x+(250-tile.width)//2, y))
            draw.text((x+8, y+269), row["id"] + " " + row["referenceFile"][:-4], fill="black")
        board.save(args.output / f"references-{start//12+1}.jpg", quality=94)
    (args.output / "appearance.json").write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
