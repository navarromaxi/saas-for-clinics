alter table public.exercises
add column if not exists subcategory text;

alter table public.exercises
add column if not exists detail text;

create table if not exists public.exercise_categories (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  name text not null,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.exercise_subcategories (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  category_id uuid not null references public.exercise_categories(id) on delete restrict,
  name text not null,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_exercise_categories_clinic_id on public.exercise_categories(clinic_id);
create index if not exists idx_exercise_subcategories_clinic_id on public.exercise_subcategories(clinic_id);
create index if not exists idx_exercise_subcategories_category_id on public.exercise_subcategories(category_id);

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'exercise_categories_unique_name_per_clinic'
  ) then
    alter table public.exercise_categories
    add constraint exercise_categories_unique_name_per_clinic
    unique (clinic_id, name);
  end if;
end $$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'exercise_subcategories_unique_name_per_category'
  ) then
    alter table public.exercise_subcategories
    add constraint exercise_subcategories_unique_name_per_category
    unique (category_id, name);
  end if;
end $$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_exercise_categories_updated_at on public.exercise_categories;
create trigger trg_exercise_categories_updated_at
before update on public.exercise_categories
for each row execute function public.set_updated_at();

drop trigger if exists trg_exercise_subcategories_updated_at on public.exercise_subcategories;
create trigger trg_exercise_subcategories_updated_at
before update on public.exercise_subcategories
for each row execute function public.set_updated_at();

alter table public.exercise_categories enable row level security;
alter table public.exercise_subcategories enable row level security;

drop policy if exists exercise_categories_all_member on public.exercise_categories;
create policy exercise_categories_all_member
on public.exercise_categories for all
to authenticated
using (public.is_clinic_member(clinic_id))
with check (public.is_clinic_member(clinic_id));

drop policy if exists exercise_subcategories_all_member on public.exercise_subcategories;
create policy exercise_subcategories_all_member
on public.exercise_subcategories for all
to authenticated
using (public.is_clinic_member(clinic_id))
with check (public.is_clinic_member(clinic_id));
