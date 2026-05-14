create table if not exists public.dental_consultations (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  branch_id uuid references public.clinic_branches(id) on delete set null,
  patient_id uuid not null references public.patients(id) on delete cascade,
  professional_name text,
  date date not null,
  type text not null default 'Control',
  chief_complaint text,
  findings text,
  procedures text,
  recommendations text,
  notes text,
  odontogram jsonb not null default '[]'::jsonb,
  treatment jsonb,
  payment_summary jsonb,
  supplies_used jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.dental_consultations
add column if not exists treatment jsonb;

alter table public.dental_consultations
add column if not exists payment_summary jsonb;

alter table public.dental_consultations
add column if not exists supplies_used jsonb not null default '[]'::jsonb;

create index if not exists idx_dental_consultations_clinic_date
on public.dental_consultations (clinic_id, date desc);

create index if not exists idx_dental_consultations_patient_date
on public.dental_consultations (patient_id, date desc);

drop trigger if exists trg_dental_consultations_updated_at on public.dental_consultations;
create trigger trg_dental_consultations_updated_at
before update on public.dental_consultations
for each row execute function public.set_updated_at();

alter table public.dental_consultations enable row level security;

drop policy if exists dental_consultations_all_member on public.dental_consultations;
create policy dental_consultations_all_member
on public.dental_consultations for all
to authenticated
using (public.is_clinic_member(clinic_id))
with check (public.is_clinic_member(clinic_id));
