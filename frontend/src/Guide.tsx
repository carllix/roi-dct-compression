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
        <section>
          <h3>What it does</h3>
          <p>
            A normal JPEG spends as many bits on a busy background as on the product itself. This tool
            keeps the product at full quality and throws away detail in the background, and the result
            is still a regular JPEG that opens anywhere. To keep the comparison fair, it is always put
            next to a normal JPEG of the same file size.
          </p>
        </section>

        <section>
          <h3>Pick a photo and mark the product</h3>
          <p>
            Choose one of the samples or upload your own. Large photos are scaled down to 1024 px on the
            long side. Samples come with a box already drawn; for your own photo, drag a box around the
            product with a little room to spare.
          </p>
          <p>
            Click Run GrabCut. Everything outside the product gets darkened, so you can see what it
            found. If it cut off a handle or grabbed part of the table, drag a new box and run it again.
          </p>
        </section>

        <section>
          <h3>Choose k</h3>
          <p>
            Each 8×8 block of the background keeps only its first k of 64 DCT coefficients, and the small
            grid next to the slider shows which ones. At k = 1 every background block becomes one flat
            color, which gives the smallest file. Raising k brings texture back and makes the file
            bigger. Turn on Show 8×8 blocks to see which blocks count as background.
          </p>
        </section>

        <section>
          <h3>Compress and compare</h3>
          <p>
            After Compress, the view switches to Compare: the adaptive result is on the left and the
            normal JPEG on the right. Drag the divider and zoom to 2× or 4× to look at edges and text on
            the product, which is where the difference shows.
          </p>
          <p>
            In the results panel, Product PSNR and SSIM are measured only on the product. A positive
            diff means the adaptive file looks better there at the same size. Both files can be
            downloaded from the bottom of the panel.
          </p>
          <p>
            If the product fills most of the photo, there is little background to save on, and the two
            results come out almost the same.
          </p>
        </section>
      </div>
    </dialog>
  )
}
