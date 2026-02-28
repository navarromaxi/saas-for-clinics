-- Agrega tipo de tarjeta en pagos (opcional)
alter table public.payments
add column if not exists card_type text;

alter table public.payments
add column if not exists card_brand text;

-- Limpieza de valores previos no validos
update public.payments
set card_type = null
where card_type is not null
  and card_type not in ('credito', 'debito', 'otra');

-- Constraint de valores permitidos
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'payments_card_type_check'
  ) then
    alter table public.payments
    add constraint payments_card_type_check
    check (card_type is null or card_type in ('credito', 'debito', 'otra'));
  end if;
end $$;

-- Longitud razonable para marca de tarjeta
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'payments_card_brand_length_check'
  ) then
    alter table public.payments
    add constraint payments_card_brand_length_check
    check (card_brand is null or char_length(card_brand) <= 80);
  end if;
end $$;
