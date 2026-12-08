import { AdminHome } from './pages/AdminHome'
import { GroupPage } from './pages/GroupPage'
import { Toaster } from './components/ui'
import { usePath } from './lib/route'

export default function App() {
  const path = usePath()
  // /g/:id, plus /g/:id/expense/new and /g/:id/expense/:expenseId for the new expense page (8 Dec 2026)
  const m = path.match(/^\/g\/([A-Za-z0-9_-]+)(?:\/expense\/([A-Za-z0-9_-]+))?\/?$/)
  return (
    <>
      {m ? <GroupPage key={m[1]} id={m[1]} expenseId={m[2]} /> : <AdminHome />}
      <Toaster />
    </>
  )
}
