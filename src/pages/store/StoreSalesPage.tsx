import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Plus, Receipt } from 'lucide-react'
import PageHeader from '../../components/layout/PageHeader'
import ListToolbar from '../../components/layout/ListToolbar'
import Table, { type Column } from '../../components/ui/Table'
import Badge from '../../components/ui/Badge'
import Tabs from '../../components/ui/Tabs'
import Dropdown from '../../components/ui/Dropdown'
import Pagination from '../../components/ui/Pagination'
import EmptyState from '../../components/ui/EmptyState'
import ErrorBox from '../../components/ui/ErrorBox'
import DateRangePicker from '../../components/ui/DateRangePicker'
import { TableSkeleton } from '../../components/ui/Skeleton'
import { useApi } from '../../hooks/useApi'
import { useListParams } from '../../hooks/useListParams'
import { storeService } from '../../services'
import { formatDateTime, timeAgo } from '../../lib/date'
import { formatPaise } from '../../lib/money'
import type { StoreSaleListItem, StoreSalesQuery } from '../../types/store'
import { PAYMENT_LABEL, dayString, formatPhone, fromDay } from './storeMeta'

const SORT_OPTIONS = [
  { label: 'Newest first', value: 'createdAt:desc' },
  { label: 'Oldest first', value: 'createdAt:asc' },
]

const METHOD_OPTIONS = [
  { label: 'Any payment', value: 'ALL' },
  { label: 'Cash', value: 'CASH' },
  { label: 'UPI', value: 'UPI' },
  { label: 'Card', value: 'CARD' },
]

const columns: Column<StoreSaleListItem>[] = [
  {
    header: 'Invoice',
    cell: (s) => (
      <div>
        <p className="font-mono text-sm font-semibold text-gray-900">{s.invoiceNumber}</p>
        <p className="text-xs text-gray-500" title={formatDateTime(s.createdAt)}>
          {timeAgo(s.createdAt)}
        </p>
      </div>
    ),
  },
  {
    header: 'Customer',
    cell: (s) =>
      s.customerName || s.customerPhone ? (
        <div>
          <p className="text-sm font-medium text-gray-900">{s.customerName ?? '—'}</p>
          <p className="text-xs text-gray-500">{formatPhone(s.customerPhone)}</p>
        </div>
      ) : (
        <span className="text-sm text-gray-400">Walk-in</span>
      ),
  },
  {
    header: 'Items',
    cell: (s) => (
      <div className="max-w-64">
        <p className="truncate text-sm text-gray-700">{s.firstItem}</p>
        {s.itemCount > 1 && <p className="text-xs text-gray-500">{s.itemCount} pieces</p>}
      </div>
    ),
  },
  {
    header: 'Paid by',
    cell: (s) => <span className="text-sm text-gray-700">{s.payments.map((p) => PAYMENT_LABEL[p.method]).join(' + ')}</span>,
  },
  {
    header: 'Total',
    align: 'right',
    cell: (s) => (
      <div>
        <p className={s.status === 'CANCELLED' ? 'text-sm text-gray-400 line-through' : 'text-sm font-semibold text-gray-900'}>{formatPaise(s.grandTotal)}</p>
        {s.discountTotal > 0 && <p className="text-[11px] text-green-700">−{formatPaise(s.discountTotal)}</p>}
      </div>
    ),
  },
  {
    header: 'Status',
    cell: (s) => (s.status === 'CANCELLED' ? <Badge variant="danger">Cancelled</Badge> : <Badge variant="success">Paid</Badge>),
  },
]

export default function StoreSalesPage() {
  const navigate = useNavigate()
  const today = dayString(new Date())
  const list = useListParams({ sort: 'createdAt:desc', filters: { status: 'ALL', method: 'ALL', from: today, to: today } })
  const query = useMemo(() => {
    const q = { ...list.query } as Record<string, unknown>
    if (q.status === 'ALL') delete q.status
    if (q.method === 'ALL') delete q.method
    delete q.sortBy
    return q as StoreSalesQuery
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.queryKey])
  const sales = useApi(() => storeService.listSales(query), [list.queryKey])
  const rows = sales.data?.data ?? []
  const isToday = list.filters.from === today && list.filters.to === today
  const filtered = Boolean(list.query.search) || list.filters.method !== 'ALL' || !isToday

  return (
    <div>
      <PageHeader
        title="Store sales"
        description={
          sales.data
            ? `${isToday ? 'Today' : 'Selected dates'}: ${sales.data.totals.sales} sale${sales.data.totals.sales === 1 ? '' : 's'} · ${formatPaise(sales.data.totals.revenue)}`
            : 'Bills made at the shop counter.'
        }
        breadcrumbs={[{ label: 'Store' }, { label: 'Sales' }]}
        actions={
          <Link to="/store/new" className="inline-flex h-10 items-center gap-2 rounded-lg bg-gray-900 px-4 text-sm font-semibold text-white hover:bg-gray-700">
            <Plus className="h-4 w-4" aria-hidden="true" /> New sale
          </Link>
        }
      />

      <div className="mb-4 overflow-x-auto">
        <Tabs
          tabs={[
            { value: 'ALL', label: 'All' },
            { value: 'COMPLETED', label: 'Paid' },
            { value: 'CANCELLED', label: 'Cancelled' },
          ]}
          value={list.filters.status}
          onChange={(v) => list.setFilter('status', v)}
        />
      </div>

      <ListToolbar
        search={list.searchInput}
        onSearchChange={list.setSearchInput}
        searchPlaceholder="Invoice no., customer, phone or SKU…"
        sort={list.sort}
        sortOptions={SORT_OPTIONS}
        onSortChange={list.setSort}
        hasActiveFilters={filtered}
        onClear={() => {
          list.setSearchInput('')
          list.setFilters({ method: 'ALL', from: today, to: today })
        }}
        filters={
          <>
            <div className="w-full sm:w-64">
              <DateRangePicker
                placeholder="Any date"
                value={{ start: fromDay(list.filters.from), end: fromDay(list.filters.to) }}
                onChange={(r) => list.setFilters({ from: r.start ? dayString(r.start) : '', to: r.end ? dayString(r.end) : r.start ? dayString(r.start) : '' })}
              />
            </div>
            <div className="w-full sm:w-44">
              <Dropdown options={METHOD_OPTIONS} value={list.filters.method} onChange={(v) => list.setFilter('method', v)} />
            </div>
          </>
        }
      />

      {sales.error ? (
        <ErrorBox message={sales.error} onRetry={sales.refetch} />
      ) : sales.loading && !sales.data ? (
        <TableSkeleton columns={6} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title={filtered ? 'No sales match' : 'No sales yet today'}
          description={filtered ? 'Try another search, date range or payment type.' : 'Bills made with “New sale” show up here.'}
        />
      ) : (
        <div className={sales.loading ? 'opacity-60 transition-opacity' : undefined}>
          <Table columns={columns} data={rows} rowKey={(s) => s.id} onRowClick={(s) => navigate(`/store/sales/${s.id}`)} />
          {sales.data && (
            <div className="mt-4">
              <Pagination
                page={sales.data.meta.page}
                limit={sales.data.meta.limit}
                total={sales.data.meta.total}
                onPageChange={list.setPage}
                onLimitChange={list.setLimit}
              />
            </div>
          )}
        </div>
      )}
    </div>
  )
}
