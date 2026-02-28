create table if not exists public.patient_reports (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete cascade,
  date date not null default current_date,
  diagnosis text not null default '',
  additional_details text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.patient_report_documents (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_report_id uuid not null references public.patient_reports(id) on delete cascade,
  name text not null,
  type text not null check (type in ('pdf', 'image')),
  url text not null,
  uploaded_at date not null default current_date
);

create index if not exists idx_patient_reports_clinic_id on public.patient_reports(clinic_id);
create index if not exists idx_patient_reports_patient_id on public.patient_reports(patient_id);
create index if not exists idx_patient_report_documents_report_id on public.patient_report_documents(patient_report_id);

alter table public.patient_reports enable row level security;
alter table public.patient_report_documents enable row level security;

drop policy if exists patient_reports_all_member on public.patient_reports;
create policy patient_reports_all_member
on public.patient_reports for all
to authenticated
using (public.is_clinic_member(clinic_id))
with check (public.is_clinic_member(clinic_id));

drop policy if exists patient_report_documents_all_member on public.patient_report_documents;
create policy patient_report_documents_all_member
on public.patient_report_documents for all
to authenticated
using (public.is_clinic_member(clinic_id))
with check (public.is_clinic_member(clinic_id));
