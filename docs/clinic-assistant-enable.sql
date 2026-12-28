-- Activa el asistente virtual para la(s) clínica(s) del usuario indicado. Cambiá el email si hace falta.
-- Para apagarlo: update public.clinic_ai_assistant set enabled = false where clinic_id = '<id>';
insert into public.clinic_ai_assistant (clinic_id, enabled)
select cm.clinic_id, true
from public.clinic_memberships cm
join auth.users u on u.id = cm.user_id
where lower(u.email) = 'maxi_uy@hotmail.com'
on conflict (clinic_id) do update set enabled = true, updated_at = now();

select c.id, c.name, a.enabled from public.clinic_ai_assistant a join public.clinics c on c.id = a.clinic_id;
