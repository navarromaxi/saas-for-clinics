alter table public.clinics
add column if not exists clinic_type text not null default 'physio';

do $$
begin
  if exists (
    select 1
    from pg_constraint
    where conname = 'clinics_clinic_type_check'
  ) then
    alter table public.clinics drop constraint clinics_clinic_type_check;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'clinics_clinic_type_check'
  ) then
    alter table public.clinics
    add constraint clinics_clinic_type_check
    check (clinic_type in ('physio', 'dental'));
  end if;
end $$;
