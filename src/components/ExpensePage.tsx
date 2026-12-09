/**
 * New expense page (8 Dec 2026), behind NEW_EXPENSE_PAGE_2026_12_08 in src/lib/flags.ts.
 * Add and Edit expense as a full page: amount and title, "Paid by [you] and split [equally]" opening
 * two bottom sheets, category chips, and Save plus the date pinned above the keyboard.
 * The save / split / delete logic is the same as the old ExpenseForm.
 * Updated 9 Dec 2026: the date is a pill at the top; the group sits under Save (admins can tap it to switch group).
 */
import { useEffect, useState } from 'react'
import { CATEGORIES } from '../lib/categories'
import { currencySymbol, todayISO } from '../lib/format'
import { formatMoney, fromMinor, toMinor } from '../lib/money'
import { computeSplit } from '../lib/splits'
import { toast } from '../lib/toast'
import { api, type AdminGroup } from '../lib/api'
import { navigate } from '../lib/route'
import type { ExpenseInput } from '../lib/api'
import type { Expense, Group, SplitType } from '../lib/types'
import { useGroupCtx } from '../context'
import { Icon } from './icons'
import { AmountInput, Avatar, Button, ErrorText, inputCls, Modal, Segmented } from './ui'
import { VoiceExpense } from './VoiceExpense'

const TYPES: { id: SplitType; label: string }[] = [
  { id: 'equal', label: 'Equally' },
  { id: 'exact', label: 'Exact' },
  { id: 'percent', label: '%' },
  { id: 'shares', label: 'Shares' },
]
const SPLIT_WORD: Record<SplitType, string> = { equal: 'equally', exact: 'exactly', percent: 'by %', shares: 'by shares' }

/** How far the on-screen keyboard pushes up from the bottom, so Save and the date can sit right above it. */
function useKeyboardOffset() {
  const [offset, setOffset] = useState(0)
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const update = () => setOffset(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)))
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => { vv.removeEventListener('resize', update); vv.removeEventListener('scroll', update) }
  }, [])
  return offset
}

/** ["Today", "9 Dec"] for today, ["3 Dec", "2026"] for other days. */
function dateParts(iso: string): [string, string] {
  const d = new Date(`${iso}T00:00:00`)
  if (Number.isNaN(d.getTime())) return [iso, '']
  const dayMonth = d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
  return iso === todayISO() ? ['Today', dayMonth] : [dayMonth, String(d.getFullYear())]
}

/** What's already typed, carried over when an admin moves a new expense to another group. */
interface Carry { desc: string; amount: string; category: string; date: string }

