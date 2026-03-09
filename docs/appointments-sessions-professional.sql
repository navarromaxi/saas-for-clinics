alter table public.appointments
add column if not exists professional_name text;

alter table public.sessions
add column if not exists professional_name text;

create index if not exists idx_appointments_professional_name
on public.appointments (professional_name);

create index if not exists idx_sessions_professional_name
on public.sessions (professional_name);
