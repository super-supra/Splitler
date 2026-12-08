import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { onToast } from '../lib/toast'
import { Icon } from './icons'
import { Loader } from './Loader'

type Variant = 'primary' | 'ghost' | 'danger' | 'icon'

export function Button({ variant = 'primary', className = '', ...p }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  const v = {
    primary: 'bg-accent text-on-accent hover:bg-accent-hover px-5 py-3',
    ghost: 'bg-surface-2 text-fg hover:bg-surface-3 px-4 py-3',
    danger: 'bg-neg/10 text-neg hover:bg-neg/20 px-4 py-3',
    icon: 'grid size-10 place-items-center bg-surface-2 text-fg hover:bg-surface-3',
  }[variant]
  return (
    <button type="button" {...p}
      className={`rounded-control text-sm font-medium transition-colors active:scale-[.98] disabled:pointer-events-none disabled:opacity-40 ${v} ${className}`} />
  )
}

export const inputCls =
  'w-full rounded-control bg-surface-2 px-4 py-3 text-base text-fg placeholder:text-muted outline-none ring-accent/60 transition focus:ring-2'

export const labelCls = 'mb-2 block text-xs font-medium text-muted'

/** Closing takes this long (transitions.dev "Panel reveal"); opening takes 400ms. */
const PANEL_CLOSE_MS = 350

/**
 * Bottom sheet (centred pop-up on wide screens). Opens and closes with the transitions.dev
 * "Panel reveal" motion: slides up ~94px, fades in and unblurs from 2px (400ms open, 350ms close).
 * `children` / `footer` can be a function that receives `close`, so a pick inside the sheet
 * closes it with the same motion.
 */
export function Modal({ title, onClose, children, footer, dismissable = true }: {
  title: string
  onClose: () => void
  children: ReactNode | ((close: () => void) => ReactNode)
  footer?: ReactNode | ((close: () => void) => ReactNode)
  dismissable?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [closing, setClosing] = useState(false)

  // two frames so the closed state paints first and the opening transition runs
  useEffect(() => {
    let r2 = 0
    const r1 = requestAnimationFrame(() => { r2 = requestAnimationFrame(() => setOpen(true)) })
    return () => { cancelAnimationFrame(r1); cancelAnimationFrame(r2) }
  }, [])

  const close = useCallback(() => {
    if (closing) return
    setClosing(true)
    setOpen(false)
    const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
    window.setTimeout(onClose, reduce ? 0 : PANEL_CLOSE_MS)
  }, [closing, onClose])

  useEffect(() => {
    if (!dismissable) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [dismissable, close])

  const motion = `ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${open ? 'duration-[400ms]' : 'duration-[350ms]'}`
  const body = typeof children === 'function' ? children(close) : children
  const foot = typeof footer === 'function' ? footer(close) : footer

  return (
    <div className={`fixed inset-0 z-30 flex items-end justify-center bg-black/70 transition-opacity sm:items-center sm:p-4 ${motion} ${open ? 'opacity-100' : 'opacity-0'}`}
      onClick={dismissable ? close : undefined}>
      <div role="dialog" aria-modal aria-label={title} onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[92dvh] w-full max-w-md flex-col rounded-t-panel bg-surface transition-[translate,transform,opacity,filter] will-change-transform sm:rounded-panel ${motion} ${
          open ? 'pointer-events-auto translate-y-0 opacity-100 blur-none' : 'pointer-events-none translate-y-[93.5px] opacity-0 blur-[2px]'}`}>
        <div className="mx-auto mt-3 h-1 w-10 rounded-full bg-fg/15 sm:hidden" />
        <div className="flex items-center justify-between px-5 pb-2 pt-3">
          <h2 className="text-lg font-medium">{title}</h2>
          {dismissable && (
            <button onClick={close} aria-label="Close" className="grid size-8 place-items-center rounded-full bg-surface-2 text-muted hover:text-fg">
              <Icon name="close" size={16} />
            </button>
          )}
        </div>
        <div className="flex-1 overflow-y-auto px-5 pb-5">{body}</div>
        {foot && <div className="border-t border-dashed border-line px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{foot}</div>}
      </div>
    </div>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-card bg-surface p-4 ${className}`}>{children}</div>
}

const TONES = [
  'bg-tone-1', 'bg-tone-2', 'bg-tone-3', 'bg-tone-4',
  'bg-tone-5', 'bg-tone-6', 'bg-tone-7', 'bg-tone-8',
]

function hash(s: string) {
  // FNV-1a: spreads short random ids across tones better than a plain *31 hash
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193)
  return (h ^ (h >>> 15)) >>> 0
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/)
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?'
}

export function Avatar({ id, name, size = 'md', className = '' }: {
  id: string; name: string; size?: 'xs' | 'sm' | 'md' | 'lg'; className?: string
}) {
  const s = { xs: 'size-6 text-xs', sm: 'size-8 text-xs', md: 'size-10 text-sm', lg: 'size-14 text-lg' }[size]
  return (
    <span aria-hidden className={`grid shrink-0 place-items-center rounded-full font-medium text-white ${TONES[hash(id) % TONES.length]} ${s} ${className}`}>
      {initials(name)}
    </span>
  )
}

