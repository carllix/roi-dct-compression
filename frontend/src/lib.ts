export const MAX_SIDE = 1024

const GUIDE_KEY = 'roi-dct-guide-seen'
export const guideSeen = () => localStorage.getItem(GUIDE_KEY) === '1'
export const markGuideSeen = () => localStorage.setItem(GUIDE_KEY, '1')

export type Box = { x: number; y: number; w: number; h: number }

export type Photo = { blob: Blob; url: string; width: number; height: number; name: string }

export type Sample = Box & { filename: string; category: string; background: string }

export type Output = {
  jpeg: string
  quality: number
  bytes: number
  bpp: number
  ratio: number
  roi_psnr: number
  roi_ssim: number
  psnr: number
}

export type CompressResult = {
  k: number
  reference: Output
  adaptive: Output
  baseline: Output
}

export type Mask = {
  blob: Blob
  overlay: string
  blocks: string
  share: number
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error("Can't open this file as an image."))
    img.src = src
  })
}

function canvasOf(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return { canvas, ctx: canvas.getContext('2d')! }
}

export async function preparePhoto(source: Blob, name: string): Promise<Photo> {
  const url = URL.createObjectURL(source)
  const img = await loadImage(url).finally(() => URL.revokeObjectURL(url))
  const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height))
  const { canvas, ctx } = canvasOf(Math.round(img.width * scale), Math.round(img.height * scale))
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!), 'image/png'))
  return { blob, url: URL.createObjectURL(blob), width: canvas.width, height: canvas.height, name }
}

export async function prepareMask(blob: Blob): Promise<Mask> {
  const url = URL.createObjectURL(blob)
  const img = await loadImage(url).finally(() => URL.revokeObjectURL(url))
  const { width, height } = img
  const source = canvasOf(width, height)
  source.ctx.drawImage(img, 0, 0)
  const pixels = source.ctx.getImageData(0, 0, width, height).data

  const overlay = canvasOf(width, height)
  const shade = overlay.ctx.createImageData(width, height)
  let inside = 0
  for (let i = 0; i < pixels.length; i += 4) {
    const roi = pixels[i] > 127
    if (roi) inside++
    shade.data[i] = 12
    shade.data[i + 1] = 20
    shade.data[i + 2] = 16
    shade.data[i + 3] = roi ? 0 : 170
  }
  overlay.ctx.putImageData(shade, 0, 0)

  const blocks = canvasOf(width, height)
  blocks.ctx.fillStyle = 'rgba(75, 135, 228, 0.2)'
  blocks.ctx.strokeStyle = 'rgba(75, 135, 228, 0.6)'
  blocks.ctx.lineWidth = 0.5
  for (let by = 0; by < height; by += 8) {
    for (let bx = 0; bx < width; bx += 8) {
      let roi = false
      for (let y = by; y < Math.min(by + 8, height) && !roi; y++) {
        for (let x = bx; x < Math.min(bx + 8, width); x++) {
          if (pixels[(y * width + x) * 4] > 127) { roi = true; break }
        }
      }
      if (!roi) {
        blocks.ctx.fillRect(bx, by, 8, 8)
        blocks.ctx.strokeRect(bx + 0.25, by + 0.25, 7.5, 7.5)
      }
    }
  }

  return {
    blob,
    overlay: overlay.canvas.toDataURL(),
    blocks: blocks.canvas.toDataURL(),
    share: inside / (width * height),
  }
}

async function call(path: string, init?: RequestInit) {
  let res: Response
  try {
    res = await fetch(`/api${path}`, init)
  } catch {
    throw new Error('Backend not running. Start it with: uv run fastapi dev api/main.py')
  }
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new Error(body?.detail ?? `Backend error (${res.status}).`)
  }
  return res
}

export async function fetchSamples(): Promise<Sample[]> {
  try {
    return await (await call('/samples')).json()
  } catch {
    return []
  }
}

export async function fetchSample(filename: string) {
  return (await call(`/samples/${encodeURIComponent(filename)}`)).blob()
}

export async function segment(photo: Photo, box: Box) {
  const form = new FormData()
  form.append('image', photo.blob, 'image.png')
  for (const [key, value] of Object.entries(box)) form.append(key, String(value))
  return (await call('/segment', { method: 'POST', body: form })).blob()
}

export async function compress(photo: Photo, mask: Blob, k: number): Promise<CompressResult> {
  const form = new FormData()
  form.append('image', photo.blob, 'image.png')
  form.append('mask', mask, 'mask.png')
  form.append('k', String(k))
  return (await call('/compress', { method: 'POST', body: form })).json()
}

export function zigzagOrder(n = 8): number[] {
  const cells: [number, number][] = []
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) cells.push([i, j])
  cells.sort(([ai, aj], [bi, bj]) => {
    const da = ai + aj
    const db = bi + bj
    if (da !== db) return da - db
    return da % 2 ? ai - bi : aj - bj
  })
  return cells.map(([i, j]) => i * n + j)
}

export const kb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`
