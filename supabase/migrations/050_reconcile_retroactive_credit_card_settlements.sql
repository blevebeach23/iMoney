-- Keep a generated transfer's identity while its recalculated amount is zero.
-- An intentional soft deletion retains its original closed-cycle allocation.
alter table public.transfers
  add column credit_card_zero_due boolean not null default false,
  add column credit_card_manual_cutoff_on date,
  add constraint transfers_credit_card_reconciliation_metadata check (
    (not credit_card_zero_due or (credit_card_account_id is not null and deleted_at is not null))
    and (credit_card_manual_cutoff_on is null or credit_card_account_id is not null)
  );

create or replace function public.sync_financial_automation(p_owner uuid default auth.uid())
returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_today date := public.financial_today();
  v_horizon date := (date_trunc('month', public.financial_today()) + interval '12 months - 1 day')::date;
  r record;
  v_month record;
  v_date date;
  v_existing public.transfers%rowtype;
  v_manual_cutoff date;
  v_payment date;
  v_amount numeric(14,2);
  v_count integer := 0;
  v_rows integer;
begin
  if p_owner is null or (auth.role() is distinct from 'service_role' and p_owner is distinct from auth.uid()) then
    raise exception 'Unauthorized financial synchronization' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('financial-automation:' || p_owner::text, 0));

  -- Post existing projections first, without taking amounts from a changed rule.
  update public.movements set fixed_expense_id = null
    where owner_user_id = p_owner and fixed_expense_id is not null and occurred_on <= v_today;
  update public.transfers set recurring_transfer_id = null
    where owner_user_id = p_owner and recurring_transfer_id is not null and occurred_on <= v_today;

  for r in select * from public.fixed_expenses where owner_user_id = p_owner and deleted_at is null loop
    if not public.fixed_expense_row_is_allowed(r.owner_user_id, r.household_id, r.shared_with_family,
      r.account_id, r.fund_id, r.category_id, p_owner) then continue; end if;
    for v_month in select d::date as month from generate_series(date_trunc('month', r.starts_on), v_horizon, interval '1 month') d loop
      v_date := (v_month.month + (least(r.day_of_month, extract(day from (v_month.month + interval '1 month - 1 day'))::int) - 1))::date;
      if v_date < r.starts_on or v_date > coalesce(r.ends_on, v_horizon)
        or not (extract(month from v_date)::int = any(r.active_months)) then continue; end if;
      if exists (select 1 from public.recurring_occurrences where kind = 'movement' and rule_id = r.id and scheduled_on = v_date) then continue; end if;
      insert into public.movements(owner_user_id, household_id, account_id, fund_id, category_id, type, amount, occurred_on,
        description, shared_with_family, fixed_expense_id, created_by, updated_by)
      values (p_owner, r.household_id, r.account_id, r.fund_id, r.category_id, 'expense', r.amount, v_date,
        r.description, r.shared_with_family, r.id, p_owner, p_owner);
      get diagnostics v_rows = row_count;
      v_count := v_count + v_rows;
    end loop;
  end loop;

  for r in select * from public.recurring_transfers where owner_user_id = p_owner and deleted_at is null and is_active loop
    if not public.transfer_row_is_allowed(r.owner_user_id, r.household_id, r.shared_with_family,
      r.from_account_id, r.to_account_id, r.from_fund_id, r.to_fund_id, p_owner) then continue; end if;
    for v_month in select d::date as month from generate_series(date_trunc('month', r.starts_on), v_horizon, interval '1 month') d loop
      v_date := (v_month.month + (least(r.day_of_month, extract(day from (v_month.month + interval '1 month - 1 day'))::int) - 1))::date;
      if v_date < r.starts_on or v_date > coalesce(r.ends_on, v_horizon) then continue; end if;
      if r.frequency = 'quarterly' and (extract(year from age(v_month.month, date_trunc('month', r.starts_on)))::int * 12
        + extract(month from age(v_month.month, date_trunc('month', r.starts_on)))::int) % 3 <> 0 then continue; end if;
      if r.frequency = 'yearly' and extract(month from v_month.month) <> extract(month from r.starts_on) then continue; end if;
      if exists (select 1 from public.recurring_occurrences where kind = 'transfer' and rule_id = r.id and scheduled_on = v_date) then continue; end if;
      insert into public.transfers(owner_user_id, household_id, from_account_id, to_account_id, from_fund_id, to_fund_id,
        amount, occurred_on, description, shared_with_family, recurring_transfer_id)
      values (p_owner, r.household_id, r.from_account_id, r.to_account_id, r.from_fund_id, r.to_fund_id,
        r.amount, v_date, r.description, r.shared_with_family, r.id);
      get diagnostics v_rows = row_count;
      v_count := v_count + v_rows;
    end loop;
  end loop;

  -- Reconcile in statement order so late purchases are allocated once, even
  -- when a subsequent payment previously covered part of an older statement.
  for r in select s.*, a.name, a.opening_balance, a.opening_balance_date from public.credit_card_settings s
    join public.accounts a on a.id = s.account_id
    join public.accounts b on b.id = s.settlement_account_id
    where a.owner_user_id = p_owner and b.owner_user_id = p_owner
      and a.deleted_at is null and b.deleted_at is null and s.automatic_settlement loop
    for v_month in select d::date as month from generate_series(
      date_trunc('month', least(r.opening_balance_date,
        coalesce((select min(occurred_on) from public.movements
          where owner_user_id = p_owner and account_id = r.account_id and deleted_at is null), v_today),
        coalesce((select min(credit_card_cycle_start_on) from public.transfers
          where owner_user_id = p_owner and credit_card_account_id = r.account_id), v_today))),
      v_today, interval '1 month') d order by month loop
      v_date := (v_month.month + interval '1 month - 1 day')::date;
      if v_date > v_today then continue; end if;

      select * into v_existing from public.transfers
        where owner_user_id = p_owner and credit_card_account_id = r.account_id
          and credit_card_cycle_end_on between v_month.month and v_date
        -- If legacy identities coexist, leave the month intact.
        order by (credit_card_cycle_start_on = v_month.month and credit_card_cycle_end_on = v_date),
          (deleted_at is not null), id limit 1;

      if v_existing.id is not null then
        if v_existing.credit_card_cycle_start_on <> v_month.month or v_existing.credit_card_cycle_end_on <> v_date
          or (v_existing.deleted_at is not null and not v_existing.credit_card_zero_due)
          or not exists (select 1 from public.accounts where id = v_existing.from_account_id
            and owner_user_id = p_owner and type = 'bank' and deleted_at is null) then continue; end if;
        -- Keep the original account and payment date, even after settings change.
        v_payment := v_existing.occurred_on;
        v_manual_cutoff := least(v_today, greatest(v_payment, coalesce(v_existing.credit_card_manual_cutoff_on,
          (v_existing.created_at at time zone 'Europe/Rome')::date)));
      else
        v_payment := (v_month.month + case when r.payment_day < 31 then interval '1 month' else interval '0 months' end)::date;
        v_payment := v_payment + (least(r.payment_day, extract(day from (v_payment + interval '1 month - 1 day'))::int) - 1);
        if v_payment > v_today then continue; end if;
        -- A manual payment already made when catching up may cover the statement.
        v_manual_cutoff := v_today;
      end if;

      select greatest(0,
        case when r.opening_balance_date <= v_date then r.opening_balance else 0 end
        + coalesce((select sum(case when type = 'expense' then amount else -amount end)
          from public.movements where owner_user_id = p_owner and account_id = r.account_id
            and deleted_at is null and occurred_on <= v_date), 0)
        + coalesce((select sum(case when from_account_id = r.account_id then amount else -amount end)
          from public.transfers where owner_user_id = p_owner
            and (from_account_id = r.account_id or to_account_id = r.account_id)
            and credit_card_account_id is null and deleted_at is null and occurred_on <= v_manual_cutoff), 0)
        -- Intentional cancellations retain their allocation. A zero-due cycle
        -- has no allocation. Later automatic payments have their own cutoff.
        - coalesce((select sum(amount) from public.transfers
          where owner_user_id = p_owner and credit_card_account_id = r.account_id
            and credit_card_cycle_end_on < v_month.month and not credit_card_zero_due), 0)
        -- Legacy cutoffs and intentional cancellations cannot be adjusted.
        -- When catching up an earlier missing cycle, honor those allocations.
        - coalesce((select sum(amount) from public.transfers
          where owner_user_id = p_owner and credit_card_account_id = r.account_id
            and credit_card_cycle_end_on > v_date and occurred_on <= v_manual_cutoff
            and not credit_card_zero_due and (deleted_at is not null
              or credit_card_cycle_end_on <> (date_trunc('month', credit_card_cycle_end_on) + interval '1 month - 1 day')::date
              or credit_card_cycle_start_on <> date_trunc('month', credit_card_cycle_end_on)::date)), 0)) into v_amount;

      if v_existing.id is not null then
        if v_amount > 0 then
          update public.transfers set amount = v_amount, deleted_at = null, credit_card_zero_due = false
            where id = v_existing.id and (deleted_at is null or credit_card_zero_due)
              and (amount <> v_amount or credit_card_zero_due);
        else
          update public.transfers set deleted_at = now(), credit_card_zero_due = true
            where id = v_existing.id and deleted_at is null;
        end if;
      elsif v_amount > 0 then
        insert into public.transfers(owner_user_id, from_account_id, to_account_id, amount, occurred_on, description,
          credit_card_account_id, credit_card_cycle_start_on, credit_card_cycle_end_on, credit_card_manual_cutoff_on)
        values (p_owner, r.settlement_account_id, r.account_id, v_amount, v_payment, 'Addebito Carta ' || r.name,
          r.account_id, v_month.month, v_date, v_manual_cutoff);
        get diagnostics v_rows = row_count;
        v_count := v_count + v_rows;
      end if;
    end loop;
  end loop;

  -- Rebuild once per batch, from the accounting rows (same signs as balances.ts).
  update public.accounts a set cached_balance = case when a.opening_balance_date <= v_today then a.opening_balance else 0 end +
    coalesce((select sum(case when (m.type = 'expense') = (a.type = 'credit_card') then m.amount else -m.amount end)
      from public.movements m where m.account_id = a.id and m.deleted_at is null and m.occurred_on <= v_today), 0) +
    coalesce((select sum(case when (t.to_account_id = a.id) = (a.type <> 'credit_card') then t.amount else -t.amount end)
      from public.transfers t where (t.from_account_id = a.id or t.to_account_id = a.id)
        and t.deleted_at is null and t.occurred_on <= v_today), 0), cached_at = now()
    where a.owner_user_id = p_owner and a.deleted_at is null;
  update public.funds f set cached_balance = case when f.opening_balance_date <= v_today then f.opening_balance else 0 end +
    coalesce((select sum(case when m.type = 'expense' then -m.amount else m.amount end)
      from public.movements m where m.fund_id = f.id and m.deleted_at is null and m.occurred_on <= v_today), 0) +
    coalesce((select sum(case when t.to_fund_id = f.id then t.amount else -t.amount end)
      from public.transfers t where (t.from_fund_id = f.id or t.to_fund_id = f.id)
        and t.deleted_at is null and t.occurred_on <= v_today), 0), cached_at = now()
    where f.owner_user_id = p_owner and f.deleted_at is null;
  return v_count;
end $$;
revoke all on function public.sync_financial_automation(uuid) from public, anon;
grant execute on function public.sync_financial_automation(uuid) to authenticated, service_role;
