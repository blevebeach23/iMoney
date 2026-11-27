import { CurrentAvailability } from "./current-availability";
import type { LiquidityForecastEvent, LiquiditySummary } from "@/lib/calculations/liquidity";
import { CalendarDays, WalletCards, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { AnnualTrendPoint } from "@/lib/calculations/annual-trend";
import type { BudgetReport } from "@/lib/calculations/budget";
import type { calculateCategoryAggregates } from "@/lib/calculations/category-aggregates";
import type { FinancialBalances } from "@/lib/calculations/balances";
import type { CreditCardForecast } from "@/lib/calculations/credit-card-settlements";
import { calculateMonthlySummary } from "@/lib/calculations/monthly-summary";
import type { MonthlySummary, Movement } from "@/types/domain";
import { ProgressBar } from "@/components/ui/progress-bar";
import { MonthlyBalance, MonthlyBudget } from "./monthly-overview";
import { MonthlyCategoryChart } from "./monthly-category-chart";

const sampleMovements: Movement[] = [
  {
    id: "1",
    ownerUserId: "demo",
    householdId: null,
    accountId: "bank",
    fundId: null,
    categoryId: "salary",
    type: "income",
    amount: "2450.00",
    occurredOn: "2026-08-01",
    description: "Stipendio",
    notes: "",
    isSharedWithHousehold: false,
    reimbursementForMovementId: null,
    importBatchId: null,
    deletedAt: null,
    createdBy: null,
    updatedBy: null
  },
  {
    id: "2",
    ownerUserId: "demo",
    householdId: "family",
    accountId: "credit-card",
    fundId: null,
    categoryId: "groceries",
    type: "expense",
    amount: "410.00",
    occurredOn: "2026-08-15",
    description: "Spesa e casa",
    notes: "",
    isSharedWithHousehold: true,
    reimbursementForMovementId: null,
    importBatchId: null,
    deletedAt: null,
    createdBy: null,
    updatedBy: null
  },
  {
    id: "3",
    ownerUserId: "demo",
    householdId: "family",
    accountId: "bank",
    fundId: null,
    categoryId: "nursery",
    type: "expense",
    amount: "500.00",
    occurredOn: "2026-08-20",
    description: "Asilo",
    notes: "",
    isSharedWithHousehold: true,
    reimbursementForMovementId: null,
    importBatchId: null,
    deletedAt: null,
    createdBy: null,
    updatedBy: null
  },
  {
    id: "4",
    ownerUserId: "demo",
    householdId: "family",
    accountId: "bank",
    fundId: null,
    categoryId: "nursery",
    type: "reimbursement",
    amount: "300.00",
    occurredOn: "2026-08-28",
    description: "Rimborso regione",
    notes: "",
    isSharedWithHousehold: true,
    reimbursementForMovementId: "3",
    importBatchId: null,
    deletedAt: null,
    createdBy: null,
    updatedBy: null
  }
];

interface DashboardPreviewProps {
  includePrivate?: boolean;
  showPrivateToggle?: boolean;
  categoryAggregates: ReturnType<typeof calculateCategoryAggregates>;
  cardLimits: Array<{ id: string; name: string; used: string; limit: string; percentage: number }>;
  fundProgress: Array<{ id: string; name: string; balance: string; targetAmount: string | null; percentage: number }>;
  liquidity?: LiquiditySummary;
  liquidityEvents?: LiquidityForecastEvent[];
  annualTrend?: AnnualTrendPoint[];
  balances?: FinancialBalances;
  budgetReport?: BudgetReport;
  creditCardForecasts?: CreditCardForecast[];
  monthLabel?: string;
  selectedMonth?: string;
  summary?: MonthlySummary;
  upcomingMovements?: Movement[];
  userName?: string;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("it-IT", { day: "2-digit", month: "short" }).format(new Date(`${value}T00:00:00`));
}

function movementSign(type: Movement["type"]) {
  return type === "expense" ? "-" : "+";
}

export function DashboardPreview({
  includePrivate = false,
  showPrivateToggle = false,
  categoryAggregates,
  cardLimits,
  fundProgress,
  liquidity,
  liquidityEvents = [],
  annualTrend = [],
  balances,
  budgetReport,
  creditCardForecasts = [],
  monthLabel = "Agosto 2026",
  selectedMonth = "2026-08",
  summary,
  upcomingMovements = [],
  userName = "Utente"
}: DashboardPreviewProps) {
  const monthlySummary = summary ?? calculateMonthlySummary(sampleMovements);
  const creditCardRows = balances?.creditCardsDue ?? [];
  const forecastRows = balances?.forecastMonthEnd ?? [];

  return (
    <main className="mx-auto min-h-dvh max-w-md px-4 pb-24 pt-5">
      <header className="pr-28">
        <div>
          <Link href={`/months/${selectedMonth}`} className="text-sm font-medium text-primary">
            {monthLabel}
          </Link>
          <h1 className="mt-1 text-3xl font-bold tracking-normal text-foreground">Rendiconto {userName}</h1>
        </div>
      </header>

      <form className="mt-5 flex items-end gap-3">
        <label className="flex-1">
          <span className="text-sm font-semibold text-foreground">Mese</span>
          {includePrivate && <input type="hidden" name="includePrivate" value="1" />}
          <input name="month" type="month" defaultValue={selectedMonth} className="mt-2 h-11 w-full rounded-md border border-border bg-white px-3" />
        </label>
        <button type="submit" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-white">
          <CalendarDays aria-hidden className="h-4 w-4" />
          Apri
        </button>
      </form>

      {liquidity && <CurrentAvailability summary={liquidity} cards={creditCardRows} forecasts={creditCardForecasts} />}

      <MonthlyBalance summary={monthlySummary} />
      <MonthlyBudget general={budgetReport?.general ?? null} href={`/budgets/${selectedMonth.replace("-", "/")}`} />
      <MonthlyCategoryChart totals={categoryAggregates} />

      <section className="mt-6 space-y-3">
        <h2 className="text-lg font-semibold text-foreground">Previsione di liquidità</h2>
        {liquidity && (
          <>
            <p className="text-sm text-zinc-600">Liquidità netta attuale: EUR {liquidity.liquidity}</p>
            <p className="text-lg font-bold tabular-nums">Liquidità netta prevista a fine {monthLabel}: EUR {liquidity.forecast}</p>
            <p className="text-xs text-zinc-600">Include saldi negativi, operazioni future e addebiti automatici carta entro il mese selezionato. Il debito carta con pagamento successivo resta separato.</p>
          </>
        )}
        {liquidityEvents.map((event) => (
          <div key={event.id} className="flex justify-between gap-3 rounded-md border border-border bg-white p-3 text-sm">
            <div className="min-w-0">
              <p className="font-semibold">{formatDate(event.date)}</p>
              <p className="break-words text-zinc-600">{event.description}</p>
            </div>
            <span className="shrink-0 font-semibold tabular-nums">EUR {event.effect}</span>
          </div>
        ))}
        {forecastRows.map((item) => (
          <BalanceRow key={item.id} icon={WalletCards} label={`${item.name} previsto fine mese`} value={item.balance} />
        ))}

      </section>

      {cardLimits.length > 0 && (
        <section className="mt-6 space-y-3">
          <h2 className="text-lg font-semibold text-foreground">Limiti operativi delle carte</h2>
          {cardLimits.map((card) => (
            <article key={card.id} className="space-y-2 rounded-md border border-border bg-white p-4 shadow-panel">
              <h3 className="font-semibold">{card.name}</h3>
              <p className="text-sm tabular-nums text-zinc-600">EUR {card.used} / EUR {card.limit} · {Math.round(card.percentage)}%</p>
              <ProgressBar label={`Limite mensile di ${card.name}`} percentage={card.percentage} warning />
            </article>
          ))}
        </section>
      )}

      {creditCardForecasts.length > 0 && (
        <section className="mt-6 space-y-3">
          <h2 className="text-lg font-semibold text-foreground">Carte di credito</h2>
          {creditCardForecasts.map((forecast) => (
            <article key={`${forecast.accountId}:${forecast.cycleEndOn}`} className="rounded-md border border-border bg-white p-4 shadow-panel">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-bold">Carta di credito {forecast.accountName}</h3>
                  <p className="mt-1 text-sm text-zinc-600">Addebito su {forecast.settlementAccountName}</p>
                </div>
                <span className="rounded-md bg-zinc-100 px-2 py-1 text-xs font-semibold">{forecast.automaticSettlement ? "Automatico" : "Manuale"}</span>
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-zinc-500">Da addebitare</dt>
                  <dd className="font-semibold tabular-nums">EUR {forecast.amountDue}</dd>
                </div>
                <div>
                  <dt className="text-zinc-500">Prossimo addebito</dt>
                  <dd className="font-semibold">{formatDate(forecast.paymentOn)}</dd>
                </div>
                <div>
                  <dt className="text-zinc-500">Ciclo</dt>
                  <dd className="font-semibold">{formatDate(forecast.cycleStartOn)} - {formatDate(forecast.cycleEndOn)}</dd>
                </div>
              </dl>
              {forecast.insufficientFunds && (
                <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800">
                  Fondi insufficienti per il prossimo addebito della carta di credito {forecast.accountName}: mancano EUR {forecast.missingAmount}
                </p>
              )}
            </article>
          ))}
        </section>
      )}

      <section className="mt-6 space-y-3">
        <h2 className="text-lg font-semibold text-foreground">Fondi principali</h2>
        {fundProgress.slice(0, 4).map((fund) => (
          <Link key={fund.id} href={`/funds/${fund.id}`} className="block space-y-2 rounded-md border border-border bg-white p-4 shadow-panel">
            <span className="flex justify-between gap-3">
              <span className="font-medium">{fund.name}</span>
              <span className="font-semibold tabular-nums">EUR {fund.balance}</span>
            </span>
            {fund.targetAmount && (
              <>
                <ProgressBar label={`Obiettivo di ${fund.name}`} percentage={fund.percentage} />
                <span className="block text-xs font-semibold text-zinc-600">Obiettivo EUR {fund.targetAmount} · {Math.round(fund.percentage)}%</span>
              </>
            )}
          </Link>
        ))}
      </section>

      <section className="mt-6 space-y-3">
        <h2 className="text-lg font-semibold text-foreground">Prossimi movimenti</h2>
        {showPrivateToggle && (
          <Link href={`/?month=${selectedMonth}${includePrivate ? "" : "&includePrivate=1"}`} scroll={false} className="flex min-h-11 items-center justify-center rounded-md border border-border px-3 text-sm font-semibold">
            {includePrivate ? "Nascondi i movimenti non condivisi" : "Mostra tutti i miei movimenti"}
          </Link>
        )}
        {upcomingMovements.length === 0 ? (
          <p className="rounded-md border border-dashed border-border bg-white p-4 text-sm text-zinc-600">Nessun movimento futuro nel mese selezionato.</p>
        ) : (
          upcomingMovements.map((movement) => (
            <Link key={movement.id} href={`/movements/${movement.id}`} className="flex min-h-14 items-center justify-between rounded-md border border-border bg-white px-4 shadow-panel">
              <span>
                <span className="block text-sm font-semibold text-zinc-500">{formatDate(movement.occurredOn)}</span>
                <span className="block font-medium">{movement.description}</span>
              </span>
              <span className={`font-semibold tabular-nums ${movement.type === "expense" ? "text-red-700" : "text-emerald-700"}`}>
                {movementSign(movement.type)}EUR {movement.amount}
              </span>
            </Link>
          ))
        )}
      </section>

      {annualTrend.length > 0 && (
        <section className="mt-6 space-y-3">
          <h2 className="text-lg font-semibold text-foreground">Andamento annuale</h2>
          <div className="rounded-md border border-border bg-white p-4 shadow-panel">
            <div className="flex h-32 items-end gap-1">
              {annualTrend.map((point) => (
                <div key={point.month} className="flex flex-1 flex-col items-center gap-2">
                  <div className="flex h-24 w-full items-end justify-center">
                    <div
                      className={`w-full max-w-5 rounded-t-sm ${Number(point.netFlow) >= 0 ? "bg-emerald-500" : "bg-red-500"}`}
                      style={{ height: `${Math.max(4, point.barValue)}%` }}
                      title={`EUR ${point.netFlow}`}
                    />
                  </div>
                  <span className="text-[10px] font-semibold uppercase text-zinc-500">{point.label}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </main>
  );
}

function BalanceRow({
  icon: Icon,
  label,
  value
}: Readonly<{
  icon: LucideIcon;
  label: string;
  value: string;
}>) {
  return (
    <div className="flex min-h-16 items-center justify-between gap-3 rounded-md border border-border bg-white px-4 shadow-panel">
      <div className="flex items-center gap-3">
        <Icon aria-hidden className="h-5 w-5 shrink-0 text-primary" />
        <span className="font-medium">{label}</span>
      </div>
      <span className="font-semibold tabular-nums">EUR {value}</span>
    </div>
  );
}
