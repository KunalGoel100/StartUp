-- Buyer ↔ seller chat
--
-- Privacy model ("option A"):
--   * Only the buyer and the seller in a conversation can read it.
--   * Admins (app_metadata.role = 'admin', see public.is_admin()) can read a
--     conversation ONLY after one of the two people has reported it.
--   * Data is encrypted in transit (HTTPS) and at rest (Supabase disk encryption).
--   * Phone numbers, emails, addresses, outside links and payment details are
--     rejected by the database itself, so the rule can't be bypassed.
--   * Chat photos live in a private bucket that only the two people can open.

-- ---------------------------------------------------------------------------
-- 1. "Last seen" for online status
-- ---------------------------------------------------------------------------
alter table public.profiles
add column if not exists last_seen_at timestamptz;

-- ---------------------------------------------------------------------------
-- 2. Tables
-- ---------------------------------------------------------------------------
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references auth.users(id) on delete cascade,
  seller_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  buyer_last_read_at timestamptz not null default now(),
  seller_last_read_at timestamptz not null default now(),
  constraint conversations_two_different_people check (buyer_id <> seller_id)
);

-- dress_id must have the same type as dresses.id, so read that type first.
do $$
declare
  dress_id_type text;
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'conversations' and column_name = 'dress_id'
  ) then
    select format_type(a.atttypid, a.atttypmod) into dress_id_type
    from pg_attribute a
    where a.attrelid = 'public.dresses'::regclass and a.attname = 'id' and not a.attisdropped;

    execute format(
      'alter table public.conversations add column dress_id %s references public.dresses(id) on delete set null',
      dress_id_type
    );
  end if;
end;
$$;

-- One conversation per buyer + seller + dress.
create unique index if not exists conversations_one_per_dress
on public.conversations (buyer_id, seller_id, dress_id) nulls not distinct;

create index if not exists conversations_buyer_recent_idx
on public.conversations (buyer_id, last_message_at desc);

create index if not exists conversations_seller_recent_idx
on public.conversations (seller_id, last_message_at desc);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null default '' check (char_length(body) <= 2000),
  attachment_paths text[] not null default '{}' check (cardinality(attachment_paths) <= 4),
  reply_to_id uuid references public.messages(id) on delete set null,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  deleted_at timestamptz
);

create index if not exists messages_conversation_created_idx
on public.messages (conversation_id, created_at);

create index if not exists messages_sender_created_idx
on public.messages (sender_id, created_at desc);

create table if not exists public.user_blocks (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint user_blocks_not_self check (blocker_id <> blocked_id)
);

