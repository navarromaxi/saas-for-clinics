-- Bitácora de recordatorios para no enviar más de un email por turno.
create table if not exists public.appointment_email_reminders (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null references public.appointments(id) on delete cascade,
  reminder_type text not null default 'upcoming_appointment',
  sent_at timestamptz not null default now(),
  unique (appointment_id, reminder_type)
);

alter table public.appointment_email_reminders enable row level security;
