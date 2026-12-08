from fastapi import FastAPI, File, Form, UploadFile

app = FastAPI(title="ROI DCT Compression")


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/segment")
async def segment(image: UploadFile = File(...), x: int = Form(...), y: int = Form(...),
                  w: int = Form(...), h: int = Form(...)):
    raise NotImplementedError


@app.post("/compress")
async def compress(image: UploadFile = File(...), mask: UploadFile = File(...),
                   k: int = Form(...)):
    raise NotImplementedError
