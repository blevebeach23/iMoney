import { MonthlyBalance } from "@/components/dashboard/monthly-overview";
import { MonthlyCategoryChart } from "@/components/dashboard/monthly-category-chart";
import { synchronizeFinancialAutomation } from "@/services/automation/financial-automation-service";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { calculateCategoryAggregates } from "@/lib/calculations/category-aggregates";
import { formatMonthLabel, monthRangeFromYearMonth } from "@/lib/calculations/dates";
import { calculateMonthlySummary } from "@/lib/calculations/monthly-summary";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getMovementCategoryInfo, getMonthlyMovements } from "@/services/movements/movement-service";

export const dynamic = "force-dynamic";

export default async function MonthDetailPage({ params }: Readonly<{ params: { month: string } }>) {
  if (!/^\d{4}-\d{2}$/.test(params.month)) {
    notFound();
  }

  const supabase = createServerSupabaseClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  await synchronizeFinancialAutomation(supabase, user.id);

  const range = monthRangeFromYearMonth(params.month);
  const [movements, categoryInfo] = await Promise.all([
    getMonthlyMovements(supabase, user.id, range.monthStart, range.monthEnd),
    getMovementCategoryInfo(supabase, user.id, { includeHouseholds: true })
  ]);
  const summary = calculateMonthlySummary(movements);
  const aggregates = calculateCategoryAggregates(movements, categoryInfo);

  return (
    <main className="mx-auto min-h-dvh max-w-md px-4 pb-24 pt-6">
      <header className="mb-6">
        <p className="text-sm font-semibold text-primary">Mese</p>
        <h1 className="mt-2 text-3xl font-bold tracking-normal text-foreground">{formatMonthLabel(range.monthStart)}</h1>
      </header>
      <MonthlyBalance summary={summary} />
      <MonthlyCategoryChart totals={aggregates} />
      <Link href={`/movements?period=${params.month}`} className="mt-6 flex min-h-11 items-center justify-center rounded-md bg-primary px-4 text-sm font-semibold text-white">
        Apri movimenti del mese
      </Link>
    </main>
  );
}
