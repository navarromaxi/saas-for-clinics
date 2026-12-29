-- Asistente virtual interno de la clínica. Apagado por defecto: se activa por clínica con un SQL (docs/clinic-assistant-enable.sql).
begin;
create table if not exists public.clinic_ai_assistant (
  clinic_id uuid primary key references public.clinics(id) on delete cascade,
  enabled boolean not null default false,
  instructions text not null default '' check (length(instructions) <= 2000),
  updated_at timestamptz not null default now()
);
alter table public.clinic_ai_assistant enable row level security;
revoke all on public.clinic_ai_assistant from anon, authenticated;
grant all on public.clinic_ai_assistant to service_role;
commit;
