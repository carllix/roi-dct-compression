import io
import urllib.request
from pathlib import Path

import numpy as np
import pandas as pd
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent
REVISION = "17c618f809f87091e35533e0c4dacda065448d7d"
SOURCE = ("https://huggingface.co/datasets/finegrain/finegrain-product-masks-lite/"
          f"resolve/{REVISION}/data/test-00000-of-00001.parquet")
CACHE = ROOT / ".cache" / "finegrain-product-masks-lite.parquet"
MAX_SIDE = 1024
BBOX_MARGIN = 0.05

CATEGORIES = {
    "cosmetics": [3, 4, 5, 6, 8, 10, 11, 12, 14, 16, 20, 25, 30, 31, 32, 39, 92,
                  111, 112, 113, 114, 115, 117, 118, 119],
    "fashion": [0, 2, 9, 22, 40, 45, 47, 49, 51, 53, 55, 66, 67, 68, 102, 103, 105,
                108, 109, 110],
    "home": [23, 24, 27, 28, 29, 34, 38, 41, 43, 70, 72, 73, 75, 76, 77, 80, 81, 83,
             84, 85, 88, 89, 90, 98, 104, 106, 107],
    "misc": [7, 13, 36, 57, 58, 59, 60, 61, 64, 71, 78, 79, 82, 86, 91, 93, 95, 101,
             116],
}
EXTRA_MASKS = {14: [15], 16: [17], 25: [26], 32: [33], 34: [35], 41: [42], 43: [44],
               45: [46], 47: [48], 49: [50], 51: [52], 53: [54], 55: [56],
               61: [62, 63], 64: [65], 68: [69]}
TUNING = {118, 103, 24, 91}
BACKGROUND_MARGIN = 8


def fetch() -> pd.DataFrame:
    if not CACHE.exists():
        CACHE.parent.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve(SOURCE, CACHE)
    return pd.read_parquet(CACHE)


def resize(image: Image.Image, mask: Image.Image):
    scale = MAX_SIDE / max(image.size)
    if scale >= 1:
        return image, mask
    size = (round(image.width * scale), round(image.height * scale))
    return (image.resize(size, Image.Resampling.LANCZOS),
            mask.resize(size, Image.Resampling.BOX))


def bbox_from_mask(mask: np.ndarray) -> tuple[int, int, int, int]:
    ys, xs = np.nonzero(mask)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    pad = round(BBOX_MARGIN * max(x1 - x0, y1 - y0))
    h, w = mask.shape
    x0, y0 = max(0, x0 - pad), max(0, y0 - pad)
    x1, y1 = min(w, x1 + pad), min(h, y1 + pad)
    return int(x0), int(y0), int(x1 - x0), int(y1 - y0)


def background_complexity(image: Image.Image, mask: np.ndarray) -> float:
    gray = np.asarray(image.convert("L"), dtype=np.float64) / 255
    gradient = np.hypot(ndimage.sobel(gray, axis=0), ndimage.sobel(gray, axis=1))
    near = ndimage.binary_dilation(mask, iterations=BACKGROUND_MARGIN)
    return float(gradient[~near].mean())


def main():
    source = fetch()
    for folder in ("images", "masks"):
        (ROOT / folder).mkdir(exist_ok=True)
        for old in (ROOT / folder).glob("*.png"):
            old.unlink()
    rows = []
    for category, indices in CATEGORIES.items():
        for n, index in enumerate(sorted(indices), start=1):
            record = source.iloc[index]
            image = Image.open(io.BytesIO(record["image"]["bytes"])).convert("RGB")
            mask = np.zeros((image.height, image.width), dtype=bool)
            for i in [index, *EXTRA_MASKS.get(index, [])]:
                part = Image.open(io.BytesIO(source.iloc[i]["mask"]["bytes"])).convert("L")
                mask |= np.asarray(part) > 127
            image, mask_image = resize(image, Image.fromarray(mask.astype(np.uint8) * 255))
            binary = np.asarray(mask_image) > 127
            name = f"{category}_{n:02d}"
            image.save(ROOT / "images" / f"{name}.png")
            Image.fromarray(binary.astype(np.uint8) * 255).save(ROOT / "masks" / f"{name}.png")
            x, y, w, h = bbox_from_mask(binary)
            rows.append({"filename": f"{name}.png", "category": category,
                         "x": x, "y": y, "w": w, "h": h,
                         "split": "tuning" if index in TUNING else "test",
                         "roi_ratio": round(float(binary.mean()), 4),
                         "bg_complexity": round(background_complexity(image, binary), 5),
                         "source_index": index})
    table = pd.DataFrame(rows)
    threshold = table.bg_complexity.median()
    table.insert(2, "background",
                 np.where(table.bg_complexity > threshold, "complex", "plain"))
    table.to_csv(ROOT / "bboxes.csv", index=False)
    print(table.groupby(["category", "background"]).size().unstack())
    print(f"{len(table)} images, background threshold {threshold:.4f}")


if __name__ == "__main__":
    main()
