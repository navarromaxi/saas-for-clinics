-- Tabla de gastos para ForClinicsApp
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  date date not null,
  category text not null check (category in ('alquiler', 'sueldos', 'insumos', 'servicios', 'equipamiento', 'marketing', 'otros')),
  amount numeric(12,2) not null check (amount > 0),
  description text not null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_expenses_clinic_id on public.expenses(clinic_id);
create index if not exists idx_expenses_date on public.expenses(date);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_expenses_updated_at on public.expenses;
create trigger trg_expenses_updated_at
before update on public.expenses
for each row execute function public.set_updated_at();

alter table public.expenses enable row level security;

drop policy if exists expenses_all_member on public.expenses;
create policy expenses_all_member
on public.expenses for all
to authenticated
using (public.is_clinic_member(clinic_id))
with check (public.is_clinic_member(clinic_id));
