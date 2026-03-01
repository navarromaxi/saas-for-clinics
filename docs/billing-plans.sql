create table if not exists public.billing_plans (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  name text not null,
  plan_type text not null check (plan_type in ('sesion_individual', 'cuponera', 'evaluacion', 'control', 'otro')),
  price numeric(12,2) not null check (price > 0),
  session_count integer,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_billing_plans_clinic_id on public.billing_plans(clinic_id);
create index if not exists idx_billing_plans_is_active on public.billing_plans(is_active);

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'billing_plans_session_count_check'
  ) then
    alter table public.billing_plans
    add constraint billing_plans_session_count_check
    check (session_count is null or session_count > 0);
  end if;
end $$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_billing_plans_updated_at on public.billing_plans;
create trigger trg_billing_plans_updated_at
before update on public.billing_plans
for each row execute function public.set_updated_at();

alter table public.billing_plans enable row level security;

drop policy if exists billing_plans_all_member on public.billing_plans;
create policy billing_plans_all_member
on public.billing_plans for all
to authenticated
using (public.is_clinic_member(clinic_id))
with check (public.is_clinic_member(clinic_id));
