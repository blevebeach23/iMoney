import { readAllPages } from "@/services/read-all-pages";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Movement } from "@/types/domain";
import type { MovementCategoryInfo } from "@/lib/calculations/category-aggregates";
import type { MovementFormInput } from "@/lib/movements/validation";

type MovementRow = Record<string, unknown>;

export interface MovementFilters {
  period?: string;
  type?: "all" | Movement["type"] | "transfer";
  macroCategoryId?: string;
  categoryId?: string;
  containerId?: string;
  reimbursement?: "all" | "yes" | "no";
  shared?: "all" | "yes" | "no";
}

export interface MovementListItem extends Movement {
  accountName: string | null;
  authorName?: string;
  categoryName: string;
  fundName: string | null;
  macroCategoryName: string;
}

export async function getMovements(supabase: SupabaseClient, userId: string, filters: MovementFilters = {}): Promise<MovementListItem[]> {
  if (filters.type === "transfer") {
    return [];
  }

  let query = supabase
    .from("movements")
    .select("*, categories(name, macro_categories(id, name)), accounts(name), funds(name)")
    .eq("owner_user_id", userId)
    .is("deleted_at", null)
    .order("occurred_on", { ascending: false })
    .order("created_at", { ascending: false });

  if (filters.period) {
    const [year, month] = filters.period.split("-");
    if (year && month) {
      query = query.gte("occurred_on", `${year}-${month}-01`).lte("occurred_on", new Date(Number(year), Number(month), 0).toISOString().slice(0, 10));
    }
  }

  if (filters.type && filters.type !== "all") {
    query = query.eq("type", filters.type);
  }

  if (filters.categoryId) {
    query = query.eq("category_id", filters.categoryId);
  }

  if (filters.containerId?.startsWith("account:")) {
    query = query.eq("account_id", filters.containerId.slice("account:".length));
  }

  if (filters.containerId?.startsWith("fund:")) {
    query = query.eq("fund_id", filters.containerId.slice("fund:".length));
  }

  if (filters.reimbursement === "yes") {
    query = query.eq("type", "reimbursement");
  } else if (filters.reimbursement === "no") {
    query = query.neq("type", "reimbursement");
  }

  if (filters.shared === "yes") {
    query = query.eq("shared_with_family", true);
  } else if (filters.shared === "no") {
    query = query.eq("shared_with_family", false);
  }

  const { data, error } = await query;

  if (error) {
    throw error;
  }

  return (data ?? [])
    .map(mapMovementListRow)
    .filter((movement) => !filters.macroCategoryId || String(asRecord(movement.rawCategory?.macro_categories)?.id ?? "") === filters.macroCategoryId)
    .map(stripRawCategory);
}

export async function getMonthlyMovements(
  supabase: SupabaseClient,
  userId: string,
  monthStart: string,
  monthEnd: string
): Promise<Movement[]> {
  const data = await readAllPages<MovementRow>((from, to) => supabase
    .from("movements")
    .select("*")
    .eq("owner_user_id", userId)
    .is("deleted_at", null)
    .gte("occurred_on", monthStart)
    .lte("occurred_on", monthEnd)
    .order("occurred_on", { ascending: false })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(from, to));

  return (data ?? []).map(mapMovementRow);
}

export async function getMovementsBetween(
  supabase: SupabaseClient,
  userId: string,
  startDate: string,
  endDate: string
): Promise<Movement[]> {
  const data = await readAllPages<MovementRow>((from, to) => supabase
    .from("movements")
    .select("*")
    .eq("owner_user_id", userId)
    .is("deleted_at", null)
    .gte("occurred_on", startDate)
    .lte("occurred_on", endDate)
    .order("occurred_on", { ascending: false })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(from, to));

  return (data ?? []).map(mapMovementRow);
}

export async function getSharedHouseholdMovements(
  supabase: SupabaseClient,
  householdId: string,
  monthStart?: string,
  monthEnd?: string
): Promise<MovementListItem[]> {
  let query = supabase
    .from("movements")
    .select("*, categories(name, macro_categories(id, name)), accounts(name), funds(name), profiles!movements_owner_user_id_fkey(full_name)")
    .eq("household_id", householdId)
    .eq("shared_with_family", true)
    .is("deleted_at", null)
    .order("occurred_on", { ascending: false })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });

  if (monthStart && monthEnd) {
    query = query.gte("occurred_on", monthStart).lte("occurred_on", monthEnd);
  }

  const data = await readAllPages<MovementRow>((from, to) => query.range(from, to));
  return data.map(mapMovementListRow).map(stripRawCategory);
}

export async function getSharedHouseholdMovementsBetween(
  supabase: SupabaseClient,
  householdId: string,
  startDate: string,
  endDate: string
): Promise<Movement[]> {
  const data = await readAllPages<MovementRow>((from, to) => supabase
    .from("movements")
    .select("*")
    .eq("household_id", householdId)
    .eq("shared_with_family", true)
    .is("deleted_at", null)
    .gte("occurred_on", startDate)
    .lte("occurred_on", endDate)
    .order("occurred_on", { ascending: false })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(from, to));

  return data.map(mapMovementRow);
}

