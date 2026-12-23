-- Requires billing-plans.sql, payment-packages.sql, branches.sql,
-- payments-card-type.sql and profiles.is_active. Does not enable public forms.
begin;
create table public.clinic_admin_settings (
  clinic_id uuid primary key references public.clinics(id) on delete cascade,
  enrollment_enabled boolean not null default false,
  payments_enabled boolean not null default false,
  plan_ids uuid[] not null default '{}',
  transfer_instructions text not null default '',
  templates jsonb not null default '{}'
);
create table public.clinic_qr_requests (
  id uuid primary key,
  clinic_id uuid not null references public.clinics(id),
  branch_id uuid not null references public.clinic_branches(id),
  kind text not null check (kind in ('enrollment', 'payment')),
  document text not null,
  first_name text not null,
  last_name text not null,
  phone text not null,
  email text not null default '',
  date_of_birth date,
  gender text not null default 'otro' check (gender in ('masculino','femenino','otro')),
  plan_id uuid not null references public.billing_plans(id),
  plan_name text not null,
  plan_type text not null,
  session_count integer,
  amount numeric(12,2) not null check (amount > 0),
  method text not null check (method in ('efectivo','transferencia','tarjeta')),
  card_type text check (card_type in ('debito','credito')),
  card_brand text,
  receipt_path text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  patient_id uuid references public.patients(id),
  payment_id uuid references public.payments(id),
  review_note text,
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  check (method <> 'transferencia' or receipt_path is not null),
  check (method <> 'tarjeta' or (card_type is not null and length(card_brand) > 0))
);
create unique index clinic_qr_pending_document on public.clinic_qr_requests(clinic_id, document) where status = 'pending';
create index clinic_qr_requests_recent on public.clinic_qr_requests(clinic_id, created_at desc);
create table public.clinic_alert_contacts (
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  alert_key text not null check (length(alert_key) <= 20000),
  contacted_at timestamptz not null default now(),
  contacted_by uuid not null,
  primary key (clinic_id, alert_key)
);
alter table public.clinic_admin_settings enable row level security;
alter table public.clinic_qr_requests enable row level security;
alter table public.clinic_alert_contacts enable row level security;
revoke all on public.clinic_admin_settings, public.clinic_qr_requests, public.clinic_alert_contacts from anon, authenticated;
grant all on public.clinic_admin_settings, public.clinic_qr_requests, public.clinic_alert_contacts to service_role;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('clinic-qr-receipts', 'clinic-qr-receipts', false, 4194304, array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do nothing;

create function public.submit_clinic_qr_request(p_clinic uuid, p_payload jsonb, p_receipt text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  cfg public.clinic_admin_settings%rowtype;
  plan public.billing_plans%rowtype;
  existing public.clinic_qr_requests%rowtype;
  doc text := upper(regexp_replace(p_payload->>'document', '[^a-zA-Z0-9]', '', 'g'));
  request_id uuid := (p_payload->>'id')::uuid;
begin
  -- Serializes submissions and reviews within a clinic, including rate checks.
  perform 1 from public.clinics where id = p_clinic for update;
  if not found then raise exception 'Solicitud no disponible'; end if;
  select * into cfg from public.clinic_admin_settings where clinic_id = p_clinic;
  if not found or not (case p_payload->>'kind' when 'enrollment' then cfg.enrollment_enabled when 'payment' then cfg.payments_enabled else false end) then
    raise exception 'Formulario no habilitado';
  end if;
  select * into existing from public.clinic_qr_requests where id = request_id;
  if found then
    if existing.clinic_id = p_clinic and existing.document = doc
      and existing.plan_id = (p_payload->>'planId')::uuid and existing.kind = p_payload->>'kind'
      and existing.branch_id = (p_payload->>'branchId')::uuid
      and existing.amount = (p_payload->>'expectedAmount')::numeric
      and existing.first_name = p_payload->>'firstName' and existing.last_name = p_payload->>'lastName'
      and existing.phone = p_payload->>'phone' and existing.email = coalesce(p_payload->>'email','')
      and existing.date_of_birth is not distinct from nullif(p_payload->>'dateOfBirth','')::date
      and existing.gender = coalesce(p_payload->>'gender','otro')
      and existing.method = p_payload->>'method'
      and existing.card_type is not distinct from nullif(p_payload->>'cardType','')
      and existing.card_brand is not distinct from nullif(p_payload->>'cardBrand','') then return; end if;
    raise exception 'Identificador de solicitud en uso';
  end if;
  if (select count(*) from public.clinic_qr_requests where clinic_id = p_clinic and created_at > now() - interval '1 hour') >= 100
    or (select count(*) from public.clinic_qr_requests where clinic_id = p_clinic and document = doc and created_at > now() - interval '1 day') >= 5 then
    raise exception 'Límite de solicitudes alcanzado';
  end if;
  if length(doc) < 4 or length(doc) > 30 then raise exception 'Documento inválido'; end if;
  if exists (select 1 from public.clinic_qr_requests where clinic_id = p_clinic and document = doc and status = 'pending') then raise exception 'Ya existe una solicitud pendiente'; end if;
  if not exists (select 1 from public.clinic_branches where id = (p_payload->>'branchId')::uuid and clinic_id = p_clinic and is_active) then raise exception 'Sucursal no disponible'; end if;
  select * into plan from public.billing_plans where id = (p_payload->>'planId')::uuid and clinic_id = p_clinic and is_active and id = any(cfg.plan_ids);
  if not found or (plan.plan_type = 'cuponera' and coalesce(plan.session_count,0) < 2) then raise exception 'Plan no disponible'; end if;
  if plan.price <> (p_payload->>'expectedAmount')::numeric then raise exception 'El precio cambió. Recargá el formulario'; end if;
  if p_receipt is not null and p_receipt not like p_clinic::text || '/' || request_id::text || '/%' then raise exception 'Comprobante inválido'; end if;
  insert into public.clinic_qr_requests(id, clinic_id, branch_id, kind, document, first_name, last_name, phone, email, date_of_birth, gender, plan_id, plan_name, plan_type, session_count, amount, method, card_type, card_brand, receipt_path)
  values (request_id, p_clinic, (p_payload->>'branchId')::uuid, p_payload->>'kind', doc, p_payload->>'firstName', p_payload->>'lastName', p_payload->>'phone', coalesce(p_payload->>'email',''), nullif(p_payload->>'dateOfBirth','')::date, coalesce(p_payload->>'gender','otro'), plan.id, plan.name, plan.plan_type, plan.session_count, plan.price, p_payload->>'method', nullif(p_payload->>'cardType',''), nullif(p_payload->>'cardBrand',''), p_receipt);
end $$;

create function public.review_clinic_qr_request(p_clinic uuid, p_id uuid, p_user uuid, p_approve boolean, p_date date, p_note text)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  req public.clinic_qr_requests%rowtype;
  patient uuid;
  payment uuid;
  matches integer;
begin
  if not exists (select 1 from public.clinic_memberships m join public.profiles p on p.user_id = m.user_id where m.clinic_id = p_clinic and m.user_id = p_user and p.is_active) then raise exception 'Sin acceso'; end if;
  perform 1 from public.clinics where id = p_clinic for update;
  select * into req from public.clinic_qr_requests where id = p_id and clinic_id = p_clinic for update;
  if not found then raise exception 'Solicitud no encontrada'; end if;
  if req.status <> 'pending' then
    if req.status = 'approved' and p_approve then return req.payment_id; end if;
    if req.status = 'rejected' and not p_approve then return null; end if;
    raise exception 'La solicitud ya fue revisada';
  end if;
  if not p_approve then
    if length(trim(coalesce(p_note,''))) = 0 then raise exception 'Indicá el motivo del rechazo'; end if;
    update public.clinic_qr_requests set status = 'rejected', review_note = left(p_note,1000), reviewed_by = p_user, reviewed_at = now() where id = req.id;
    return null;
  end if;
  if p_date is null or p_date > (now() at time zone 'America/Montevideo')::date then raise exception 'Fecha de cobro inválida'; end if;
  if not exists (select 1 from public.billing_plans where id = req.plan_id and clinic_id = p_clinic and is_active) then raise exception 'Plan desactivado'; end if;
  if not exists (select 1 from public.clinic_branches where id = req.branch_id and clinic_id = p_clinic and is_active) then raise exception 'Sucursal desactivada'; end if;
  select count(*), (array_agg(id))[1] into matches, patient from public.patients where clinic_id = p_clinic and upper(regexp_replace(cedula,'[^a-zA-Z0-9]','','g')) = req.document;
  if req.kind = 'enrollment' then
    if matches > 0 then raise exception 'Ya existe un paciente con ese documento. Revisá y rechazá la solicitud de alta'; end if;
    insert into public.patients(clinic_id, cedula, first_name, last_name, email, phone, date_of_birth, gender, address, occupation, emergency_contact_name, emergency_contact_phone, emergency_contact_relationship, medical_history, allergies, current_medications, diagnosis, referred_by, notes, status)
    values(p_clinic, req.document, req.first_name, req.last_name, req.email, req.phone, req.date_of_birth, req.gender, '', '', '', '', '', '', '', '', '', '', '', 'activo') returning id into patient;
  else
    if matches <> 1 then raise exception 'No se pudo identificar un único paciente. Revisá el documento'; end if;
    -- Staff reviews supplied name/phone before approval; the public endpoint reveals no patient records.
  end if;
  insert into public.payments(clinic_id, branch_id, patient_id, payment_kind, account_name, package_sessions_total, linked_session_ids, amount, method, card_type, card_brand, status, date, description)
  values(p_clinic, req.branch_id, patient, case when req.plan_type = 'cuponera' then 'cuponera' else 'individual' end, case when req.plan_type = 'cuponera' then req.plan_name end, case when req.plan_type = 'cuponera' then req.session_count end, '[]'::jsonb, req.amount, req.method, req.card_type, req.card_brand, 'pagado', p_date, req.plan_name || ' · Solicitud QR ' || req.id::text) returning id into payment;
  update public.clinic_qr_requests set status = 'approved', patient_id = patient, payment_id = payment, review_note = left(p_note,1000), reviewed_by = p_user, reviewed_at = now() where id = req.id;
  return payment;
end $$;
revoke all on function public.submit_clinic_qr_request(uuid,jsonb,text) from public, anon, authenticated;
revoke all on function public.review_clinic_qr_request(uuid,uuid,uuid,boolean,date,text) from public, anon, authenticated;
grant execute on function public.submit_clinic_qr_request(uuid,jsonb,text) to service_role;
grant execute on function public.review_clinic_qr_request(uuid,uuid,uuid,boolean,date,text) to service_role;
commit;
