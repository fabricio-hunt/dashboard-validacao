'use client'

import { useState } from 'react'
import { AlertTriangle, CreditCard, RefreshCw } from 'lucide-react'

function formatDueDateBr(iso: string): string {
  const [year, month, day] = iso.split('-')
  return `${day}/${month}/${year}`
}

/**
 * Replaces the entire dashboard (rendered by BillingGate instead of {children}) once the
 * maintenance payment is overdue. Visually a full page, not an overlay — there's nothing
 * underneath it to dim.
 */
export function BillingBlockedScreen({ dueDate }: { dueDate: string }) {
  const [isRedirecting, setIsRedirecting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  async function handlePayNow() {
    setErrorMessage(null)
    setIsRedirecting(true)
    try {
      const res = await fetch('/api/billing/checkout', { method: 'POST' })
      const data = (await res.json()) as { url?: string; message?: string }
      if (!res.ok || !data.url) {
        throw new Error(data.message || 'Não foi possível iniciar o pagamento.')
      }
      window.location.href = data.url
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Não foi possível iniciar o pagamento.')
      setIsRedirecting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-sap-canvas">
      <div className="w-full max-w-md bg-sap-canvas rounded-sap-lg shadow-2xl border border-sap-hairline overflow-hidden text-sap-ink-body">
        <div className="p-5 bg-sap-chrome border-b border-sap-hairline flex items-center gap-3">
          <div className="h-10 w-10 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 border border-amber-300">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-sap-primary">MedStock BI</span>
            <h1 className="text-base font-bold text-sap-ink leading-tight">Mensalidade pendente</h1>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-4 text-sm">
          <p className="text-sap-ink-body leading-relaxed">
            Olá! Para continuar usando o MedStock BI, finalize o pagamento da manutenção mensal (
            <strong>R$ 95,00</strong>), com vencimento em <strong>{formatDueDateBr(dueDate)}</strong>.
          </p>
          <p className="text-sap-ink-meta text-xs leading-relaxed">
            O acesso ao painel é liberado automaticamente assim que o pagamento é confirmado.
          </p>

          {errorMessage && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-sap p-2.5">{errorMessage}</p>
          )}

          <button
            type="button"
            onClick={handlePayNow}
            disabled={isRedirecting}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-sap bg-sap-primary text-sap-on-primary text-sm font-medium hover:bg-sap-primary-deep transition-colors disabled:opacity-60"
          >
            <CreditCard className="h-4 w-4" />
            {isRedirecting ? 'Redirecionando...' : 'Pagar agora'}
          </button>

          <button
            type="button"
            onClick={() => window.location.reload()}
            className="w-full inline-flex items-center justify-center gap-1.5 text-xs text-sap-ink-meta hover:text-sap-primary transition-colors"
          >
            <RefreshCw className="h-3 w-3" />
            Já pagou? Verificar novamente
          </button>
        </div>
      </div>
    </div>
  )
}
