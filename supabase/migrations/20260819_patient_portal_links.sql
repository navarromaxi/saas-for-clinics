-- Enlaces personales y revocables para que un paciente consulte su rutina.
create table if not exists public.patient_portal_links (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete cascade,
  token uuid not null unique,
  is_active boolean not null default true,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (patient_id)
);

alter table public.patient_portal_links enable row level security;

drop policy if exists "Clinic members manage patient portal links" on public.patient_portal_links;

create policy "Clinic members manage patient portal links"
  on public.patient_portal_links for all to authenticated
  using (exists (
    select 1 from public.clinic_memberships memberships
    where memberships.clinic_id = patient_portal_links.clinic_id
      and memberships.user_id = auth.uid()
  ))
  with check (exists (
    select 1 from public.clinic_memberships memberships
    where memberships.clinic_id = patient_portal_links.clinic_id
      and memberships.user_id = auth.uid()
  ));
