import type { Paginated } from './api'

/* Shop counter, stock and reports. Amounts in paise. */

export type StorePaymentMethod = 'CASH' | 'UPI' | 'CARD'
export type StoreSaleStatus = 'COMPLETED' | 'CANCELLED'
export type StockReason =
  | 'OPENING'
  | 'RECEIVED'
  | 'ADJUSTMENT'
  | 'MANUAL_EDIT'
  | 'ONLINE_SALE'
  | 'ONLINE_CANCEL'
  | 'ONLINE_RETURN'
  | 'STORE_SALE'
  | 'STORE_CANCEL'

/** A size that can go on a bill. */
export type Sellable = {
  variantId: string
  productId: string
  name: string
  productStatus: 'DRAFT' | 'PUBLISHED' | 'UNPUBLISHED' | 'DISCONTINUED'
  image: string | null
  size: string
  sku: string
  isActive: boolean
  price: number
  stock: number
  reservedStock: number
  available: number
}

export type SellableResult = { exactSku: string | null; results: Sellable[] }

export type CustomerLookup = {
  phone: string
  customer: {
    id: string
    firstName: string | null
    lastName: string | null
    name: string | null
    email: string | null
    phone: string
    whatsappOptIn: boolean
    createdAt: string
    hasWebsiteAccount: boolean
    online: { orders: number; spent: number; lastAt: string | null }
    store: { sales: number; spent: number; lastAt: string | null }
    recentStoreSales: { id: string; invoiceNumber: string; grandTotal: number; createdAt: string; items: { name: string; quantity: number }[] }[]
  } | null
}

export type CreateStoreSalePayload = {
  id: string
  items: { variantId: string; quantity: number; unitPrice?: number }[]
  discount?: number
  payments: { method: StorePaymentMethod; amount: number; reference?: string }[]
  customer?: { phone: string; firstName?: string; lastName?: string; email?: string; whatsappOptIn?: boolean }
  note?: string
}

export type StoreSale = {
  id: string
  invoiceNumber: string
  status: StoreSaleStatus
  customerName: string | null
  customerPhone: string | null
  subtotal: number
  discountTotal: number
  grandTotal: number
  note: string | null
  cancelledAt: string | null
  cancelReason: string | null
  createdAt: string
  customer: { id: string; firstName: string | null; lastName: string | null; phone: string; email: string | null } | null
  enteredBy: string | null
  items: {
    id: string
    productId: string | null
    variantId: string | null
    name: string
    sku: string
    size: string
    image: string | null
    listPrice: number
    unitPrice: number
    quantity: number
    gstRate: number
  }[]
  payments: { id: string; method: StorePaymentMethod; amount: number; reference: string | null }[]
}

export type StoreSaleListItem = {
  id: string
  invoiceNumber: string
  status: StoreSaleStatus
  customerName: string | null
  customerPhone: string | null
  grandTotal: number
  discountTotal: number
  createdAt: string
  itemCount: number
  firstItem: string | null
  payments: { method: StorePaymentMethod; amount: number }[]
}

export type StoreSaleList = Paginated<StoreSaleListItem> & { totals: { sales: number; revenue: number } }

export type StoreSalesQuery = {
  page?: number
  limit?: number
  search?: string
  sortOrder?: 'asc' | 'desc'
  status?: StoreSaleStatus
  method?: StorePaymentMethod
  from?: string
  to?: string
}

export type StockRow = {
  variantId: string
  sku: string
  size: string
  isActive: boolean
  stock: number
  reservedStock: number
  available: number
  price: number
  productId: string
  productName: string
  productStatus: string
  categoryName: string | null
  image: string | null
  updatedAt: string
}

export type StockList = Paginated<StockRow> & {
  summary: { sizes: number; units: number; outOfStock: number; lowStock: number; value: number; lowStockAt: number }
}

export type StockQuery = {
  page?: number
  limit?: number
  search?: string
  filter?: 'all' | 'low' | 'out' | 'in'
  sortBy?: 'name' | 'available' | 'updatedAt'
  categoryId?: string
}

export type StockMovement = {
  id: string
  sku: string
  change: number
  stockAfter: number
  reason: StockReason
  note: string | null
  createdAt: string
  variant: { id: string; size: string; product: { id: string; name: string } } | null
  order: { id: string; orderNumber: string } | null
  storeSale: { id: string; invoiceNumber: string } | null
  actor: string | null
}

export type StockMovementsQuery = {
  page?: number
  limit?: number
  search?: string
  variantId?: string
  reason?: StockReason
  from?: string
  to?: string
}

export type StoreReport = {
  from: string
  to: string
  store: { sales: number; revenue: number; discounts: number; cancelled: number; payments: Record<StorePaymentMethod, number> }
  online: { orders: number; revenue: number }
  total: { revenue: number; sales: number }
  daily: { day: string; storeSales: number; storeRevenue: number; onlineOrders: number; onlineRevenue: number }[]
  topProducts: { productId: string | null; name: string; storeQty: number; onlineQty: number; revenue: number }[]
  slowMovers: { productId: string; name: string; units: number; lastSoldAt: string | null }[]
}
