import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Banknote, CreditCard, Printer, Smartphone } from 'lucide-react'
import PageHeader from '../../components/layout/PageHeader'
import Button from '../../components/ui/Button'
import DateRangePicker from '../../components/ui/DateRangePicker'
import ErrorBox from '../../components/ui/ErrorBox'
import Skeleton from '../../components/ui/Skeleton'
import { useApi } from '../../hooks/useApi'
import { storeService } from '../../services'
import { formatPaise } from '../../lib/money'
import { cn } from '../../lib/cn'
import { dayString, fromDay } from './storeMeta'

type Range = { from: string; to: string }

/** Quick ranges, worked out from the admin's clock (the shop is in India). */
function presets(): { label: string; range: Range }[] {
  const d = (offset: number) => {
    const x = new Date()
    x.setDate(x.getDate() + offset)
    return dayString(x)
  }
  const now = new Date()
  const monthStart = dayString(new Date(now.getFullYear(), now.getMonth(), 1))
  const lastMonthStart = dayString(new Date(now.getFullYear(), now.getMonth() - 1, 1))
  const lastMonthEnd = dayString(new Date(now.getFullYear(), now.getMonth(), 0))
  return [
    { label: 'Today', range: { from: d(0), to: d(0) } },
    { label: 'Yesterday', range: { from: d(-1), to: d(-1) } },
    { label: 'Last 7 days', range: { from: d(-6), to: d(0) } },
    { label: 'This month', range: { from: monthStart, to: d(0) } },
    { label: 'Last month', range: { from: lastMonthStart, to: lastMonthEnd } },
  ]
}

const dayLabel = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
const dateLabel = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