create table if not exists public.chat_reports (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reason text not null check (char_length(btrim(reason)) between 3 and 200),
  details text not null default '' check (char_length(details) <= 500),
  status text not null default 'open' check (status in ('open', 'reviewing', 'closed')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null
);

create index if not exists chat_reports_status_created_idx
on public.chat_reports (status, created_at);

alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.user_blocks enable row level security;
alter table public.chat_reports enable row level security;

-- ---------------------------------------------------------------------------
-- 3. Helper checks (security definer so policies don't loop on each other)
-- ---------------------------------------------------------------------------
create or replace function public.is_conversation_member(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.conversations c
    where c.id = p_conversation_id
      and (select auth.uid()) in (c.buyer_id, c.seller_id)
  );
$$;

create or replace function public.is_reported_conversation(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.chat_reports r where r.conversation_id = p_conversation_id
  );
$$;

-- Used by storage and realtime, where the conversation id arrives as text.
create or replace function public.is_chat_folder_member(p_folder text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.conversations c
    where c.id::text = p_folder
      and (select auth.uid()) in (c.buyer_id, c.seller_id)
  );
$$;

create or replace function public.is_blocked_between(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_blocks b
    where (b.blocker_id = p_a and b.blocked_id = p_b)
       or (b.blocker_id = p_b and b.blocked_id = p_a)
  );
$$;

-- Returns what kind of personal detail a message contains, or null.
-- Mirrors lib/chat-safety.ts in the app (keep the two in step).
create or replace function public.find_personal_info(p_text text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  t text := coalesce(p_text, '');
  number_words text[] := array[
    'zero', 'oh', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
    'shunya', 'ek', 'do', 'teen', 'char', 'paanch', 'chhe', 'saat', 'aath', 'nau'
  ];
  number_digits text[] := array[
    '0', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9',
    '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'
  ];
  found_match text[];
  digit_count integer;
  i integer;
begin
  -- "nine eight seven …" → "987 …" when several number words appear together.
  if (select count(*) from regexp_matches(t, '\m(' || array_to_string(number_words, '|') || ')\M', 'gi')) >= 6 then
    for i in 1 .. array_length(number_words, 1) loop
      t := regexp_replace(t, '\m' || number_words[i] || '\M', number_digits[i], 'gi');
    end loop;
  end if;

  -- Phone numbers: 10 to 13 digits, allowing spaces, dashes, dots or brackets.
  for found_match in select regexp_matches(t, '(?:\+?\d[\s().-]*){10,}', 'g') loop
    digit_count := char_length(regexp_replace(found_match[1], '\D', '', 'g'));
    if digit_count between 10 and 13 then
      return 'phone';
    end if;
  end loop;

  -- UPI IDs and payment apps / bank details.
  if t ~* '[[:alnum:]._-]{2,}@(ok[a-z]+|ybl|ibl|axl|upi|paytm|apl|yapl|icici|sbi|hdfcbank|axisbank|kotak|freecharge|airtel|jio)\M'
     or t ~* '\m(ifsc|gpay|google\s*pay|phone\s*pe|phonepe|paytm)\M'
     or t ~* '\ma/c\M'
     or t ~* '\maccount\s*(no|number)\M' then
    return 'payment';
  end if;

  -- Email addresses, including "name at gmail dot com".
  if t ~* '[[:alnum:]._%+-]+@[[:alnum:]-]+\.[a-z]{2,}'
     or t ~* '[[:alnum:]._+-]+\s*(\(at\)|\[at\]|\sat\s)\s*[[:alnum:]-]+\s*(\(dot\)|\[dot\]|\sdot\s)\s*[a-z]{2,}' then
    return 'email';
  end if;

  -- Links, messaging apps and social handles.
  if t ~* '(https?://|www\.)\S+'
     or t ~* '(wa\.me|t\.me|instagram\.com|facebook\.com|fb\.com|snapchat\.com)'
     or t ~* '\m(whats\s*app|watsapp|telegram|insta|instagram|snap|snapchat|signal)\M'
     or t ~* '(^|\s)@[[:alnum:]._]{3,}' then
    return 'link';
  end if;

  -- Address clues: PIN codes, house/flat numbers, street words with a number.
  if t ~* '\m(pin\s*code|pincode|postal\s*code)\M'
     or t ~ '\m[1-8]\d{2}\s?\d{3}\M'
     or t ~* '\m(house|flat|plot|door|h|apt|apartment)\s*(no\.?|number|#)?\s*[:#-]?\s*\d+[a-z]?\M'
     or t ~* '\m\d+[a-z]?[,\s]+[[:alnum:][:space:]]{0,30}\m(street|road|lane|marg|nagar|colony|sector|society|apartments?|layout|vihar|enclave|chowk)\M'
     or t ~* '\m(street|road|lane|marg|nagar|colony|sector|block|society|layout|vihar|enclave)\s*(no\.?)?\s*\d+\M'
     or t ~* '\m(my|our|home|delivery)\s+address\M' then
    return 'address';
  end if;

  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Rules when a message is sent
-- ---------------------------------------------------------------------------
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
  -- Trusted server code (service role, no signed-in user) skips these checks.
  if auth.uid() is null then
    return new;
  end if;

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

create or replace function public.messages_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.conversations c
  set last_message_at = new.created_at,
      buyer_last_read_at = case when new.sender_id = c.buyer_id then new.created_at else c.buyer_last_read_at end,
      seller_last_read_at = case when new.sender_id = c.seller_id then new.created_at else c.seller_last_read_at end
  where c.id = new.conversation_id;
  return new;
end;
$$;

revoke all on function public.messages_before_insert() from public;
revoke all on function public.messages_after_insert() from public;

drop trigger if exists messages_check_before_insert on public.messages;
create trigger messages_check_before_insert
before insert on public.messages
for each row execute function public.messages_before_insert();

drop trigger if exists messages_touch_conversation on public.messages;
create trigger messages_touch_conversation
after insert on public.messages
for each row execute function public.messages_after_insert();

-- ---------------------------------------------------------------------------
-- 5. Who can see and do what (Row Level Security)
-- ---------------------------------------------------------------------------
revoke all on public.conversations, public.messages, public.user_blocks, public.chat_reports from anon;
revoke all on public.conversations, public.messages, public.user_blocks, public.chat_reports from authenticated;

grant select on public.conversations to authenticated;
grant select, insert on public.messages to authenticated;
grant select, insert, delete on public.user_blocks to authenticated;
grant select on public.chat_reports to authenticated;

drop policy if exists "Members can read their conversations" on public.conversations;
create policy "Members can read their conversations"
on public.conversations for select to authenticated
using (
  (select auth.uid()) in (buyer_id, seller_id)
  or ((select public.is_admin()) and public.is_reported_conversation(id))
);

drop policy if exists "Members can read messages" on public.messages;
create policy "Members can read messages"
on public.messages for select to authenticated
using (
  public.is_conversation_member(conversation_id)
  or ((select public.is_admin()) and public.is_reported_conversation(conversation_id))
);

drop policy if exists "Members can send messages as themselves" on public.messages;
create policy "Members can send messages as themselves"
on public.messages for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and public.is_conversation_member(conversation_id)
);
-- No update/delete policies: edits and deletes go through edit_message()
-- and delete_message() below, which enforce the rules.

drop policy if exists "Users manage their own blocks" on public.user_blocks;
create policy "Users manage their own blocks"
on public.user_blocks for all to authenticated
using (blocker_id = (select auth.uid()))
with check (blocker_id = (select auth.uid()));

drop policy if exists "Reporters and admins can read reports" on public.chat_reports;
create policy "Reporters and admins can read reports"
on public.chat_reports for select to authenticated
using (reporter_id = (select auth.uid()) or (select public.is_admin()));

-- ---------------------------------------------------------------------------
-- 6. Actions the app calls (supabase.rpc(...))
-- ---------------------------------------------------------------------------

-- Open (or create) the chat with the maker of a dress. Returns the conversation id.
create or replace function public.start_conversation(p_dress_id text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  dress_seller uuid;
  conversation_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select d.seller_id into dress_seller from public.dresses d where d.id::text = p_dress_id;
  if dress_seller is null then
    raise exception 'Dress not found';
  end if;
  if dress_seller = auth.uid() then
    raise exception 'You can''t message yourself about your own dress';
  end if;
  if public.is_blocked_between(auth.uid(), dress_seller) then
    raise exception 'blocked: You can''t message this maker';
  end if;

  insert into public.conversations (buyer_id, seller_id, dress_id)
  select auth.uid(), d.seller_id, d.id from public.dresses d where d.id::text = p_dress_id
  on conflict (buyer_id, seller_id, dress_id) do update set buyer_id = excluded.buyer_id
  returning id into conversation_id;

  return conversation_id;
end;
$$;

create or replace function public.mark_conversation_read(p_conversation_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.conversations c
  set buyer_last_read_at = case when c.buyer_id = (select auth.uid()) then now() else c.buyer_last_read_at end,
      seller_last_read_at = case when c.seller_id = (select auth.uid()) then now() else c.seller_last_read_at end
  where c.id = p_conversation_id
    and (select auth.uid()) in (c.buyer_id, c.seller_id);
$$;

-- Edit your own message within 15 minutes. Personal-info rules apply again.
create or replace function public.edit_message(p_message_id uuid, p_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  msg public.messages;
  new_body text := btrim(coalesce(p_body, ''));
  info_kind text;
begin
  select * into msg from public.messages where id = p_message_id for update;
  if not found or msg.sender_id is distinct from auth.uid() then
    raise exception 'Message not found';
  end if;
  if msg.deleted_at is not null then
    raise exception 'This message was deleted';
  end if;
  if now() - msg.created_at > interval '15 minutes' then
    raise exception 'edit_window: Messages can only be edited for 15 minutes after sending';
  end if;
  if new_body = '' or char_length(new_body) > 2000 then
    raise exception 'Message must be between 1 and 2000 characters';
  end if;

  info_kind := public.find_personal_info(new_body);
  if info_kind is not null then
    raise exception 'personal_info:%', info_kind;
  end if;

  update public.messages
  set body = new_body, edited_at = now()
  where id = p_message_id;
end;
$$;

-- Delete your own message for everyone. Returns the photo paths so the app
-- can remove the files from storage.
create or replace function public.delete_message(p_message_id uuid)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  msg public.messages;
begin
  select * into msg from public.messages where id = p_message_id for update;
  if not found or msg.sender_id is distinct from auth.uid() then
    raise exception 'Message not found';
  end if;

  update public.messages
  set body = '', attachment_paths = '{}', deleted_at = now()
  where id = p_message_id;

  return msg.attachment_paths;
end;
$$;

create or replace function public.report_conversation(
  p_conversation_id uuid,
  p_reason text,
  p_details text default ''
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  report_id uuid;
begin
  if not public.is_conversation_member(p_conversation_id) then
    raise exception 'Conversation not found';
  end if;

  insert into public.chat_reports (conversation_id, reporter_id, reason, details)
  values (p_conversation_id, auth.uid(), btrim(p_reason), left(btrim(coalesce(p_details, '')), 500))
  returning id into report_id;

  return report_id;
end;
$$;

-- Call every minute or so while the site is open ("Online" = seen in last 2 min).
create or replace function public.touch_last_seen()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.profiles set last_seen_at = now() where id = (select auth.uid());
$$;

-- Everything the inbox needs in one call. Only returns your own conversations,
-- and only the public parts of the other person's profile.
create or replace function public.my_conversations()
returns table (
  id uuid,
  other_user_id uuid,
  other_user_name text,
  other_user_avatar text,
  other_user_city text,
  other_user_last_seen_at timestamptz,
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
    other.id,
    p.name,
    p.profile_image,
    p.city,
    p.last_seen_at,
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
  where (select auth.uid()) in (c.buyer_id, c.seller_id)
  order by c.last_message_at desc;
$$;

revoke all on function public.is_conversation_member(uuid) from public;
revoke all on function public.is_reported_conversation(uuid) from public;
revoke all on function public.is_chat_folder_member(text) from public;
revoke all on function public.is_blocked_between(uuid, uuid) from public;
revoke all on function public.find_personal_info(text) from public;
revoke all on function public.start_conversation(text) from public;
revoke all on function public.mark_conversation_read(uuid) from public;
revoke all on function public.edit_message(uuid, text) from public;
revoke all on function public.delete_message(uuid) from public;
revoke all on function public.report_conversation(uuid, text, text) from public;
revoke all on function public.touch_last_seen() from public;
revoke all on function public.my_conversations() from public;

grant execute on function public.is_conversation_member(uuid) to authenticated;
grant execute on function public.is_reported_conversation(uuid) to authenticated;
grant execute on function public.is_chat_folder_member(text) to authenticated;
grant execute on function public.is_blocked_between(uuid, uuid) to authenticated;
grant execute on function public.find_personal_info(text) to authenticated;
grant execute on function public.start_conversation(text) to authenticated;
grant execute on function public.mark_conversation_read(uuid) to authenticated;
grant execute on function public.edit_message(uuid, text) to authenticated;
grant execute on function public.delete_message(uuid) to authenticated;
grant execute on function public.report_conversation(uuid, text, text) to authenticated;
grant execute on function public.touch_last_seen() to authenticated;
grant execute on function public.my_conversations() to authenticated;

-- ---------------------------------------------------------------------------
-- 7. Private storage for chat photos: chat-images/<conversation id>/<file>.jpg
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-images', 'chat-images', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Chat members can view chat photos" on storage.objects;
create policy "Chat members can view chat photos"
on storage.objects for select to authenticated
using (
  bucket_id = 'chat-images'
  and (
    public.is_chat_folder_member((storage.foldername(name))[1])
    or (
      (select public.is_admin())
      and exists (
        select 1 from public.chat_reports r
        where r.conversation_id::text = (storage.foldername(name))[1]
      )
    )
  )
);

drop policy if exists "Chat members can upload chat photos" on storage.objects;
create policy "Chat members can upload chat photos"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'chat-images'
  and public.is_chat_folder_member((storage.foldername(name))[1])
);

drop policy if exists "Senders can delete their chat photos" on storage.objects;
create policy "Senders can delete their chat photos"
on storage.objects for delete to authenticated
using (
  bucket_id = 'chat-images'
  and owner_id = (select auth.uid())::text
);

-- ---------------------------------------------------------------------------
-- 8. Realtime: new messages, edits and deletes arrive instantly
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'conversations'
  ) then
    alter publication supabase_realtime add table public.conversations;
  end if;
end;
$$;

-- Private realtime channel per conversation ("chat:<conversation id>") for
-- "typing…" and "online in this chat". Only the two members can join.
drop policy if exists "Chat members can listen on their channel" on realtime.messages;
create policy "Chat members can listen on their channel"
on realtime.messages for select to authenticated
using (
  realtime.messages.extension in ('broadcast', 'presence')
  and (select realtime.topic()) like 'chat:%'
  and public.is_chat_folder_member(substring((select realtime.topic()) from 6))
);

drop policy if exists "Chat members can send on their channel" on realtime.messages;
create policy "Chat members can send on their channel"
on realtime.messages for insert to authenticated
with check (
  realtime.messages.extension in ('broadcast', 'presence')
  and (select realtime.topic()) like 'chat:%'
  and public.is_chat_folder_member(substring((select realtime.topic()) from 6))
);
