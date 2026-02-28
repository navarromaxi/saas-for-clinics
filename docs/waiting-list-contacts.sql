alter table public.waiting_list_entries
alter column patient_id drop not null;

alter table public.waiting_list_entries
add column if not exists contact_name text;

alter table public.waiting_list_entries
add column if not exists contact_phone text;
