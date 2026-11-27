import { ChevronDown } from "lucide-react";
import { toDecimal } from "@/lib/calculations/money";
import type { calculateCategoryAggregates } from "@/lib/calculations/category-aggregates";

type CategoryTotals = ReturnType<typeof calculateCategoryAggregates>;

function buildBars<T extends { grossExpenses: string; reimbursements: string; netExpenses: string }>(rows: T[]) {
  const items = rows
    .filter((row) => toDecimal(row.grossExpenses).gt(0) || toDecimal(row.reimbursements).gt(0))
    .map((row) => ({ ...row, value: toDecimal(row.netExpenses) }))
    .sort((a, b) => b.value.comparedTo(a.value));
  const signed = items.some(({ value }) => value.isNegative());
  const scale = items.reduce((max, { value }) => value.abs().gt(max) ? value.abs() : max, toDecimal(0));
  return items.map((row) => ({
    ...row,
    signed,
    negative: row.value.isNegative(),
    width: scale.isZero() ? 0 : row.value.abs().dividedBy(scale).times(signed ? 50 : 100).toNumber()
  }));
}

function ExpenseBar({ width, signed, negative }: Readonly<{ width: number; signed: boolean; negative: boolean }>) {
  return (
    <span aria-hidden="true" className="relative block mt-2 h-2.5 overflow-hidden rounded-full bg-zinc-100">
      <span className={`absolute inset-y-0 rounded-full ${negative ? "bg-emerald-600" : "bg-primary"}`} style={{ width: `${width}%`, left: `${signed ? (negative ? 50 - width : 50) : 0}%` }} />
      {signed && <span className="absolute inset-y-0 left-1/2 border-l border-zinc-400" />}
    </span>
  );
}

export function MonthlyCategoryChart({ totals }: Readonly<{ totals: CategoryTotals }>) {
  const macros = buildBars(totals.macroCategories);

  return (
    <section className="mt-6 space-y-3">
      <h2 className="text-lg font-semibold text-foreground">Spese nette per macro-categoria</h2>
      {macros.length === 0 ? (
        <p className="rounded-md border border-dashed border-border bg-white p-4 text-sm text-zinc-600">Nessuna spesa o rimborso con categoria nel mese.</p>
      ) : (
        <div className="space-y-2 rounded-md border border-border bg-white p-3 shadow-panel">
          {macros.map((macro) => (
            <details key={macro.macroCategoryId} className="group rounded-md open:bg-zinc-50">
              <summary className="min-h-12 cursor-pointer list-none rounded-md px-2 py-2 text-sm focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
                <span className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 break-words font-semibold">{macro.macroCategoryName}</span>
                  <span className="shrink-0 font-semibold tabular-nums">EUR {macro.netExpenses}</span>
                  <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 text-primary group-open:rotate-180" />
                </span>
                <ExpenseBar {...macro} />
              </summary>
              <ul aria-label={`Categorie di ${macro.macroCategoryName}`} className="space-y-3 border-l-2 border-border px-3 pb-3 pt-2 text-sm">
                {buildBars(totals.categories.filter((category) => category.macroCategoryId === macro.macroCategoryId)).map((category) => (
                  <li key={category.categoryId}>
                    <div className="flex justify-between gap-2">
                      <span className="min-w-0 break-words">{category.categoryName}</span>
                      <span className="shrink-0 tabular-nums">EUR {category.netExpenses}</span>
                    </div>
                    <ExpenseBar {...category} />
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      )}
    </section>
  );
}
