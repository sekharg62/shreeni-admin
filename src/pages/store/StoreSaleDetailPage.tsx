import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Ban, Download, Printer } from 'lucide-react'
import PageHeader from '../../components/layout/PageHeader'
import Button from '../../components/ui/Button'
import Badge from '../../components/ui/Badge'
import Modal from '../../components/ui/Modal'
import Textarea from '../../components/ui/Textarea'
import ErrorBox from '../../components/ui/ErrorBox'
import Skeleton from '../../components/ui/Skeleton'
import { useApi } from '../../hooks/useApi'
import { useToast } from '../../context/ToastContext'
import { getApiErrorMessage, storeService } from '../../services'
import { formatDateTime } from '../../lib/date'
import { formatPaise } from '../../lib/money'
import { blobErrorMessage, invoiceFilename, openBlob, saveBlob } from '../../lib/download'
import { PAYMENT_LABEL, formatPhone } from './storeMeta'

export default function StoreSaleDetailPage() {
  const { id = '' } = useParams()
  const toast = useToast()
  const sale = useApi(() => storeService.getSale(id), [id])
  const [busy, setBusy] = useState<'print' | 'download' | null>(null)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [cancelling, setCancelling] = useState(false)
  const s = sale.data

  const print = async () => {
    const tab = window.open('', '_blank')
    setBusy('print')
    try {
      openBlob(await storeService.invoice(id), tab)
    } catch (err) {
      tab?.close()
      toast.error(await blobErrorMessage(err))
    } finally {
      setBusy(null)
    }
  }
  const download = async () => {
    if (!s) return
    setBusy('download')
    try {
      saveBlob(await storeService.invoice(id), invoiceFilename(s.invoiceNumber))
    } catch (err) {
      toast.error(await blobErrorMessage(err))
    } finally {
      setBusy(null)
    }
  }
  const cancel = async () => {
    setCancelling(true)
    try {
      sale.setData(await storeService.cancelSale(id, reason.trim()))
      setCancelOpen(false)
      toast.success('Sale cancelled and the pieces are back in stock')
    } catch (err) {
      toast.error(getApiErrorMessage(err))
    } finally {
      setCancelling(false)
    }
  }

  if (sale.error) return <ErrorBox message={sale.error} onRetry={sale.refetch} />
  if (!s) return <Skeleton className="h-96 rounded-xl" />

  const pieces = s.items.reduce((n, i) => n + i.quantity, 0)

  return (
    <div>
      <PageHeader
        title={s.invoiceNumber}
        description={`${formatDateTime(s.createdAt)}${s.enteredBy ? ` · billed by ${s.enteredBy}` : ''}`}
        breadcrumbs={[{ label: 'Store sales', to: '/store/sales' }, { label: s.invoiceNumber }]}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" leftIcon={<Printer className="h-4 w-4" />} isLoading={busy === 'print'} onClick={() => void print()}>
              Print
            </Button>
            <Button variant="outline" leftIcon={<Download className="h-4 w-4" />} isLoading={busy === 'download'} onClick={() => void download()}>
              Invoice
            </Button>
            {s.status === 'COMPLETED' && (
              <Button variant="outline" className="text-red-600" leftIcon={<Ban className="h-4 w-4" />} onClick={() => setCancelOpen(true)}>
                Cancel sale
              </Button>
            )}
          </div>
        }
      />

      {s.status === 'CANCELLED' && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          Cancelled{s.cancelledAt && ` on ${formatDateTime(s.cancelledAt)}`}: {s.cancelReason}. The pieces went back into stock; the invoice number stays used.
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="rounded-xl border border-gray-200 bg-white">
          <h2 className="border-b border-gray-100 px-4 py-3 text-sm font-semibold text-gray-900">
            {pieces} piece{pieces === 1 ? '' : 's'}
          </h2>
          <ul className="divide-y divide-gray-100">
            {s.items.map((i) => (
              <li key={i.id} className="flex items-center gap-3 px-4 py-3">
                {i.image ? <img src={i.image} alt="" className="h-14 w-11 rounded-md bg-gray-100 object-cover" /> : <span className="h-14 w-11 rounded-md bg-gray-100" />}
                <div className="min-w-0 flex-1">
                  {i.productId ? (
                    <Link to={`/products/${i.productId}`} className="block truncate text-sm font-medium text-gray-900 hover:underline">
                      {i.name}
                    </Link>
                  ) : (
                    <p className="truncate text-sm font-medium text-gray-900">{i.name}</p>
                  )}
                  <p className="font-mono text-xs text-gray-500">
                    {i.size} · {i.sku}
                  </p>
                  {i.unitPrice !== i.listPrice && <p className="text-xs text-amber-700">Catalogue price {formatPaise(i.listPrice)}</p>}
                </div>
                <p className="text-sm text-gray-600 tabular-nums">
                  {i.quantity} × {formatPaise(i.unitPrice)}
                </p>
                <p className="w-24 text-right text-sm font-semibold tabular-nums text-gray-900">{formatPaise(i.unitPrice * i.quantity)}</p>
              </li>
            ))}
          </ul>
          <dl className="space-y-1.5 border-t border-gray-100 px-4 py-3 text-sm">
            <div className="flex justify-between text-gray-600">
              <dt>Subtotal</dt>
              <dd className="tabular-nums">{formatPaise(s.subtotal)}</dd>
            </div>
            {s.discountTotal > 0 && (
              <div className="flex justify-between text-green-700">
                <dt>Discount</dt>
                <dd className="tabular-nums">− {formatPaise(s.discountTotal)}</dd>
              </div>
            )}
            <div className="flex justify-between text-base font-bold text-gray-900">
              <dt>Total</dt>
              <dd className="tabular-nums">{formatPaise(s.grandTotal)}</dd>
            </div>
          </dl>
        </section>

        <div className="space-y-4">
          <section className="rounded-xl border border-gray-200 bg-white p-4">
            <h2 className="mb-2 text-xs font-medium uppercase tracking-wider text-gray-500">Customer</h2>
            {s.customerName || s.customerPhone ? (
              <>
                <p className="text-sm font-medium text-gray-900">{s.customerName ?? '—'}</p>
                <p className="text-sm text-gray-600">{formatPhone(s.customerPhone)}</p>
                {s.customer?.email && <p className="text-sm text-gray-600">{s.customer.email}</p>}
                {s.customer && (
                  <Link to={`/customers?search=${encodeURIComponent(s.customer.phone.slice(-10))}`} className="mt-2 inline-block text-xs font-medium text-gray-600 underline-offset-2 hover:underline">
                    Customer history →
                  </Link>
                )}
              </>
            ) : (
              <p className="text-sm text-gray-500">Walk-in customer</p>
            )}
          </section>
          <section className="rounded-xl border border-gray-200 bg-white p-4">
            <h2 className="mb-2 text-xs font-medium uppercase tracking-wider text-gray-500">Payment</h2>
            <ul className="space-y-1 text-sm">
              {s.payments.map((p) => (
                <li key={p.id} className="flex justify-between gap-3">
                  <span className="text-gray-700">
                    {PAYMENT_LABEL[p.method]}
                    {p.reference && <span className="ml-1 font-mono text-xs text-gray-500">{p.reference}</span>}
                  </span>
                  <span className="tabular-nums text-gray-900">{formatPaise(p.amount)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-3">{s.status === 'CANCELLED' ? <Badge variant="danger">Cancelled</Badge> : <Badge variant="success">Paid</Badge>}</div>
          </section>
          {s.note && (
            <section className="rounded-xl border border-gray-200 bg-white p-4">
              <h2 className="mb-2 text-xs font-medium uppercase tracking-wider text-gray-500">Note</h2>
              <p className="whitespace-pre-line text-sm text-gray-700">{s.note}</p>
            </section>
          )}
        </div>
      </div>

      <Modal
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Cancel this sale?"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setCancelOpen(false)}>
              Keep sale
            </Button>
            <Button variant="danger" isLoading={cancelling} disabled={!reason.trim()} onClick={() => void cancel()}>
              Cancel sale
            </Button>
          </div>
        }
      >
        <p className="mb-3 text-sm text-gray-600">
          The {pieces} piece{pieces === 1 ? '' : 's'} go back into stock and the invoice is marked cancelled. Refund the customer {formatPaise(s.grandTotal)} yourself.
        </p>
        <Textarea label="Reason" placeholder="e.g. Customer returned it, wrong item billed" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Modal>
    </div>
  )
}
