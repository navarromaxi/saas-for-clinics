-- Activar la agenda del bot de WhatsApp para una clínica.
-- Requiere las migraciones 20261224_clinic_bot_settings.sql y 20261229_bot_booking.sql.

-- 1. Ver el estado (solo lectura). Para agendar hace falta: plan distinto de 'basic',
--    enabled y allow_booking en true, y una sucursal activa con reservas online y horarios cargados.
select c.id as clinic_id, c.name as clinica, c.subscription_plan,
       s.enabled, s.allow_booking, s.auto_confirm,
       b.name as sucursal, b.is_active, b.online_booking_enabled
from public.clinics c
left join public.clinic_bot_settings s on s.clinic_id = c.id
left join public.clinic_branches b on b.clinic_id = c.id
order by c.name, b.name;

-- 2. Activar: reemplazar el id por el clinic_id de la consulta anterior y quitar los "--".
--    Los turnos quedan pendientes de confirmación; la clínica los aprueba en la agenda.
-- insert into public.clinic_bot_settings (clinic_id, enabled, allow_booking)
-- values ('00000000-0000-0000-0000-000000000000', true, true)
-- on conflict (clinic_id) do update set enabled = true, allow_booking = true;
