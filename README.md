<div align="center">
    <img src="frontend/public/logo.webp" width="140" alt="ROI-DCT Compressor logo"/>
    <h1>ROI-DCT Compressor</h1>
    <p><em>Adaptive JPEG compression for e-commerce product photos using GrabCut ROI segmentation and DCT coefficient suppression</em></p>
    <p>
        <img src="https://img.shields.io/badge/Python-3.11-3776AB" alt="Python 3.11"/>
        <img src="https://img.shields.io/badge/uv-package%20manager-DE5FE9" alt="uv"/>
        <img src="https://img.shields.io/badge/OpenCV-5.1-5C3EE8" alt="OpenCV 5.1"/>
        <img src="https://img.shields.io/badge/FastAPI-0.165-009688" alt="FastAPI"/>
        <img src="https://img.shields.io/badge/React-19-61DAFB" alt="React 19"/>
    </p>
    <p><a href="paper.pdf">Paper</a> · <a href="https://youtu.be/2bstmFnDusA">Video presentation</a></p>
    <img src="paper/figures/ui.jpg" width="1000" alt="ROI-DCT Compressor web app"/>
</div>

---

## Description

Plain JPEG compresses a product photo with the same quantization everywhere, so a textured background costs as many bits as the product itself. ROI-DCT Compressor keeps the product at full quality and compresses the background harder, while the output stays a standard JPEG that any image viewer can open.

1. **Segmentation**: the user draws one bounding box around the product, and GrabCut separates the product (ROI) from the background. The mask is dilated by 4 pixels so the product edge is never cut off.
2. **Coefficient suppression**: the photo is encoded as JPEG at quality 90 and its quantized DCT coefficients are read back. In every 8×8 block outside the ROI, only the first `k` coefficients in zigzag order are kept. Product blocks are left untouched.
3. **Fair comparison**: the result is compared with plain JPEG at the **same file size**. The baseline quality is found by binary search as the highest quality that is not larger than the adaptive file.

The web app runs this flow on any photo and shows both results side by side with product PSNR, product SSIM and file size.

---

## Results

Evaluated on 87 product photos from Finegrain Product Masks Lite. Quality is measured only over the product, using the ground truth mask.

| k | BPP | Product PSNR, JPEG | Product PSNR, adaptive | Gain | Wins / ties / losses |
| --- | --- | --- | --- | --- | --- |
| 1 | 0.650 | 34.51 dB | 37.15 dB | +2.64 dB | 61 / 16 / 10 |
| 3 | 0.765 | 35.54 dB | 37.64 dB | +2.10 dB | 61 / 18 / 8 |
| 6 | 0.884 | 36.34 dB | 37.88 dB | +1.53 dB | 62 / 17 / 8 |
| 10 | 0.996 | 36.99 dB | 38.04 dB | +1.05 dB | 60 / 19 / 8 |

The gain is largest on complex backgrounds (up to +4.30 dB at `k = 1`) and small on plain ones. Most losses come from GrabCut missing part of the product. The full analysis is in the [paper](paper.pdf).

---

## Features

- **Upload or pick a sample**: any photo, or one of the dataset photos with its bounding box already filled in.
- **Bounding box and GrabCut**: drag a box on the photo, run GrabCut, and see the product mask over the photo.
- **Choose `k`**: a slider with a small zigzag grid that shows which coefficients background blocks keep.
- **Compare view**: drag a divider between the adaptive result and plain JPEG of the same size, zoom in up to 4×, and overlay the 8×8 block grid.
- **Metrics panel**: product PSNR, product SSIM, full-image PSNR and file sizes for both results.
- **Download**: save the adaptive JPEG and the baseline JPEG.
- **Guide**: a short usage guide that opens on the first visit and later from the **Guide** button.

---

## Project Structure

```
.
├── backend/
│   ├── api/
│   │   └── main.py
│   ├── roi_dct/
│   │   ├── compression.py
│   │   ├── metrics.py
│   │   └── segmentation.py
│   ├── pyproject.toml
│   └── uv.lock
├── frontend/
├── dataset/
│   ├── prepare_dataset.py
│   ├── bboxes.csv
│   ├── masks/
│   └── images/
├── experiments/
│   ├── run_experiments.py
│   ├── inspect_image.py
│   ├── poc.py
│   └── results/
└── paper/
```

`backend/roi_dct` holds the segmentation, compression and metric code, and both the API and the experiment scripts import it.

---

## Dependencies

- Python 3.11
- [uv](https://docs.astral.sh/uv/)
- Node.js and npm
- Backend libraries (exact versions in `backend/uv.lock`):

| Library | Version | Used for |
| --- | --- | --- |
| `opencv-python-headless` | 5.1 | GrabCut and dilation |
| `jpeglib` | 1.0 | JPEG encoding and reading/writing quantized DCT coefficients |
| `numpy` | 2.4 | Array operations |
| `scikit-image` | 0.26 | SSIM |
| `pillow` | 13.0 | Image loading and JPEG decoding |
| `fastapi` | 0.165 | API |
| `pandas`, `scipy`, `matplotlib` | | Experiments, statistical tests, figures |

- Frontend: React 19, TypeScript, Vite, lucide-react.

---

## Dataset

The experiments use 91 photos from [Finegrain Product Masks Lite](https://huggingface.co/datasets/finegrain/finegrain-product-masks-lite) in four categories: cosmetics, fashion, home and miscellaneous. Four photos are the `tuning` split and the other 87 are the `test` split. The masks and `bboxes.csv` are in the repo. The photos are not, so download them first:

```bash
uv run --project backend --with pyarrow python dataset/prepare_dataset.py
```

The script resizes every photo to at most 1024 px, derives each bounding box from the ground truth mask with a 5% margin, and labels the background `plain` or `complex` by the median Sobel gradient outside the product.

---

## How to Run

### Web app

1. Clone the repository

   ```bash
   git clone https://github.com/carllix/roi-dct-compression.git
   cd roi-dct-compression
   ```

2. Start the backend on port 8000

   ```bash
   cd backend
   uv sync
   uv run fastapi dev api/main.py
   ```

   Without uv, run `pip install -r requirements.txt` and then `fastapi dev api/main.py`.

3. Start the frontend in another terminal. Vite forwards `/api` requests to the backend.

   ```bash
   cd frontend
   npm install
   npm run dev
   ```

4. Open the URL shown by Vite, usually `http://localhost:5173`. Click **Guide** in the top bar to see how to use the app.

### Experiments

Run these from the repository root after preparing the dataset.

```bash
uv run --project backend python experiments/run_experiments.py
```

By default this runs the test split with k = 1, 3, 6 and 10. Use `--split tuning` or `--split all` for other splits, and `--k 1 3 6` to pick the values of k. The CSV results go to `experiments/results/` and the figures to `paper/figures/`.

To look at a single photo in more detail:

```bash
uv run --project backend python experiments/inspect_image.py home_05.png --k 3
```

The output images go to `experiments/results/inspect/`.

---

## Author

<table>
  <tr>
    <td align="center">
      <a href="https://github.com/carllix">
        <img src="https://avatars.githubusercontent.com/carllix" width="100" style="border-radius: 50%;" /><br />
        <span><b>Carlo Angkisan</b></span><br/>
        <p>13523091</p>
      </a>
    </td>
  </tr>
</table>
