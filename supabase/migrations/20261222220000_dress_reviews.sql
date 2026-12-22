create table if not exists public.dress_reviews (
  id uuid primary key default gen_random_uuid(),
  dress_id uuid not null references public.dresses(id) on delete cascade,
  reviewer_id uuid not null references auth.users(id) on delete cascade,
  review_text text not null
    check (char_length(btrim(review_text)) between 1 and 1000),
  rating smallint not null check (rating between 1 and 5),
  created_at timestamptz not null default now(),
  constraint dress_reviews_dress_reviewer_unique unique (dress_id, reviewer_id)
);

create index if not exists dress_reviews_dress_created_at_idx
  on public.dress_reviews (dress_id, created_at desc);

alter table public.dress_reviews enable row level security;

grant select on public.dress_reviews to anon, authenticated;
grant insert, update, delete on public.dress_reviews to authenticated;

create policy "Anyone can read dress reviews"
  on public.dress_reviews
  for select
  to anon, authenticated
  using (true);

create policy "Members can review other makers' dresses"
  on public.dress_reviews
  for insert
  to authenticated
  with check (
    reviewer_id = (select auth.uid())
    and exists (
      select 1
      from public.dresses as dress
      where dress.id = dress_reviews.dress_id
        and dress.seller_id is distinct from (select auth.uid())
    )
  );

create policy "Members can update their own dress reviews"
  on public.dress_reviews
  for update
  to authenticated
  using (reviewer_id = (select auth.uid()))
  with check (
    reviewer_id = (select auth.uid())
    and exists (
      select 1
      from public.dresses as dress
      where dress.id = dress_reviews.dress_id
        and dress.seller_id is distinct from (select auth.uid())
    )
  );

create policy "Members can delete their own dress reviews"
  on public.dress_reviews
  for delete
  to authenticated
  using (reviewer_id = (select auth.uid()));
