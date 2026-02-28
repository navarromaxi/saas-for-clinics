alter table public.profiles
add column if not exists job_title text not null default 'Fisioterapeuta';

update public.profiles
set job_title = 'Fisioterapeuta'
where job_title is null or btrim(job_title) = '';
