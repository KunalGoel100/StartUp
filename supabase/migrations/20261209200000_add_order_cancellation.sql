alter table public.orders
add column if not exists status text not null default 'pending';

create or replace function public.decline_order(p_order_id text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  affected_rows integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  update public.orders
  set status = 'cancelled'
  where id::text = p_order_id
    and seller_id = auth.uid()
    and coalesce(status, 'pending') = 'pending';

  get diagnostics affected_rows = row_count;
  return affected_rows = 1;
end;
$$;

revoke all on function public.decline_order(text) from public;
grant execute on function public.decline_order(text) to authenticated;
