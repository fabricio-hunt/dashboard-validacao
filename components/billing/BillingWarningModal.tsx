'use client'

import { useEffect, useState } from 'react'
import { CalendarClock, CreditCard, X } from 'lucide-react'

function formatDueDateBr(iso: string): string {
  const [year, month, day] = iso.split('-')
  return `${day}/${month}/${year}`
}

function dismissKey(dueDate: string): string {
  return `medstock_billing_warning_dismissed_${dueDate}`
}

/**
 * Non-blocking "payment coming due" popup. Shown by BillingGate for up to WARNING_DAYS_BEFORE_DUE
 * days before the due date. Dismissal is keyed by dueDate (not "today") in sessionStorage, so it
 * won't re-nag within the same browser session for this cycle, but reappears fresh next cycle.
 * Overlay mechanics copied from components/ui/DocInfoTrigger.tsx.
 */
export function BillingWarningModal({ dueDate, daysUntilDue }: { dueDate: string; daysUntilDue: number }) {
  const [isOpen, setIsOpen] = useState(false)

  useEffect(() => {
    try {
      if (sessionStorage.getItem(dismissKey(dueDate)) !== '1') {
        setIsOpen(true)
      }
    } catch {
      setIsOpen(true)
    }
  }, [dueDate])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) dismiss()
    }
    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown)
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = ''
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen])

  function dismiss() {
    try {
      sessionStorage.setItem(dismissKey(dueDate), '1')
    } catch {
      // sessionStorage indisponível (ex.: navegação privada) — apenas fecha sem persistir.
    }
    setIsOpen(false)
  }

  async function handlePayNow() {
    try {
      const res = await fetch('/api/billing/checkout', { method: 'POST' })
      const data = (await res.json()) as { url?: string; message?: string }
      if (!res.ok || !data.url) {
        throw new Error(data.message || 'Não foi possível iniciar o pagamento.')
      }
      window.location.href = data.url
    } catch {
      // Falha silenciosa: o usuário ainda vê a tela bloqueada normalmente quando vencer.
    }
  }

  if (!isOpen) return null

  const dueInWords = daysUntilDue <= 0 ? 'hoje' : daysUntilDue === 1 ? 'em 1 dia' : `em ${daysUntilDue} dias`

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/50 backdrop-blur-sm animate-in fade-in"
      onClick={dismiss}
    >
      <div
        className="relative w-full max-w-md bg-sap-canvas rounded-sap-lg shadow-2xl border border-sap-hairline overflow-hidden text-sap-ink-body animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="billing-warning-title"
      >
        <div className="p-4 sm:p-5 bg-sap-chrome border-b border-sap-hairline flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-full bg-sap-band-blue text-sap-primary flex items-center justify-center shrink-0 border border-sap-primary/20">
              <CalendarClock className="h-4 w-4" />
            </div>
            <h3 id="billing-warning-title" className="text-base font-bold text-sap-ink leading-tight">
              Mensalidade vencendo {dueInWords}
            </h3>
          </div>
          <button
            type="button"
            onClick={dismiss}
            className="p-1.5 rounded-full hover:bg-sap-hairline/60 text-sap-ink-meta hover:text-sap-ink transition-colors"
            aria-label="Fechar aviso"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 text-sm">
          <p className="text-sap-ink-body leading-relaxed">
            Sua mensalidade de manutenção do MedStock BI (<strong>R$ 95,00</strong>) vence em{' '}
            <strong>{formatDueDateBr(dueDate)}</strong>. Pague agora para evitar interrupção do acesso.
          </p>

          <button
            type="button"
            onClick={handlePayNow}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-sap bg-sap-primary text-sap-on-primary text-sm font-medium hover:bg-sap-primary-deep transition-colors"
          >
            <CreditCard className="h-4 w-4" />
            Pagar agora
          </button>
        </div>
      </div>
    </div>
  )
}
