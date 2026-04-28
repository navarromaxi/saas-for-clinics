alter table public.appointments
add column if not exists google_calendar_id text,
add column if not exists google_event_id text;

create index if not exists idx_appointments_google_calendar_id
on public.appointments (google_calendar_id);

create index if not exists idx_appointments_google_event_id
on public.appointments (google_event_id);
