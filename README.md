# ROI DCT Compression

Pemampatan adaptif foto produk e-commerce berbasis segmentasi ROI GrabCut dan penekanan koefisien DCT pada JPEG standar.

## Struktur

```
backend/        pipeline (roi_dct) dan API FastAPI
frontend/       aplikasi web React + TypeScript
dataset/        foto produk, mask ground truth, bboxes.csv
experiments/    script eksperimen dan hasilnya
paper/          sumber LaTeX makalah
```

## Menjalankan

Backend (Python 3.11, [uv](https://docs.astral.sh/uv/)):

```bash
cd backend
uv sync
uv run fastapi dev api/main.py
```

Tanpa uv: `pip install -r backend/requirements.txt`.

Frontend:

```bash
cd frontend
npm install
npm run dev
```

Eksperimen:

```bash
uv run --project backend python experiments/run_experiments.py
```

Makalah:

```bash
cd paper
latexmk -pdf main.tex
```
