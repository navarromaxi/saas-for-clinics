create table if not exists public.group_therapy_sessions (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  branch_id uuid references public.clinic_branches(id) on delete set null,
  name text not null,
  description text not null default '',
  professional_name text,
  date date not null,
  start_time time not null,
  end_time time not null,
  capacity integer not null check (capacity > 0),
  created_at timestamptz not null default now()
);

create table if not exists public.group_therapy_registrations (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.group_therapy_sessions(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (session_id, patient_id)
);

alter table public.group_therapy_sessions enable row level security;
alter table public.group_therapy_registrations enable row level security;

drop policy if exists "Clinic members manage group sessions" on public.group_therapy_sessions;
drop policy if exists "Clinic members manage group registrations" on public.group_therapy_registrations;

create policy "Clinic members manage group sessions" on public.group_therapy_sessions for all to authenticated using (exists (select 1 from public.clinic_memberships memberships where memberships.clinic_id = group_therapy_sessions.clinic_id and memberships.user_id = auth.uid())) with check (exists (select 1 from public.clinic_memberships memberships where memberships.clinic_id = group_therapy_sessions.clinic_id and memberships.user_id = auth.uid()));
create policy "Clinic members manage group registrations" on public.group_therapy_registrations for all to authenticated using (exists (select 1 from public.group_therapy_sessions sessions join public.clinic_memberships memberships on memberships.clinic_id = sessions.clinic_id where sessions.id = group_therapy_registrations.session_id and memberships.user_id = auth.uid())) with check (exists (select 1 from public.group_therapy_sessions sessions join public.clinic_memberships memberships on memberships.clinic_id = sessions.clinic_id where sessions.id = group_therapy_registrations.session_id and memberships.user_id = auth.uid()));
