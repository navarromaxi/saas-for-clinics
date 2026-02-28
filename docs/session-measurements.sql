alter table public.sessions
add column if not exists measurements jsonb not null default '[]'::jsonb;
