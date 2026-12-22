create table if not exists public.dress_views (
  id uuid primary key default gen_random_uuid(),
  dress_id uuid not null references public.dresses(id) on delete cascade,
  viewed_at timestamptz not null default now()
);

create index if not exists dress_views_dress_viewed_at_idx
  on public.dress_views (dress_id, viewed_at desc);

create index if not exists orders_seller_created_at_idx
  on public.orders (seller_id, created_at desc);

create index if not exists wishlist_dress_id_idx
  on public.wishlist (dress_id);

create index if not exists reviews_seller_created_at_idx
  on public.reviews (seller_id, created_at desc);

alter table public.dress_views enable row level security;

grant insert on public.dress_views to anon, authenticated;
grant select on public.dress_views to authenticated;

create policy "Anyone can record a dress view"
  on public.dress_views
  for insert
  to anon, authenticated
  with check (true);

create policy "Sellers can read views for their dresses"
  on public.dress_views
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.dresses as dress
      where dress.id = dress_views.dress_id
        and dress.seller_id = (select auth.uid())
    )
  );

create or replace function public.get_seller_analytics(p_period text default '30d')
returns table (
  listings_count bigint,
  orders_count bigint,
  pending_orders_count bigint,
  paid_revenue numeric,
  wishlist_count bigint,
  views_count bigint,
  seller_rating numeric,
  review_count bigint
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seller_id uuid := auth.uid();
  v_period text := coalesce(p_period, '30d');
  v_period_start timestamptz;
begin
  if v_seller_id is null then
    raise exception 'Authentication required';
  end if;

  if v_period not in ('7d', '30d', '90d', 'all') then
    raise exception 'Unsupported analytics period';
  end if;

  v_period_start := case v_period
    when '7d' then now() - interval '7 days'
    when '30d' then now() - interval '30 days'
    when '90d' then now() - interval '90 days'
    else '-infinity'::timestamptz
  end;

  return query
  select
    (
      select count(*)::bigint
      from public.dresses as dress
      where dress.seller_id = v_seller_id
    ),
    (
      select count(*)::bigint
      from public.orders as seller_order
      where seller_order.seller_id = v_seller_id
        and seller_order.created_at >= v_period_start
    ),
    (
      select count(*)::bigint
      from public.orders as seller_order
      where seller_order.seller_id = v_seller_id
        and seller_order.created_at >= v_period_start
        and coalesce(seller_order.status, 'pending') = 'pending'
    ),
    -- Orders are currently requests; the schema has no paid/completed state.
    0::numeric,
    (
      select count(*)::bigint
      from public.wishlist as saved_item
      join public.dresses as dress on dress.id = saved_item.dress_id
      where dress.seller_id = v_seller_id
    ),
    (
      select count(*)::bigint
      from public.dress_views as dress_view
      join public.dresses as dress on dress.id = dress_view.dress_id
      where dress.seller_id = v_seller_id
        and dress_view.viewed_at >= v_period_start
    ),
    coalesce(
      (
        select avg(review.rating)::numeric
        from public.reviews as review
        where review.seller_id = v_seller_id
          and review.reviewer_id is distinct from v_seller_id
      ),
      0::numeric
    ),
    (
      select count(*)::bigint
      from public.reviews as review
      where review.seller_id = v_seller_id
        and review.reviewer_id is distinct from v_seller_id
    );
end;
$$;

revoke all on function public.get_seller_analytics(text) from public;
grant execute on function public.get_seller_analytics(text) to authenticated;
