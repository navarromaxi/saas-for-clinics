alter table public.billing_plans
add column if not exists dental_category text,
add column if not exists dental_scope text,
add column if not exists dental_requires_tooth boolean not null default false;

do $$
begin
  if exists (
    select 1
    from pg_constraint
    where conname = 'billing_plans_dental_scope_check'
  ) then
    alter table public.billing_plans drop constraint billing_plans_dental_scope_check;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'billing_plans_dental_scope_check'
  ) then
    alter table public.billing_plans
    add constraint billing_plans_dental_scope_check
    check (dental_scope in ('pieza', 'cuadrante', 'arcada', 'general') or dental_scope is null);
  end if;
end $$;
