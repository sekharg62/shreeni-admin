import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Boxes, History, PackagePlus, Search, SlidersHorizontal, Trash2 } from 'lucide-react'
import PageHeader from '../../components/layout/PageHeader'
import ListToolbar from '../../components/layout/ListToolbar'
import Table, { type Column } from '../../components/ui/Table'
import Tabs from '../../components/ui/Tabs'
import Badge from '../../components/ui/Badge'
import Button from '../../components/ui/Button'
import Input from '../../components/ui/Input'
import Modal from '../../components/ui/Modal'
import Drawer from '../../components/ui/Drawer'
import Pagination from '../../components/ui/Pagination'
import EmptyState from '../../components/ui/EmptyState'
import ErrorBox from '../../components/ui/ErrorBox'
import Skeleton, { TableSkeleton } from '../../components/ui/Skeleton'
import { useApi } from '../../hooks/useApi'
import { useDebounce } from '../../hooks/useDebounce'
import { useListParams } from '../../hooks/useListParams'
import { useToast } from '../../context/ToastContext'
import { getApiErrorMessage, stockService, storeService } from '../../services'
import { formatDateTime, timeAgo } from '../../lib/date'
import { formatPaise } from '../../lib/money'
import { cn } from '../../lib/cn'
import type { Sellable, StockReason, StockRow, StockQuery } from '../../types/store'
import { STOCK_REASON } from '../store/storeMeta'

const SORT_OPTIONS = [
  { label: 'Product name', value: 'name:asc' },
  { label: 'Fewest left first', value: 'available:asc' },
  { label: 'Recently changed', value: 'updatedAt:desc' },
]

type Target = { variantId: string; sku: string; name: string; size: string; stock: number; reservedStock: number }
const toTarget = (r: StockRow): Target => ({ variantId: r.variantId, sku: r.sku, name: r.productName, size: r.size, stock: r.stock, reservedStock: r.reservedStock })

