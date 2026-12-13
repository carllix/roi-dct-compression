import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'

type Props = {
  open: boolean
  onClose: () => void
}

export function Guide({ open, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      className="guide"
      aria-labelledby="guide-title"
      onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
    >
      <header>
        <h2 id="guide-title">How to use</h2>
        <button className="icon-button plain" onClick={onClose} aria-label="Close guide">
          <X size={18} />
        </button>
      </header>

      <div className="guide-body">
        <p className="guide-lead">
          Keeps the product sharp and compresses the background harder. The output is still a normal JPEG,
          and it is always compared with a plain JPEG of the same file size.
        </p>

        <section>
          <h3>Quick start</h3>
          <ol>
            <li>Pick a sample or upload a photo.</li>
            <li>Drag a box around the product. Samples already have one.</li>
            <li>Click Run GrabCut. The background gets darkened so you can check what it found.</li>
            <li>Set k, then click Compress.</li>
            <li>Drag the divider in Compare to see both results side by side.</li>
          </ol>
        </section>

        <section>
          <h3>What k does</h3>
          <ul>
            <li>Each 8×8 background block keeps only its first k of 64 DCT coefficients.</li>
            <li>Low k means a smaller file and a flatter background. High k brings texture back.</li>
            <li>The small grid by the slider shows which coefficients are kept.</li>
            <li>Show 8×8 blocks marks which blocks count as background.</li>
          </ul>
        </section>

        <section>
          <h3>Reading the results</h3>
          <ul>
            <li>Left is the adaptive file, right is the plain JPEG.</li>
            <li>Product PSNR and SSIM only look at the product. A positive Diff means adaptive is better there.</li>
            <li>Zoom to 2× or 4× and look at edges and text on the product.</li>
            <li>Both files can be downloaded at the bottom of the results panel.</li>
          </ul>
        </section>

        <section>
          <h3>If something looks off</h3>
          <dl className="fixes">
            <div>
              <dt>GrabCut missed part of the product</dt>
              <dd>Draw a slightly bigger box and run it again.</dd>
            </div>
            <div>
              <dt>Both results look the same</dt>
              <dd>The product fills most of the photo, so there is little background to save on.</dd>
            </div>
          </dl>
        </section>
      </div>
    </dialog>
  )
}
