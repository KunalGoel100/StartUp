alter table public.dress_images
add column if not exists is_cover boolean not null default false;

create unique index if not exists dress_images_one_cover_per_dress
on public.dress_images (dress_id)
where is_cover;
