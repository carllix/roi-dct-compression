import argparse
from pathlib import Path

import matplotlib
import numpy as np
import pandas as pd
from PIL import Image
from scipy import stats

from roi_dct import compression, metrics, segmentation

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
DATASET = ROOT / "dataset"
RESULTS = ROOT / "experiments" / "results"
FIGURES = ROOT / "paper" / "figures"

METHODS = ("JPEG", "ADP-GC", "ADP-GT")
STYLES = {"JPEG": ("tab:gray", "o"), "ADP-GC": ("tab:blue", "s"),
          "ADP-GT": ("tab:orange", "^")}


def load_image(row) -> np.ndarray:
    return np.asarray(Image.open(DATASET / "images" / row.filename).convert("RGB"))


def load_truth(row) -> np.ndarray:
    path = DATASET / "masks" / f"{Path(row.filename).stem}.png"
    return np.asarray(Image.open(path).convert("L")) > 127


def bbox(row) -> tuple[int, int, int, int]:
    return int(row.x), int(row.y), int(row.w), int(row.h)


def run_e1(bboxes: pd.DataFrame) -> pd.DataFrame:
    rows = []
    for row in bboxes.itertuples():
        image, truth = load_image(row), load_truth(row)
        pred = segmentation.grabcut_mask(image, bbox(row))
        rows.append({"filename": row.filename, "category": row.category,
                     "background": row.background,
                     "iou": metrics.iou(pred, truth),
                     "iou_dilated": metrics.iou(segmentation.dilate_mask(pred), truth)})
        print(f"E1 {row.filename}: IoU {rows[-1]['iou']:.3f}")
    return pd.DataFrame(rows)


def evaluate(image, truth, jpeg_bytes):
    decoded = compression.decode(jpeg_bytes)
    h, w = image.shape[:2]
    return {"bytes": len(jpeg_bytes),
            "bpp": metrics.bpp(jpeg_bytes, h, w),
            "ratio": metrics.compression_ratio(jpeg_bytes, h, w),
            "roi_psnr": metrics.roi_psnr(image, decoded, truth),
            "roi_ssim": metrics.roi_ssim(image, decoded, truth),
            "psnr": metrics.global_psnr(image, decoded)}


def run_e2(bboxes: pd.DataFrame, ks=compression.K_VALUES) -> pd.DataFrame:
    rows = []
    for row in bboxes.itertuples():
        image, truth = load_image(row), load_truth(row)
        h, w = image.shape[:2]
        masks = {
            "ADP-GC": segmentation.dilate_mask(
                segmentation.grabcut_mask(image, bbox(row))),
            "ADP-GT": segmentation.dilate_mask(truth),
        }
        info = {"filename": row.filename, "category": row.category,
                "background": row.background, "bg_complexity": row.bg_complexity,
                "roi_ratio": float(truth.mean())}
        for k in ks:
            outputs = {m: compression.compress_adaptive(image, mask, k)
                       for m, mask in masks.items()}
            for method, data in outputs.items():
                rows.append({**info, "k": k, "method": method,
                             "quality": compression.BASE_QUALITY,
                             **evaluate(image, truth, data)})
            target = metrics.bpp(outputs["ADP-GC"], h, w)
            data, q = compression.baseline_at_bpp(image, target)
            rows.append({**info, "k": k, "method": "JPEG", "quality": q,
                         **evaluate(image, truth, data)})
        print(f"E2 {row.filename}: done")
    return pd.DataFrame(rows)


def paired(e2: pd.DataFrame) -> pd.DataFrame:
    keys = ["filename", "category", "background", "bg_complexity", "roi_ratio", "k"]
    gc = e2[e2.method == "ADP-GC"].set_index(keys)
    jp = e2[e2.method == "JPEG"].set_index(keys)
    out = pd.DataFrame({
        "bpp_gap": (jp.bpp - gc.bpp) / gc.bpp,
        "d_roi_psnr": gc.roi_psnr - jp.roi_psnr,
        "d_roi_ssim": gc.roi_ssim - jp.roi_ssim,
    })
    return out.reset_index()


def wilcoxon_p(diff: pd.Series) -> float:
    return float(stats.wilcoxon(diff).pvalue) if (diff != 0).any() else 1.0


def compare(pairs: pd.DataFrame) -> pd.DataFrame:
    return (pairs.groupby(["background", "k"])
            .agg(n=("d_roi_psnr", "size"),
                 d_roi_psnr=("d_roi_psnr", "mean"),
                 d_roi_ssim=("d_roi_ssim", "mean"),
                 win_psnr=("d_roi_psnr", lambda s: (s > 0).mean()),
                 win_ssim=("d_roi_ssim", lambda s: (s > 0).mean()),
                 p_psnr=("d_roi_psnr", wilcoxon_p),
                 p_ssim=("d_roi_ssim", wilcoxon_p))
            .reset_index())