export default function StockPage() {
  const list = useListParams({ sort: 'name:asc', filters: { filter: 'all' } })
  const query = useMemo(() => list.query as StockQuery, [list.queryKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const stock = useApi(() => stockService.list(query), [list.queryKey])
  const rows = stock.data?.data ?? []
  const sum = stock.data?.summary

  const [receiveOpen, setReceiveOpen] = useState<Target[] | null>(null)
  const [adjust, setAdjust] = useState<Target | null>(null)
  const [history, setHistory] = useState<{ variantId?: string; title: string } | null>(null)

  const columns: Column<StockRow>[] = [
    {
      header: 'Product',
      cell: (r) => (
        <div className="flex items-center gap-3">
          {r.image ? <img src={r.image} alt="" className="h-12 w-10 rounded-md bg-gray-100 object-cover" /> : <span className="h-12 w-10 rounded-md bg-gray-100" />}
          <div className="min-w-0">
            <Link to={`/products/${r.productId}`} className="block max-w-72 truncate text-sm font-medium text-gray-900 hover:underline" onClick={(e) => e.stopPropagation()}>
              {r.productName}
            </Link>
            <p className="font-mono text-xs text-gray-500">
              {r.size} · {r.sku}
            </p>
            <div className="mt-0.5 flex gap-1">
              {r.productStatus !== 'PUBLISHED' && <Badge>{r.productStatus === 'DRAFT' ? 'Draft' : r.productStatus === 'DISCONTINUED' ? 'Discontinued' : 'Hidden online'}</Badge>}
              {!r.isActive && <Badge variant="warning">Size off</Badge>}
            </div>
          </div>
        </div>
      ),
    },
    { header: 'Price', align: 'right', cell: (r) => <span className="text-sm text-gray-700">{formatPaise(r.price)}</span> },
    {
      header: 'In stock',
      align: 'center',
      cell: (r) => (
        <div>
          <span
            className={cn(
              'inline-flex min-w-10 justify-center rounded-full px-2.5 py-1 text-sm font-semibold tabular-nums',
              r.available <= 0 ? 'bg-red-100 text-red-700' : sum && r.available <= sum.lowStockAt ? 'bg-amber-100 text-amber-800' : 'bg-gray-100 text-gray-900',
            )}
          >
            {r.stock}
          </span>
          {r.reservedStock > 0 && <p className="mt-1 text-[11px] text-blue-700">{r.reservedStock} in website checkout</p>}
        </div>
      ),
    },
    { header: 'Last change', cell: (r) => <span className="text-xs text-gray-500" title={formatDateTime(r.updatedAt)}>{timeAgo(r.updatedAt)}</span> },
    {
      header: '',
      align: 'right',
      cell: (r) => (
        <div className="flex justify-end gap-1">
          <Button size="sm" variant="outline" leftIcon={<PackagePlus className="h-3.5 w-3.5" />} onClick={() => setReceiveOpen([toTarget(r)])}>
            Add
          </Button>
          <Button size="sm" variant="ghost" aria-label={`Correct stock of ${r.sku}`} onClick={() => setAdjust(toTarget(r))}>
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </Button>
          <Button size="sm" variant="ghost" aria-label={`Stock history of ${r.sku}`} onClick={() => setHistory({ variantId: r.variantId, title: `${r.productName} · ${r.size}` })}>
            <History className="h-3.5 w-3.5" />
          </Button>
        </div>
      ),
    },
  ]

  const tiles = sum
    ? [
        { label: 'Pieces in stock', value: sum.units.toLocaleString('en-IN'), hint: `${sum.sizes} sizes on sale` },
        { label: 'Stock value', value: formatPaise(sum.value), hint: 'At today’s selling prices' },
        { label: 'Running low', value: String(sum.lowStock), hint: `${sum.lowStockAt} or fewer left`, filter: 'low', tone: 'text-amber-700' },
        { label: 'Out of stock', value: String(sum.outOfStock), hint: 'Nothing left to sell', filter: 'out', tone: 'text-red-700' },
      ]
    : []

  return (
    <div>
      <PageHeader
        title="Stock"
        description="One count for the shop and the website. Every change is recorded."
        breadcrumbs={[{ label: 'Store' }, { label: 'Stock' }]}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" leftIcon={<History className="h-4 w-4" />} onClick={() => setHistory({ title: 'All stock changes' })}>
              History
            </Button>
            <Button leftIcon={<PackagePlus className="h-4 w-4" />} onClick={() => setReceiveOpen([])}>
              Receive delivery
            </Button>
          </div>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {!sum
          ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)
          : tiles.map((t) => {
              const body = (
                <>
                  <p className="text-xs text-gray-500">{t.label}</p>
                  <p className={cn('mt-1 text-xl font-bold tabular-nums text-gray-900', t.tone)}>{t.value}</p>
                  <p className="mt-0.5 text-[11px] text-gray-500">{t.hint}</p>
                </>
              )
              return t.filter ? (
                <button
                  key={t.label}
                  type="button"
                  onClick={() => list.setFilter('filter', t.filter!)}
                  className={cn('rounded-xl border bg-white p-4 text-left transition-colors hover:border-gray-900', list.filters.filter === t.filter ? 'border-gray-900' : 'border-gray-200')}
                >
                  {body}
                </button>
              ) : (
                <div key={t.label} className="rounded-xl border border-gray-200 bg-white p-4">
                  {body}
                </div>
              )
            })}
      </div>

      <div className="mb-4 overflow-x-auto">
        <Tabs
          tabs={[
            { value: 'all', label: 'All sizes' },
            { value: 'in', label: 'In stock' },
            { value: 'low', label: 'Running low', count: sum?.lowStock },
            { value: 'out', label: 'Out of stock', count: sum?.outOfStock },
          ]}
          value={list.filters.filter}
          onChange={(v) => list.setFilter('filter', v)}
        />
      </div>

      <ListToolbar
        search={list.searchInput}
        onSearchChange={list.setSearchInput}
        searchPlaceholder="Product name or SKU…"
        sort={list.sort}
        sortOptions={SORT_OPTIONS}
        onSortChange={list.setSort}
        hasActiveFilters={Boolean(list.query.search)}
        onClear={() => list.setSearchInput('')}
      />

      {stock.error ? (
        <ErrorBox message={stock.error} onRetry={stock.refetch} />
      ) : stock.loading && !stock.data ? (
        <TableSkeleton columns={5} />
      ) : rows.length === 0 ? (
        <EmptyState icon={Boxes} title="Nothing here" description={list.query.search ? 'No size matches this search.' : 'No sizes in this list.'} />
      ) : (
        <div className={stock.loading ? 'opacity-60 transition-opacity' : undefined}>
          <Table columns={columns} data={rows} rowKey={(r) => r.variantId} />
          {stock.data && (
            <div className="mt-4">
              <Pagination page={stock.data.meta.page} limit={stock.data.meta.limit} total={stock.data.meta.total} onPageChange={list.setPage} onLimitChange={list.setLimit} />
            </div>
          )}
        </div>
      )}

      {receiveOpen && (
        <ReceiveDrawer
          initial={receiveOpen}
          onClose={() => setReceiveOpen(null)}
          onDone={() => {
            setReceiveOpen(null)
            void stock.refetch()
          }}
        />
      )}
      {adjust && (
        <AdjustModal
          target={adjust}
          onClose={() => setAdjust(null)}
          onDone={() => {
            setAdjust(null)
            void stock.refetch()
          }}
        />
      )}
      {history && <HistoryDrawer variantId={history.variantId} title={history.title} onClose={() => setHistory(null)} />}
    </div>
  )
}

/* ───────────── Receive a delivery ───────────── */

type ReceiveLine = Target & { quantity: string }

function ReceiveDrawer({ initial, onClose, onDone }: { initial: Target[]; onClose: () => void; onDone: () => void }) {
  const toast = useToast()
  const [lines, setLines] = useState<ReceiveLine[]>(() => initial.map((t) => ({ ...t, quantity: '1' })))
  const [note, setNote] = useState('')
  const [search, setSearch] = useState('')
  const debounced = useDebounce(search.trim(), 250)
  const [results, setResults] = useState<Sellable[]>([])
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (debounced.length < 2) return
    let live = true
    storeService
      .sellable(debounced)
      .then((r) => live && setResults(r.results))
      .catch(() => live && setResults([]))
    return () => {
      live = false
    }
  }, [debounced])

  const add = (s: Sellable) => {
    if (!lines.some((l) => l.variantId === s.variantId)) {
      setLines((ls) => [...ls, { variantId: s.variantId, sku: s.sku, name: s.name, size: s.size, stock: s.stock, reservedStock: s.reservedStock, quantity: '1' }])
    }
    setSearch('')
    setResults([])
  }

  const qty = (l: ReceiveLine) => (/^\d+$/.test(l.quantity) ? Number(l.quantity) : 0)
  const valid = lines.length > 0 && lines.every((l) => qty(l) >= 1)
  const total = lines.reduce((n, l) => n + qty(l), 0)

  const save = async () => {
    setSaving(true)
    try {
      await stockService.receive(
        lines.map((l) => ({ variantId: l.variantId, quantity: qty(l) })),
        note.trim(),
      )
      toast.success(`${total} piece${total === 1 ? '' : 's'} added to stock`)
      onDone()
    } catch (err) {
      toast.error(getApiErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title="Receive delivery"
      description="Add new pieces to stock. They are available in the shop and on the website straight away."
      width="md"
      footer={
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-gray-600">{total > 0 && `${total} piece${total === 1 ? '' : 's'}`}</span>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button isLoading={saving} disabled={!valid} onClick={() => void save()}>
              Add to stock
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <div>
          <Input
            autoFocus
            aria-label="Find a size"
            placeholder="Scan or search product / SKU to add…"
            leftIcon={<Search className="h-4 w-4" />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={async (e) => {
              if (e.key !== 'Enter') return
              e.preventDefault()
              const r = await storeService.sellable(search.trim()).catch(() => null)
              if (r?.exactSku) add(r.results[0])
              else if (r) setResults(r.results)
            }}
          />
          {search.trim().length >= 2 && results.length > 0 && (
            <ul className="mt-2 max-h-60 divide-y divide-gray-100 overflow-y-auto rounded-lg border border-gray-200">
              {results.map((s) => (
                <li key={s.variantId}>
                  <button type="button" onClick={() => add(s)} className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-gray-50">
                    <span className="min-w-0">
                      <span className="block truncate text-sm text-gray-900">{s.name}</span>
                      <span className="block font-mono text-xs text-gray-500">
                        {s.size} · {s.sku}
                      </span>
                    </span>
                    <span className="text-xs text-gray-500">{s.stock} in stock</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {lines.length === 0 ? (
          <p className="rounded-lg border border-dashed border-gray-300 px-4 py-8 text-center text-sm text-gray-500">Add the sizes that came in.</p>
        ) : (
          <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200">
            {lines.map((l) => (
              <li key={l.variantId} className="flex items-center gap-3 px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-gray-900">{l.name}</p>
                  <p className="font-mono text-xs text-gray-500">
                    {l.size} · {l.sku} · now {l.stock}
                  </p>
                </div>
                <div className="w-20">
                  <Input
                    aria-label={`Pieces received for ${l.sku}`}
                    inputMode="numeric"
                    value={l.quantity}
                    onChange={(e) => setLines((ls) => ls.map((x) => (x.variantId === l.variantId ? { ...x, quantity: e.target.value } : x)))}
                    error={qty(l) < 1 ? ' ' : undefined}
                  />
                </div>
                <button
                  type="button"
                  aria-label={`Remove ${l.sku}`}
                  onClick={() => setLines((ls) => ls.filter((x) => x.variantId !== l.variantId))}
                  className="rounded-md p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <Input label="Note (optional)" placeholder="Supplier or bill number" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
      </div>
    </Drawer>
  )
}

/* ───────────── Correct a count ───────────── */

const ADJUST_REASONS = ['Damaged', 'Lost / missing', 'Recount', 'Given as sample', 'Other'] as const

function AdjustModal({ target, onClose, onDone }: { target: Target; onClose: () => void; onDone: () => void }) {
  const toast = useToast()
  const [direction, setDirection] = useState<'remove' | 'add'>('remove')
  const [amount, setAmount] = useState('1')
  const [reason, setReason] = useState<(typeof ADJUST_REASONS)[number]>('Damaged')
  const [detail, setDetail] = useState('')
  const [saving, setSaving] = useState(false)

  const n = /^\d+$/.test(amount) ? Number(amount) : 0
  const change = direction === 'add' ? n : -n
  const after = target.stock + change
  const floor = Math.max(target.reservedStock, 0)
  const problem = n < 1 ? 'Enter how many pieces' : after < floor ? (target.reservedStock > 0 ? `Can’t go below ${floor}: held by website checkouts` : 'Stock can’t go below 0') : reason === 'Other' && !detail.trim() ? 'Say why' : null

  const save = async () => {
    setSaving(true)
    try {
      await stockService.adjust(target.variantId, change, [reason, detail.trim()].filter(Boolean).join(': '))
      toast.success(`${target.sku}: stock is now ${after}`)
      onDone()
    } catch (err) {
      toast.error(getApiErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Correct stock"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button isLoading={saving} disabled={Boolean(problem)} onClick={() => void save()}>
            Save · {target.stock} → {after}
          </Button>
        </div>
      }
    >
      <p className="text-sm font-medium text-gray-900">{target.name}</p>
      <p className="mb-4 font-mono text-xs text-gray-500">
        {target.size} · {target.sku} · {target.stock} in stock
      </p>
      <div className="mb-3 grid grid-cols-2 gap-2">
        {(['remove', 'add'] as const).map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={direction === d}
            onClick={() => {
              setDirection(d)
              setReason(d === 'add' ? 'Recount' : 'Damaged')
            }}
            className={cn('rounded-lg border px-3 py-2 text-sm font-medium', direction === d ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 text-gray-700')}
          >
            {d === 'remove' ? 'Remove pieces' : 'Add pieces'}
          </button>
        ))}
      </div>
      <Input label="How many" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} />
      <p className="mb-1.5 mt-3 text-sm font-medium text-gray-700">Reason</p>
      <div className="flex flex-wrap gap-1.5">
        {ADJUST_REASONS.map((r) => (
          <button
            key={r}
            type="button"
            aria-pressed={reason === r}
            onClick={() => setReason(r)}
            className={cn('rounded-full border px-3 py-1 text-xs font-medium', reason === r ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 text-gray-700 hover:border-gray-400')}
          >
            {r}
          </button>
        ))}
      </div>
      <div className="mt-3">
        <Input aria-label="Details" placeholder={reason === 'Other' ? 'What happened? *' : 'Details (optional)'} value={detail} onChange={(e) => setDetail(e.target.value)} maxLength={250} />
      </div>
      {problem && n >= 1 && <p className="mt-2 text-xs text-red-600">{problem}</p>}
      <p className="mt-3 text-xs text-gray-500">For a new delivery use “Add” / “Receive delivery” instead, so it’s recorded as received stock.</p>
    </Modal>
  )
}

/* ───────────── History ───────────── */

const REASON_FILTERS: { value: StockReason | 'ALL'; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'STORE_SALE', label: 'Shop sales' },
  { value: 'ONLINE_SALE', label: 'Website sales' },
  { value: 'RECEIVED', label: 'Deliveries' },
  { value: 'ADJUSTMENT', label: 'Corrections' },
]

function HistoryDrawer({ variantId, title, onClose }: { variantId?: string; title: string; onClose: () => void }) {
  const [page, setPage] = useState(1)
  const [reason, setReason] = useState<StockReason | 'ALL'>('ALL')
  const moves = useApi(
    () => stockService.movements({ variantId, page, limit: 30, ...(reason !== 'ALL' && { reason }) }),
    [variantId, page, reason],
  )
  const rows = moves.data?.data ?? []

  return (
    <Drawer open onClose={onClose} title="Stock history" description={title} width="lg">
      <div className="mb-3 flex flex-wrap gap-1.5">
        {REASON_FILTERS.map((r) => (
          <button
            key={r.value}
            type="button"
            aria-pressed={reason === r.value}
            onClick={() => {
              setReason(r.value)
              setPage(1)
            }}
            className={cn('rounded-full border px-3 py-1 text-xs font-medium', reason === r.value ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 text-gray-700')}
          >
            {r.label}
          </button>
        ))}
      </div>
      {moves.error ? (
        <ErrorBox message={moves.error} onRetry={moves.refetch} />
      ) : moves.loading && !moves.data ? (
        <TableSkeleton columns={3} />
      ) : rows.length === 0 ? (
        <EmptyState icon={History} title="No changes yet" description="Sales, deliveries and corrections are recorded here from now on." />
      ) : (
        <>
          <ol className="divide-y divide-gray-100 rounded-lg border border-gray-200">
            {rows.map((m) => (
              <li key={m.id} className="flex items-start gap-3 px-3 py-2.5">
                <span className={cn('mt-0.5 w-12 shrink-0 text-right font-semibold tabular-nums', m.change > 0 ? 'text-green-700' : 'text-red-700')}>
                  {m.change > 0 ? `+${m.change}` : m.change}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={STOCK_REASON[m.reason].variant}>{STOCK_REASON[m.reason].label}</Badge>
                    {m.storeSale && (
                      <Link to={`/store/sales/${m.storeSale.id}`} className="font-mono text-xs text-gray-700 underline-offset-2 hover:underline">
                        {m.storeSale.invoiceNumber}
                      </Link>
                    )}
                    {m.order && (
                      <Link to={`/orders/${m.order.id}`} className="font-mono text-xs text-gray-700 underline-offset-2 hover:underline">
                        {m.order.orderNumber}
                      </Link>
                    )}
                  </div>
                  {!variantId && (
                    <p className="mt-0.5 truncate text-sm text-gray-900">
                      {m.variant?.product.name ?? 'Deleted size'} <span className="font-mono text-xs text-gray-500">{m.sku}</span>
                    </p>
                  )}
                  {m.note && !m.storeSale?.invoiceNumber?.startsWith(m.note) && <p className="mt-0.5 text-xs text-gray-600">{m.note}</p>}
                  <p className="mt-0.5 text-[11px] text-gray-500">
                    {formatDateTime(m.createdAt)}
                    {m.actor && ` · ${m.actor}`}
                  </p>
                </div>
                <span className="shrink-0 text-xs text-gray-500">→ {m.stockAfter}</span>
              </li>
            ))}
          </ol>
          {moves.data && moves.data.meta.totalPages > 1 && (
            <div className="mt-3 flex items-center justify-between text-sm">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Newer
              </Button>
              <span className="text-gray-500">
                Page {page} of {moves.data.meta.totalPages}
              </span>
              <Button size="sm" variant="outline" disabled={page >= moves.data.meta.totalPages} onClick={() => setPage((p) => p + 1)}>
                Older
              </Button>
            </div>
          )}
        </>
      )}
    </Drawer>
  )
}