export async function getMovementsUntil(supabase: SupabaseClient, userId: string, cutoffDate: string): Promise<Movement[]> {
  const data = await readAllPages<MovementRow>((from, to) => supabase
    .from("movements")
    .select("*")
    .eq("owner_user_id", userId)
    .is("deleted_at", null)
    .lte("occurred_on", cutoffDate)
    .order("occurred_on", { ascending: false })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(from, to));

  return (data ?? []).map(mapMovementRow);
}

export async function getMovementCategoryInfo(
  supabase: SupabaseClient,
  userId: string,
  scope: { householdId?: string; includeHouseholds?: boolean } = {}
): Promise<Map<string, MovementCategoryInfo>> {
  let query = supabase.from("macro_categories").select("id, name, categories(id, name)");
  if (scope.householdId) query = query.eq("household_id", scope.householdId);
  else if (scope.includeHouseholds) query = query.or(`owner_user_id.eq.${userId},household_id.not.is.null`);
  else query = query.eq("owner_user_id", userId);
  const { data, error } = await query;
  if (error) throw error;

  const map = new Map<string, MovementCategoryInfo>();

  for (const macro of data ?? []) {
    const macroRow = asRecord(macro);
    const categories = Array.isArray(macroRow?.categories) ? macroRow.categories : [];
    for (const category of categories) {
      const categoryRow = asRecord(category);
      if (!categoryRow?.id) {
        continue;
      }

      map.set(String(categoryRow.id), {
        categoryId: String(categoryRow.id),
        categoryName: String(categoryRow.name ?? ""),
        macroCategoryId: String(macroRow?.id ?? ""),
        macroCategoryName: String(macroRow?.name ?? "")
      });
    }
  }

  return map;
}

export async function getMovementById(supabase: SupabaseClient, userId: string, movementId: string): Promise<MovementListItem | null> {
  const { data, error } = await supabase
    .from("movements")
    .select("*, categories(name, macro_categories(id, name)), accounts(name), funds(name)")
    .eq("id", movementId)
    .eq("owner_user_id", userId)
    .is("deleted_at", null)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data ? stripRawCategory(mapMovementListRow(data)) : null;
}

export async function getSharedHouseholdMovementById(supabase: SupabaseClient, movementId: string): Promise<MovementListItem | null> {
  const { data, error } = await supabase
    .from("movements")
    .select("*, categories(name, macro_categories(id, name)), accounts(name), funds(name), profiles!movements_owner_user_id_fkey(full_name)")
    .eq("id", movementId)
    .eq("shared_with_family", true)
    .is("deleted_at", null)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data ? stripRawCategory(mapMovementListRow(data)) : null;
}

export async function createMovement(supabase: SupabaseClient, userId: string, input: MovementFormInput) {
  const { data, error } = await supabase
    .from("movements")
    .insert(toMovementPayload(userId, input, true))
    .select("*, categories(name, macro_categories(id, name)), accounts(name), funds(name)")
    .single();

  if (error) {
    throw error;
  }

  return stripRawCategory(mapMovementListRow(data));
}

export async function createMovementBatch(supabase: SupabaseClient, userId: string, inputs: MovementFormInput[]) {
  if (inputs.length === 0) {
    return [];
  }

  const { data, error } = await supabase
    .from("movements")
    .insert(inputs.map((input) => toMovementPayload(userId, input, true)))
    .select("*, categories(name, macro_categories(id, name)), accounts(name), funds(name)");

  if (error) {
    throw error;
  }

  return (data ?? []).map(mapMovementListRow).map(stripRawCategory);
}

export async function updateMovement(supabase: SupabaseClient, userId: string, input: MovementFormInput & { id: string }) {
  const existing = await getMovementById(supabase, userId, input.id);
  if (existing?.fixedExpenseId) {
    throw new Error("Le occorrenze ricorrenti si modificano dalla ricorrenza madre");
  }

  const { data, error } = await supabase
    .from("movements")
    .update(toMovementPayload(userId, input, false))
    .eq("id", input.id)
    .eq("owner_user_id", userId)
    .is("deleted_at", null)
    .select("*, categories(name, macro_categories(id, name)), accounts(name), funds(name)")
    .single();

  if (error) {
    throw error;
  }

  return stripRawCategory(mapMovementListRow(data));
}

export async function softDeleteMovement(supabase: SupabaseClient, userId: string, movementId: string) {
  const existing = await getMovementById(supabase, userId, movementId);
  if (existing?.fixedExpenseId) {
    throw new Error("Le occorrenze ricorrenti si eliminano dalla ricorrenza madre");
  }

  const { error } = await supabase
    .from("movements")
    .update({ deleted_at: new Date().toISOString(), updated_by: userId })
    .eq("id", movementId)
    .eq("owner_user_id", userId)
    .is("deleted_at", null);

  if (error) {
    throw error;
  }
}