def run_e3(e2: pd.DataFrame) -> pd.DataFrame:
    means = (e2.groupby(["background", "k", "method"])
             [["bpp", "ratio", "roi_psnr", "roi_ssim", "psnr"]].mean().reset_index())
    pairs = paired(e2)
    summary = compare(pd.concat([pairs, pairs.assign(background="all")]))
    summary["method"] = "ADP-GC"
    return means.merge(summary, on=["background", "k", "method"], how="outer")


def correlation(e2: pd.DataFrame) -> pd.DataFrame:
    rows = []
    for k, df in paired(e2).groupby("k"):
        for metric in ("d_roi_psnr", "d_roi_ssim"):
            rho, p = stats.spearmanr(df.bg_complexity, df[metric])
            rows.append({"k": k, "metric": metric, "spearman_rho": rho, "p_value": p})
    return pd.DataFrame(rows)


def plot_gain(e2: pd.DataFrame, k: int, path: Path):
    df = paired(e2)
    df = df[df.k == k]
    fig, ax = plt.subplots(figsize=(3.4, 2.6))
    ax.axhline(0, color="black", lw=0.8)
    ax.scatter(df.bg_complexity, df.d_roi_psnr, s=14, color="tab:blue")
    ax.set_xlabel("Background complexity (mean Sobel)")
    ax.set_ylabel(r"$\Delta$ROI-PSNR (dB)")
    ax.grid(alpha=0.3)
    fig.tight_layout()
    fig.savefig(path)
    plt.close(fig)


def plot_curves(e2: pd.DataFrame, metric: str, label: str, path: Path):
    backgrounds = sorted(e2.background.unique())
    with plt.rc_context({"font.size": 7}):
        fig, axes = plt.subplots(1, len(backgrounds) + 1, figsize=(3.5, 1.7),
                                 sharey=True, squeeze=False)
        groups = [("all", e2)] + [(b, e2[e2.background == b]) for b in backgrounds]
        for ax, (title, df) in zip(axes[0], groups):
            curve = df.groupby(["method", "k"])[["bpp", metric]].mean().reset_index()
            for method in METHODS:
                c = curve[curve.method == method].sort_values("bpp")
                color, marker = STYLES[method]
                ax.plot(c.bpp, c[metric], marker=marker, color=color, label=method,
                        ms=3, lw=1)
            ax.set_title(title.capitalize(), fontsize=7)
            ax.set_xlabel("BPP")
            ax.xaxis.set_major_locator(plt.MaxNLocator(3))
            ax.grid(alpha=0.3)
        axes[0][0].set_ylabel(label)
        axes[0][0].legend(fontsize=5.5, loc="lower right")
        fig.tight_layout(pad=0.3, w_pad=0.4)
        fig.savefig(path)
        plt.close(fig)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--split", default="test")
    parser.add_argument("--k", type=int, nargs="+", default=list(compression.K_VALUES))
    args = parser.parse_args()

    RESULTS.mkdir(parents=True, exist_ok=True)
    FIGURES.mkdir(parents=True, exist_ok=True)
    bboxes = pd.read_csv(DATASET / "bboxes.csv")
    subset = bboxes if args.split == "all" else bboxes[bboxes["split"] == args.split]

    e1 = run_e1(subset)
    e1.to_csv(RESULTS / "e1_iou.csv", index=False)
    (e1.groupby(["category", "background"])[["iou", "iou_dilated"]].mean()
     .reset_index().to_csv(RESULTS / "e1_iou_summary.csv", index=False))

    e2 = run_e2(subset, args.k)
    e2.to_csv(RESULTS / "e2_quality.csv", index=False)
    paired(e2).to_csv(RESULTS / "e2_paired.csv", index=False)
    plot_curves(e2, "roi_psnr", "ROI-PSNR (dB)", FIGURES / "roi_psnr_bpp.pdf")
    plot_curves(e2, "roi_ssim", "ROI-SSIM", FIGURES / "roi_ssim_bpp.pdf")

    e3 = run_e3(e2)
    e3.to_csv(RESULTS / "e3_background.csv", index=False)
    corr = correlation(e2)
    corr.to_csv(RESULTS / "e3_correlation.csv", index=False)
    plot_gain(e2, 3, FIGURES / "gain_vs_complexity.pdf")

    print("\nE1 mean IoU per category:")
    print(e1.groupby("category")[["iou", "iou_dilated"]].mean().round(3))
    print("\nE3 ADP-GC vs JPEG at equal BPP:")
    print(e3[e3.method == "ADP-GC"][["background", "k", "n", "d_roi_psnr", "d_roi_ssim",
                                     "win_psnr", "win_ssim", "p_psnr", "p_ssim"]]
          .round(4).to_string(index=False))
    print("\nSpearman correlation, background complexity vs gain:")
    print(corr.round(4).to_string(index=False))


if __name__ == "__main__":
    main()
