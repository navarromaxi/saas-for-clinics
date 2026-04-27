alter table public.sessions
add column if not exists exercise_category_id text,
add column if not exists exercise_subcategory_id text;

create index if not exists idx_sessions_exercise_category_id
on public.sessions (exercise_category_id);

create index if not exists idx_sessions_exercise_subcategory_id
on public.sessions (exercise_subcategory_id);
