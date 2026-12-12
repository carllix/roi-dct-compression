import { Download } from 'lucide-react'
import type { CompressResult, Output } from './lib'
import { kb } from './lib'

type Row = {
  label: string
  hint: string
  get: (o: Output) => number
  format: (v: number) => string
  delta: (d: number) => string
}

const signed = (d: number, digits: number, unit = '') => `${d > 0 ? '+' : ''}${d.toFixed(digits)}${unit}`

const ROWS: Row[] = [
  { label: 'Product PSNR', hint: 'higher is better', get: (o) => o.roi_psnr,
    format: (v) => `${v.toFixed(2)} dB`, delta: (d) => signed(d, 2, ' dB') },
  { label: 'Product SSIM', hint: 'higher is better', get: (o) => o.roi_ssim,
    format: (v) => v.toFixed(4), delta: (d) => signed(d, 4) },
  { label: 'Full image PSNR', hint: 'with background', get: (o) => o.psnr,
    format: (v) => `${v.toFixed(2)} dB`, delta: (d) => signed(d, 2, ' dB') },
]

function headline(r: CompressResult) {
  const d = r.adaptive.roi_psnr - r.baseline.roi_psnr
  if (Math.abs(d) < 0.05) return 'No difference on the product.'
  return d > 0
    ? `Product is ${d.toFixed(1)} dB sharper`
    : `Product is ${(-d).toFixed(1)} dB worse`
}

export function Results({ result, name }: { result: CompressResult; name: string }) {
  const saved = 1 - result.adaptive.bytes / result.reference.bytes
  const bars = [
    { key: 'reference', label: 'Original (q90)', bytes: result.reference.bytes },
    { key: 'adaptive', label: `Adaptive (k = ${result.k})`, bytes: result.adaptive.bytes },
    { key: 'baseline', label: `JPEG (q${result.baseline.quality})`, bytes: result.baseline.bytes },
  ]
  const max = Math.max(...bars.map((b) => b.bytes))
  const stem = name.replace(/\.[^.]+$/, '')

  return (
    <section className="results" aria-live="polite">
      <header className="verdict">
        <h2>{headline(result)}</h2>
        <p>Adaptive {kb(result.adaptive.bytes)}, normal JPEG {kb(result.baseline.bytes)}.</p>
      </header>

      <div className="results-block">
        <h3>Quality</h3>
        <table className="metrics">
          <thead>
            <tr>
              <th scope="col"><span className="visually-hidden">Metric</span></th>
              <th scope="col">Adaptive</th>
              <th scope="col">JPEG</th>
              <th scope="col">Diff</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row) => {
              const a = row.get(result.adaptive)
              const b = row.get(result.baseline)
              const d = a - b
              const tone = Math.abs(d) < 1e-9 ? '' : d > 0 ? 'good' : 'bad'
              return (
                <tr key={row.label}>
                  <th scope="row">{row.label}<small>{row.hint}</small></th>
                  <td className="mine">{row.format(a)}</td>
                  <td>{row.format(b)}</td>
                  <td><span className={`delta ${tone}`}>{row.delta(d)}</span></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div className="results-block">
        <h3>File size</h3>
        <ul className="bars">
          {bars.map((b) => (
            <li key={b.key} className={`bar bar-${b.key}`}>
              <span className="bar-label">{b.label}</span>
              <span className="bar-value">{kb(b.bytes)}</span>
              <span className="bar-track"><span style={{ width: `${(b.bytes / max) * 100}%` }} /></span>
            </li>
          ))}
        </ul>
        <p className="note">
          {(saved * 100).toFixed(0)}% smaller than the original. Adaptive is {result.adaptive.ratio.toFixed(1)}% of the
          uncompressed 24-bit size. JPEG uses the highest quality that is not bigger than the adaptive file.
        </p>
      </div>

      <div className="downloads">
        <a className="button" href={`data:image/jpeg;base64,${result.adaptive.jpeg}`}
          download={`${stem}_proposed_k${result.k}.jpg`}>
          <Download size={16} aria-hidden /> Adaptive
        </a>
        <a className="button outline" href={`data:image/jpeg;base64,${result.baseline.jpeg}`}
          download={`${stem}_standard_q${result.baseline.quality}.jpg`}>
          <Download size={16} aria-hidden /> JPEG
        </a>
      </div>
    </section>
  )
}
