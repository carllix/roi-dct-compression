import { useEffect, useState } from 'react'
import { CircleHelp, Crop, ImagePlus, Layers, Loader2, RotateCcw, SquareSplitHorizontal, ZoomIn, ZoomOut } from 'lucide-react'
import { Guide } from './Guide'
import { Pending } from './Pending'
import { SamplePicker } from './SamplePicker'
import { Results } from './Results'
import { Stage } from './Stage'
import type { View } from './Stage'
import { ZigzagGrid } from './ZigzagGrid'
import * as api from './lib'
import type { Box, CompressResult, Mask, Photo, Sample } from './lib'

const ZOOMS = [1, 2, 4]

function App() {
  const [photo, setPhoto] = useState<Photo | null>(null)
  const [box, setBox] = useState<Box | null>(null)
  const [mask, setMask] = useState<Mask | null>(null)
  const [result, setResult] = useState<CompressResult | null>(null)
  const [k, setK] = useState(3)
  const [view, setView] = useState<View>('select')
  const [zoom, setZoom] = useState(1)
  const [showBlocks, setShowBlocks] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [samples, setSamples] = useState<Sample[]>([])
  const [guideOpen, setGuideOpen] = useState(() => !api.guideSeen())

  useEffect(() => { api.fetchSamples().then(setSamples) }, [])
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url) }, [photo])

  const run = async (label: string, task: () => Promise<void>) => {
    setBusy(label)
    setError(null)
    try {
      await task()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(null)
    }
  }

  const resetFrom = (next: Box | null) => {
    setBox(next)
    setMask(null)
    setResult(null)
    setView('select')
    setShowBlocks(false)
    setZoom(1)
  }

  const load = (source: Blob, name: string) => run('Opening photo', async () => {
    setPhoto(await api.preparePhoto(source, name))
    resetFrom(null)
  })

  const pickSample = (filename: string) => {
    const sample = samples.find((s) => s.filename === filename)
    if (!sample) return
    run('Opening sample', async () => {
      const blob = await api.fetchSample(filename)
      setPhoto(await api.preparePhoto(blob, filename))
      resetFrom({ x: sample.x, y: sample.y, w: sample.w, h: sample.h })
    })
  }

  const runSegment = () => run('Running GrabCut', async () => {
    const blob = await api.segment(photo!, box!)
    setMask(await api.prepareMask(blob))
    setResult(null)
    setView('select')
  })

  const runCompress = () => run('Compressing', async () => {
    setResult(await api.compress(photo!, mask!.blob, k))
    setView('compare')
  })

  const boxReady = !!box && box.w >= 8 && box.h >= 8
  const stale = !!result && result.k !== k
  const hint = !photo || view === 'compare' ? null
    : !boxReady ? 'Drag a box around the product'
    : !mask ? `Box ${box!.w} × ${box!.h} px. Drag again to redo.`
    : null

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <img className="mark" src="/logo.webp" alt="" />
          <div>
            <h1>ROI-DCT Compressor</h1>
            <p>Adaptive JPEG compression for product photos with GrabCut and DCT suppression</p>
          </div>
        </div>
        <div className="topbar-actions">
          {samples.length > 0 && (
            <SamplePicker samples={samples} disabled={!!busy}
              value={samples.some((s) => s.filename === photo?.name) ? photo!.name : null}
              onPick={pickSample} />
          )}
          <label className="button outline file-button">
            <ImagePlus size={16} aria-hidden /> Upload photo
            <input type="file" accept="image/*" className="visually-hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) load(f, f.name); e.target.value = '' }} />
          </label>
          <button className="button outline" onClick={() => setGuideOpen(true)}>
            <CircleHelp size={16} aria-hidden /> Guide
          </button>
        </div>
      </header>

      <Guide open={guideOpen} onClose={() => { setGuideOpen(false); api.markGuideSeen() }} />

      <main className="workspace">
        <div className="toolbar">
          {photo
            ? <span className="file-name">{photo.name}<small>{photo.width} × {photo.height}</small></span>
            : <span className="file-name empty">No photo</span>}
          <div className="toolbar-group">
            <label className={`toggle${mask ? '' : ' off'}`}>
              <input type="checkbox" checked={showBlocks} disabled={!mask}
                onChange={(e) => setShowBlocks(e.target.checked)} />
              Show 8×8 blocks
            </label>
            <div className="segmented" role="group" aria-label="View">
              <button aria-pressed={view === 'select'} onClick={() => setView('select')} disabled={!photo}>
                <Crop size={15} aria-hidden /> Photo
              </button>
              <button aria-pressed={view === 'compare'} onClick={() => setView('compare')} disabled={!result}
                title={result ? undefined : 'Compress first'}>
                <SquareSplitHorizontal size={15} aria-hidden /> Compare
              </button>
            </div>
            <button className="icon-button" onClick={() => { setPhoto(null); resetFrom(null) }} disabled={!photo}
              aria-label="New photo" title="New photo">
              <RotateCcw size={16} aria-hidden />
            </button>
          </div>
        </div>

        <div className="viewer">
          <Stage photo={photo} box={box} mask={mask} result={result} view={view} zoom={zoom}
            showBlocks={showBlocks} locked={!!busy} onBox={resetFrom}
            onFile={(f) => load(f, f.name)} />
          {hint && <span className="stage-hint">{hint}</span>}
          {view === 'compare' && result && (
            <div className="zoom" role="group" aria-label="Zoom">
              <button onClick={() => setZoom(ZOOMS[Math.max(0, ZOOMS.indexOf(zoom) - 1)])}
                disabled={zoom === ZOOMS[0]} aria-label="Zoom out"><ZoomOut size={16} aria-hidden /></button>
              <button className="zoom-level" onClick={() => setZoom(1)} aria-label="Fit to view">
                {zoom === 1 ? 'Fit' : `${zoom}×`}
              </button>
              <button onClick={() => setZoom(ZOOMS[Math.min(ZOOMS.length - 1, ZOOMS.indexOf(zoom) + 1)])}
                disabled={zoom === ZOOMS[ZOOMS.length - 1]} aria-label="Zoom in"><ZoomIn size={16} aria-hidden /></button>
            </div>
          )}
        </div>

        <div className="actionbar">
          <div className="action">
            <button className={`button${mask ? ' outline' : ''}`} disabled={!boxReady || !!busy} onClick={runSegment}>
              {busy === 'Running GrabCut' ? <Loader2 size={16} className="spin" aria-hidden /> : <Crop size={16} aria-hidden />}
              {busy === 'Running GrabCut' ? 'Running…' : mask ? 'Run again' : 'Run GrabCut'}
            </button>
            <span className="action-note">
              {mask ? <>Product <strong>{(mask.share * 100).toFixed(0)}%</strong> of photo</> : 'Segment the product'}
            </span>
          </div>

          <div className="k-control">
            <ZigzagGrid k={k} />
            <div className="k-slider">
              <div className="k-head">
                <label htmlFor="k">Background coefficients</label>
                <output htmlFor="k">k = <strong>{k}</strong> / 64</output>
              </div>
              <input id="k" type="range" min={1} max={15} value={k}
                onChange={(e) => setK(Number(e.target.value))} />
            </div>
          </div>

          <button className="button" disabled={!mask || !!busy} onClick={runCompress}>
            {busy === 'Compressing' ? <Loader2 size={16} className="spin" aria-hidden /> : <Layers size={16} aria-hidden />}
            {busy === 'Compressing' ? 'Compressing…' : stale ? `Compress again` : 'Compress'}
          </button>
        </div>

        <aside className="side">
          {error && <p className="error" role="alert">{error}</p>}
          {result ? (
            <>
              {stale && (
                <p className="stale">Results are for k = {result.k}. Compress again to update.</p>
              )}
              <Results result={result} name={photo?.name ?? 'photo'} />
            </>
          ) : (
            <Pending photo={photo} hasBox={boxReady} mask={mask} k={k} busy={busy} />
          )}
        </aside>
      </main>
    </div>
  )
}

export default App
