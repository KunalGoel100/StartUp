alter table public.dress_images
add column if not exists fit_mode text not null default 'cover'
check (fit_mode in ('cover', 'contain'));
