import type { BadgeVariant } from '../../components/ui/Badge'
import type { StockReason, StorePaymentMethod } from '../../types/store'

export const PAYMENT_LABEL: Record<StorePaymentMethod, string> = { CASH: 'Cash', UPI: 'UPI', CARD: 'Card' }

export const STOCK_REASON: Record<StockReason, { label: string; variant: BadgeVariant }> = {
  OPENING: { label: 'Opening stock', variant: 'neutral' },
  RECEIVED: { label: 'Delivery received', variant: 'success' },
  ADJUSTMENT: { label: 'Correction', variant: 'warning' },
  MANUAL_EDIT: { label: 'Product editor', variant: 'neutral' },
  ONLINE_SALE: { label: 'Website sale', variant: 'info' },
  ONLINE_CANCEL: { label: 'Website cancel', variant: 'neutral' },
  ONLINE_RETURN: { label: 'Website return', variant: 'neutral' },
  STORE_SALE: { label: 'Shop sale', variant: 'info' },
  STORE_CANCEL: { label: 'Shop sale cancelled', variant: 'neutral' },
}

/** "+919876543210" → "+91 98765 43210" */
export const formatPhone = (p: string | null | undefined) => (p ? p.replace(/^\+91(\d{5})(\d{5})$/, '+91 $1 $2') : '')

/** India date "YYYY-MM-DD" for a Date (the admin's own clock; the shop is in India). */
export const dayString = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const fromDay = (s: string) => (s ? new Date(`${s}T00:00:00`) : null)
