alter table public.clinic_branches
add column if not exists google_calendar_id text,
add column if not exists google_calendar_summary text,
add column if not exists google_calendar_connected boolean not null default false;

update public.clinic_branches
set google_calendar_connected = true
where google_calendar_id is not null;

create index if not exists idx_clinic_branches_google_calendar_id
on public.clinic_branches (google_calendar_id);

create table if not exists public.branch_google_connections (
  branch_id uuid primary key references public.clinic_branches(id) on delete cascade,
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  encrypted_refresh_token text not null,
  scope text,
  token_type text,
  refresh_token_expires_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_branch_google_connections_clinic_id
on public.branch_google_connections (clinic_id);

drop trigger if exists trg_branch_google_connections_updated_at on public.branch_google_connections;
create trigger trg_branch_google_connections_updated_at
before update on public.branch_google_connections
for each row execute function public.set_updated_at();

alter table public.branch_google_connections enable row level security;
