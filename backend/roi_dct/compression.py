import numpy as np

BASE_QUALITY = 90
K_VALUES = (1, 3, 6, 10)
BPP_TOLERANCE = 0.02


def block_mask(mask: np.ndarray, block_size: int) -> np.ndarray:
    raise NotImplementedError


def compress_adaptive(image: np.ndarray, mask: np.ndarray, k: int,
                      quality: int = BASE_QUALITY) -> bytes:
    raise NotImplementedError


def compress_baseline(image: np.ndarray, quality: int) -> bytes:
    raise NotImplementedError


def baseline_at_bpp(image: np.ndarray, target_bpp: float,
                    tolerance: float = BPP_TOLERANCE) -> tuple[bytes, int]:
    raise NotImplementedError
