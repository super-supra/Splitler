import { useCallback, useEffect, useState } from 'react'
import { Icon } from '../components/icons'
import { NewGroup } from '../components/NewGroup'
import { Loader } from '../components/Loader'
import { Avatar, Button, ErrorText, inputCls } from '../components/ui'
import { api, ApiError, type AdminGroup } from '../lib/api'
import { formatMoney } from '../lib/money'
import { jokeFor } from '../lib/jokes'
import { navigate } from '../lib/route'
import { toast } from '../lib/toast'

function Logo({ className = '' }: { className?: string }) {
  return (
    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round"
      strokeLinejoin="round" className={`text-accent ${className}`} aria-hidden>
      <path d="M12 3v18M7 8l5-5 5 5M7 16l5 5 5-5" />
    </svg>
  )
}

/** Strip under the page title with a new dad joke each day; it pins to the top once the title scrolls away. Pure client-side: no API, no cost. */
function JokeBanner() {
  const [setup, punch] = jokeFor()
  return (
    <div className="sticky top-0 z-10 -mx-4 mb-3 bg-bg px-4 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
      <div className="rounded-card bg-[#D3925026] px-4 py-3 ring-1 ring-line">
        <p className="text-xs text-[#8A847A91]">Joke of the day</p>
        <p className="mt-1 text-sm leading-snug text-fg-2">
          {setup} <span className="font-medium text-fg">{punch}</span>
        </p>
      </div>
    </div>
  )
}

function Login({ onDone }: { onDone: () => void }) {
  const [pw, setPw] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit() {
    setBusy(true)
    try { await api.login(pw); onDone() } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not sign in')
      setBusy(false)
    }
  }
  return (
    <div className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6 py-10">
      <Logo className="mb-6" />
      <h1 className="text-3xl font-medium">Splitler</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        Split shared expenses with friends. This is a private app. If a friend sent you a group link, open that link instead.
      </p>
      <form className="mt-8 space-y-3" onSubmit={(e) => { e.preventDefault(); void submit() }}>
        <div className="relative">
          <Icon name="lock" size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
          <input className={`${inputCls} pl-11`} type="password" placeholder="Admin password" aria-label="Admin password"
            value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
        </div>
        <ErrorText>{error}</ErrorText>
        <Button type="submit" className="w-full" disabled={busy || !pw}>{busy ? 'Signing in…' : 'Sign in'}</Button>
      </form>
    </div>
  )
}

/** Settled-up groups, shown as a stack of cards. The layers peek out below the front card; tapping opens the full list. */
function SettledStack({ groups, onOpen }: { groups: AdminGroup[]; onOpen: () => void }) {
  const top = groups[0]
  return (
    <button type="button" onClick={onOpen} aria-label={`Show ${groups.length} settled up ${groups.length === 1 ? 'group' : 'groups'}`}
      className="relative block h-[158px] w-full text-left">
      <span aria-hidden className="absolute inset-x-5 top-[42px] h-30 rounded-card bg-surface-2 opacity-60 scale-[0.92]" />
      <span aria-hidden className="absolute inset-x-2.5 top-[26px] h-30 rounded-card bg-surface-2 opacity-85 scale-[0.96]" />
      <span className="absolute inset-x-0 top-0 flex h-[130px] flex-col justify-between rounded-card bg-surface-3 p-4 ring-1 ring-line">
        <span className="flex items-center justify-between gap-3">
          <span className="truncate font-medium">{top.name}</span>
          <span className="shrink-0 text-xs text-pos">All settled</span>
        </span>
        <span className="text-xs text-muted">{formatMoney(top.spent, top.currency)} total spend</span>
      </span>
    </button>
  )
}

