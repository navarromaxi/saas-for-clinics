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
    ('clinic_bot_settings', 'clinic_id enabled address phone branch_contacts allow_booking auto_confirm'),
    ('appointments', 'id clinic_id branch_id patient_id professional_name google_calendar_id google_event_id booking_source requester_first_name requester_last_name requester_phone reservation_deposit_amount reservation_accepted_terms reservation_receipt approved_at date start_time end_time status type notes'),
    ('expenses', 'id clinic_id branch_id date category amount description notes'),
    ('billing_plans', 'id clinic_id name plan_type price session_count description dental_category dental_scope dental_requires_tooth is_active'),
    ('clinic_branches', 'id clinic_id name online_booking_slug google_calendar_id google_calendar_summary google_calendar_connected online_booking_enabled online_booking_deposit_amount online_booking_slot_interval_minutes online_booking_capacity online_booking_terms schedule is_active is_primary'),
    ('exercises', 'id clinic_id name description detail category subcategory muscle_group difficulty instructions repetitions video_url'),
    ('clinics', 'id name logo_url subscription_plan clinic_type'),
    ('profiles', 'user_id full_name job_title'),
    ('waiting_list_entries', 'id clinic_id patient_id contact_name contact_phone reason priority preferred_days preferred_time status notes')
)
select e.tabla, c.columna as columna_que_falta
from esperado e
cross join lateral unnest(string_to_array(e.columnas, ' ')) as c(columna)
where not exists (
  select 1 from information_schema.columns i
  where i.table_schema = 'public' and i.table_name = e.tabla and i.column_name = c.columna
)
order by 1, 2;
