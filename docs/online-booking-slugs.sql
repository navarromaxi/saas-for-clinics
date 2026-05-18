alter table public.clinic_branches
add column if not exists online_booking_slug text;

create unique index if not exists idx_clinic_branches_online_booking_slug_unique
on public.clinic_branches (lower(online_booking_slug))
where online_booking_slug is not null;
