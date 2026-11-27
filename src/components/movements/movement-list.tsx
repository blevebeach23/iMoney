"use client";
import { categoryOptionsForScope } from "@/lib/categories/scope";

import Link from "next/link";
import { ArrowRightLeft, Copy, Plus, Share2, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { bulkUpdateTimelineAction, duplicateMovementAction } from "@/lib/movements/actions";
import { accountOptionLabel } from "@/lib/accounts/labels";
import type { Account, Fund } from "@/types/domain";
import type { CategoryTreeItem } from "@/services/categories/category-service";
import type { ActiveHouseholdOption } from "@/services/households/household-service";
import type { MovementFilters, MovementListItem } from "@/services/movements/movement-service";
import type { TimelineItem } from "@/services/timeline/timeline-service";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("it-IT").format(new Date(`${value}T00:00:00`));
}

function isFuture(value: string) {
  return value > new Date().toISOString().slice(0, 10);
}

function typeLabel(type: MovementListItem["type"]) {
  if (type === "reimbursement") {
    return "Rimborso";
  }

  return type === "income" ? "Entrata" : "Spesa";
}

function containerOptions(accounts: Account[], funds: Fund[]) {
  return [
    ...accounts.map((account) => ({ value: `account:${account.id}`, label: accountOptionLabel(account) })),
    ...funds.map((fund) => ({ value: `fund:${fund.id}`, label: `Fondo / ${fund.name}` }))
  ];
}

function categoryOptions(categoryTree: CategoryTreeItem[]) {
  return categoryTree.flatMap((macro) =>
    macro.categories.map((category) => ({
      value: category.id,
      label: `${macro.householdId ? "Famiglia" : "Personale"} / ${macro.name} / ${category.name}`
    }))
  );
}

