import type { IconName } from '../components/icons'

export const CATEGORIES: { id: string; icon: IconName; tint: string }[] = [
  { id: 'General', icon: 'receipt', tint: 'bg-surface-3 text-fg-2' },
  { id: 'Food', icon: 'food', tint: 'bg-surface-3 text-fg-2' },
  { id: 'Groceries', icon: 'cart', tint: 'bg-surface-3 text-fg-2' },
  { id: 'Transport', icon: 'car', tint: 'bg-surface-3 text-fg-2' },
  { id: 'Stay', icon: 'bed', tint: 'bg-surface-3 text-fg-2' },
  { id: 'Fun', icon: 'spark', tint: 'bg-surface-3 text-fg-2' },
  { id: 'Bills', icon: 'bolt', tint: 'bg-surface-3 text-fg-2' },
]

export function category(id: string) {
  return CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[0]
}
