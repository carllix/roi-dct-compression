import cv2
import numpy as np

GRABCUT_ITERATIONS = 5
DILATION_RADIUS = 4
SEED = 0


def grabcut_mask(image: np.ndarray, bbox: tuple[int, int, int, int],
                 iterations: int = GRABCUT_ITERATIONS, seed: int = SEED) -> np.ndarray:
    cv2.setRNGSeed(seed)
    bgr = cv2.cvtColor(image, cv2.COLOR_RGB2BGR)
    labels = np.zeros(image.shape[:2], dtype=np.uint8)
    bgd_model = np.zeros((1, 65), dtype=np.float64)
    fgd_model = np.zeros((1, 65), dtype=np.float64)
    height, width = labels.shape
    x, y, w, h = (int(v) for v in bbox)
    x0, y0 = max(1, x), max(1, y)
    x1, y1 = min(width - 1, x + w), min(height - 1, y + h)
    cv2.grabCut(bgr, labels, (x0, y0, x1 - x0, y1 - y0), bgd_model, fgd_model,
                iterations, cv2.GC_INIT_WITH_RECT)
    return (labels == cv2.GC_FGD) | (labels == cv2.GC_PR_FGD)


def dilate_mask(mask: np.ndarray, radius: int = DILATION_RADIUS) -> np.ndarray:
    if radius <= 0:
        return mask.astype(bool)
    size = 2 * radius + 1
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (size, size))
    return cv2.dilate(mask.astype(np.uint8), kernel).astype(bool)