export function MovementFiltersForm({
  accounts,
  categoryTree,
  filters,
  funds
}: Readonly<{
  accounts: Account[];
  categoryTree: CategoryTreeItem[];
  filters: MovementFilters;
  funds: Fund[];
}>) {
  return (
    <form className="space-y-3 rounded-md border border-border bg-white p-4">
      <input name="period" type="month" defaultValue={filters.period ?? ""} className="h-11 w-full rounded-md border border-border px-3" />
      <div className="grid grid-cols-2 gap-3">
        <select name="type" defaultValue={filters.type ?? "all"} className="h-11 rounded-md border border-border px-3">
          <option value="all">Tutti i tipi</option>
          <option value="expense">Spese</option>
          <option value="income">Entrate</option>
          <option value="reimbursement">Rimborsi</option>
          <option value="transfer">Trasferimenti</option>
        </select>
        <select name="shared" defaultValue={filters.shared ?? "all"} className="h-11 rounded-md border border-border px-3">
          <option value="all">Tutte le condivisioni</option>
          <option value="yes">Condivisi</option>
          <option value="no">Non condivisi</option>
        </select>
      </div>
      <select name="macroCategoryId" defaultValue={filters.macroCategoryId ?? ""} className="h-11 w-full rounded-md border border-border px-3">
        <option value="">Tutte le macro-categorie</option>
        {categoryTree.map((macro) => (
          <option key={macro.id} value={macro.id}>
            {macro.householdId ? "Famiglia" : "Personale"} / {macro.name}
          </option>
        ))}
      </select>
      <select name="categoryId" defaultValue={filters.categoryId ?? ""} className="h-11 w-full rounded-md border border-border px-3">
        <option value="">Tutte le categorie</option>
        {categoryTree.flatMap((macro) =>
          macro.categories.map((category) => (
            <option key={category.id} value={category.id}>
              {macro.householdId ? "Famiglia" : "Personale"} / {macro.name} / {category.name}
            </option>
          ))
        )}
      </select>
      <select name="containerId" defaultValue={filters.containerId ?? ""} className="h-11 w-full rounded-md border border-border px-3">
        <option value="">Tutti i conti/fondi</option>
        {containerOptions(accounts, funds).map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <select name="reimbursement" defaultValue={filters.reimbursement ?? "all"} className="h-11 w-full rounded-md border border-border px-3">
        <option value="all">Rimborsi e non rimborsi</option>
        <option value="yes">Solo rimborsi</option>
        <option value="no">Escludi rimborsi</option>
      </select>
      <Button type="submit" className="w-full">
        Applica filtri
      </Button>
    </form>
  );
}

export function MovementTimeline({
  accounts,
  categoryTree,
  funds,
  households,
  items,
  returnTo = "/movements"
}: Readonly<{ accounts: Account[]; categoryTree: CategoryTreeItem[]; funds: Fund[]; households: ActiveHouseholdOption[]; items: TimelineItem[]; returnTo?: string }>) {
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const selectedItems = useMemo(() => items.filter((item) => selectedIds.includes(`${item.kind}:${item.id}`)), [items, selectedIds]);

  if (items.length === 0) {
    return (
      <div className="rounded-md border border-dashed border-border bg-white p-5">
        <p className="font-semibold text-foreground">Nessuna operazione</p>
        <p className="mt-2 text-sm leading-6 text-zinc-600">Crea il primo movimento o trasferimento usando il pulsante centrale.</p>
        <Link href="/add" className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-white">
          <Plus aria-hidden className="h-4 w-4" />
          Nuova operazione
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-white p-3">
        <span className="text-sm font-semibold">{selectionMode ? `${selectedIds.length} selezionati` : "Modifica multipla"}</span>
        <div className="flex gap-2">
          {selectionMode && (
            <Button type="button" variant="secondary" onClick={() => setSelectedIds(items.filter((item) => !isRecurringTimelineItem(item)).map((item) => `${item.kind}:${item.id}`))}>
              Seleziona tutti
            </Button>
          )}
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setSelectionMode((value) => !value);
              setSelectedIds([]);
            }}
          >
            {selectionMode ? "Annulla" : "Seleziona"}
          </Button>
        </div>
      </div>
      {selectionMode && (
        <BulkActionBar
          accounts={accounts}
          categoryTree={categoryTree}
          funds={funds}
          households={households}
          returnTo={returnTo}
          selectedItems={selectedItems}
        />
      )}
      {items.map((item) =>
        item.kind === "movement" ? (
          <MovementTimelineCard key={`movement:${item.id}`} movement={item.movement} returnTo={returnTo} selectable={selectionMode} selected={selectedIds.includes(`movement:${item.id}`)} onSelectedChange={(checked) => setSelectedIds((ids) => toggleId(ids, `movement:${item.id}`, checked))} />
        ) : (
          <TransferTimelineCard key={`transfer:${item.id}`} item={item} returnTo={returnTo} selectable={selectionMode} selected={selectedIds.includes(`transfer:${item.id}`)} onSelectedChange={(checked) => setSelectedIds((ids) => toggleId(ids, `transfer:${item.id}`, checked))} />
        )
      )}
    </div>
  );
}

