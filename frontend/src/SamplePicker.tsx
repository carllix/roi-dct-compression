import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import type { Sample } from './lib'

type Props = {
  samples: Sample[]
  value: string | null
  disabled: boolean
  onPick: (filename: string) => void
}

const thumb = (filename: string) => `/api/samples/${encodeURIComponent(filename)}/thumb`
const stem = (filename: string) => filename.replace(/\.[^.]+$/, '')

export function SamplePicker({ samples, value, disabled, onPick }: Props) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const id = useId()

  const groups = useMemo(() => {
    const map = new Map<string, Sample[]>()
    for (const s of samples) map.set(s.category, [...(map.get(s.category) ?? []), s])
    return [...map.entries()]
  }, [samples])
  const flat = useMemo(() => groups.flatMap(([, items]) => items), [groups])
  const selected = flat.find((s) => s.filename === value) ?? null

  useEffect(() => {
    if (!open) return
    const close = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [open])

  useEffect(() => {
    if (!open) return
    list.current?.focus()
    document.getElementById(`${id}-${active}`)?.scrollIntoView({ block: 'nearest' })
  }, [open, active, id])

  const show = () => {
    setActive(Math.max(0, flat.findIndex((s) => s.filename === value)))
    setOpen(true)
  }

  const choose = (index: number) => {
    setOpen(false)
    trigger.current?.focus()
    const sample = flat[index]
    if (sample && sample.filename !== value) onPick(sample.filename)
  }

  const onTriggerKey = (e: KeyboardEvent) => {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
      e.preventDefault()
      show()
    }
  }

  const onListKey = (e: KeyboardEvent) => {
    const last = flat.length - 1
    const moves: Record<string, number> = {
      ArrowDown: Math.min(last, active + 1),
      ArrowUp: Math.max(0, active - 1),
      Home: 0,
      End: last,
      PageDown: Math.min(last, active + 8),
      PageUp: Math.max(0, active - 8),
    }
    if (e.key in moves) {
      e.preventDefault()
      setActive(moves[e.key])
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      choose(active)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      setOpen(false)
      trigger.current?.focus()
    } else if (e.key === 'Tab') {
      setOpen(false)
    }
  }

  let index = -1

  return (
    <div className="picker" ref={root}>
      <button ref={trigger} type="button" className="picker-trigger" disabled={disabled}
        aria-haspopup="listbox" aria-expanded={open} aria-controls={`${id}-list`}
        onClick={() => (open ? setOpen(false) : show())} onKeyDown={onTriggerKey}>
        {selected ? (
          <>
            <img src={thumb(selected.filename)} alt="" />
            <span className="picker-text">
              <span>{stem(selected.filename)}</span>
              <small>{selected.background} background</small>
            </span>
          </>
        ) : (
          <span className="picker-text placeholder">Choose a sample</span>
        )}
        <ChevronDown size={16} aria-hidden className="picker-chevron" />
      </button>

      {open && (
        <ul ref={list} id={`${id}-list`} className="picker-list" role="listbox" tabIndex={-1}
          aria-label="Samples" aria-activedescendant={`${id}-${active}`} onKeyDown={onListKey}>
          {groups.map(([category, items]) => (
            <li key={category} role="presentation">
              <span className="picker-group" aria-hidden>{category}</span>
              <ul role="group" aria-label={category}>
                {items.map((s) => {
                  index += 1
                  const i = index
                  const isSelected = s.filename === value
                  return (
                    <li key={s.filename} id={`${id}-${i}`} role="option" aria-selected={isSelected}
                      className={`picker-option${i === active ? ' active' : ''}`}
                      onPointerEnter={() => setActive(i)} onClick={() => choose(i)}>
                      <img src={thumb(s.filename)} alt="" loading="lazy" />
                      <span className="picker-text">
                        <span>{stem(s.filename)}</span>
                        <small>{s.background} background</small>
                      </span>
                      {isSelected && <Check size={16} aria-hidden className="picker-check" />}
                    </li>
                  )
                })}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
