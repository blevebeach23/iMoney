import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MonthlyBalance } from "@/components/dashboard/monthly-overview";
import { MonthlyCategoryChart } from "@/components/dashboard/monthly-category-chart";
import { calculateCategoryAggregates } from "@/lib/calculations/category-aggregates";
import type { Movement } from "@/types/domain";

beforeEach(() => vi.stubGlobal("React", React));
afterEach(() => vi.unstubAllGlobals());

describe("monthly dashboard sections", () => {
  it("puts the balance across both columns and orders the four amounts below it", () => {
    const html = renderToStaticMarkup(React.createElement(MonthlyBalance, {
      summary: { economicBalance: "-50.00", income: "100.00", netExpenses: "150.00", reimbursements: "20.00", grossExpenses: "170.00" }
    }));
    expect(html).toMatch(/col-span-2 text-center.*Bilancio.*text-red-700.*EUR -50.00.*Entrate.*Spese nette.*Rimborsi.*Spese lorde/);
  });

  it("renders category bars inside the expandable macro-category and keeps signed net amounts", () => {
    const movement: Movement = {
      id: "refund",
      ownerUserId: "owner",
      householdId: null,
      accountId: "bank",
      fundId: null,
      categoryId: "nursery",
      type: "reimbursement",
      amount: "20.00",
      occurredOn: "2026-11-10",
      description: "",
      notes: "",
      isSharedWithHousehold: false,
      reimbursementForMovementId: null,
      importBatchId: null,
      deletedAt: null,
      createdBy: null,
      updatedBy: null
    };
    const totals = calculateCategoryAggregates([movement], new Map([
      ["nursery", { macroCategoryId: "children", macroCategoryName: "Figli", categoryId: "nursery", categoryName: "Asilo" }]
    ]));
    const html = renderToStaticMarkup(React.createElement(MonthlyCategoryChart, { totals }));
    expect(html).toMatch(/<details.*<summary.*Figli.*EUR -20.00.*<\/summary>.*Categorie di Figli.*Asilo.*EUR -20.00.*<\/details>/);
  });
});
