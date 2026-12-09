from pathlib import Path

import numpy as np
from PIL import Image
from skimage import data

from roi_dct import compression, metrics

OUT = Path(__file__).resolve().parent / "results" / "poc"

SAMPLES = {
    "coffee": (data.coffee, (60, 20, 460, 330)),
    "chelsea": (data.chelsea, (60, 0, 300, 300)),
    "astronaut": (data.astronaut, (130, 0, 260, 400)),
}


def report(label, q, jpeg_bytes, image, mask):
    decoded = compression.decode(jpeg_bytes)
    h, w = image.shape[:2]
    print(f"{label:<14}{q:>4}{len(jpeg_bytes) / 1024:>8.1f}"
          f"{metrics.bpp(jpeg_bytes, h, w):>7.3f}"
          f"{metrics.roi_psnr(image, decoded, mask):>10.2f}"
          f"{metrics.roi_ssim(image, decoded, mask):>10.4f}")


def main():
    for name, (loader, (x, y, w, h)) in SAMPLES.items():
        image = loader()
        mask = np.zeros(image.shape[:2], dtype=bool)
        mask[y:y + h, x:x + w] = True
        target = OUT / name
        target.mkdir(parents=True, exist_ok=True)
        Image.fromarray(image).save(target / "original.png")

        print(f"\n{name}  ROI {mask.mean():.0%} of image")
        print(f"{'method':<14}{'q':>4}{'KB':>8}{'BPP':>7}{'ROI-PSNR':>10}{'ROI-SSIM':>10}")
        report("JPEG q90", 90, compression.compress_baseline(image, 90), image, mask)
        for k in compression.K_VALUES:
            adaptive = compression.compress_adaptive(image, mask, k)
            baseline, q = compression.baseline_at_bpp(
                image, metrics.bpp(adaptive, *image.shape[:2]))
            (target / f"adaptive_k{k}.jpg").write_bytes(adaptive)
            (target / f"baseline_k{k}_q{q}.jpg").write_bytes(baseline)
            report(f"ADP k={k}", 90, adaptive, image, mask)
            report("  JPEG equal", q, baseline, image, mask)


if __name__ == "__main__":
    main()
