import type { Movement } from "@/types/domain";
import { formatMoney, toDecimal } from "./money";

export function calculateProgressPercentage(amount: string, target: string): number {
  const limit = toDecimal(target);
  const balance = toDecimal(amount);
  return limit.gt(0) && balance.gt(0) ? balance.dividedBy(limit).times(100).toNumber() : 0;
}

export function calculateMonthlyCardSpending(movements: readonly Movement[]): Map<string, string> {
  const totals = new Map<string, ReturnType<typeof toDecimal>>();

  for (const movement of movements) {
    if (movement.deletedAt !== null || !movement.accountId || movement.type === "income") {
      continue;
    }

    const total = totals.get(movement.accountId) ?? toDecimal(0);
    totals.set(movement.accountId, movement.type === "expense" ? total.plus(movement.amount) : total.minus(movement.amount));
  }

  return new Map([...totals].map(([id, total]) => [id, formatMoney(total.lt(0) ? 0 : total)]));
}
