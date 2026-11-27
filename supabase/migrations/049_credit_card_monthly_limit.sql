alter table public.credit_card_settings
  add column monthly_limit numeric(14,2),
  add constraint credit_card_settings_monthly_limit_valid
    check (monthly_limit is null or (monthly_limit > 0 and monthly_limit < 1000000000000));
