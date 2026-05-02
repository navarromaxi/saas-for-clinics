alter table public.patients
add column if not exists dental_odontogram jsonb;
