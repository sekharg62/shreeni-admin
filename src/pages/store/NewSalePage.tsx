import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Banknote,
  CheckCircle2,
  CreditCard,
  Download,
  Minus,
  Plus,
  Printer,
  ScanBarcode,
  Search,
  Smartphone,
  Trash2,
  UserRound,

} from 'lucide-react'
import PageHeader from '../../components/layout/PageHeader'
import Button from '../../components/ui/Button'
import Input from '../../components/ui/Input'
import Checkbox from '../../components/ui/Checkbox'
import Badge from '../../components/ui/Badge'
import Modal from '../../components/ui/Modal'
import Textarea from '../../components/ui/Textarea'
import { useDebounce } from '../../hooks/useDebounce'
import { useToast } from '../../context/ToastContext'
import { getApiErrorMessage, storeService } from '../../services'
import { formatPaise, rupeesToPaise } from '../../lib/money'
import { blobErrorMessage, invoiceFilename, openBlob, saveBlob } from '../../lib/download'
import { cn } from '../../lib/cn'
import type { CustomerLookup, Sellable, StorePaymentMethod, StoreSale } from '../../types/store'
import { PAYMENT_LABEL, formatPhone } from './storeMeta'

/* ───────────── Bill state (kept in this browser so a refresh doesn't lose a bill) ───────────── */

type Line = {
  variantId: string
  name: string
  size: string
  sku: string
  image: string | null
  listPrice: number
  /** Rupees as typed. */
  price: string
  quantity: number
  available: number
}

type PayMode = StorePaymentMethod | 'SPLIT'

type Draft = {
  saleId: string
  lines: Line[]
  phone: string
  firstName: string
  lastName: string
  email: string
  whatsappOptIn: boolean
  discountMode: 'amount' | 'percent'
  discount: string
  payMode: PayMode
  split: Record<StorePaymentMethod, string>
  references: Record<StorePaymentMethod, string>
  note: string
}

const DRAFT_KEY = 'shreeni-admin:store-bill'
const newDraft = (): Draft => ({
  saleId: crypto.randomUUID(),
  lines: [],
  phone: '',
  firstName: '',
  lastName: '',
  email: '',
  whatsappOptIn: false,
  discountMode: 'amount',
  discount: '',
  payMode: 'CASH',
  split: { CASH: '', UPI: '', CARD: '' },
  references: { CASH: '', UPI: '', CARD: '' },
  note: '',
})

function loadDraft(): Draft {
  try {
    const raw = localStorage.getItem(DRAFT_KEY)
    if (raw) return { ...newDraft(), ...(JSON.parse(raw) as Partial<Draft>) }
  } catch {
    /* storage blocked or corrupt: start fresh */
  }
  return newDraft()
}

const METHODS: { value: StorePaymentMethod; icon: typeof Banknote }[] = [
  { value: 'CASH', icon: Banknote },
  { value: 'UPI', icon: Smartphone },
  { value: 'CARD', icon: CreditCard },
]

/** Rupees text → paise, or null if not a positive amount. */
const toPaise = (s: string): number | null => {
  const n = Number(s.replace(/,/g, '').trim())
  return s.trim() !== '' && Number.isFinite(n) && n > 0 ? rupeesToPaise(n) : null
}
const rupeesText = (paise: number) => String(paise / 100)
const phoneDigits = (s: string) => {
  let d = s.replace(/\D/g, '')
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2)
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1)
  return d
}
const validPhone = (s: string) => /^[6-9]\d{9}$/.test(phoneDigits(s))

