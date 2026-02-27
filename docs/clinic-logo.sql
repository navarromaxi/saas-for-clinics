-- Personalizacion de logo por clinica
alter table public.clinics
add column if not exists logo_url text;

-- Asegura RLS habilitado
alter table public.clinics enable row level security;

-- Permitir que usuarios autenticados vean su clinica
drop policy if exists clinics_select_member on public.clinics;
create policy clinics_select_member
on public.clinics for select
to authenticated
using (public.is_clinic_member(id));

-- Permitir actualizar nombre/logo de su propia clinica
drop policy if exists clinics_update_member on public.clinics;
create policy clinics_update_member
on public.clinics for update
to authenticated
using (public.is_clinic_member(id))
with check (public.is_clinic_member(id));
