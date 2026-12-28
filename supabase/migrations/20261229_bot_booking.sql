-- El bot de WhatsApp puede agendar, mover y cancelar turnos de la persona que escribe. Apagado por defecto.
-- allow_booking: habilita las operaciones de agenda del bot. auto_confirm: si es false (por defecto) los turnos quedan
-- "pendientes de confirmación" para que la clínica los apruebe; si es true quedan programados directamente.
begin;
alter table public.clinic_bot_settings add column if not exists allow_booking boolean not null default false;
alter table public.clinic_bot_settings add column if not exists auto_confirm boolean not null default false;
commit;