export default function NewSalePage() {
  const toast = useToast()
  const navigate = useNavigate()
  const [draft, setDraft] = useState<Draft>(loadDraft)
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }))

  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
    } catch {
      /* storage unavailable: the bill just isn't kept across refreshes */
    }
  }, [draft])

  /* ── Product search (barcode scanners type the SKU and press Enter) ── */
  const searchRef = useRef<HTMLInputElement>(null)
  const [search, setSearch] = useState('')
  const debounced = useDebounce(search.trim(), 250)
  const [results, setResults] = useState<{ q: string; items: Sellable[] } | null>(null)
  const [searchError, setSearchError] = useState<string | null>(null)
  const searching = debounced.length >= 2 && results?.q !== debounced && !searchError

  useEffect(() => {
    if (debounced.length < 2) return
    let live = true
    storeService
      .sellable(debounced)
      .then((r) => live && (setResults({ q: debounced, items: r.results }), setSearchError(null)))
      .catch((e) => live && setSearchError(getApiErrorMessage(e)))
    return () => {
      live = false
    }
  }, [debounced])

  const addLine = (s: Sellable) => {
    if (s.available <= 0) {
      toast.error(`${s.name} (${s.size}) is out of stock`)
      return
    }
    setDraft((d) => {
      const existing = d.lines.find((l) => l.variantId === s.variantId)
      if (existing) {
        if (existing.quantity >= s.available) {
          toast.error(`Only ${s.available} of ${s.sku} available`)
          return d
        }
        return { ...d, lines: d.lines.map((l) => (l.variantId === s.variantId ? { ...l, quantity: l.quantity + 1, available: s.available } : l)) }
      }
      const line: Line = {
        variantId: s.variantId,
        name: s.name,
        size: s.size,
        sku: s.sku,
        image: s.image,
        listPrice: s.price,
        price: rupeesText(s.price),
        quantity: 1,
        available: s.available,
      }
      return { ...d, lines: [...d.lines, line] }
    })
    setSearch('')
    setResults(null)
    searchRef.current?.focus()
  }

  /** Enter: an exact SKU (scanned barcode) goes straight onto the bill; otherwise the only result does. */
  const onSearchKey = async (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    const q = search.trim()
    if (!q) return
    try {
      const r = await storeService.sellable(q)
      const exact = r.exactSku ? r.results[0] : r.results.length === 1 ? r.results[0] : null
      if (exact) addLine(exact)
      else {
        setResults({ q, items: r.results })
        if (r.results.length === 0) toast.error(`Nothing matches “${q}”`)
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err))
    }
  }

  const updateLine = (id: string, patch: Partial<Line>) =>
    setDraft((d) => ({ ...d, lines: d.lines.map((l) => (l.variantId === id ? { ...l, ...patch } : l)) }))
  const removeLine = (id: string) => setDraft((d) => ({ ...d, lines: d.lines.filter((l) => l.variantId !== id) }))

  /* ── Customer (optional) ── */
  const [lookup, setLookup] = useState<{ phone: string; state: 'loading' | 'done' | 'error'; data?: CustomerLookup; error?: string } | null>(null)
  const lookupFor = useRef('')
  const runLookup = (phone: string) => {
    const digits = phoneDigits(phone)
    if (!validPhone(phone)) {
      lookupFor.current = ''
      setLookup(null)
      return
    }
    if (lookupFor.current === digits) return
    lookupFor.current = digits
    setLookup({ phone: digits, state: 'loading' })
    storeService
      .lookupCustomer(digits)
      .then((data) => {
        if (lookupFor.current !== digits) return
        setLookup({ phone: digits, state: 'done', data })
        const c = data.customer
        if (c) set({ firstName: c.firstName ?? '', lastName: c.lastName ?? '', email: c.email ?? '', whatsappOptIn: c.whatsappOptIn })
      })
      .catch((e) => lookupFor.current === digits && setLookup({ phone: digits, state: 'error', error: getApiErrorMessage(e) }))
  }
  // A bill restored from this browser looks its customer up again.
  useEffect(() => {
    if (draft.phone) runLookup(draft.phone)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const existing = lookup?.state === 'done' ? lookup.data?.customer ?? null : null
  const isNewCustomer = lookup?.state === 'done' && !existing

  /* ── Totals ── */
  const priced = draft.lines.map((l) => ({ ...l, unitPrice: toPaise(l.price) }))
  const badPrice = priced.some((l) => l.unitPrice === null)
  const subtotal = priced.reduce((s, l) => s + (l.unitPrice ?? 0) * l.quantity, 0)
  const discountValue = Number(draft.discount || 0)
  const discount =
    draft.discount.trim() === '' || !Number.isFinite(discountValue) || discountValue <= 0
      ? 0
      : draft.discountMode === 'percent'
        ? Math.round((subtotal * Math.min(discountValue, 100)) / 100)
        : rupeesToPaise(discountValue)
  const total = subtotal - discount
  const pieces = draft.lines.reduce((n, l) => n + l.quantity, 0)

  /* ── Payment ── */
  const [cashGiven, setCashGiven] = useState('')
  const payments = useMemo(() => {
    if (draft.payMode !== 'SPLIT') return [{ method: draft.payMode, amount: total, reference: draft.references[draft.payMode] }]
    return METHODS.map((m) => ({ method: m.value, amount: toPaise(draft.split[m.value]) ?? 0, reference: draft.references[m.value] })).filter((p) => p.amount > 0)
  }, [draft.payMode, draft.split, draft.references, total])
  const paid = payments.reduce((s, p) => s + p.amount, 0)
  const remaining = total - paid
  const cashGivenPaise = toPaise(cashGiven)
  const change = draft.payMode === 'CASH' && cashGivenPaise !== null ? cashGivenPaise - total : null

  const problem =
    draft.lines.length === 0
      ? 'Add a product to the bill'
      : badPrice
        ? 'Check the prices: each must be more than ₹0'
        : draft.lines.some((l) => l.quantity > l.available)
          ? 'A line has more pieces than are in stock'
          : discount >= subtotal && discount > 0
            ? 'The discount must be less than the bill'
            : total <= 0
              ? 'The bill total must be more than ₹0'
              : draft.phone.trim() && !validPhone(draft.phone)
                ? 'Enter a valid 10-digit mobile number, or leave it empty'
                : isNewCustomer && !draft.firstName.trim()
                  ? "Enter the new customer's name"
                  : lookup?.state === 'loading'
                    ? 'Looking up the customer…'
                    : remaining !== 0
                      ? remaining > 0
                        ? `${formatPaise(remaining)} still to be paid`
                        : `Payments are ${formatPaise(-remaining)} more than the bill`
                      : null

  /* ── Save ── */
  const [saving, setSaving] = useState(false)
  const [done, setDone] = useState<{ sale: StoreSale; change: number | null } | null>(null)

  const complete = async (e?: FormEvent) => {
    e?.preventDefault()
    if (problem || saving) return
    setSaving(true)
    try {
      const sale = await storeService.createSale({
        id: draft.saleId,
        items: priced.map((l) => ({
          variantId: l.variantId,
          quantity: l.quantity,
          ...(l.unitPrice !== l.listPrice && { unitPrice: l.unitPrice! }),
        })),
        ...(discount > 0 && { discount }),
        payments: payments.map((p) => ({ method: p.method, amount: p.amount, ...(p.reference.trim() && { reference: p.reference.trim() }) })),
        ...(draft.phone.trim() && {
          customer: {
            phone: phoneDigits(draft.phone),
            firstName: draft.firstName.trim() || undefined,
            lastName: draft.lastName.trim() || undefined,
            email: draft.email.trim() || undefined,
            whatsappOptIn: draft.whatsappOptIn,
          },
        }),
        ...(draft.note.trim() && { note: draft.note.trim() }),
      })
      setDone({ sale, change })
      setDraft(newDraft())
      setCashGiven('')
      setLookup(null)
      lookupFor.current = ''
    } catch (err) {
      toast.error(getApiErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const clearBill = () => {
    if (draft.lines.length && !window.confirm('Clear this bill?')) return
    setDraft(newDraft())
    setCashGiven('')
    setLookup(null)
    lookupFor.current = ''
    searchRef.current?.focus()
  }

  return (
    <div>
      <PageHeader
        title="New sale"
        description="Bill a customer at the shop. Stock is shared with the website."
        breadcrumbs={[{ label: 'Store', to: '/store/sales' }, { label: 'New sale' }]}
        actions={
          <Link to="/store/sales" className="text-sm font-medium text-gray-600 underline-offset-2 hover:underline">
            Today&apos;s sales →
          </Link>
        }
      />

      <form onSubmit={complete} className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        {/* ─────────── Left: find products, bill lines ─────────── */}
        <div className="min-w-0 space-y-4">
          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <Input
              ref={searchRef}
              autoFocus
              aria-label="Search products"
              placeholder="Scan a barcode, or type a SKU or product name…"
              leftIcon={<Search className="h-4 w-4" />}
              suffix={<ScanBarcode className="h-4 w-4 text-gray-400" aria-hidden="true" />}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setSearchError(null)
              }}
              onKeyDown={(e) => void onSearchKey(e)}
              autoComplete="off"
            />
            {debounced.length >= 2 && search.trim() && (
              <div className="mt-3">
                {searchError ? (
                  <p className="text-sm text-red-600">{searchError}</p>
                ) : searching && !results ? (
                  <p className="text-sm text-gray-500">Searching…</p>
                ) : results && results.items.length === 0 ? (
                  <p className="text-sm text-gray-500">Nothing matches “{results.q}”.</p>
                ) : (
                  <ul className={cn('max-h-80 divide-y divide-gray-100 overflow-y-auto', searching && 'opacity-60')}>
                    {results?.items.map((s) => {
                      const onBill = draft.lines.find((l) => l.variantId === s.variantId)?.quantity ?? 0
                      const out = s.available <= 0
                      return (
                        <li key={s.variantId}>
                          <button
                            type="button"
                            disabled={out}
                            onClick={() => addLine(s)}
                            className="flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <Thumb src={s.image} />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium text-gray-900">{s.name}</span>
                              <span className="block truncate font-mono text-xs text-gray-500">
                                {s.size} · {s.sku}
                              </span>
                              <span className="mt-0.5 flex flex-wrap gap-1">
                                {s.productStatus !== 'PUBLISHED' && <Badge>Not on website</Badge>}
                                {!s.isActive && <Badge variant="warning">Size hidden online</Badge>}
                                {s.reservedStock > 0 && <Badge variant="info">{s.reservedStock} in a website checkout</Badge>}
                              </span>
                            </span>
                            <span className="text-right">
                              <span className="block text-sm font-semibold text-gray-900">{formatPaise(s.price)}</span>
                              <span className={cn('block text-xs', out ? 'text-red-600' : s.available <= 2 ? 'text-amber-700' : 'text-gray-500')}>
                                {out ? 'Out of stock' : `${s.available} in stock`}
                                {onBill > 0 && ` · ${onBill} on bill`}
                              </span>
                            </span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-gray-200 bg-white">
            <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
              <h2 className="text-sm font-semibold text-gray-900">
                Bill {pieces > 0 && <span className="font-normal text-gray-500">· {pieces} piece{pieces === 1 ? '' : 's'}</span>}
              </h2>
              {draft.lines.length > 0 && (
                <button type="button" onClick={clearBill} className="text-xs font-medium text-gray-500 hover:text-red-600">
                  Clear bill
                </button>
              )}
            </div>
            {draft.lines.length === 0 ? (
              <div className="px-4 py-10 text-center text-sm text-gray-500">
                <ScanBarcode className="mx-auto mb-2 h-8 w-8 text-gray-300" aria-hidden="true" />
                Scan or search for a saree to start the bill.
              </div>
            ) : (
              <ul className="divide-y divide-gray-100">
                {priced.map((l) => (
                  <li key={l.variantId} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap">
                    <Thumb src={l.image} />
                    <div className="min-w-0 flex-1 basis-40">
                      <p className="truncate text-sm font-medium text-gray-900">{l.name}</p>
                      <p className="truncate font-mono text-xs text-gray-500">
                        {l.size} · {l.sku}
                      </p>
                      {l.unitPrice !== null && l.unitPrice !== l.listPrice && (
                        <p className="text-xs text-amber-700">Catalogue price {formatPaise(l.listPrice)}</p>
                      )}
                      {l.quantity > l.available && <p className="text-xs text-red-600">Only {l.available} in stock</p>}
                    </div>
                    <div className="flex items-center rounded-lg border border-gray-300">
                      <button
                        type="button"
                        aria-label={`One less ${l.sku}`}
                        className="flex h-9 w-9 items-center justify-center text-gray-600 hover:bg-gray-50 disabled:opacity-40"
                        disabled={l.quantity <= 1}
                        onClick={() => updateLine(l.variantId, { quantity: l.quantity - 1 })}
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-8 text-center text-sm font-semibold tabular-nums" aria-label="Quantity">
                        {l.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label={`One more ${l.sku}`}
                        className="flex h-9 w-9 items-center justify-center text-gray-600 hover:bg-gray-50 disabled:opacity-40"
                        disabled={l.quantity >= l.available}
                        onClick={() => updateLine(l.variantId, { quantity: l.quantity + 1 })}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="w-28">
                      <Input
                        aria-label={`Price of ${l.sku} (₹ per piece)`}
                        inputMode="decimal"
                        value={l.price}
                        onChange={(e) => updateLine(l.variantId, { price: e.target.value })}
                        leftIcon={<span className="text-xs">₹</span>}
                        error={l.unitPrice === null ? ' ' : undefined}
                      />
                    </div>
                    <p className="w-24 text-right text-sm font-semibold tabular-nums text-gray-900">
                      {formatPaise((l.unitPrice ?? 0) * l.quantity)}
                    </p>
                    <button
                      type="button"
                      aria-label={`Remove ${l.sku}`}
                      onClick={() => removeLine(l.variantId)}
                      className="rounded-md p-2 text-gray-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* ─────────── Right: customer, totals, payment ─────────── */}
        <div className="space-y-4 lg:sticky lg:top-4">
          <section className="rounded-xl border border-gray-200 bg-white p-4" aria-labelledby="customer-h">
            <h2 id="customer-h" className="mb-3 flex items-center gap-2 text-sm font-semibold text-gray-900">
              <UserRound className="h-4 w-4 text-gray-500" aria-hidden="true" /> Customer <span className="font-normal text-gray-400">(optional)</span>
            </h2>
            <Input
              aria-label="Customer mobile number"
              placeholder="Mobile number"
              inputMode="tel"
              autoComplete="off"
              leftIcon={<span className="text-xs">+91</span>}
              value={draft.phone}
              onChange={(e) => {
                set({ phone: e.target.value })
                runLookup(e.target.value)
              }}
              error={draft.phone.trim() && phoneDigits(draft.phone).length >= 10 && !validPhone(draft.phone) ? 'Not a valid Indian mobile number' : undefined}
            />
            {lookup?.state === 'loading' && <p className="mt-2 text-xs text-gray-500">Looking up…</p>}
            {lookup?.state === 'error' && <p className="mt-2 text-xs text-red-600">{lookup.error}</p>}
            {existing && (
              <div className="mt-3 rounded-lg bg-gray-50 p-3 text-sm">
                <p className="flex flex-wrap items-center gap-2 font-medium text-gray-900">
                  {existing.name ?? 'No name saved'}
                  {existing.hasWebsiteAccount ? <Badge variant="info">Website account</Badge> : <Badge>Shop customer</Badge>}
                </p>
                <p className="mt-1 text-xs text-gray-600">
                  Shop: {existing.store.sales} visit{existing.store.sales === 1 ? '' : 's'} · {formatPaise(existing.store.spent)}
                  {' · '}Website: {existing.online.orders} order{existing.online.orders === 1 ? '' : 's'} · {formatPaise(existing.online.spent)}
                </p>
                {existing.recentStoreSales[0] && (
                  <p className="mt-1 truncate text-xs text-gray-500">
                    Last bought: {existing.recentStoreSales[0].items.map((i) => i.name).join(', ')}
                  </p>
                )}
              </div>
            )}
            {lookup?.state === 'done' && (
              <div className="mt-3 space-y-3">
                {isNewCustomer && <p className="text-xs font-medium text-green-700">New customer: they’ll be saved with this sale.</p>}
                <div className="grid grid-cols-2 gap-2">
                  <Input aria-label="First name" placeholder={isNewCustomer ? 'First name *' : 'First name'} value={draft.firstName} onChange={(e) => set({ firstName: e.target.value })} />
                  <Input aria-label="Last name" placeholder="Last name" value={draft.lastName} onChange={(e) => set({ lastName: e.target.value })} />
                </div>
                <Input aria-label="Email" type="email" placeholder="Email (optional)" value={draft.email} onChange={(e) => set({ email: e.target.value })} />
                <Checkbox
                  label="Agrees to get offers on WhatsApp"
                  checked={draft.whatsappOptIn}
                  onChange={(e) => set({ whatsappOptIn: e.target.checked })}
                />
                {existing?.hasWebsiteAccount && (
                  <p className="text-xs text-gray-500">Details they saved on the website are kept; only empty ones are filled in.</p>
                )}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-gray-200 bg-white p-4" aria-labelledby="pay-h">
            <h2 id="pay-h" className="sr-only">
              Total and payment
            </h2>
            <dl className="space-y-1.5 text-sm">
              <div className="flex justify-between text-gray-600">
                <dt>Subtotal</dt>
                <dd className="tabular-nums">{formatPaise(subtotal)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 text-gray-600">
                <dt>Discount</dt>
                <dd className="flex items-center gap-2">
                  <div className="flex overflow-hidden rounded-md border border-gray-300 text-xs font-semibold">
                    {(['amount', 'percent'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        aria-pressed={draft.discountMode === m}
                        onClick={() => set({ discountMode: m })}
                        className={cn('h-8 px-2.5', draft.discountMode === m ? 'bg-gray-900 text-white' : 'bg-white text-gray-600')}
                      >
                        {m === 'amount' ? '₹' : '%'}
                      </button>
                    ))}
                  </div>
                  <input
                    aria-label={draft.discountMode === 'amount' ? 'Discount in rupees' : 'Discount percent'}
                    inputMode="decimal"
                    placeholder="0"
                    value={draft.discount}
                    onChange={(e) => set({ discount: e.target.value })}
                    className="h-8 w-20 rounded-md border border-gray-300 px-2 text-right text-sm tabular-nums outline-none focus:border-gray-900"
                  />
                </dd>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-green-700">
                  <dt>Discount</dt>
                  <dd className="tabular-nums">− {formatPaise(discount)}</dd>
                </div>
              )}
              <div className="flex items-baseline justify-between border-t border-gray-100 pt-2">
                <dt className="font-semibold text-gray-900">Total</dt>
                <dd className="text-2xl font-bold tabular-nums text-gray-900">{formatPaise(Math.max(total, 0))}</dd>
              </div>
            </dl>

            <div className="mt-4">
              <p className="mb-2 text-xs font-medium uppercase tracking-wider text-gray-500">Payment</p>
              <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="Payment method">
                {[...METHODS, { value: 'SPLIT' as const, icon: Plus }].map((m) => {
                  const active = draft.payMode === m.value
                  return (
                    <button
                      key={m.value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => set({ payMode: m.value })}
                      className={cn(
                        'flex flex-col items-center gap-1 rounded-lg border px-2 py-2 text-xs font-semibold transition-colors',
                        active ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 text-gray-700 hover:border-gray-400',
                      )}
                    >
                      <m.icon className="h-4 w-4" aria-hidden="true" />
                      {m.value === 'SPLIT' ? 'Split' : PAYMENT_LABEL[m.value]}
                    </button>
                  )
                })}
              </div>

              {draft.payMode === 'CASH' && (
                <div className="mt-3 grid grid-cols-2 items-end gap-2">
                  <Input
                    label="Cash received"
                    inputMode="decimal"
                    placeholder={total > 0 ? rupeesText(total) : '0'}
                    leftIcon={<span className="text-xs">₹</span>}
                    value={cashGiven}
                    onChange={(e) => setCashGiven(e.target.value)}
                  />
                  <p className={cn('pb-2.5 text-right text-sm', change !== null && change < 0 ? 'text-red-600' : 'text-gray-700')}>
                    {change === null ? '' : change < 0 ? `${formatPaise(-change)} short` : <>Return <strong className="text-base">{formatPaise(change)}</strong></>}
                  </p>
                </div>
              )}
              {(draft.payMode === 'UPI' || draft.payMode === 'CARD') && (
                <div className="mt-3">
                  <Input
                    aria-label={`${PAYMENT_LABEL[draft.payMode]} reference`}
                    placeholder={draft.payMode === 'UPI' ? 'UPI transaction ID (optional)' : 'Card slip number (optional)'}
                    value={draft.references[draft.payMode]}
                    onChange={(e) => set({ references: { ...draft.references, [draft.payMode]: e.target.value } })}
                  />
                </div>
              )}
              {draft.payMode === 'SPLIT' && (
                <div className="mt-3 space-y-2">
                  {METHODS.map((m) => (
                    <div key={m.value} className="grid grid-cols-[64px_1fr] items-center gap-2">
                      <span className="text-sm text-gray-700">{PAYMENT_LABEL[m.value]}</span>
                      <Input
                        aria-label={`${PAYMENT_LABEL[m.value]} amount`}
                        inputMode="decimal"
                        placeholder="0"
                        leftIcon={<span className="text-xs">₹</span>}
                        value={draft.split[m.value]}
                        onChange={(e) => set({ split: { ...draft.split, [m.value]: e.target.value } })}
                        suffix={
                          remaining > 0 && !draft.split[m.value] ? (
                            <button
                              type="button"
                              className="text-xs font-semibold text-gray-900 underline"
                              onClick={() => set({ split: { ...draft.split, [m.value]: rupeesText(remaining) } })}
                            >
                              Rest
                            </button>
                          ) : undefined
                        }
                      />
                    </div>
                  ))}
                  <p className={cn('text-right text-xs', remaining === 0 ? 'text-green-700' : 'text-amber-700')}>
                    {remaining === 0 ? 'Fully paid' : remaining > 0 ? `${formatPaise(remaining)} left to split` : `${formatPaise(-remaining)} too much`}
                  </p>
                </div>
              )}
            </div>

            <div className="mt-4">
              <Textarea aria-label="Note" placeholder="Note (optional): alteration, fall-pico, delivery…" rows={2} value={draft.note} onChange={(e) => set({ note: e.target.value })} />
            </div>

            <Button type="submit" fullWidth size="lg" className="mt-4" isLoading={saving} disabled={Boolean(problem)}>
              Complete sale {total > 0 && `· ${formatPaise(total)}`}
            </Button>
            {problem && draft.lines.length > 0 && <p className="mt-2 text-center text-xs text-gray-500">{problem}</p>}
          </section>
        </div>
      </form>

      {done && (
        <SaleDone
          sale={done.sale}
          change={done.change}
          onNew={() => {
            setDone(null)
            window.setTimeout(() => searchRef.current?.focus(), 50)
          }}
          onView={() => navigate(`/store/sales/${done.sale.id}`)}
        />
      )}
    </div>
  )
}

function Thumb({ src }: { src: string | null }) {
  return src ? (
    <img src={src} alt="" className="h-12 w-10 shrink-0 rounded-md bg-gray-100 object-cover" />
  ) : (
    <span className="h-12 w-10 shrink-0 rounded-md bg-gray-100" aria-hidden="true" />
  )
}

/** After saving: print / download / WhatsApp the invoice, then start the next bill. */
function SaleDone({ sale, change, onNew, onView }: { sale: StoreSale; change: number | null; onNew: () => void; onView: () => void }) {
  const toast = useToast()
  const [busy, setBusy] = useState<'print' | 'download' | null>(null)

  const print = async () => {
    const tab = window.open('', '_blank')
    setBusy('print')
    try {
      openBlob(await storeService.invoice(sale.id), tab)
    } catch (err) {
      tab?.close()
      toast.error(await blobErrorMessage(err))
    } finally {
      setBusy(null)
    }
  }
  const download = async () => {
    setBusy('download')
    try {
      saveBlob(await storeService.invoice(sale.id), invoiceFilename(sale.invoiceNumber))
    } catch (err) {
      toast.error(await blobErrorMessage(err))
    } finally {
      setBusy(null)
    }
  }
  const wa = sale.customerPhone
    ? `https://wa.me/${sale.customerPhone.replace(/\D/g, '')}?text=${encodeURIComponent(
        `Thank you for shopping at Shreeni${sale.customerName ? `, ${sale.customerName.split(' ')[0]}` : ''}! Your bill ${sale.invoiceNumber} for ${formatPaise(sale.grandTotal)} is attached.`,
      )}`
    : null

  return (
    <Modal open onClose={onNew} title="Sale saved" size="md">
      <div className="text-center">
        <CheckCircle2 className="mx-auto h-12 w-12 text-green-600" aria-hidden="true" />
        <p className="mt-3 text-2xl font-bold tabular-nums text-gray-900">{formatPaise(sale.grandTotal)}</p>
        <p className="mt-1 font-mono text-sm text-gray-600">{sale.invoiceNumber}</p>
        <p className="mt-1 text-sm text-gray-500">
          {sale.customerName ?? 'Walk-in customer'}
          {sale.customerPhone && ` · ${formatPhone(sale.customerPhone)}`}
        </p>
        {change !== null && change > 0 && (
          <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900">Return {formatPaise(change)} change</p>
        )}
      </div>
      <div className="mt-5 grid grid-cols-2 gap-2">
        <Button variant="outline" leftIcon={<Printer className="h-4 w-4" />} isLoading={busy === 'print'} onClick={() => void print()}>
          Print invoice
        </Button>
        <Button variant="outline" leftIcon={<Download className="h-4 w-4" />} isLoading={busy === 'download'} onClick={() => void download()}>
          Download
        </Button>
        {wa && (
          <a
            href={wa}
            target="_blank"
            rel="noreferrer"
            className="col-span-2 inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-green-600 text-sm font-medium text-green-700 hover:bg-green-50"
          >
            <Smartphone className="h-4 w-4" aria-hidden="true" /> Message on WhatsApp (attach the PDF)
          </a>
        )}
      </div>
      <div className="mt-5 flex items-center justify-between">
        <button type="button" onClick={onView} className="text-sm font-medium text-gray-600 underline-offset-2 hover:underline">
          View sale
        </button>
        <Button autoFocus onClick={onNew}>
          Start next sale
        </Button>
      </div>
    </Modal>
  )
}
