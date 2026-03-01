alter table public.payments
add column if not exists payment_kind text not null default 'individual';

alter table public.payments
add column if not exists account_name text;

alter table public.payments
add column if not exists package_sessions_total integer;

alter table public.payments
add column if not exists linked_session_ids jsonb not null default '[]'::jsonb;

update public.payments
set payment_kind = 'individual'
where payment_kind is null or btrim(payment_kind) = '';

update public.payments
set linked_session_ids = '[]'::jsonb
where linked_session_ids is null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'payments_payment_kind_check'
  ) then
    alter table public.payments
    add constraint payments_payment_kind_check
    check (payment_kind in ('individual', 'cuponera'));
  end if;
end $$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'payments_package_sessions_total_check'
  ) then
    alter table public.payments
    add constraint payments_package_sessions_total_check
    check (
      package_sessions_total is null
      or package_sessions_total >= 2
    );
  end if;
end $$;