function MovementTimelineCard({
  movement,
  onSelectedChange,
  returnTo,
  selectable = false,
  selected = false
}: Readonly<{ movement: MovementListItem; onSelectedChange?: (checked: boolean) => void; returnTo: string; selectable?: boolean; selected?: boolean }>) {
  return (
    <article className="rounded-md border border-border bg-white p-4">
      {selectable && (
        <label className="mb-3 flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={selected} disabled={Boolean(movement.fixedExpenseId)} onChange={(event) => onSelectedChange?.(event.target.checked)} className="h-5 w-5" />
          {movement.fixedExpenseId ? "Gestito dalla ricorrenza" : "Seleziona"}
        </label>
      )}
      <Link href={movement.fixedExpenseId ? `/fixed-expenses/${movement.fixedExpenseId}/edit` : `/movements/${movement.id}?returnTo=${encodeURIComponent(returnTo)}`} className="block">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-zinc-500">{formatDate(movement.occurredOn)}</p>
            <h2 className="mt-1 text-lg font-bold tracking-normal">{movement.description}</h2>
            <p className="mt-1 text-sm text-zinc-600">
              {movement.macroCategoryName && `${movement.macroCategoryName} / `}
              {movement.categoryName}
            </p>
          </div>
          <p className={`text-right text-lg font-bold ${movement.type === "expense" ? "text-red-700" : "text-emerald-700"}`}>
            {movement.type === "expense" ? "-" : "+"}
            {movement.amount}
          </p>
        </div>
        <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
          <span className="rounded-md bg-zinc-100 px-2 py-1">{typeLabel(movement.type)}</span>
          <span className="rounded-md bg-zinc-100 px-2 py-1">{movement.accountName ?? movement.fundName}</span>
          {movement.isSharedWithHousehold && (
            <span className="inline-flex items-center gap-1 rounded-md bg-sky-50 px-2 py-1 text-sky-700">
              <Share2 aria-hidden className="h-3 w-3" />
              Famiglia
            </span>
          )}
          {isFuture(movement.occurredOn) && <span className="rounded-md bg-amber-50 px-2 py-1 text-amber-700">Programmato</span>}
          {movement.fixedExpenseId && <span className="rounded-md bg-violet-50 px-2 py-1 text-violet-700">Ricorrente</span>}
        </div>
      </Link>
      {!movement.fixedExpenseId && (
        <form action={duplicateMovementAction} className="mt-3">
          <input type="hidden" name="id" value={movement.id} />
          <input type="hidden" name="returnTo" value={returnTo} />
          <Button type="submit" variant="secondary" className="w-full">
            <Copy aria-hidden className="h-4 w-4" />
            Duplica
          </Button>
        </form>
      )}
    </article>
  );
}

function TransferTimelineCard({
  item,
  onSelectedChange,
  returnTo,
  selectable = false,
  selected = false
}: Readonly<{ item: Extract<TimelineItem, { kind: "transfer" }>; onSelectedChange?: (checked: boolean) => void; returnTo: string; selectable?: boolean; selected?: boolean }>) {
  const transfer = item.transfer;

  return (
    <article className="rounded-md border border-border bg-white p-4">
      {selectable && (
        <label className="mb-3 flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={selected} disabled={Boolean(transfer.recurringTransferId)} onChange={(event) => onSelectedChange?.(event.target.checked)} className="h-5 w-5" />
          {transfer.recurringTransferId ? "Gestito dalla ricorrenza" : "Seleziona"}
        </label>
      )}
      <Link href={transfer.recurringTransferId ? `/recurring-transfers/${transfer.recurringTransferId}/edit` : `/transfers/${transfer.id}?returnTo=${encodeURIComponent(returnTo)}`} className="block">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-zinc-500">{formatDate(transfer.occurredOn)}</p>
            <h2 className="mt-1 text-lg font-bold tracking-normal">{transfer.description || "Trasferimento"}</h2>
            <p className="mt-1 text-sm text-zinc-600">
              {transfer.fromName} verso {transfer.toName}
            </p>
          </div>
          <p className="text-right text-lg font-bold tabular-nums text-primary">{transfer.amount}</p>
        </div>
        <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
          <span className="inline-flex items-center gap-1 rounded-md bg-sky-50 px-2 py-1 text-sky-700">
            <ArrowRightLeft aria-hidden className="h-3 w-3" />
            Trasferimento
          </span>
          {transfer.isSharedWithHousehold && (
            <span className="inline-flex items-center gap-1 rounded-md bg-sky-50 px-2 py-1 text-sky-700">
              <Share2 aria-hidden className="h-3 w-3" />
              Famiglia
            </span>
          )}
          {isFuture(transfer.occurredOn) && <span className="rounded-md bg-amber-50 px-2 py-1 text-amber-700">Programmato</span>}
          {transfer.recurringTransferId && <span className="rounded-md bg-violet-50 px-2 py-1 text-violet-700">Ricorrente</span>}
        </div>
      </Link>
    </article>
  );
}

