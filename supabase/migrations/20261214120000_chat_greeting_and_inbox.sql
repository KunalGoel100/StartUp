-- Chat follow-up:
--   * When a buyer starts a chat, the maker's greeting is added automatically
--     as the first message (the only automatic message).
--   * A seller only sees a chat in their inbox once the customer has written.
--   * The inbox also returns your role (buyer/seller) and when the other person
--     last read the chat (for "Seen").

alter table public.messages
add column if not exists kind text not null default 'text'
check (kind in ('text', 'greeting'));

-- Same rules as before, plus: people can only send normal messages; the
-- greeting can only be added by start_conversation().
create or replace function public.messages_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  convo public.conversations;
  other_person uuid;
  info_kind text;
  recent_count integer;
  path text;
begin
  -- Greeting added by start_conversation() (flag is local to that transaction).
  if current_setting('chat.system_message', true) = 'on' then
    return new;
  end if;

  -- Trusted server code (service role, no signed-in user) skips these checks.
  if auth.uid() is null then
    return new;
  end if;

  new.kind := 'text';

  if new.sender_id is distinct from auth.uid() then
    raise exception 'You can only send messages as yourself';
  end if;

  select * into convo from public.conversations where id = new.conversation_id;
  if not found or auth.uid() not in (convo.buyer_id, convo.seller_id) then
    raise exception 'Conversation not found';
  end if;

  other_person := case when auth.uid() = convo.buyer_id then convo.seller_id else convo.buyer_id end;
  if public.is_blocked_between(auth.uid(), other_person) then
    raise exception 'blocked: You can''t send messages in this conversation';
  end if;

  new.body := btrim(coalesce(new.body, ''));
  if new.body = '' and cardinality(new.attachment_paths) = 0 then
    raise exception 'Message is empty';
  end if;

  info_kind := public.find_personal_info(new.body);
  if info_kind is not null then
    raise exception 'personal_info:%', info_kind;
  end if;

  foreach path in array new.attachment_paths loop
    if path !~ ('^' || new.conversation_id::text || '/[[:alnum:]._-]+$') then
      raise exception 'Invalid picture';
    end if;
  end loop;

  if new.reply_to_id is not null and not exists (
    select 1 from public.messages m
    where m.id = new.reply_to_id and m.conversation_id = new.conversation_id
  ) then
    raise exception 'Invalid reply';
  end if;

  select count(*) into recent_count
  from public.messages
  where sender_id = auth.uid() and created_at > now() - interval '1 minute';
  if recent_count >= 20 then
    raise exception 'rate_limited: You are sending messages too quickly';
  end if;

  new.created_at := now();
  new.edited_at := null;
  new.deleted_at := null;
  return new;
end;
$$;

revoke all on function public.messages_before_insert() from public;

-- Open (or create) the chat with the maker of a dress. A new chat starts with
-- the maker's greeting. Returns the conversation id.
create or replace function public.start_conversation(p_dress_id text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  dress_seller uuid;
  dress_title text;
  maker_name text;
  existing_id uuid;
  new_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select d.seller_id, d.title into dress_seller, dress_title
  from public.dresses d where d.id::text = p_dress_id;
  if dress_seller is null then
    raise exception 'Dress not found';
  end if;
  if dress_seller = auth.uid() then
    raise exception 'You can''t message yourself about your own dress';
  end if;
  if public.is_blocked_between(auth.uid(), dress_seller) then
    raise exception 'blocked: You can''t message this maker';
  end if;

  select c.id into existing_id
  from public.conversations c
  join public.dresses d on d.id = c.dress_id
  where c.buyer_id = auth.uid() and c.seller_id = dress_seller and d.id::text = p_dress_id;
  if existing_id is not null then
    return existing_id;
  end if;

  insert into public.conversations (buyer_id, seller_id, dress_id)
  select auth.uid(), d.seller_id, d.id from public.dresses d where d.id::text = p_dress_id
  on conflict (buyer_id, seller_id, dress_id) do update set buyer_id = excluded.buyer_id
  returning id into new_id;

  -- The one automatic message: the maker's greeting.
  if not exists (select 1 from public.messages m where m.conversation_id = new_id) then
    select nullif(btrim(p.name), '') into maker_name from public.profiles p where p.id = dress_seller;

    perform set_config('chat.system_message', 'on', true);
    insert into public.messages (conversation_id, sender_id, body, kind)
    values (
      new_id,
      dress_seller,
      'Hi! 👋 Thanks for your interest in “' || coalesce(dress_title, 'my dress') || '”. '
        || coalesce('I''m ' || maker_name || ', the maker. ', '')
        || 'Ask me anything about sizes, fabric or custom changes.',
      'greeting'
    );
    perform set_config('chat.system_message', 'off', true);
  end if;

  return new_id;
end;
$$;

revoke all on function public.start_conversation(text) from public;
grant execute on function public.start_conversation(text) to authenticated;

-- The inbox now also returns my role and when the other person last read.
-- (Return columns changed, so the old version must be dropped first.)
drop function if exists public.my_conversations();

create function public.my_conversations()
returns table (
  id uuid,
  my_role text,
  other_user_id uuid,
  other_user_name text,
  other_user_avatar text,
  other_user_city text,
  other_user_last_seen_at timestamptz,
  other_last_read_at timestamptz,
  dress_id text,
  dress_title text,
  dress_price text,
  dress_image text,
  last_message_at timestamptz,
  last_message_body text,
  last_message_sender_id uuid,
  last_message_has_photos boolean,
  last_message_deleted boolean,
  unread_count bigint,
  blocked_by_me boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    c.id,
    case when c.buyer_id = (select auth.uid()) then 'buyer' else 'seller' end,
    other.id,
    p.name,
    p.profile_image,
    p.city,
    p.last_seen_at,
    case when c.buyer_id = (select auth.uid()) then c.seller_last_read_at else c.buyer_last_read_at end,
    c.dress_id::text,
    d.title,
    d.price::text,
    (
      select di.image_url from public.dress_images di
      where di.dress_id = c.dress_id
      order by di.is_cover desc, di.display_order asc
      limit 1
    ),
    c.last_message_at,
    lm.body,
    lm.sender_id,
    coalesce(cardinality(lm.attachment_paths) > 0, false),
    coalesce(lm.deleted_at is not null, false),
    (
      select count(*) from public.messages m
      where m.conversation_id = c.id
        and m.sender_id <> (select auth.uid())
        and m.created_at > case
          when c.buyer_id = (select auth.uid()) then c.buyer_last_read_at
          else c.seller_last_read_at
        end
    ),
    exists (
      select 1 from public.user_blocks b
      where b.blocker_id = (select auth.uid()) and b.blocked_id = other.id
    )
  from public.conversations c
  cross join lateral (
    select case when c.buyer_id = (select auth.uid()) then c.seller_id else c.buyer_id end as id
  ) other
  left join public.profiles p on p.id = other.id
  left join public.dresses d on d.id = c.dress_id
  left join lateral (
    select m.body, m.sender_id, m.attachment_paths, m.deleted_at
    from public.messages m
    where m.conversation_id = c.id
    order by m.created_at desc
    limit 1
  ) lm on true
  where (
      c.buyer_id = (select auth.uid())
      or (
        c.seller_id = (select auth.uid())
        -- Sellers see a chat once the customer has actually written something.
        and exists (
          select 1 from public.messages m
          where m.conversation_id = c.id and m.sender_id = c.buyer_id
        )
      )
    )
  order by c.last_message_at desc;
$$;

revoke all on function public.my_conversations() from public;
grant execute on function public.my_conversations() to authenticated;
