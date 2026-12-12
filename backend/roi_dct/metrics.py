import numpy as np
from skimage.metrics import structural_similarity


def iou(pred: np.ndarray, truth: np.ndarray) -> float:
    pred, truth = pred.astype(bool), truth.astype(bool)
    union = np.logical_or(pred, truth).sum()
    return float(np.logical_and(pred, truth).sum() / union) if union else 1.0


def bpp(jpeg_bytes: bytes, height: int, width: int) -> float:
    return len(jpeg_bytes) * 8 / (height * width)


def compression_ratio(jpeg_bytes: bytes, height: int, width: int) -> float:
    return 100 * len(jpeg_bytes) / (height * width * 3)


def _psnr(diff: np.ndarray) -> float:
    mse = np.mean(diff.astype(np.float64) ** 2)
    return float("inf") if mse == 0 else float(10 * np.log10(255 ** 2 / mse))


def roi_psnr(reference: np.ndarray, test: np.ndarray, mask: np.ndarray) -> float:
    mask = mask.astype(bool)
    return _psnr(reference[mask].astype(np.int16) - test[mask].astype(np.int16))


def roi_ssim(reference: np.ndarray, test: np.ndarray, mask: np.ndarray) -> float:
    _, ssim_map = structural_similarity(reference, test, channel_axis=2,
                                        data_range=255, full=True)
    return float(ssim_map.mean(axis=2)[mask.astype(bool)].mean())


def global_psnr(reference: np.ndarray, test: np.ndarray) -> float:
    return _psnr(reference.astype(np.int16) - test.astype(np.int16))
