alter table public.dress_images
add column if not exists display_order integer not null default 0;