export default function StoreReportsPage() {
  const [quick] = useState(presets)
  const [range, setRange] = useState<Range>(quick[0].range)
  const report = useApi(() => storeService.summary(range.from, range.to), [range.from, range.to])
  const r = report.data
  const singleDay = range.from === range.to
  const label = quick.find((p) => p.range.from === range.from && p.range.to === range.to)?.label

  return (
    <div className="print:text-black">
      <PageHeader
        title="Reports"
        description="Shop and website sales together. Times are India time."
        breadcrumbs={[{ label: 'Store' }, { label: 'Reports' }]}
        actions={
          <Button variant="outline" leftIcon={<Printer className="h-4 w-4" />} onClick={() => window.print()} className="print:hidden">
            Print
          </Button>
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-2 print:hidden">
        {quick.map((p) => {
          const active = p.range.from === range.from && p.range.to === range.to
          return (
            <button
              key={p.label}
              type="button"
              aria-pressed={active}
              onClick={() => setRange(p.range)}
              className={cn('rounded-full border px-3 py-1.5 text-sm font-medium', active ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 bg-white text-gray-700 hover:border-gray-400')}
            >
              {p.label}
            </button>
          )
        })}
        <div className="w-full sm:w-64">
          <DateRangePicker
            placeholder="Custom dates"
            value={{ start: fromDay(range.from), end: fromDay(range.to) }}
            onChange={(v) => v.start && setRange({ from: dayString(v.start), to: dayString(v.end ?? v.start) })}
          />
        </div>
      </div>

      <p className="mb-4 hidden text-sm print:block">
        {singleDay ? dateLabel.format(fromDay(range.from)!) : `${dateLabel.format(fromDay(range.from)!)} – ${dateLabel.format(fromDay(range.to)!)}`}
      </p>

      {report.error ? (
        <ErrorBox message={report.error} onRetry={report.refetch} />
      ) : !r ? (
        <div className="grid gap-4 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-40 rounded-xl" />
          ))}
        </div>
      ) : (
        <div className={cn('space-y-6', report.loading && 'opacity-60 transition-opacity')}>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile label="Total sales" value={formatPaise(r.total.revenue)} hint={`${r.total.sales} bill${r.total.sales === 1 ? '' : 's'} & orders`} strong />
            <Tile label="Shop" value={formatPaise(r.store.revenue)} hint={`${r.store.sales} bill${r.store.sales === 1 ? '' : 's'}${r.store.cancelled ? ` · ${r.store.cancelled} cancelled` : ''}`} />
            <Tile label="Website" value={formatPaise(r.online.revenue)} hint={`${r.online.orders} paid order${r.online.orders === 1 ? '' : 's'}`} />
            <Tile label="Shop discounts given" value={formatPaise(r.store.discounts)} hint="Bill discounts" />
          </div>

          <section className="rounded-xl border border-gray-200 bg-white p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-base font-semibold text-gray-900">{singleDay ? 'Cash drawer · end of day' : 'Shop takings by payment'}</h2>
              <Link to={`/store/sales?from=${range.from}&to=${range.to}`} className="text-sm font-medium text-gray-600 underline-offset-2 hover:underline print:hidden">
                See the bills →
              </Link>
            </div>
            <p className="mt-1 text-sm text-gray-500">
              {singleDay ? 'Count the drawer and check the UPI and card statements against these.' : `${label ?? 'Selected dates'}, paid bills only.`}
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {(
                [
                  ['CASH', 'Cash in the drawer', Banknote],
                  ['UPI', 'UPI', Smartphone],
                  ['CARD', 'Card', CreditCard],
                ] as const
              ).map(([m, text, Icon]) => (
                <div key={m} className="flex items-center gap-3 rounded-lg bg-gray-50 p-4">
                  <Icon className="h-5 w-5 text-gray-500" aria-hidden="true" />
                  <div>
                    <p className="text-xs text-gray-500">{text}</p>
                    <p className="text-lg font-bold tabular-nums text-gray-900">{formatPaise(r.store.payments[m])}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {!singleDay && r.daily.length > 0 && (
            <section className="rounded-xl border border-gray-200 bg-white">
              <h2 className="border-b border-gray-100 px-5 py-3 text-base font-semibold text-gray-900">Day by day</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs uppercase tracking-wider text-gray-500">
                    <tr>
                      <th className="px-5 py-2 font-medium">Day</th>
                      <th className="px-5 py-2 text-right font-medium">Shop</th>
                      <th className="px-5 py-2 text-right font-medium">Website</th>
                      <th className="px-5 py-2 text-right font-medium">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {r.daily.map((d) => (
                      <tr key={d.day}>
                        <td className="px-5 py-2 text-gray-700">{dayLabel.format(fromDay(d.day)!)}</td>
                        <td className="px-5 py-2 text-right tabular-nums text-gray-900">
                          {formatPaise(d.storeRevenue)} <span className="text-xs text-gray-500">({d.storeSales})</span>
                        </td>
                        <td className="px-5 py-2 text-right tabular-nums text-gray-900">
                          {formatPaise(d.onlineRevenue)} <span className="text-xs text-gray-500">({d.onlineOrders})</span>
                        </td>
                        <td className="px-5 py-2 text-right font-semibold tabular-nums text-gray-900">{formatPaise(d.storeRevenue + d.onlineRevenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-gray-200 bg-white">
              <h2 className="border-b border-gray-100 px-5 py-3 text-base font-semibold text-gray-900">Best sellers</h2>
              {r.topProducts.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-gray-500">No sales in this period.</p>
              ) : (
                <ol className="divide-y divide-gray-100">
                  {r.topProducts.map((p, i) => (
                    <li key={`${p.productId}-${p.name}`} className="flex items-center gap-3 px-5 py-2.5">
                      <span className="w-5 text-sm text-gray-400 tabular-nums">{i + 1}</span>
                      <div className="min-w-0 flex-1">
                        {p.productId ? (
                          <Link to={`/products/${p.productId}`} className="block truncate text-sm font-medium text-gray-900 hover:underline">
                            {p.name}
                          </Link>
                        ) : (
                          <p className="truncate text-sm font-medium text-gray-900">{p.name}</p>
                        )}
                        <p className="text-xs text-gray-500">
                          {p.storeQty > 0 && `${p.storeQty} in shop`}
                          {p.storeQty > 0 && p.onlineQty > 0 && ' · '}
                          {p.onlineQty > 0 && `${p.onlineQty} online`}
                        </p>
                      </div>
                      <span className="text-sm font-semibold tabular-nums text-gray-900">{formatPaise(p.revenue)}</span>
                    </li>
                  ))}
                </ol>
              )}
            </section>

            <section className="rounded-xl border border-gray-200 bg-white">
              <h2 className="border-b border-gray-100 px-5 py-3 text-base font-semibold text-gray-900">In stock, not selling</h2>
              <p className="px-5 pt-3 text-xs text-gray-500">No sale in this period. Worth a discount, a better display spot or a social post.</p>
              {r.slowMovers.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-gray-500">Everything in stock sold at least once.</p>
              ) : (
                <ul className="divide-y divide-gray-100">
                  {r.slowMovers.map((p) => (
                    <li key={p.productId} className="flex items-center gap-3 px-5 py-2.5">
                      <Link to={`/products/${p.productId}`} className="min-w-0 flex-1 truncate text-sm text-gray-900 hover:underline">
                        {p.name}
                      </Link>
                      <span className="text-xs text-gray-500">{p.units} in stock</span>
                      <span className="w-28 text-right text-xs text-gray-500">{p.lastSoldAt ? `sold ${dateLabel.format(new Date(p.lastSoldAt))}` : 'never sold'}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  )
}

function Tile({ label, value, hint, strong }: { label: string; value: string; hint: string; strong?: boolean }) {
  return (
    <div className={cn('rounded-xl border p-4', strong ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 bg-white')}>
      <p className={cn('text-xs', strong ? 'text-gray-300' : 'text-gray-500')}>{label}</p>
      <p className="mt-1 text-xl font-bold tabular-nums">{value}</p>
      <p className={cn('mt-0.5 text-[11px]', strong ? 'text-gray-300' : 'text-gray-500')}>{hint}</p>
    </div>
  )
}
