-- Manual installation only. The connector stays off until a clinic is explicitly enabled.
begin;
create table if not exists public.clinic_bot_settings (
  clinic_id uuid primary key references public.clinics(id) on delete cascade,
  enabled boolean not null default false,
  -- Public contact data: existing clinic/branch tables do not persist these fields.
  address text,
  phone text,
  -- Optional map: {"BRANCH_UUID": {"address": "...", "phone": "..."}}.
  -- No patient data belongs in this object. The API emits only address and phone.
  branch_contacts jsonb not null default '{}'::jsonb
    check (jsonb_typeof(branch_contacts) = 'object')
);
alter table public.clinic_bot_settings enable row level security;
revoke all on public.clinic_bot_settings from public, anon, authenticated, service_role;
grant select on public.clinic_bot_settings to service_role;
insert into public.clinic_bot_settings(clinic_id)
select id from public.clinics
on conflict (clinic_id) do nothing;
comment on table public.clinic_bot_settings is 'Read-only bot connector configuration; enabled manually per clinic, disabled by default.';
commit;
