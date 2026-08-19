alter table public.group_therapy_sessions
  add column if not exists public_token uuid not null default gen_random_uuid();

create unique index if not exists group_therapy_sessions_public_token_key
  on public.group_therapy_sessions (public_token);
