-- Permiso aparte para que el asistente interno lea datos clínicos. Apagado por defecto: se activa por clínica.
alter table public.clinic_ai_assistant add column if not exists clinical_access boolean not null default false;
