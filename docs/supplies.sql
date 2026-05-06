create table if not exists public.supplies (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  branch_id uuid references public.clinic_branches(id) on delete set null,
  name text not null,
  category text not null,
  unit text not null,
  current_stock numeric(12,2) not null default 0,
  minimum_stock numeric(12,2) not null default 0,
  unit_cost numeric(12,2),
  supplier text,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.supply_movements (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  supply_id uuid not null references public.supplies(id) on delete cascade,
  branch_id uuid references public.clinic_branches(id) on delete set null,
  type text not null,
  quantity numeric(12,2) not null default 0,
  previous_stock numeric(12,2) not null default 0,
  new_stock numeric(12,2) not null default 0,
  unit_cost numeric(12,2),
  notes text,
  date date not null,
  created_at timestamptz not null default now()
);

do $$
begin
  if exists (
    select 1 from pg_constraint where conname = 'supplies_category_check'
  ) then
    alter table public.supplies drop constraint supplies_category_check;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'supplies_category_check'
  ) then
    alter table public.supplies
    add constraint supplies_category_check
    check (category in ('consumible', 'instrumental', 'esterilizacion', 'proteccion', 'ortodoncia', 'otros'));
  end if;
end $$;

do $$
begin
  if exists (
    select 1 from pg_constraint where conname = 'supplies_unit_check'
  ) then
    alter table public.supplies drop constraint supplies_unit_check;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'supplies_unit_check'
  ) then
    alter table public.supplies
    add constraint supplies_unit_check
    check (unit in ('unidad', 'caja', 'ml', 'g', 'par', 'kit'));
  end if;
end $$;

do $$
begin
  if exists (
    select 1 from pg_constraint where conname = 'supply_movements_type_check'
  ) then
    alter table public.supply_movements drop constraint supply_movements_type_check;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'supply_movements_type_check'
  ) then
    alter table public.supply_movements
    add constraint supply_movements_type_check
    check (type in ('ingreso', 'egreso', 'ajuste'));
  end if;
end $$;

create index if not exists idx_supplies_clinic_name
on public.supplies (clinic_id, is_active, name);

create index if not exists idx_supply_movements_clinic_date
on public.supply_movements (clinic_id, date desc, created_at desc);

drop trigger if exists trg_supplies_updated_at on public.supplies;
create trigger trg_supplies_updated_at
before update on public.supplies
for each row execute function public.set_updated_at();

alter table public.supplies enable row level security;
alter table public.supply_movements enable row level security;

drop policy if exists supplies_all_member on public.supplies;
create policy supplies_all_member
on public.supplies for all
to authenticated
using (public.is_clinic_member(clinic_id))
with check (public.is_clinic_member(clinic_id));

drop policy if exists supply_movements_all_member on public.supply_movements;
create policy supply_movements_all_member
on public.supply_movements for all
to authenticated
using (public.is_clinic_member(clinic_id))
with check (public.is_clinic_member(clinic_id));
