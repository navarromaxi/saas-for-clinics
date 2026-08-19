-- Registro de llegadas para recepción. No modifica el estado clínico del turno.
create table if not exists public.patient_check_ins (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete cascade,
  appointment_id uuid references public.appointments(id) on delete set null,
  checked_in_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);

create index if not exists patient_check_ins_clinic_checked_in_idx
  on public.patient_check_ins (clinic_id, checked_in_at desc);

alter table public.patient_check_ins enable row level security;

create policy "Clinic members manage patient check ins"
  on public.patient_check_ins for all to authenticated
  using (exists (
    select 1 from public.clinic_memberships memberships
    where memberships.clinic_id = patient_check_ins.clinic_id
      and memberships.user_id = auth.uid()
  ))
  with check (exists (
    select 1 from public.clinic_memberships memberships
    where memberships.clinic_id = patient_check_ins.clinic_id
      and memberships.user_id = auth.uid()
  ));
