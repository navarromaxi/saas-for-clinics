alter table public.clinic_branches
add column if not exists google_calendar_id text,
add column if not exists google_calendar_summary text,
add column if not exists google_calendar_connected boolean not null default false;

update public.clinic_branches
set google_calendar_connected = true
where google_calendar_id is not null;

create index if not exists idx_clinic_branches_google_calendar_id
on public.clinic_branches (google_calendar_id);
