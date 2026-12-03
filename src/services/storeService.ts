import apiClient from './apiClient'
import { ENDPOINTS } from '../constants/endpoints'
import type {
  CreateStoreSalePayload,
  CustomerLookup,
  SellableResult,
  StockList,
  StockMovement,
  StockMovementsQuery,
  StockQuery,
  StoreReport,
  StoreSale,
  StoreSaleList,
  StoreSalesQuery,
} from '../types/store'
import type { Paginated } from '../types/api'

/** Shop counter: bills (own invoice series), their invoices, cancellations and reports. */
export const storeService = {
  async sellable(search: string): Promise<SellableResult> {
    const { data } = await apiClient.get<SellableResult>(ENDPOINTS.store.sellable, { params: { search } })
    return data
  },

  /** `customer` is null when the number is new. */
  async lookupCustomer(phone: string): Promise<CustomerLookup> {
    const { data } = await apiClient.get<CustomerLookup>(ENDPOINTS.store.customerLookup, { params: { phone } })
    return data
  },

  /** Safe to retry: the same `id` returns the sale already saved. */
  async createSale(payload: CreateStoreSalePayload): Promise<StoreSale> {
    const { data } = await apiClient.post<StoreSale>(ENDPOINTS.store.sales, payload, { timeout: 30000 })
    return data
  },

  async listSales(query?: StoreSalesQuery): Promise<StoreSaleList> {
    const { data } = await apiClient.get<StoreSaleList>(ENDPOINTS.store.sales, { params: query })
    return data
  },

  async getSale(id: string): Promise<StoreSale> {
    const { data } = await apiClient.get<StoreSale>(ENDPOINTS.store.saleById(id))
    return data
  },

  /** Stock goes back; the invoice number stays used and the invoice shows "cancelled". */
  async cancelSale(id: string, reason: string): Promise<StoreSale> {
    const { data } = await apiClient.post<StoreSale>(ENDPOINTS.store.cancel(id), { reason })
    return data
  },

  async invoice(id: string): Promise<Blob> {
    const { data } = await apiClient.get<Blob>(ENDPOINTS.store.invoice(id), { responseType: 'blob', timeout: 30000 })
    return data
  },

  async summary(from: string, to: string): Promise<StoreReport> {
    const { data } = await apiClient.get<StoreReport>(ENDPOINTS.store.summary, { params: { from, to } })
    return data
  },
}

/** One stock count shared by the shop and the website. */
export const stockService = {
  async list(query?: StockQuery): Promise<StockList> {
    const { data } = await apiClient.get<StockList>(ENDPOINTS.stock.root, { params: query })
    return data
  },

  async movements(query?: StockMovementsQuery): Promise<Paginated<StockMovement>> {
    const { data } = await apiClient.get<Paginated<StockMovement>>(ENDPOINTS.stock.movements, { params: query })
    return data
  },

  /** A delivery came in. */
  async receive(items: { variantId: string; quantity: number }[], note?: string): Promise<void> {
    await apiClient.post(ENDPOINTS.stock.receive, { items, note: note || undefined })
  },

  /** + found / − damaged or lost; `note` says why. */
  async adjust(variantId: string, change: number, note: string): Promise<{ stock: number }> {
    const { data } = await apiClient.post<{ stock: number }>(ENDPOINTS.stock.adjust, { variantId, change, note })
    return data
  },
}