export function ExpensePage({ group, expenseId, isAdmin = false, onDone }: {
  group: Group; expenseId: string; isAdmin?: boolean; onDone: () => void
}) {
  const { actions, me } = useGroupCtx()
  const existing: Expense | undefined = expenseId === 'new' ? undefined : group.expenses.find((e) => e.id === expenseId)
  const [draft, setDraft] = useState<ExpenseInput | undefined>()
  const init: ExpenseInput | undefined = existing ?? draft
  const keyboard = useKeyboardOffset()
  const [carry] = useState<Carry | undefined>(() =>
    expenseId === 'new' ? (window.history.state as { carry?: Carry } | null)?.carry : undefined)

  const [busy, setBusy] = useState(false)
  const [desc, setDesc] = useState(init?.description ?? carry?.desc ?? '')
  const [amount, setAmount] = useState(init ? fromMinor(init.amount) : carry?.amount ?? '')
  const [payer, setPayer] = useState(init?.payerId || (me ?? group.members[0]?.id ?? ''))
  const [date, setDate] = useState(init?.date ?? carry?.date ?? todayISO())
  const [category, setCategory] = useState(init?.category ?? carry?.category ?? 'General')
  const [type, setType] = useState<SplitType>(init?.splitType ?? 'equal')
  const [included, setIncluded] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(group.members.map((m) => [m.id, init ? m.id in init.splitValues : true])))
  const [vals, setVals] = useState<Record<string, string>>(() => {
    if (!init || init.splitType === 'equal') return {}
    return Object.fromEntries(Object.entries(init.splitValues).map(([id, v]) =>
      [id, init.splitType === 'exact' ? fromMinor(v) : String(v)]))
  })
  const [error, setError] = useState('')
  const [sheet, setSheet] = useState<'payer' | 'split' | 'group' | null>(null)
  const [groups, setGroups] = useState<AdminGroup[] | null>(null)
  const [voice, setVoice] = useState(false)

  // the admin's group list, fetched the first time the group picker opens
  useEffect(() => {
    if (sheet !== 'group' || groups !== null) return
    api.adminGroups().then((r) => setGroups(r.groups)).catch(() => setGroups([]))
  }, [sheet, groups])

  // the expense was opened by link but no longer exists (deleted elsewhere)
  if (expenseId !== 'new' && !existing) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center px-6 text-center">
        <h1 className="text-xl font-medium">This expense isn’t here anymore</h1>
        <p className="mt-2 text-sm text-muted">It may have been deleted.</p>
        <Button className="mt-6" onClick={onDone}>Back to the group</Button>
      </div>
    )
  }

  const total = toMinor(amount)
  const money = (n: number) => formatMoney(n, group.currency)

  function buildValues(): Record<string, number> | string {
    const ids = group.members.filter((m) => included[m.id]).map((m) => m.id)
    if (ids.length === 0) return 'Select at least one person to split with.'
    const out: Record<string, number> = {}
    for (const id of ids) {
      if (type === 'equal') out[id] = 1
      else {
        const raw = vals[id] ?? ''
        const n = type === 'exact' ? toMinor(raw || '0') : Number(raw || 0)
        if (n === null || Number.isNaN(n)) return 'Enter valid numbers for the split.'
        out[id] = n
      }
    }
    return out
  }

  async function submit() {
    if (total === null || total <= 0) return setError('Enter a valid amount.')
    if (!desc.trim()) return setError('Add what it was for.')
    const values = buildValues()
    if (typeof values === 'string') return setError(values)
    const res = computeSplit(total, type, values)
    if (!res.ok) return setError(res.error)
    setBusy(true)
    try {
      await actions.saveExpense(
        { description: desc.trim(), amount: total, payerId: payer, date, category, splitType: type, splitValues: values },
        existing?.id)
      toast(existing ? 'Expense updated' : 'Expense added')
      onDone()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save')
      setBusy(false)
    }
  }

  async function remove() {
    if (!existing || !confirm(`Delete "${existing.description}"?`)) return
    setBusy(true)
    try {
      await actions.deleteExpense(existing.id)
      toast('Expense deleted')
      onDone()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete')
      setBusy(false)
    }
  }

  /** "Edit details" from voice fills this page instead of saving straight away. */
  function applyDraft(d: ExpenseInput) {
    setVoice(false)
    setDraft(d)
    setDesc(d.description)
    setAmount(fromMinor(d.amount))
    setPayer(d.payerId || payer)
    setDate(d.date)
    setCategory(d.category)
    setType(d.splitType)
    setIncluded(Object.fromEntries(group.members.map((m) => [m.id, m.id in d.splitValues])))
    setVals(d.splitType === 'equal' ? {} : Object.fromEntries(Object.entries(d.splitValues).map(([id, v]) =>
      [id, d.splitType === 'exact' ? fromMinor(v) : String(v)])))
  }

  const built = buildValues()
  const preview = total && total > 0 && typeof built !== 'string' ? computeSplit(total, type, built) : null
  let remaining: string | null = null
  if (typeof built !== 'string' && (type === 'exact' || type === 'percent')) {
    const sum = Object.values(built).reduce((a, b) => a + b, 0)
    if (type === 'exact' && total) remaining = total - sum === 0 ? null : `${money(total - sum)} left to split`
    if (type === 'percent') remaining = Math.abs(100 - sum) < 0.001 ? null : `${+(100 - sum).toFixed(2)}% left to split`
  }
  const includedCount = group.members.filter((m) => included[m.id]).length
  const allOn = includedCount === group.members.length
  const payerMember = group.members.find((m) => m.id === payer)
  const payerLabel = payer === me ? 'you' : payerMember?.name ?? 'someone'
  const splitLabel = SPLIT_WORD[type] + (allOn ? '' : ` · ${includedCount} ${includedCount === 1 ? 'person' : 'people'}`)
  const toggle = (id: string) => setIncluded({ ...included, [id]: !included[id] })
  const pill = 'rounded-control px-3 py-1.5 font-medium text-fg ring-1 ring-fg/25 transition-colors hover:bg-surface-2'

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col pb-40">
      <header className="flex items-center justify-between px-4 pb-3 pt-[max(1.25rem,env(safe-area-inset-top))]">
        <button type="button" onClick={onDone} aria-label="Close"
          className="grid size-10 place-items-center rounded-full bg-surface-2 text-fg hover:bg-surface-3">
          <Icon name="close" size={18} />
        </button>
        <h1 className="text-base font-medium">{existing ? 'Edit expense' : 'Add an expense'}</h1>
        <span className="size-10" aria-hidden />
      </header>

      <div className="mx-4 border-t border-dashed border-line" />
      <div className="flex justify-center px-4 pt-4">
        <label className="relative flex cursor-pointer items-center gap-2 rounded-full bg-surface-2 px-3 py-1.5 ring-1 ring-line hover:bg-surface-3">
          <Icon name="calendar" size={16} className="text-fg-2" />
          <span className="text-sm font-medium">{dateParts(date)[0]}</span>
          <span className="text-sm text-muted">{dateParts(date)[1]}</span>
          <Icon name="back" size={14} className="-rotate-90 text-muted" />
          <input type="date" value={date} max={todayISO()} aria-label="Date"
            onChange={(e) => e.target.value && setDate(e.target.value)}
            className="absolute inset-0 cursor-pointer opacity-0" />
        </label>
      </div>

      <div className="px-4 pb-6 pt-5 text-center">
        <AmountInput symbol={currencySymbol(group.currency)} value={amount} onChange={setAmount} autoFocus={!existing} />
        <input className="mt-2 w-full bg-transparent text-center text-lg font-medium outline-none placeholder:text-muted"
          placeholder="What was it for?" aria-label="What was it for?" value={desc} onChange={(e) => setDesc(e.target.value)} />
      </div>

      <p className="flex flex-wrap items-center justify-center gap-2 px-4 text-[15px] text-fg-2">
        Paid by
        <button type="button" className={pill} onClick={() => setSheet('payer')} aria-label={`Paid by ${payerLabel}, change`}>{payerLabel}</button>
        and split
        <button type="button" className={pill} onClick={() => setSheet('split')} aria-label={`Split ${splitLabel}, change`}>{splitLabel}</button>
      </p>

      <div className="px-4 pt-6">
        <p className="mb-3 text-xs text-muted">Category</p>
        <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 py-0.5">
          {CATEGORIES.map((c) => (
            <button key={c.id} type="button" aria-pressed={category === c.id} onClick={() => setCategory(c.id)}
              className={`flex shrink-0 items-center gap-2 rounded-control py-1 pl-1 pr-3 text-sm font-medium transition-colors ${
                category === c.id ? 'bg-accent/20 text-fg ring-1 ring-accent' : 'bg-surface-2 text-muted hover:text-fg'}`}>
              <span className={`grid size-7 place-items-center rounded-full ${c.tint}`}><Icon name={c.icon} size={16} /></span>
              {c.id}
            </button>
          ))}
        </div>
      </div>

      {!existing && (
        <>
          <div className="mx-4 mt-6 border-t border-dashed border-line" />
          <div className="flex items-start gap-2 px-4 pt-5">
            <button type="button" onClick={() => setVoice(true)}
              className="flex h-11 flex-1 items-center justify-center gap-2 rounded-control bg-surface-2 text-sm font-medium ring-1 ring-line hover:bg-surface-3">
              <Icon name="mic" size={16} className="text-fg-2" /> Say it instead
            </button>
            <div className="flex flex-1 flex-col items-center gap-1.5">
              <button type="button" disabled aria-describedby="photo-soon"
                className="flex h-11 w-full items-center justify-center gap-2 rounded-control bg-surface-2 text-sm font-medium opacity-45 ring-1 ring-line">
                <Icon name="camera" size={16} className="text-fg-2" /> Upload a photo
              </button>
              <span id="photo-soon" className="rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-medium text-accent">Coming soon</span>
            </div>
          </div>
        </>
      )}

      {error && <div className="px-4 pt-5"><ErrorText>{error}</ErrorText></div>}

      {/* Save and the date sit at the bottom, and rise with the on-screen keyboard */}
      <div className="fixed inset-x-0 z-20 mx-auto max-w-xl bg-bg" style={{ bottom: keyboard }}>
        <div className="flex gap-2 px-4 pb-3">
          {existing && (
            <Button variant="danger" aria-label="Delete expense" className="!px-4" onClick={remove} disabled={busy}>
              <Icon name="trash" size={18} />
            </Button>
          )}
          <Button className="flex-1" onClick={submit} disabled={busy}>
            {busy ? 'Saving…' : existing ? 'Save changes' : 'Save expense'}
          </Button>
        </div>
        {/* the group this expense goes into; admins adding a new expense can tap to move it to another group */}
        {isAdmin && !existing ? (
          <button type="button" onClick={() => setSheet('group')} aria-label={`Group: ${group.name}. Switch group`}
            className={`flex w-full items-center justify-center gap-2 border-t border-line bg-surface px-4 pt-3 hover:bg-surface-2 ${keyboard ? 'pb-3' : 'pb-[max(0.75rem,env(safe-area-inset-bottom))]'}`}>
            <Avatar id={group.id} name={group.name} size="xs" className="!rounded-md" />
            <span className="text-sm text-fg-2">{group.name} · {group.members.length} people</span>
          </button>
        ) : (
          <div className={`flex items-center justify-center gap-2 border-t border-line bg-surface px-4 pt-3 ${keyboard ? 'pb-3' : 'pb-[max(0.75rem,env(safe-area-inset-bottom))]'}`}>
            <Avatar id={group.id} name={group.name} size="xs" className="!rounded-md" />
            <span className="text-sm text-fg-2">{group.name} · {group.members.length} people</span>
          </div>
        )}
      </div>

      {sheet === 'group' && (
        <Modal title="Add to which group?" onClose={() => setSheet(null)}>
          {(close) => groups === null ? (
            <p className="py-6 text-center text-sm text-muted">Loading groups…</p>
          ) : (
            <ul className="overflow-hidden rounded-card bg-surface-2">
              {groups.map((g) => (
                <li key={g.id} className="border-b border-dashed border-line last:border-0">
                  <button type="button" aria-pressed={g.id === group.id}
                    onClick={() => {
                      if (g.id === group.id) return close()
                      // paid by and the split reset in the new group (different people); what's typed comes along
                      navigate(`/g/${g.id}/expense/new`, { carry: { desc, amount, category, date } satisfies Carry })
                    }}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-3">
                    <Avatar id={g.id} name={g.name} size="sm" className="!rounded-control" />
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate text-[15px] ${g.id === group.id ? 'font-medium' : ''}`}>{g.name}</span>
                      <span className="block text-xs text-muted">{g.people} people</span>
                    </span>
                    {g.id === group.id && <Icon name="check" size={18} strokeWidth={2} className="text-accent" />}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Modal>
      )}

      {sheet === 'payer' && (
        <Modal title="Paid by" onClose={() => setSheet(null)}>
          {(close) => (
          <ul className="overflow-hidden rounded-card bg-surface-2">
            {group.members.map((m) => (
              <li key={m.id} className="border-b border-dashed border-line last:border-0">
                <button type="button" onClick={() => { setPayer(m.id); close() }} aria-pressed={payer === m.id}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-3">
                  <Avatar id={m.id} name={m.name} size="sm" />
                  <span className={`flex-1 truncate text-[15px] ${payer === m.id ? 'font-medium' : ''}`}>
                    {m.name}{m.id === me && <span className="font-normal text-muted"> (you)</span>}
                  </span>
                  {payer === m.id && <Icon name="check" size={18} strokeWidth={2} className="text-accent" />}
                </button>
              </li>
            ))}
          </ul>
          )}
        </Modal>
      )}

      {sheet === 'split' && (
        <Modal title="Split between" onClose={() => setSheet(null)}
          footer={(close) => (
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                {type === 'equal' && preview?.ok && includedCount > 0 ? (
                  <>
                    <p className="font-medium tabular-nums">{money(Math.round((total ?? 0) / includedCount))}/person</p>
                    <p className="text-xs text-muted">{includedCount} {includedCount === 1 ? 'person' : 'people'}</p>
                  </>
                ) : remaining ? (
                  <p className="text-sm font-medium text-warn">{remaining}</p>
                ) : (
                  <p className="text-xs text-muted">{includedCount} {includedCount === 1 ? 'person' : 'people'}</p>
                )}
              </div>
              <Button onClick={close}>Done</Button>
            </div>
          )}>
          <Segmented value={type} options={TYPES} onChange={setType} className="mb-4" />
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs text-muted">
              {type === 'equal' ? 'Who shares it equally' : type === 'exact' ? 'How much each person owes' : type === 'percent' ? 'Each person’s %' : 'Each person’s shares'}
            </span>
            <button type="button" className="text-xs font-medium text-accent"
              onClick={() => setIncluded(Object.fromEntries(group.members.map((m) => [m.id, !allOn])))}>
              {allOn ? 'Clear all' : 'Select all'}
            </button>
          </div>
          <ul className="overflow-hidden rounded-card bg-surface-2">
            {group.members.map((m) => {
              const on = !!included[m.id]
              return (
                <li key={m.id} className="flex items-center gap-3 border-b border-dashed border-line px-3 py-3 last:border-0">
                  <button type="button" role="checkbox" aria-checked={on} onClick={() => toggle(m.id)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left">
                    <span className={`grid size-5 shrink-0 place-items-center rounded-md border-2 transition-colors ${
                      on ? 'border-accent bg-accent text-on-accent' : 'border-surface-3'}`}>
                      {on && <Icon name="check" size={16} strokeWidth={3} />}
                    </span>
                    <Avatar id={m.id} name={m.name} size="sm" className={on ? '' : 'opacity-40'} />
                    <span className={`truncate text-sm font-medium ${on ? '' : 'text-muted'}`}>{m.name}</span>
                  </button>
                  {type !== 'equal' && on && (
                    <input className={`${inputCls} !w-20 !rounded-lg !px-3 !py-2 text-right text-sm`} inputMode="decimal"
                      aria-label={`${m.name} ${type}`}
                      placeholder={type === 'percent' ? '%' : type === 'shares' ? '1' : '0.00'}
                      value={vals[m.id] ?? ''} onChange={(e) => setVals({ ...vals, [m.id]: e.target.value })} />
                  )}
                  <span className="w-20 shrink-0 text-right text-sm tabular-nums text-muted">
                    {on && preview?.ok ? money(preview.owed[m.id] ?? 0) : '—'}
                  </span>
                </li>
              )
            })}
          </ul>
        </Modal>
      )}

      {voice && <VoiceExpense group={group} onClose={() => setVoice(false)} onSaved={onDone} onEdit={applyDraft} />}
    </div>
  )
}