export function AvatarStack({ people, max = 5 }: { people: { id: string; name: string }[]; max?: number }) {
  const shown = people.slice(0, max)
  return (
    <div className="flex -space-x-2">
      {shown.map((p) => <Avatar key={p.id} id={p.id} name={p.name} size="sm" className="ring-2 ring-bg" />)}
      {people.length > max && (
        <span className="grid size-8 place-items-center rounded-full bg-surface-3 text-xs font-medium ring-2 ring-bg">
          +{people.length - max}
        </span>
      )}
    </div>
  )
}

/**
 * Tabs with a sliding pill: the highlight slides and resizes to the picked tab.
 * Motion from transitions.dev "Tabs sliding" (250ms, cubic-bezier(0.22, 1, 0.36, 1)), in Splitler's colours.
 */
export function Segmented<T extends string>({ value, options, onChange, className = '' }: {
  value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; className?: string
}) {
  const wrap = useRef<HTMLDivElement>(null)
  const pill = useRef<HTMLSpanElement>(null)
  const placed = useRef(false)

  /** Moves the pill under the selected tab; without animation on first show and on resize. */
  const place = useCallback((animate: boolean) => {
    const tab = wrap.current?.querySelector<HTMLElement>('[aria-selected="true"]')
    const p = pill.current
    if (!tab || !p) return
    if (!animate) p.style.transition = 'none'
    p.style.transform = `translateX(${tab.offsetLeft}px)`
    p.style.width = `${tab.offsetWidth}px`
    p.style.opacity = '1'
    if (!animate) { void p.offsetWidth; p.style.transition = '' }
  }, [])

  useLayoutEffect(() => {
    place(placed.current)
    placed.current = true
  }, [value, options.length, place])

  useEffect(() => {
    if (!wrap.current || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => place(false))
    ro.observe(wrap.current)
    return () => ro.disconnect()
  }, [place])

  return (
    <div ref={wrap} role="tablist" className={`relative flex gap-1 rounded-[14px] bg-surface-2 p-1 ${className}`}>
      <span ref={pill} aria-hidden
        className="pointer-events-none absolute bottom-1 left-0 top-1 w-0 rounded-control bg-surface-3 opacity-0 ring-1 ring-line transition-[transform,width] duration-[250ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform motion-reduce:transition-none" />
      {options.map((o) => (
        <button key={o.id} type="button" role="tab" aria-selected={value === o.id} onClick={() => onChange(o.id)}
          className={`relative z-[1] flex-1 rounded-control px-3 py-2 text-sm font-medium transition-colors duration-[250ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
            value === o.id ? 'text-fg' : 'text-muted hover:text-fg'}`}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${checked ? 'bg-accent' : 'bg-surface-3'}`}>
      <span className={`absolute left-0.5 top-0.5 size-6 rounded-full bg-fg transition-transform ${checked ? 'translate-x-5' : ''}`} />
    </button>
  )
}

export function MemberChip({ id, name, label = name, selected, onClick, size = 'sm' }: {
  id: string; name: string; label?: string; selected: boolean; onClick: () => void; size?: 'xs' | 'sm'
}) {
  return (
    <button type="button" aria-pressed={selected} onClick={onClick}
      className={`flex shrink-0 items-center gap-2 rounded-control py-1 pl-1 pr-3 text-sm font-medium transition-colors ${
        selected ? 'bg-accent/20 text-fg ring-1 ring-accent' : 'bg-surface-2 text-muted hover:text-fg'}`}>
      <Avatar id={id} name={name} size={size} />
      {label}
    </button>
  )
}

/** Big centered money input that hugs its content so the currency symbol sits next to the digits. */
export function AmountInput({ symbol, value, onChange, autoFocus }: {
  symbol: string; value: string; onChange: (v: string) => void; autoFocus?: boolean
}) {
  return (
    <label className="flex items-baseline justify-center gap-1">
      <span className="text-3xl font-medium text-muted">{symbol}</span>
      <input className="min-w-[1ch] max-w-[80%] bg-transparent text-5xl font-medium tabular-nums outline-none placeholder:text-surface-3"
        style={{ width: `${Math.max(1, value.length) + 0.3}ch` }}
        placeholder="0" inputMode="decimal" aria-label="Amount" autoFocus={autoFocus}
        value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}

export function ErrorText({ children }: { children: ReactNode }) {
  return children ? <p className="rounded-control bg-neg/10 px-3 py-2 text-sm text-neg" role="alert">{children}</p> : null
}

export function Spinner() {
  return (
    <div className="grid min-h-dvh place-items-center">
      <Loader />
    </div>
  )
}

export function Toaster() {
  const [msg, setMsg] = useState<{ text: string; key: number } | null>(null)
  useEffect(() => onToast((text) => setMsg({ text, key: Date.now() })), [])
  useEffect(() => {
    if (!msg) return
    const t = setTimeout(() => setMsg(null), 2000)
    return () => clearTimeout(t)
  }, [msg])
  if (!msg) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-4">
      <div key={msg.key} role="status"
        className="animate-sheet flex items-center gap-2 rounded-control bg-fg px-4 py-3 text-sm font-medium text-bg">
        <Icon name="check" size={16} /> {msg.text}
      </div>
    </div>
  )
}
