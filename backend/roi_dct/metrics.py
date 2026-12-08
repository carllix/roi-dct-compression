import numpy as np


def iou(pred: np.ndarray, truth: np.ndarray) -> float:
    raise NotImplementedError


def bpp(jpeg_bytes: bytes, height: int, width: int) -> float:
    raise NotImplementedError


def roi_psnr(reference: np.ndarray, test: np.ndarray, mask: np.ndarray) -> float:
    raise NotImplementedError


def roi_ssim(reference: np.ndarray, test: np.ndarray, mask: np.ndarray) -> float:
    raise NotImplementedError


def global_psnr(reference: np.ndarray, test: np.ndarray) -> float:
    raise NotImplementedError
