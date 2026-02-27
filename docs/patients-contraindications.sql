-- Nuevo campo: contraindicaciones en pacientes
alter table public.patients
add column if not exists contraindications text not null default '';

-- Normaliza nulos previos
update public.patients
set contraindications = ''
where contraindications is null;
