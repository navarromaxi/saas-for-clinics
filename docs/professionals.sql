create table if not exists public.professionals (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  first_name text not null,
  last_name text not null,
  role text not null,
  specialty text,
  phone text,
  email text,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_professionals_clinic_active
on public.professionals (clinic_id, is_active, last_name, first_name);

drop trigger if exists trg_professionals_updated_at on public.professionals;
create trigger trg_professionals_updated_at
before update on public.professionals
for each row execute function public.set_updated_at();

alter table public.professionals enable row level security;

drop policy if exists professionals_all_member on public.professionals;
create policy professionals_all_member
on public.professionals for all
to authenticated
using (public.is_clinic_member(clinic_id))
with check (public.is_clinic_member(clinic_id));
