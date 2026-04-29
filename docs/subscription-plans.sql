alter table public.clinics
add column if not exists subscription_plan text not null default 'basic';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'clinics_subscription_plan_check'
  ) then
    alter table public.clinics
    add constraint clinics_subscription_plan_check
    check (subscription_plan in ('basic', 'premium'));
  end if;
end $$;

create index if not exists idx_clinics_subscription_plan
on public.clinics (subscription_plan);

-- Marca tus clinicas fundadoras como Premium.
-- Reemplaza los ids reales antes de ejecutar.
-- update public.clinics
-- set subscription_plan = 'premium'
-- where id in ('clinic-id-1', 'clinic-id-2');
