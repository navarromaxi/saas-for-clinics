alter table public.clinic_branches
add column if not exists online_booking_enabled boolean not null default false,
add column if not exists online_booking_deposit_amount numeric(10,2) not null default 500,
add column if not exists online_booking_slot_interval_minutes integer not null default 30,
add column if not exists online_booking_capacity integer not null default 1,
add column if not exists online_booking_terms text;

alter table public.appointments
alter column patient_id drop not null;

alter table public.appointments
add column if not exists booking_source text not null default 'manual',
add column if not exists requester_first_name text,
add column if not exists requester_last_name text,
add column if not exists requester_phone text,
add column if not exists reservation_deposit_amount numeric(10,2),
add column if not exists reservation_accepted_terms boolean not null default false,
add column if not exists reservation_receipt jsonb,
add column if not exists approved_at timestamptz;

do $$
begin
  if exists (
    select 1
    from pg_constraint
    where conname = 'appointments_status_check'
  ) then
    alter table public.appointments drop constraint appointments_status_check;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'appointments_status_check'
  ) then
    alter table public.appointments
    add constraint appointments_status_check
    check (status in ('programado', 'pendiente_confirmacion', 'realizado', 'cancelado', 'no_asistio'));
  end if;
end $$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'appointments_booking_source_check'
  ) then
    alter table public.appointments
    add constraint appointments_booking_source_check
    check (booking_source in ('manual', 'online'));
  end if;
end $$;

create index if not exists idx_appointments_pending_confirmation
on public.appointments (clinic_id, status, date);

create index if not exists idx_appointments_branch_date
on public.appointments (branch_id, date);