export async function softDeleteMovementBatch(supabase: SupabaseClient, userId: string, movementIds: string[]) {
  if (movementIds.length === 0) {
    return;
  }

  const { data: recurringRows, error: recurringError } = await supabase
    .from("movements")
    .select("id")
    .in("id", movementIds)
    .eq("owner_user_id", userId)
    .is("deleted_at", null)
    .not("fixed_expense_id", "is", null);

  if (recurringError) {
    throw recurringError;
  }

  if ((recurringRows ?? []).length > 0) {
    throw new Error("La selezione contiene occorrenze ricorrenti: apri la ricorrenza madre");
  }

  const { error } = await supabase
    .from("movements")
    .update({ deleted_at: new Date().toISOString(), updated_by: userId })
    .in("id", movementIds)
    .eq("owner_user_id", userId)
    .is("deleted_at", null);

  if (error) {
    throw error;
  }
}

export async function duplicateMovement(supabase: SupabaseClient, userId: string, movementId: string) {
  const original = await getMovementById(supabase, userId, movementId);

  if (!original) {
    throw new Error("Movimento non trovato");
  }

  await createMovement(supabase, userId, buildDuplicateInput(original));
}

export function buildDuplicateInput(original: Movement): MovementFormInput {
  return {
    occurredOn: new Date().toISOString().slice(0, 10),
    description: original.description,
    categoryId: String(original.categoryId),
    type: original.type === "reimbursement" ? "income" : original.type,
    amount: original.amount,
    accountId: original.accountId,
    fundId: original.fundId,
    containerId: original.accountId ? `account:${original.accountId}` : `fund:${original.fundId}`,
    isReimbursement: original.type === "reimbursement",
    reimbursementForMovementId: original.reimbursementForMovementId,
    sharedWithFamily: original.isSharedWithHousehold,
    householdId: original.householdId,
    notes: original.notes
  };
}

function toMovementPayload(userId: string, input: MovementFormInput, isCreate: boolean) {
  return {
    owner_user_id: userId,
    household_id: input.sharedWithFamily ? input.householdId : null,
    account_id: input.accountId,
    fund_id: input.fundId,
    category_id: input.categoryId,
    type: input.isReimbursement ? "reimbursement" : input.type,
    amount: input.amount,
    occurred_on: input.occurredOn,
    description: input.description,
    shared_with_family: input.sharedWithFamily,
    reimbursement_for_movement_id: input.isReimbursement ? input.reimbursementForMovementId : null,
    notes: input.notes,
    created_by: isCreate ? userId : undefined,
    updated_by: userId
  };
}

function mapMovementListRow(row: MovementRow): MovementListItem & { rawCategory?: MovementRow } {
  const category = asRecord(row.categories);
  const macro = asRecord(category?.macro_categories);
  const account = asRecord(row.accounts);
  const fund = asRecord(row.funds);
  const profile = asRecord(row.profiles);

  return {
    ...mapMovementRow(row),
    accountName: account?.name ? String(account.name) : null,
    authorName: profile?.full_name ? String(profile.full_name) : undefined,
    categoryName: String(category?.name ?? "Senza categoria"),
    fundName: fund?.name ? String(fund.name) : null,
    macroCategoryName: String(macro?.name ?? ""),
    rawCategory: category ?? undefined
  };
}

function stripRawCategory(item: MovementListItem & { rawCategory?: MovementRow }): MovementListItem {
  const { rawCategory: _rawCategory, ...movement } = item;
  return movement;
}

function mapMovementRow(row: MovementRow): Movement {
  return {
    id: String(row.id),
    ownerUserId: String(row.owner_user_id),
    householdId: row.household_id ? String(row.household_id) : null,
    accountId: row.account_id ? String(row.account_id) : null,
    fundId: row.fund_id ? String(row.fund_id) : null,
    categoryId: row.category_id ? String(row.category_id) : null,
    type: row.type as Movement["type"],
    amount: String(row.amount),
    occurredOn: String(row.occurred_on),
    description: String(row.description ?? ""),
    notes: String(row.notes ?? ""),
    isSharedWithHousehold: Boolean(row.shared_with_family),
    reimbursementForMovementId: row.reimbursement_for_movement_id ? String(row.reimbursement_for_movement_id) : null,
    importBatchId: row.import_batch_id ? String(row.import_batch_id) : null,
    fixedExpenseId: row.fixed_expense_id ? String(row.fixed_expense_id) : null,
    deletedAt: row.deleted_at ? String(row.deleted_at) : null,
    createdBy: row.created_by ? String(row.created_by) : null,
    createdAt: row.created_at ? String(row.created_at) : null,
    updatedBy: row.updated_by ? String(row.updated_by) : null
  };
}

function asRecord(value: unknown): MovementRow | null {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as MovementRow;
  }

  return null;
}
