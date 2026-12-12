-- Admin access uses the trusted Supabase app_metadata.role claim, never user-editable metadata.
create table if not exists public.seller_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  maker_name text not null check (char_length(btrim(maker_name)) between 2 and 100),
  city text not null check (char_length(btrim(city)) between 2 and 100),
  contact_email text not null check (char_length(btrim(contact_email)) between 3 and 254),
  portfolio_url text not null default '',
  craft_description text not null check (char_length(btrim(craft_description)) between 30 and 2000),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  rejection_reason text,
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  constraint seller_applications_portfolio_url_check
    check (
      char_length(portfolio_url) <= 500
      and (portfolio_url = '' or portfolio_url ~* '^https?://')
    )
);

insert into public.seller_applications (
  user_id,
  maker_name,
  city,
  contact_email,
  craft_description,
  status,
  reviewed_at
)
select
  existing_sellers.seller_id,
  coalesce(nullif(btrim(profiles.name), ''), 'Existing Atelier Folk seller'),
  coalesce(nullif(btrim(profiles.city), ''), 'Not provided'),
  coalesce(nullif(btrim(profiles.email), ''), 'Not provided'),
  'Existing marketplace seller grandfathered when seller verification was introduced.',
  'approved',
  now()
from (
  select distinct seller_id
  from public.dresses
  where seller_id is not null
) as existing_sellers
left join public.profiles on profiles.id = existing_sellers.seller_id
on conflict (user_id) do nothing;

alter table public.seller_applications enable row level security;

create index if not exists seller_applications_status_submitted_at_idx
on public.seller_applications (status, submitted_at);

create or replace function public.is_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false);
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

create policy "Users and admins can read seller applications"
on public.seller_applications
for select
to authenticated
using (user_id = (select auth.uid()) or (select public.is_admin()));

grant select on public.seller_applications to authenticated;

create or replace function public.submit_seller_application(
  p_maker_name text,
  p_city text,
  p_contact_email text,
  p_portfolio_url text,
  p_craft_description text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  application_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  insert into public.seller_applications (
    user_id,
    maker_name,
    city,
    contact_email,
    portfolio_url,
    craft_description,
    status,
    rejection_reason,
    submitted_at,
    reviewed_at,
    reviewed_by
  )
  values (
    auth.uid(),
    btrim(p_maker_name),
    btrim(p_city),
    lower(btrim(p_contact_email)),
    btrim(coalesce(p_portfolio_url, '')),
    btrim(p_craft_description),
    'pending',
    null,
    now(),
    null,
    null
  )
  on conflict (user_id) do update
  set maker_name = excluded.maker_name,
      city = excluded.city,
      contact_email = excluded.contact_email,
      portfolio_url = excluded.portfolio_url,
      craft_description = excluded.craft_description,
      status = 'pending',
      rejection_reason = null,
      submitted_at = now(),
      reviewed_at = null,
      reviewed_by = null
  where public.seller_applications.status <> 'approved'
  returning id into application_id;

  if application_id is null then
    raise exception 'This seller account is already approved';
  end if;

  return application_id;
end;
$$;

revoke all on function public.submit_seller_application(text, text, text, text, text) from public;
grant execute on function public.submit_seller_application(text, text, text, text, text) to authenticated;

create or replace function public.review_seller_application(
  p_application_id uuid,
  p_decision text,
  p_rejection_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  if p_decision is null or p_decision not in ('approved', 'rejected') then
    raise exception 'Decision must be approved or rejected';
  end if;

  if p_decision = 'rejected' and (
    char_length(btrim(coalesce(p_rejection_reason, ''))) < 3
    or char_length(btrim(coalesce(p_rejection_reason, ''))) > 1000
  ) then
    raise exception 'A rejection reason between 3 and 1000 characters is required';
  end if;

  update public.seller_applications
  set status = p_decision,
      rejection_reason = case
        when p_decision = 'rejected' then btrim(p_rejection_reason)
        else null
      end,
      reviewed_at = now(),
      reviewed_by = auth.uid()
  where id = p_application_id;

  if not found then
    raise exception 'Seller application not found';
  end if;
end;
$$;

revoke all on function public.review_seller_application(uuid, text, text) from public;
grant execute on function public.review_seller_application(uuid, text, text) to authenticated;

create or replace function public.require_approved_seller()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null then
    if new.seller_id is distinct from auth.uid() then
      raise exception 'You can only publish a dress under your own seller account';
    end if;

    if not exists (
      select 1
      from public.seller_applications
      where user_id = auth.uid()
        and status = 'approved'
    ) then
      raise exception 'Seller approval is required before publishing dresses';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.require_approved_seller() from public;

create trigger require_approved_seller_before_dress_insert
before insert or update of seller_id on public.dresses
for each row
execute function public.require_approved_seller();
