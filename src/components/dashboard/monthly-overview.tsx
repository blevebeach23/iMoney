import Link from "next/link";
import { BudgetProgress } from "@/components/budgets/budget-progress";
import type { BudgetReport } from "@/lib/calculations/budget";
import type { MonthlySummary } from "@/types/domain";
import { StatTile } from "./stat-tile";

export function MonthlyBalance({ summary, label = "Bilancio" }: Readonly<{ summary: MonthlySummary; label?: string }>) {
  return (
    <section aria-label={label} className="mt-6 grid grid-cols-2 gap-3">
      <StatTile label={label} value={`EUR ${summary.economicBalance}`} tone={summary.economicBalance.startsWith("-") ? "negative" : "good"} className="col-span-2 text-center" />
      <StatTile label="Entrate" value={`EUR ${summary.income}`} tone="good" />
      <StatTile label="Spese nette" value={`EUR ${summary.netExpenses}`} />
      <StatTile label="Rimborsi" value={`EUR ${summary.reimbursements}`} />
      <StatTile label="Spese lorde" value={`EUR ${summary.grossExpenses}`} />
    </section>
  );
}

export function MonthlyBudget({ general, href, label = "Budget del mese" }: Readonly<{ general: BudgetReport["general"]; href: string; label?: string }>) {
  return (
    <Link href={href} className="mt-6 block rounded-md border border-border bg-white p-4 shadow-panel">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-foreground">{label}</h2>
          <p className="mt-1 text-sm tabular-nums text-zinc-600">
            {general ? `EUR ${general.usage.used} / EUR ${general.usage.budgetAmount}` : "Budget totale non impostato"}
          </p>
        </div>
        {!general && <span className="text-sm font-semibold text-primary">Apri</span>}
      </div>
      {general && <div className="mt-4"><BudgetProgress usage={general.usage} /></div>}
    </Link>
  );
}
