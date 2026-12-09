import { Loader2 } from 'lucide-react'
import type { Mask, Photo } from './lib'

type Props = { photo: Photo | null; hasBox: boolean; mask: Mask | null; k: number; busy: string | null }

function status(photo: Photo | null, hasBox: boolean, mask: Mask | null, busy: string | null) {
  if (busy === 'Compressing') return 'Compressing…'
  if (busy === 'Running GrabCut') return 'Running GrabCut…'
  if (!photo) return 'Pick a photo to start.'
  if (!hasBox) return 'Draw a box around the product.'
  if (!mask) return 'Run GrabCut to find the product.'
  return 'Ready to compress.'
}

export function Pending({ photo, hasBox, mask, k, busy }: Props) {
  const facts = [
    { label: 'Size', value: photo ? `${photo.width} × ${photo.height}` : null },
    { label: 'Product', value: mask ? `${(mask.share * 100).toFixed(0)}%` : null },
    { label: 'k', value: `${k} of 64` },
  ]

  return (
    <section className="results pending" aria-live="polite">
      <header className="verdict">
        <h2>Results</h2>
        <p className={`pending-status${busy ? ' working' : ''}`}>
          {busy && <Loader2 size={14} className="spin" aria-hidden />}
          {status(photo, hasBox, mask, busy)}
        </p>
      </header>

      <dl className="facts">
        {facts.map((f) => (
          <div key={f.label}>
            <dt>{f.label}</dt>
            <dd className={f.value ? '' : 'missing'}>{f.value ?? '–'}</dd>
          </div>
        ))}
      </dl>

      <p className="note">Your file is compared with a normal JPEG of the same size.</p>
    </section>
  )
}
