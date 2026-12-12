import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { ImagePlus } from 'lucide-react'
import type { Box, CompressResult, Mask, Photo } from './lib'

export type View = 'select' | 'compare'

type Props = {
  photo: Photo | null
  box: Box | null
  mask: Mask | null
  result: CompressResult | null
  view: View
  zoom: number
  showBlocks: boolean
  locked: boolean
  onBox: (box: Box | null) => void
  onFile: (file: File) => void
}

const pct = (v: number, total: number) => `${(v / total) * 100}%`

export function Stage({ photo, box, mask, result, view, zoom, showBlocks, locked, onBox, onFile }: Props) {
  const frame = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const start = useRef<{ x: number; y: number } | null>(null)
  const [split, setSplit] = useState(50)
  const [dragOver, setDragOver] = useState(false)
  const comparing = view === 'compare' && !!result

  useEffect(() => {
    const outer = stage.current
    const inner = frame.current
    if (!outer || !inner || !photo) return
    const fx = box ? (box.x + box.w / 2) / photo.width : 0.5
    const fy = box ? (box.y + box.h / 2) / photo.height : 0.5
    outer.scrollLeft = inner.offsetLeft + inner.offsetWidth * fx - outer.clientWidth / 2
    outer.scrollTop = inner.offsetTop + inner.offsetHeight * fy - outer.clientHeight / 2
  }, [zoom, comparing, box, photo])

  if (!photo) {
    return (
      <label className={`stage stage-empty${dragOver ? ' drag-over' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragOver(false)
          const file = e.dataTransfer.files[0]
          if (file) onFile(file)
        }}>
        <input type="file" accept="image/*" className="visually-hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f) }} />
        <ImagePlus size={36} strokeWidth={1.5} aria-hidden />
        <strong>Drop a photo here</strong>
        <span>or click to choose one</span>
      </label>
    )
  }

  const point = (e: PointerEvent) => {
    const rect = frame.current!.getBoundingClientRect()
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    }
  }

  const onPointerDown = (e: PointerEvent) => {
    if (comparing) {
      e.currentTarget.setPointerCapture(e.pointerId)
      setSplit(point(e).x * 100)
      start.current = { x: 0, y: 0 }
      return
    }
    if (locked) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = point(e)
    start.current = { x: p.x * photo.width, y: p.y * photo.height }
    onBox(null)
  }

  const onPointerMove = (e: PointerEvent) => {
    if (!start.current) return
    const p = point(e)
    if (comparing) {
      setSplit(p.x * 100)
      return
    }
    const x = p.x * photo.width
    const y = p.y * photo.height
    const s = start.current
    onBox({
      x: Math.round(Math.min(s.x, x)),
      y: Math.round(Math.min(s.y, y)),
      w: Math.round(Math.abs(x - s.x)),
      h: Math.round(Math.abs(y - s.y)),
    })
  }

  const onSplitKey = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 10 : 2
    if (e.key === 'ArrowLeft') setSplit((v) => Math.max(0, v - step))
    else if (e.key === 'ArrowRight') setSplit((v) => Math.min(100, v + step))
    else return
    e.preventDefault()
  }

  const ratio = photo.width / photo.height
  const pixelated = zoom > 1 ? ' pixelated' : ''

  return (
    <div className="stage" ref={stage}>
      <div ref={frame}
        className={`frame${comparing ? ' comparing' : locked ? '' : ' drawing'}${pixelated}`}
        style={{
          aspectRatio: `${photo.width} / ${photo.height}`,
          width: `calc(min(100cqw - 48px, (100cqh - 48px) * ${ratio}) * ${comparing ? zoom : 1})`,
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={() => { start.current = null }}>
        {comparing && result ? (
          <>
            <img src={`data:image/jpeg;base64,${result.baseline.jpeg}`} alt="Normal JPEG result" draggable={false} />
            <img src={`data:image/jpeg;base64,${result.adaptive.jpeg}`} alt="Adaptive result"
              draggable={false} style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }} />
            {showBlocks && mask && <img src={mask.blocks} alt="" className="blocks" draggable={false} />}
            <span className="tag tag-left">Adaptive</span>
            <span className="tag tag-right">JPEG q{result.baseline.quality}</span>
            <div className="divider" style={{ left: `${split}%` }} role="slider" tabIndex={0}
              aria-label="Comparison divider" aria-valuemin={0} aria-valuemax={100}
              aria-valuenow={Math.round(split)} onKeyDown={onSplitKey}>
              <span className="divider-knob" />
            </div>
          </>
        ) : (
          <>
            <img src={photo.url} alt="Product photo" draggable={false} />
            {mask && <img src={mask.overlay} alt="" draggable={false} />}
            {showBlocks && mask && <img src={mask.blocks} alt="" className="blocks" draggable={false} />}
            {box && (
              <div className="box" style={{
                left: pct(box.x, photo.width), top: pct(box.y, photo.height),
                width: pct(box.w, photo.width), height: pct(box.h, photo.height),
              }} />
            )}
          </>
        )}
      </div>
    </div>
  )
}
