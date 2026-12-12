import base64
import io
from functools import lru_cache
from pathlib import Path

import pandas as pd

import numpy as np
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from PIL import Image

from roi_dct import compression, metrics, segmentation

DATASET = Path(__file__).resolve().parents[2] / "dataset"

app = FastAPI(title="ROI DCT Compression")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"],
                   allow_headers=["*"])


async def read_rgb(upload: UploadFile) -> np.ndarray:
    try:
        return np.asarray(Image.open(io.BytesIO(await upload.read())).convert("RGB"))
    except Exception as exc:
        raise HTTPException(400, f"Cannot read image: {exc}") from exc


async def read_mask(upload: UploadFile) -> np.ndarray:
    return np.asarray(Image.open(io.BytesIO(await upload.read())).convert("L")) > 127


def summarize(image, mask, jpeg_bytes, quality):
    decoded = compression.decode(jpeg_bytes)
    h, w = image.shape[:2]
    return {
        "jpeg": base64.b64encode(jpeg_bytes).decode(),
        "quality": quality,
        "bytes": len(jpeg_bytes),
        "bpp": metrics.bpp(jpeg_bytes, h, w),
        "ratio": metrics.compression_ratio(jpeg_bytes, h, w),
        "roi_psnr": metrics.roi_psnr(image, decoded, mask),
        "roi_ssim": metrics.roi_ssim(image, decoded, mask),
        "psnr": metrics.global_psnr(image, decoded),
    }


@app.get("/health")
def health():
    return {"status": "ok"}


def sample_table() -> pd.DataFrame:
    path = DATASET / "bboxes.csv"
    if not path.exists():
        return pd.DataFrame()
    table = pd.read_csv(path)
    return table[[(DATASET / "images" / f).exists() for f in table.filename]]


@app.get("/samples")
def samples():
    table = sample_table()
    if table.empty:
        return []
    columns = ["filename", "category", "background", "x", "y", "w", "h"]
    return table[columns].to_dict(orient="records")


def sample_path(filename: str) -> Path:
    if filename not in set(sample_table().get("filename", [])):
        raise HTTPException(404, "Sample not found")
    return DATASET / "images" / filename


@app.get("/samples/{filename}")
def sample_image(filename: str):
    return FileResponse(sample_path(filename), media_type="image/png")


@lru_cache(maxsize=256)
def thumbnail(path: Path, size: int = 96) -> bytes:
    image = Image.open(path).convert("RGB")
    image.thumbnail((size, size))
    buffer = io.BytesIO()
    image.save(buffer, "JPEG", quality=80)
    return buffer.getvalue()


@app.get("/samples/{filename}/thumb")
def sample_thumbnail(filename: str):
    return Response(thumbnail(sample_path(filename)), media_type="image/jpeg",
                    headers={"Cache-Control": "max-age=3600"})


@app.post("/segment")
async def segment(image: UploadFile = File(...), x: int = Form(...), y: int = Form(...),
                  w: int = Form(...), h: int = Form(...)):
    rgb = await read_rgb(image)
    if w < 2 or h < 2:
        raise HTTPException(400, "Bounding box is too small")
    mask = segmentation.dilate_mask(segmentation.grabcut_mask(rgb, (x, y, w, h)))
    buffer = io.BytesIO()
    Image.fromarray(mask.astype(np.uint8) * 255).save(buffer, format="PNG")
    return Response(buffer.getvalue(), media_type="image/png")


@app.post("/compress")
async def compress(image: UploadFile = File(...), mask: UploadFile = File(...),
                   k: int = Form(...)):
    if not 1 <= k <= 64:
        raise HTTPException(400, "k must be between 1 and 64")
    rgb, roi = await read_rgb(image), await read_mask(mask)
    if roi.shape != rgb.shape[:2]:
        raise HTTPException(400, "Mask size does not match the image")
    if not roi.any():
        raise HTTPException(400, "Mask is empty")
    adaptive = compression.compress_adaptive(rgb, roi, k)
    h, w = rgb.shape[:2]
    baseline, q = compression.baseline_at_bpp(rgb, metrics.bpp(adaptive, h, w))
    return {
        "k": k,
        "reference": summarize(rgb, roi, compression.compress_baseline(
            rgb, compression.BASE_QUALITY), compression.BASE_QUALITY),
        "adaptive": summarize(rgb, roi, adaptive, compression.BASE_QUALITY),
        "baseline": summarize(rgb, roi, baseline, q),
    }
