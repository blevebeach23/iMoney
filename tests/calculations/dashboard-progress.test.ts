import { describe, expect, it } from "vitest";
import { calculateMonthlyCardSpending, calculateProgressPercentage } from "@/lib/calculations/dashboard-progress";
import { calculateMonthlySummary } from "@/lib/calculations/monthly-summary";
import type { Movement } from "@/types/domain";

function movement(type: Movement["type"], amount: string, overrides: Partial<Movement> = {}): Movement {
  return {
    id: "movement",
    ownerUserId: "owner",
    householdId: null,
    accountId: "card",
    fundId: null,
    categoryId: "category",
    type,
    amount,
    occurredOn: "2026-11-10",
    description: "",
    notes: "",
    isSharedWithHousehold: false,
    reimbursementForMovementId: null,
    importBatchId: null,
    deletedAt: null,
    createdBy: null,
    updatedBy: null,
    ...overrides
  };
}

describe("monthly dashboard", () => {
  it("combines the owner's shared expenses and reimbursements with private income", () => {
    expect(calculateMonthlySummary([
      movement("income", "500.10"),
      movement("expense", "200.20", { isSharedWithHousehold: true, householdId: "family" }),
      movement("reimbursement", "20.05", { isSharedWithHousehold: true, householdId: "family" })
    ])).toEqual({ income: "500.10", grossExpenses: "200.20", reimbursements: "20.05", netExpenses: "180.15", economicBalance: "319.95" });
  });

  it("uses net purchases on each card, including known future purchases", () => {
    const spending = calculateMonthlyCardSpending([
      movement("expense", "70.10"),
      movement("expense", "40.20", { occurredOn: "2026-11-30" }),
      movement("reimbursement", "10.24"),
      movement("income", "500"),
      movement("expense", "100", { deletedAt: "2026-11-11" }),
      movement("reimbursement", "10", { accountId: "other-card" }),
      movement("expense", "50", { accountId: null, fundId: "fund" })
    ]);

    expect(spending.get("card")).toBe("100.06");
    expect(spending.get("other-card")).toBe("0.00");
    expect(calculateProgressPercentage(spending.get("card")!, "50.00")).toBeCloseTo(200.12);
    expect(calculateProgressPercentage("25.05", "100.20")).toBe(25);
  });
});
