alter table public.patients
add column if not exists dental_chief_complaint text,
add column if not exists dental_last_visit_date date,
add column if not exists dental_hygiene_level text,
add column if not exists dental_odontogram_summary text,
add column if not exists dental_treatment_plan text,
add column if not exists dental_observations text;

do $$
begin
  if exists (
    select 1
    from pg_constraint
    where conname = 'patients_dental_hygiene_level_check'
  ) then
    alter table public.patients drop constraint patients_dental_hygiene_level_check;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'patients_dental_hygiene_level_check'
  ) then
    alter table public.patients
    add constraint patients_dental_hygiene_level_check
    check (dental_hygiene_level in ('buena', 'regular', 'deficiente') or dental_hygiene_level is null);
  end if;
end $$;
