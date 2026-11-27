import { ProgressBar } from "@/components/ui/progress-bar";
import type { BudgetUsage } from "@/lib/calculations/budget";

export function BudgetProgress({ usage }: Readonly<{ usage: BudgetUsage }>) {
  return (
    <div className="space-y-2">
      <ProgressBar label="Avanzamento del budget" percentage={usage.usedPercentage} warning />
      <div className="flex items-center justify-between text-xs font-semibold text-zinc-500">
        <span>{Math.round(usage.usedPercentage)}%</span>
        <span>Residuo EUR {usage.remaining}</span>
      </div>
    </div>
  );
}
