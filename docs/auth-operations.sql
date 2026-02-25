-- ===========================================
-- OPERACIONES DE CUENTAS (SUSPENDER / ACTIVAR)
-- ===========================================

-- 1) Agregar estado de cuenta por usuario (si aun no existe)
alter table public.profiles
add column if not exists is_active boolean not null default true;

-- 2) Permitir leer is_active en su propio perfil (si no existe la policy)
do $$
begin
  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'profiles'
      and policyname = 'profiles_select_own'
  ) then
    create policy profiles_select_own
    on public.profiles for select
    to authenticated
    using (user_id = auth.uid());
  end if;
end $$;

-- 3) SUSPENDER por email (bloquea acceso aunque cambie password)
-- Reemplaza correo abajo:
update public.profiles p
set is_active = false
from auth.users u
where p.user_id = u.id
  and lower(u.email) = lower('cliente@clinica.com');

-- 4) REACTIVAR por email
update public.profiles p
set is_active = true
from auth.users u
where p.user_id = u.id
  and lower(u.email) = lower('cliente@clinica.com');

-- 5) VER ESTADO DE USUARIOS
select
  u.email,
  p.full_name,
  p.is_active,
  c.name as clinic_name,
  cm.role
from public.profiles p
join auth.users u on u.id = p.user_id
join public.clinic_memberships cm on cm.user_id = p.user_id
join public.clinics c on c.id = cm.clinic_id
order by u.created_at desc;

