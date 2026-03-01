alter table public.payments
add column if not exists attachments jsonb not null default '[]'::jsonb;
