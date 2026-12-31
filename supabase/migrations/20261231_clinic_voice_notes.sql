-- Notas de voz del asistente virtual: el profesional dicta, se transcribe a texto y se guarda en la historia del paciente.
-- El AUDIO se conserva 30 días desde que se guarda la nota y después se borra; el texto queda. Solo se accede desde el servidor.
begin;
create table if not exists public.clinic_voice_notes (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid references public.patients(id) on delete cascade,
  created_by uuid not null,
  status text not null default 'draft' check (status in ('draft','saved')),
  transcript text not null default '' check (length(transcript) <= 20000),
  audio_path text,
  audio_seconds integer check (audio_seconds is null or audio_seconds between 1 and 600),
  audio_expires_at timestamptz not null,
  audio_deleted_at timestamptz,
  created_at timestamptz not null default now(),
  saved_at timestamptz
);
create index if not exists clinic_voice_notes_patient on public.clinic_voice_notes(clinic_id, patient_id, saved_at desc);
create index if not exists clinic_voice_notes_expiry on public.clinic_voice_notes(audio_expires_at);
alter table public.clinic_voice_notes enable row level security;
revoke all on public.clinic_voice_notes from anon, authenticated;
grant all on public.clinic_voice_notes to service_role;
-- Bucket privado: solo el servidor (service role) lee y escribe; el navegador recibe enlaces firmados de corta duración.
insert into storage.buckets (id, name, public) values ('clinic-voice-notes', 'clinic-voice-notes', false) on conflict (id) do nothing;
commit;
