import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Check, Crop, ImagePlus, Layers, Loader2, RotateCcw, SquareSplitHorizontal, ZoomIn, ZoomOut } from 'lucide-react'
import { Pending } from './Pending'
import { SamplePicker } from './SamplePicker'
import { Results } from './Results'
import { Stage } from './Stage'
import type { View } from './Stage'
import { ZigzagGrid } from './ZigzagGrid'
import * as api from './lib'
import type { Box, CompressResult, Mask, Photo, Sample } from './lib'

const ZOOMS = [1, 2, 4]

function Step({ n, title, done, active, children }: {
  n: number; title: string; done: boolean; active: boolean; children: ReactNode
}) {
  return (
    <li className={`step${done ? ' done' : ''}${active ? ' active' : ''}`}>
      <span className="step-marker" aria-hidden>{done ? <Check size={14} strokeWidth={3} /> : n}</span>
      <div className="step-body">
        <h2>{title}</h2>
        {children}
      </div>
    </li>
  )
}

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
  const steps = [!!photo, boxReady, !!mask, !!result && !stale]
  const active = steps.indexOf(false)

  return (
    <div className="app">
      <header className="masthead">
        <svg className="mark" viewBox="0 0 30 30" aria-hidden>
          <rect x="1" y="1" width="13" height="13" rx="3" fill="#00b14f" />
          <rect x="16" y="1" width="13" height="13" rx="3" fill="#7bdcb5" />
          <rect x="1" y="16" width="13" height="13" rx="3" fill="#363a45" />
          <rect x="16" y="16" width="13" height="13" rx="3" fill="#d3d6dc" />
        </svg>
        <div>
          <h1>ROI-aware JPEG</h1>
          <p>Compress the background harder, keep the product sharp.</p>
        </div>
      </header>

      <aside className="rail">
        <ol className="steps">
          <Step n={1} title="Photo" done={steps[0]} active={active === 0}>
            <label className="button secondary file-button">
              <ImagePlus size={16} aria-hidden /> Upload photo
              <input type="file" accept="image/*" className="visually-hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) load(f, f.name); e.target.value = '' }} />
            </label>
            {samples.length > 0 && (
              <div className="field">
                <span>or pick a sample</span>
                <SamplePicker samples={samples} disabled={!!busy}
                  value={samples.some((s) => s.filename === photo?.name) ? photo!.name : null}
                  onPick={pickSample} />
              </div>
            )}
          </Step>

          <Step n={2} title="Box" done={steps[1]} active={active === 1}>
            <p className="hint">
              {boxReady
                ? `${box!.w} × ${box!.h} px. Drag again to redo.`
                : 'Drag a box around the product.'}
            </p>
          </Step>

          <Step n={3} title="Mask" done={steps[2]} active={active === 2}>
            <button className="button" disabled={!boxReady || !!busy} onClick={runSegment}>
              {busy === 'Running GrabCut' ? <Loader2 size={16} className="spin" aria-hidden /> : <Crop size={16} aria-hidden />}
              {busy === 'Running GrabCut' ? 'Running…' : 'Run GrabCut'}
            </button>
            {mask && (
              <p className="hint">Product: {(mask.share * 100).toFixed(0)}% of the photo.</p>
            )}
          </Step>

          <Step n={4} title="Compress" done={steps[3]} active={active === 3}>
            <div className="k-control">
              <div className="k-head">
                <label htmlFor="k">Coefficients kept (k)</label>
                <output htmlFor="k"><strong>{k}</strong> of 64</output>
              </div>
              <input id="k" type="range" min={1} max={15} value={k}
                onChange={(e) => setK(Number(e.target.value))} />
              <div className="k-explain">
                <ZigzagGrid k={k} />
                <p className="hint">
                  Background blocks keep the first {k} of 64. Lower k means a smaller file.
                </p>
              </div>
            </div>
            <button className="button" disabled={!mask || !!busy} onClick={runCompress}>
              {busy === 'Compressing' ? <Loader2 size={16} className="spin" aria-hidden /> : <Layers size={16} aria-hidden />}
              {busy === 'Compressing' ? 'Compressing…' : stale ? `Compress again (k = ${k})` : 'Compress'}
            </button>
          </Step>
        </ol>

        {error && <p className="error" role="alert">{error}</p>}
      </aside>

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

        <div className="side">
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
        </div>
      </main>
    </div>
  )
}

export default App
