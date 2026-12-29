-- Solo lectura: lista las columnas que la app usa y que faltan en la base.
-- Pegar en Supabase > SQL Editor > Run. Si no devuelve filas, no falta nada.
with esperado(tabla, columnas) as (
  values
    ('patients', 'id clinic_id cedula first_name last_name email phone date_of_birth gender address occupation emergency_contact_name emergency_contact_phone emergency_contact_relationship medical_history allergies contraindications current_medications diagnosis referred_by notes dental_chief_complaint dental_last_visit_date dental_hygiene_level dental_odontogram dental_treatments dental_odontogram_summary dental_treatment_plan dental_observations status'),
    ('payments', 'id clinic_id branch_id patient_id session_id payment_kind account_name package_sessions_total linked_session_ids dental_treatment_ids amount method card_type card_brand status date description attachments'),
    ('sessions', 'id clinic_id branch_id patient_id professional_name exercise_category_id exercise_subcategory_id date duration type notes template_used objectives techniques evolution measurements'),
    ('patient_documents', 'id clinic_id patient_id name type url uploaded_at'),
    ('session_documents', 'id clinic_id session_id name type url uploaded_at'),
    ('dental_consultations', 'id clinic_id branch_id patient_id professional_name date type chief_complaint findings procedures recommendations notes odontogram treatment payment_summary supplies_used'),
    ('supplies', 'id clinic_id branch_id name category unit current_stock minimum_stock unit_cost supplier description is_active'),
    ('supply_movements', 'id clinic_id supply_id branch_id type quantity previous_stock new_stock unit_cost notes date'),
    ('clinic_ai_assistant', 'clinic_id enabled instructions clinical_access'),
    ('clinic_bot_settings', 'clinic_id enabled address phone branch_contacts allow_booking auto_confirm')
)
select e.tabla, c.columna as columna_que_falta
from esperado e
cross join lateral unnest(string_to_array(e.columnas, ' ')) as c(columna)
where not exists (
  select 1 from information_schema.columns i
  where i.table_schema = 'public' and i.table_name = e.tabla and i.column_name = c.columna
)
order by 1, 2;