export function AdminHome() {
  const [admin, setAdmin] = useState<boolean | null>(null)
  const [groups, setGroups] = useState<AdminGroup[]>([])
  const [creating, setCreating] = useState(false)
  const [showSettled, setShowSettled] = useState(false)
  /** false until the list has been fetched, so the empty state never shows while groups are still loading */
  const [loaded, setLoaded] = useState(false)

  const load = useCallback(async () => {
    try {
      const me = await api.me()
      if (!me.admin) { setAdmin(false); return }
      const list = (await api.adminGroups()).groups
      setGroups(list)
      setAdmin(true)
    } catch { setAdmin(false) } finally { setLoaded(true) }
  }, [])
  useEffect(() => { void load() }, [load])

  if (admin === null) return <div className="grid min-h-dvh place-items-center"><Loader /></div>
  if (!admin) return <Login onDone={load} />
  if (!loaded) return <div className="grid min-h-dvh place-items-center"><Loader /></div>

  const link = (id: string) => `${window.location.origin}/g/${id}`
  const active = groups.filter((g) => !g.settled)
  const settled = groups.filter((g) => g.settled)

  const renderCard = (g: AdminGroup) => (
    <li key={g.id} className="rounded-card bg-surface p-4">
      <button className="flex w-full items-center gap-3 text-left" onClick={() => navigate(`/g/${g.id}`)}>
        <Avatar id={g.id} name={g.name} size="md" className="!rounded-control" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{g.name}</p>
          {g.settled ? (
            <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
              <span>{formatMoney(g.spent, g.currency)} total spend · {g.people} people</span>
              <span className="text-pos">All settled</span>
            </p>
          ) : (
            <p className="mt-1.5 text-xs text-muted">Total {formatMoney(g.spent, g.currency)} spent</p>
          )}
        </div>
        <Icon name="back" size={18} className="shrink-0 rotate-180 text-muted" />
      </button>
      <div className="mt-4 flex gap-2 border-t border-dashed border-line pt-3">
        <a className="flex h-10 w-[187px] shrink-0 items-center justify-center gap-2 rounded-control bg-[#25d366]/15 text-sm font-medium text-[#25d366] hover:bg-[#25d366]/25"
          target="_blank" rel="noreferrer"
          href={`https://wa.me/?text=${encodeURIComponent(`Add your expenses to "${g.name}" on Splitler: ${link(g.id)}`)}`}>
          <Icon name="whatsapp" size={16} /> Share on WhatsApp
        </a>
        <button type="button" aria-label={`Delete ${g.name}`}
          className="grid size-10 shrink-0 place-items-center rounded-control bg-[#e5484d]/15 text-neg hover:bg-[#e5484d]/25"
          onClick={async () => {
            if (confirm(`Delete "${g.name}" for everyone?`)) { await api.deleteGroup(g.id); toast('Group deleted'); void load() }
          }}>
          <Icon name="trash" size={16} />
        </button>
      </div>
    </li>
  )

  if (showSettled && settled.length > 0) return (
    <div className="mx-auto max-w-xl px-4 pb-16 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <header className="mb-4 flex items-center gap-3">
        <Button variant="icon" aria-label="Back to groups" onClick={() => setShowSettled(false)}>
          <Icon name="back" size={18} />
        </Button>
        <h1 className="text-xl font-medium">Settled up groups ({settled.length})</h1>
      </header>
      <ul className="space-y-3">{settled.map(renderCard)}</ul>
    </div>
  )

  return (
    <div className="mx-auto max-w-xl px-4 pb-16 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <header className="mb-3 flex items-center justify-between">
        <h1 className="text-3xl font-medium">Groups</h1>
        <div className="flex items-center gap-2">
          <button type="button" aria-label="Add group" onClick={() => setCreating(true)}
            className="flex h-10 items-center gap-1.5 rounded-control bg-accent px-3.5 text-sm font-medium text-on-accent hover:bg-accent-hover">
            <Icon name="plus" size={16} /> Add
          </button>
          <Button variant="icon" aria-label="Sign out" onClick={async () => { await api.logout(); setAdmin(false) }}>
            <Icon name="logout" size={18} />
          </Button>
        </div>
      </header>

      <JokeBanner />

      {groups.length === 0 ? (
        <div className="flex flex-col items-center rounded-panel bg-surface px-6 py-14 text-center">
          <div className="mb-4 grid size-16 place-items-center rounded-card bg-surface-2 text-fg-2">
            <Icon name="users" size={30} />
          </div>
          <h2 className="text-lg font-medium">No groups yet</h2>
          <p className="mt-1 max-w-xs text-sm text-muted">Create a group, then share its link on WhatsApp so friends can add expenses.</p>
          <Button className="mt-6" onClick={() => setCreating(true)}>Create a group</Button>
        </div>
      ) : (
        <>
          {active.length > 0 && <ul className="space-y-3">{active.map(renderCard)}</ul>}
          {settled.length > 0 && (
            <section className={active.length > 0 ? 'mt-6' : undefined}>
              <div className="mb-3 flex items-baseline justify-between">
                <h2 className="text-lg font-medium">Settled up groups ({settled.length})</h2>
              </div>
              <SettledStack groups={settled} onOpen={() => setShowSettled(true)} />
            </section>
          )}
        </>
      )}
      {creating && <NewGroup onClose={() => setCreating(false)} onCreated={(id) => navigate(`/g/${id}`)} />}
    </div>
  )
}
