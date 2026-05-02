alter table public.payments
add column if not exists dental_treatment_ids jsonb;