function BulkActionBar({
  accounts,
  categoryTree,
  funds,
  households,
  returnTo,
  selectedItems
}: Readonly<{ accounts: Account[]; categoryTree: CategoryTreeItem[]; funds: Fund[]; households: ActiveHouseholdOption[]; returnTo: string; selectedItems: TimelineItem[] }>) {
  const [bulkAction, setBulkAction] = useState("date");
  const hasMovements = selectedItems.some((item) => item.kind === "movement");
  const hasTransfers = selectedItems.some((item) => item.kind === "transfer");
  const movementOnly = hasMovements && !hasTransfers;
  const actions = [
    { value: "date", label: "Cambia data" },
    ...(movementOnly
      ? [
          { value: "category", label: "Cambia categoria" },
          { value: "container", label: "Cambia conto/fondo" }
        ]
      : []),
    ...(households[0]
      ? [
          { value: "share", label: "Condividi Family" },
          { value: "unshare", label: "Rimuovi condivisione Family" }
        ]
      : [{ value: "unshare", label: "Rimuovi condivisione Family" }])
    ,
    { value: "delete", label: "Elimina" }
  ];
  const selectedScopes = new Set(selectedItems.flatMap(item=>item.kind==="movement" ? [item.movement.isSharedWithHousehold ? item.movement.householdId : null] : []));
  const targetScope = bulkAction==="share" ? households[0]?.id ?? null : bulkAction==="unshare" ? null : [...selectedScopes][0] ?? null;
  const bulkCategories = (bulkAction!=="category" || selectedScopes.size<=1) ? categoryOptionsForScope(categoryTree,targetScope) : [];
  const selectedMovements = selectedItems.filter((item) => item.kind === "movement").map((item) => item.id);
  const selectedTransfers = selectedItems.filter((item) => item.kind === "transfer").map((item) => item.id);

  return (
    <form action={bulkUpdateTimelineAction} className="space-y-3 rounded-md border border-border bg-white p-4">
      <input type="hidden" name="returnTo" value={returnTo} />
      <input type="hidden" name="movementIds" value={selectedMovements.join(",")} />
      <input type="hidden" name="transferIds" value={selectedTransfers.join(",")} />
      <input type="hidden" name="householdId" value={households[0]?.id ?? ""} />
      <select name="bulkAction" value={bulkAction} onChange={(event) => setBulkAction(event.target.value)} className="h-11 w-full rounded-md border border-border px-3">
        {actions.map((action) => (
          <option key={action.value} value={action.value}>
            {action.label}
          </option>
        ))}
      </select>
      {bulkAction === "date" && <input name="occurredOn" type="date" className="h-11 w-full rounded-md border border-border px-3" />}
      {(bulkAction === "category" || (hasMovements && (bulkAction === "share" || bulkAction === "unshare"))) && (
        <select key={`${bulkAction}:${targetScope}`} required name="categoryId" defaultValue="" className="h-11 w-full rounded-md border border-border px-3">
          <option value="">Scegli categoria nel bilancio di destinazione</option>
          {bulkCategories.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
      {bulkAction === "container" && (
        <select name="containerId" className="h-11 w-full rounded-md border border-border px-3">
          {containerOptions(accounts, funds).map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
      <Button
        type="submit"
        disabled={selectedItems.length === 0 || (bulkAction === "category" && selectedScopes.size>1)}
        className="w-full"
        onClick={(event) => {
          if (bulkAction === "delete" && !window.confirm("Eliminare le operazioni selezionate?")) {
            event.preventDefault();
          }
        }}
      >
        {bulkAction === "delete" && <Trash2 aria-hidden className="h-4 w-4" />}
        {bulkAction === "delete" ? `Elimina ${selectedItems.length} selezionati` : `Applica a ${selectedItems.length} selezionati`}
      </Button>
    </form>
  );
}

function toggleId(ids: string[], id: string, checked: boolean) {
  if (checked) {
    return ids.includes(id) ? ids : [...ids, id];
  }

  return ids.filter((item) => item !== id);
}

function isRecurringTimelineItem(item: TimelineItem) {
  return item.kind === "movement" ? Boolean(item.movement.fixedExpenseId) : Boolean(item.transfer.recurringTransferId);
}
