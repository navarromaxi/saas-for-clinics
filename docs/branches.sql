create table if not exists public.clinic_branches (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  name text not null,
  schedule jsonb not null default '{
    "lunes": {"start": "08:00", "end": "18:00", "enabled": true},
    "martes": {"start": "08:00", "end": "18:00", "enabled": true},
    "miercoles": {"start": "08:00", "end": "18:00", "enabled": true},
    "jueves": {"start": "08:00", "end": "18:00", "enabled": true},
    "viernes": {"start": "08:00", "end": "16:00", "enabled": true},
    "sabado": {"start": "09:00", "end": "13:00", "enabled": true},
    "domingo": {"start": "00:00", "end": "00:00", "enabled": false}
  }'::jsonb,
  is_active boolean not null default true,
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_clinic_branches_clinic_id on public.clinic_branches(clinic_id);

alter table public.appointments add column if not exists branch_id uuid references public.clinic_branches(id) on delete set null;
alter table public.sessions add column if not exists branch_id uuid references public.clinic_branches(id) on delete set null;
alter table public.payments add column if not exists branch_id uuid references public.clinic_branches(id) on delete set null;
alter table public.expenses add column if not exists branch_id uuid references public.clinic_branches(id) on delete set null;

create index if not exists idx_appointments_branch_id on public.appointments(branch_id);
create index if not exists idx_sessions_branch_id on public.sessions(branch_id);
create index if not exists idx_payments_branch_id on public.payments(branch_id);
create index if not exists idx_expenses_branch_id on public.expenses(branch_id);

insert into public.clinic_branches (clinic_id, name, is_active, is_primary)
select c.id, 'Sucursal principal', true, true
from public.clinics c
where not exists (
  select 1
  from public.clinic_branches cb
  where cb.clinic_id = c.id
);

with first_branch as (
  select distinct on (clinic_id) clinic_id, id
  from public.clinic_branches
  order by clinic_id, created_at asc
)
update public.clinic_branches cb
set is_primary = true
from first_branch fb
where cb.id = fb.id
  and not exists (
    select 1
    from public.clinic_branches existing
    where existing.clinic_id = fb.clinic_id
      and existing.is_primary = true
  );

with primary_branch as (
  select distinct on (clinic_id) clinic_id, id
  from public.clinic_branches
  where is_primary = true
  order by clinic_id, created_at asc
)
update public.appointments a
set branch_id = pb.id
from primary_branch pb
where a.clinic_id = pb.clinic_id
  and a.branch_id is null;

with primary_branch as (
  select distinct on (clinic_id) clinic_id, id
  from public.clinic_branches
  where is_primary = true
  order by clinic_id, created_at asc
)
update public.sessions s
set branch_id = pb.id
from primary_branch pb
where s.clinic_id = pb.clinic_id
  and s.branch_id is null;

with primary_branch as (
  select distinct on (clinic_id) clinic_id, id
  from public.clinic_branches
  where is_primary = true
  order by clinic_id, created_at asc
)
update public.payments p
set branch_id = pb.id
from primary_branch pb
where p.clinic_id = pb.clinic_id
  and p.branch_id is null;

with primary_branch as (
  select distinct on (clinic_id) clinic_id, id
  from public.clinic_branches
  where is_primary = true
  order by clinic_id, created_at asc
)
update public.expenses e
set branch_id = pb.id
from primary_branch pb
where e.clinic_id = pb.clinic_id
  and e.branch_id is null;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_clinic_branches_updated_at on public.clinic_branches;
create trigger trg_clinic_branches_updated_at
before update on public.clinic_branches
for each row execute function public.set_updated_at();

alter table public.clinic_branches enable row level security;

drop policy if exists clinic_branches_all_member on public.clinic_branches;
create policy clinic_branches_all_member
on public.clinic_branches for all
to authenticated
using (public.is_clinic_member(clinic_id))
with check (public.is_clinic_member(clinic_id));
