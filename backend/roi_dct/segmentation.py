import numpy as np

GRABCUT_ITERATIONS = 5
DILATION_RADIUS = 4


def grabcut_mask(image: np.ndarray, bbox: tuple[int, int, int, int],
                 iterations: int = GRABCUT_ITERATIONS) -> np.ndarray:
    raise NotImplementedError


def dilate_mask(mask: np.ndarray, radius: int = DILATION_RADIUS) -> np.ndarray:
    raise NotImplementedError
