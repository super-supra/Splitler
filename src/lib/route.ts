import { useEffect, useState } from 'react'

/** `state` is kept on the history entry; the new expense page (8 Dec 2026) uses `fromGroup` to go back instead of stacking pages. */
export function navigate(to: string, state: Record<string, unknown> = {}) {
  window.history.pushState(state, '', to)
  window.dispatchEvent(new PopStateEvent('popstate'))
}

export function usePath(): string {
  const [path, setPath] = useState(window.location.pathname)
  useEffect(() => {
    const on = () => setPath(window.location.pathname)
    window.addEventListener('popstate', on)
    return () => window.removeEventListener('popstate', on)
  }, [])
  return path
}
