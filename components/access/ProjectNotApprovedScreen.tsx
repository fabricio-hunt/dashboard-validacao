import { Ban } from 'lucide-react'

/**
 * Permanent full-page block: the client did not approve the project, so no view in the app
 * should render. Wired directly into app/layout.tsx in place of BillingGate — there is no
 * bypass/toggle by design, this isn't a transient state like an overdue payment.
 */
export function ProjectNotApprovedScreen() {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-sap-canvas">
      <div className="w-full max-w-md bg-sap-canvas rounded-sap-lg shadow-2xl border border-sap-hairline overflow-hidden text-sap-ink-body">
        <div className="p-5 bg-sap-chrome border-b border-sap-hairline flex items-center gap-3">
          <div className="h-10 w-10 rounded-full bg-red-100 text-red-700 flex items-center justify-center shrink-0 border border-red-300">
            <Ban className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-sap-primary">MedStock BI</span>
            <h1 className="text-base font-bold text-sap-ink leading-tight">Access disabled</h1>
          </div>
        </div>

        <div className="p-5 sm:p-6">
          <p className="text-sap-ink-body leading-relaxed text-sm">The project was not approved by the client.</p>
        </div>
      </div>
    </div>
  )
}
