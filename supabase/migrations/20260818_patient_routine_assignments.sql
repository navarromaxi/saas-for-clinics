-- Rutina activa que se consulta en la Sala interna.
create table if not exists public.patient_routine_assignments (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete cascade,
  routine_id uuid not null references public.routines(id) on delete cascade,
  notes text not null default '',
  assigned_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (patient_id)
);

create index if not exists patient_routine_assignments_clinic_patient_idx
  on public.patient_routine_assignments (clinic_id, patient_id);

alter table public.patient_routine_assignments enable row level security;

create policy "Clinic members manage patient routine assignments"
  on public.patient_routine_assignments for all to authenticated
  using (exists (
    select 1 from public.clinic_memberships memberships
    where memberships.clinic_id = patient_routine_assignments.clinic_id
      and memberships.user_id = auth.uid()
  ))
  with check (exists (
    select 1 from public.clinic_memberships memberships
    where memberships.clinic_id = patient_routine_assignments.clinic_id
      and memberships.user_id = auth.uid()
  ));
