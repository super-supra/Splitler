/**
 * Feature flags. Each flag names the change and the day it was added, so it can be rolled back
 * (switch it off) or removed for good later.
 */

/**
 * New expense page, added 8 Dec 2026.
 * Add and Edit expense open as their own page (/g/:id/expense/new and /g/:id/expense/:expenseId)
 * with "Paid by" and "Split" bottom sheets, instead of the old one-sheet form (ExpenseForm).
 *
 * On by default.
 * Roll back without a code change: set VITE_NEW_EXPENSE_PAGE=off in Vercel, then redeploy.
 * Remove for good: delete src/components/ExpensePage.tsx and every block marked
 * "new expense page (8 Dec 2026)".
 */
export const NEW_EXPENSE_PAGE_2026_12_08 = import.meta.env.VITE_NEW_EXPENSE_PAGE !== 'off'
