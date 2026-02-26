-- Tabla de rutinas para ForClinicsApp
create table if not exists public.routines (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  name text not null,
  description text not null default '',
  goal text not null default '',
  difficulty text not null check (difficulty in ('basico','intermedio','avanzado')),
  exercise_items jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_routines_clinic_id on public.routines(clinic_id);

drop trigger if exists trg_routines_updated_at on public.routines;
create trigger trg_routines_updated_at
before update on public.routines
for each row execute function public.set_updated_at();

alter table public.routines enable row level security;

drop policy if exists routines_all_member on public.routines;
create policy routines_all_member
on public.routines for all
to authenticated
using (public.is_clinic_member(clinic_id))
with check (public.is_clinic_member(clinic_id));

