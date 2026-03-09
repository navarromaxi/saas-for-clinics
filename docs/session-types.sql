create table if not exists public.session_types (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  name text not null,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_session_types_unique_name_per_clinic
on public.session_types (clinic_id, lower(name));

create index if not exists idx_session_types_clinic_sort
on public.session_types (clinic_id, sort_order, created_at);

create or replace function public.set_session_types_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_session_types_updated_at on public.session_types;
create trigger trg_session_types_updated_at
before update on public.session_types
for each row execute function public.set_session_types_updated_at();

alter table public.session_types enable row level security;

drop policy if exists session_types_all_member on public.session_types;
create policy session_types_all_member
on public.session_types for all
to authenticated
using (public.is_clinic_member(clinic_id))
with check (public.is_clinic_member(clinic_id));
