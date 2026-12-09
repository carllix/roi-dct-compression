import tempfile
from pathlib import Path

import jpeglib
import numpy as np
from PIL import Image

BASE_QUALITY = 90
K_VALUES = (1, 3, 6, 10)
FLAGS = ["+OPTIMIZE_CODING"]


def zigzag_order(n: int = 8) -> list[tuple[int, int]]:
    cells = [(i, j) for i in range(n) for j in range(n)]
    return sorted(cells, key=lambda c: (c[0] + c[1],
                                        c[0] if (c[0] + c[1]) % 2 else c[1]))


def zigzag_keep(k: int) -> np.ndarray:
    keep = np.zeros((8, 8), dtype=bool)
    for i, j in zigzag_order()[:k]:
        keep[i, j] = True
    return keep


def block_mask(mask: np.ndarray, block_size: int,
               grid: tuple[int, int] | None = None) -> np.ndarray:
    if grid is None:
        grid = (-(-mask.shape[0] // block_size), -(-mask.shape[1] // block_size))
    rows, cols = grid
    padded = np.zeros((rows * block_size, cols * block_size), dtype=bool)
    h = min(mask.shape[0], padded.shape[0])
    w = min(mask.shape[1], padded.shape[1])
    padded[:h, :w] = mask[:h, :w]
    return padded.reshape(rows, block_size, cols, block_size).any(axis=(1, 3))


def _encode(image: np.ndarray, quality: int, path: Path) -> None:
    jpeglib.from_spatial(np.ascontiguousarray(image)).write_spatial(
        str(path), qt=quality, flags=FLAGS)


def compress_baseline(image: np.ndarray, quality: int) -> bytes:
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "out.jpg"
        _encode(image, quality, path)
        return path.read_bytes()


def compress_adaptive(image: np.ndarray, mask: np.ndarray, k: int,
                      quality: int = BASE_QUALITY) -> bytes:
    keep = zigzag_keep(k)
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "out.jpg"
        _encode(image, quality, path)
        jpeg = jpeglib.read_dct(str(path))
        luma_rows = jpeg.Y.shape[0]
        for name in ("Y", "Cb", "Cr"):
            coef = getattr(jpeg, name)
            size = 8 * luma_rows // coef.shape[0]
            roi = block_mask(mask, size, coef.shape[:2])
            coef[~roi] *= keep
            setattr(jpeg, name, coef)
        jpeg.write_dct(str(path), flags=FLAGS)
        return path.read_bytes()


def baseline_at_bpp(image: np.ndarray, target_bpp: float) -> tuple[bytes, int]:
    budget = target_bpp * image.shape[0] * image.shape[1] / 8
    lo, hi = 1, 100
    best = (compress_baseline(image, 1), 1)
    while lo <= hi:
        q = (lo + hi) // 2
        data = compress_baseline(image, q)
        if len(data) <= budget:
            best = (data, q)
            lo = q + 1
        else:
            hi = q - 1
    return best


def decode(jpeg_bytes: bytes) -> np.ndarray:
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "in.jpg"
        path.write_bytes(jpeg_bytes)
        with Image.open(path) as im:
            return np.asarray(im.convert("RGB"))
