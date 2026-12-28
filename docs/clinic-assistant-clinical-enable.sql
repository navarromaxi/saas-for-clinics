-- Activa los datos clínicos en el asistente interno para la(s) clínica(s) del usuario indicado.
-- Antes hay que haber corrido supabase/migrations/20261228_clinic_ai_clinical_access.sql
-- Para apagarlo: update public.clinic_ai_assistant set clinical_access = false where clinic_id = '<id>';
update public.clinic_ai_assistant a set clinical_access = true, updated_at = now()
where a.clinic_id in (
  select cm.clinic_id from public.clinic_memberships cm join auth.users u on u.id = cm.user_id
  where lower(u.email) = 'maxi_uy@hotmail.com'
);
select c.id, c.name, a.enabled, a.clinical_access from public.clinic_ai_assistant a join public.clinics c on c.id = a.clinic_id;
