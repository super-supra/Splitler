import { useMemo, useState } from 'react'
import { netBalances, pairwiseDebts, shares, simplifyDebts } from '../lib/balances'
import { NEW_EXPENSE_PAGE_2026_12_08 } from '../lib/flags'
import { formatMoney } from '../lib/money'
import { navigate } from '../lib/route'
import type { Expense, Group, Transfer } from '../lib/types'
import { useGroupCtx } from '../context'
import { Breakdown, Collapse } from './Breakdown'
import { ExpenseForm } from './ExpenseForm'
import { VoiceExpense } from './VoiceExpense'
import type { ExpenseInput } from '../lib/api'
import { ActivityTab, BalancesTab, ExpensesTab } from './GroupTabs'
import { Icon } from './icons'
import { SettleForm } from './SettleForm'
import { SpinningCounter } from './SpinningCounter'
import { AvatarStack, Button, Segmented } from './ui'

type Tab = 'expenses' | 'balances' | 'activity'
const TABS: { id: Tab; label: string }[] = [
  { id: 'expenses', label: 'Expenses' },
  { id: 'balances', label: 'Balances' },
  { id: 'activity', label: 'Activity' },
]

export function GroupView({ group }: { group: Group }) {
  const { me } = useGroupCtx()
  const [tab, setTab] = useState<Tab>('expenses')
  const [editing, setEditing] = useState<Expense | 'new' | null>(null)
  const [voice, setVoice] = useState(false)
  const [draft, setDraft] = useState<ExpenseInput | undefined>()
  const [settle, setSettle] = useState<Transfer | 'new' | null>(null)
  const [simplify, setSimplify] = useState(true)
  const [open, setOpen] = useState(false)

  // new expense page (8 Dec 2026): add/edit opens its own page; with the flag off, the old sheet below is used
  const openExpense = (e: Expense | 'new') => {
    if (NEW_EXPENSE_PAGE_2026_12_08) navigate(`/g/${group.id}/expense/${e === 'new' ? 'new' : e.id}`, { fromGroup: true })
    else setEditing(e)
  }

  const net = useMemo(
    () => netBalances(group.members.map((m) => m.id), group.expenses, group.settlements),
    [group],
  )
  // single "who pays whom" plan shared by the header, Balances tab and Settle up sheet
  const transfers = useMemo(
    () => (simplify ? simplifyDebts(net) : pairwiseDebts(group.expenses, group.settlements)),
    [simplify, net, group],
  )
  const money = (n: number) => formatMoney(n, group.currency)
  const total = group.expenses.reduce((a, e) => a + e.amount, 0)
  const mine = me ? net[me] ?? 0 : null
  // once nobody owes anything, show how the spending split instead of balances
  const spending = useMemo(
    () => (transfers.length === 0 && group.expenses.length > 0
      ? { shares: shares(group.members.map((m) => m.id), group.expenses), total } : null),
    [transfers, group, total],
  )

  return (
    <div>
      <header>
        <h1 className="text-3xl font-medium">{group.name}</h1>
        <div className="mt-3 flex items-center gap-3">
          <AvatarStack people={group.members} />
          <span className="text-sm text-muted">{group.members.length} people · {money(total)} spent</span>
        </div>
        {spending && me ? (
          <div className="mt-5">
            <p className="text-sm text-muted">
              Your share <b className="text-2xl font-medium tabular-nums text-fg">{money(spending.shares[me] ?? 0)}</b> of {money(spending.total)}
            </p>
            <p className="mt-1 text-sm text-pos">Everyone is settled up ✨</p>
          </div>
        ) : mine === 0 && <p className="mt-5 font-medium">You’re all settled up ✨</p>}
        {me && mine !== null && mine !== 0 && (
          <div className="mt-5">
            <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
              className="flex items-center gap-2 text-left text-sm text-muted">
              {mine > 0 ? 'You get back' : 'You have to pay'}
              <SpinningCounter text={money(Math.abs(mine))} className={`text-2xl font-medium tabular-nums ${mine > 0 ? 'text-pos' : 'text-neg'}`} />
              <span className="grid size-7 place-items-center rounded-full bg-surface-2 text-fg">
                <Icon name="back" size={16} className={`transition-transform ${open ? 'rotate-90' : '-rotate-90'}`} />
              </span>
            </button>
            <Collapse open={open}>
              <div className="pt-3"><Breakdown group={group} personId={me} transfers={transfers} onSettle={setSettle} /></div>
            </Collapse>
          </div>
        )}
        <div className="mt-5 flex gap-2">
          <Button variant="ghost" className="flex flex-1 items-center justify-center gap-2 !py-3"
            onClick={() => openExpense('new')} disabled={group.members.length === 0}>
            <Icon name="plus" size={18} /> Add expense
          </Button>
          <Button className="flex flex-1 items-center justify-center gap-2" onClick={() => setSettle('new')} disabled={group.members.length < 2}>
            <Icon name="cash" size={18} /> Settle up
          </Button>
        </div>
      </header>

      <Segmented className="mb-5 mt-7" value={tab} options={TABS} onChange={setTab} />

      {tab === 'expenses' && <ExpensesTab group={group} onEdit={openExpense} onAdd={() => openExpense('new')} />}
      {tab === 'balances' && <BalancesTab group={group} net={net} transfers={transfers} spending={spending} total={total}
        simplify={simplify} onSimplify={setSimplify} onSettle={setSettle} />}
      {tab === 'activity' && <ActivityTab group={group} />}

      {editing && (
        <ExpenseForm group={group} existing={editing === 'new' ? undefined : editing} draft={draft}
          onVoice={() => { setEditing(null); setVoice(true) }} onClose={() => { setEditing(null); setDraft(undefined) }} />
      )}
      {voice && (
        <VoiceExpense group={group} onClose={() => setVoice(false)}
          onEdit={(d) => { setVoice(false); setDraft(d); setEditing('new') }} />
      )}
      {settle && <SettleForm group={group} transfers={transfers} preset={settle === 'new' ? undefined : settle} onClose={() => setSettle(null)} />}
    </div>
  )
}
