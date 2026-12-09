import argparse
from pathlib import Path

import numpy as np
import pandas as pd
from PIL import Image, ImageDraw

from roi_dct import compression, metrics, segmentation

ROOT = Path(__file__).resolve().parent.parent
DATASET = ROOT / "dataset"
OUT = ROOT / "experiments" / "results" / "inspect"
CROP = 192


def zoom(image: np.ndarray, center: tuple[int, int], size: int) -> Image.Image:
    cy, cx = center
    h, w = image.shape[:2]
    y0 = min(max(0, cy - CROP // 2), max(0, h - CROP))
    x0 = min(max(0, cx - CROP // 2), max(0, w - CROP))
    crop = Image.fromarray(image[y0:y0 + CROP, x0:x0 + CROP])
    return crop.resize((size, size), Image.Resampling.NEAREST)


def boundary_point(mask: np.ndarray) -> tuple[int, int]:
    ys, xs = np.nonzero(mask)
    return int(ys.min() + (ys.max() - ys.min()) * 0.25), int(xs.mean())


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("filename", help="e.g. home_05.png")
    parser.add_argument("--k", type=int, default=3)
    args = parser.parse_args()

    table = pd.read_csv(DATASET / "bboxes.csv").set_index("filename")
    row = table.loc[args.filename]
    image = np.asarray(Image.open(DATASET / "images" / args.filename).convert("RGB"))
    truth = np.asarray(Image.open(DATASET / "masks" / args.filename).convert("L")) > 127
    h, w = image.shape[:2]

    grabcut = segmentation.dilate_mask(
        segmentation.grabcut_mask(image, (row.x, row.y, row.w, row.h)))
    adaptive = compression.compress_adaptive(image, grabcut, args.k)
    baseline, q = compression.baseline_at_bpp(image, metrics.bpp(adaptive, h, w))

    target = OUT / Path(args.filename).stem
    target.mkdir(parents=True, exist_ok=True)
    (target / f"adp_gc_k{args.k}.jpg").write_bytes(adaptive)
    (target / f"jpeg_q{q}.jpg").write_bytes(baseline)

    overlay = image.copy()
    overlay[~grabcut] = (overlay[~grabcut] * 0.3).astype(np.uint8)
    panels = [("Original + GrabCut mask", overlay),
              (f"ADP-GC k={args.k}", compression.decode(adaptive)),
              (f"JPEG q{q}", compression.decode(baseline))]

    width = 360
    scale = width / w
    height = round(h * scale)
    sheet = Image.new("RGB", (width * 3, height + width + 60), "white")
    draw = ImageDraw.Draw(sheet)
    center = boundary_point(truth)
    print(f"{args.filename}  background={row.background}  k={args.k}")
    for i, (title, picture) in enumerate(panels):
        sheet.paste(Image.fromarray(picture).resize((width, height)), (i * width, 0))
        sheet.paste(zoom(picture if i else image, center, width), (i * width, height))
        label = title
        if i:
            data = adaptive if i == 1 else baseline
            psnr = metrics.roi_psnr(image, picture, truth)
            ssim = metrics.roi_ssim(image, picture, truth)
            label += (f"  {len(data) / 1024:.1f} KB\n"
                      f"ROI-PSNR {psnr:.2f} dB  ROI-SSIM {ssim:.4f}")
            print(f"  {title:<12} {len(data) / 1024:7.1f} KB  "
                  f"ROI-PSNR {psnr:6.2f}  ROI-SSIM {ssim:.4f}")
        draw.text((i * width + 6, height + width + 6), label, fill="black")
    sheet.save(target / f"compare_k{args.k}.png")
    print(f"  saved to {target}")


if __name__ == "__main__":
    main()
