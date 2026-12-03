import { getApiErrorMessage } from '../services'

/** Save a PDF blob under `filename`. */
export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Open a PDF blob in a new tab, where it can be printed. Pass a tab opened in the click handler (pop-up blockers). */
export function openBlob(blob: Blob, tab: Window | null) {
  const url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }))
  if (tab) tab.location.href = url
  else window.open(url, '_blank', 'noopener')
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/** A failed PDF request carries its JSON error as a Blob: read the server's message out of it. */
export async function blobErrorMessage(err: unknown): Promise<string> {
  const data = (err as { response?: { data?: unknown } })?.response?.data
  if (data instanceof Blob) {
    try {
      const body = JSON.parse(await data.text()) as { message?: unknown }
      if (typeof body.message === 'string') return body.message
    } catch {
      /* not JSON */
    }
  }
  return getApiErrorMessage(err)
}

/** "SHR/S/26-27/0001" → "Shreeni-Invoice-SHR-S-26-27-0001.pdf" */
export const invoiceFilename = (invoiceNumber: string) => `Shreeni-Invoice-${invoiceNumber.replace(/\//g, '-')}.pdf`
