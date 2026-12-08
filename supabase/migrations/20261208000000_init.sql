-- =====================================================================
-- Scoop-Run · initial schema, RLS, RPCs, realtime, storage
--
-- Security model
--   * Hosts (Supabase Auth users) use tables directly; RLS scopes them to
--     their own rows and column-level grants restrict what they may write.
--   * Participants (anon) have NO table access. Everything goes through the
--     SECURITY DEFINER RPCs below, which validate a 32-byte session token
--     (only its SHA-256 hash is stored).
--   * "Locked" is enforced server-side three ways: set_order row-locks the
--     party (FOR SHARE), a guard trigger on orders/party_items, and a status
--     state-machine trigger on parties.
--   * Realtime: triggers broadcast a payload-free "changed" signal on the
--     public channel  party:<uuid>.  Clients refetch through RPC / RLS.
-- =====================================================================
create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;          -- not exposed via PostgREST
revoke all on schema private from public, anon, authenticated;

create type public.party_status as enum ('lobby', 'picking', 'locked', 'closed');

-- ---------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------
create table public.hosts (
  id               uuid primary key references auth.users (id) on delete cascade,
  display_name     text check (char_length(display_name) between 1 and 60),
  default_currency text not null default 'LKR' check (default_currency ~ '^[A-Z]{3}$'),
  created_at       timestamptz not null default now()
);

create table public.menu_items (
  id          uuid primary key default gen_random_uuid(),
  host_id     uuid not null default auth.uid() references public.hosts (id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 60),
  price       numeric(10,2) not null check (price >= 0 and price < 1000000),
  image_path  text check (image_path is null or image_path like host_id::text || '/%'),
  tags        text[] not null default '{}' check (cardinality(tags) <= 8),
  is_archived boolean not null default false,
  created_at  timestamptz not null default now()
);
create index menu_items_host_idx on public.menu_items (host_id) where not is_archived;

create table public.parties (
  id             uuid primary key default gen_random_uuid(),
  host_id        uuid not null default auth.uid() references public.hosts (id) on delete cascade,
  pin            text not null check (pin ~ '^[0-9]{6}$'),
  title          text check (char_length(title) <= 60),
  currency       text not null default 'LKR' check (currency ~ '^[A-Z]{3}$'),
  sponsor_name   text not null check (char_length(btrim(sponsor_name)) between 1 and 60),
  sponsor_budget numeric(12,2) check (sponsor_budget is null or sponsor_budget >= 0),
  status         public.party_status not null default 'lobby',
  created_at     timestamptz not null default now(),
  locked_at      timestamptz,
  closed_at      timestamptz
);
-- PIN unique among non-closed parties only
create unique index parties_active_pin_key on public.parties (pin) where status <> 'closed';
create index parties_host_idx on public.parties (host_id, created_at desc);

create table public.party_items (
  id             uuid primary key default gen_random_uuid(),
  party_id       uuid not null references public.parties (id) on delete cascade,
  menu_item_id   uuid not null references public.menu_items (id) on delete restrict,
  base_price     numeric(10,2) not null,   -- snapshot of library price (set by trigger)
  price_override numeric(10,2) check (price_override is null or (price_override >= 0 and price_override < 1000000)),
  is_sold_out    boolean not null default false,
  sort_order     int not null default 0,
  unique (party_id, menu_item_id),
  unique (id, party_id)
);

create table public.participants (
  id                 uuid primary key default gen_random_uuid(),
  party_id           uuid not null references public.parties (id) on delete cascade,
  display_name       text not null check (char_length(btrim(display_name)) between 1 and 40),
  session_token_hash bytea not null unique,
  joined_at          timestamptz not null default now(),
  unique (id, party_id)
);
create index participants_party_idx on public.participants (party_id);

create table public.people (
  id                        uuid primary key default gen_random_uuid(),
  party_id                  uuid not null references public.parties (id) on delete cascade,
  name                      text not null check (char_length(btrim(name)) between 1 and 40),
  created_by_participant_id uuid not null,
  is_proxy                  boolean not null default false,
  created_at                timestamptz not null default now(),
  unique (id, party_id),
  foreign key (created_by_participant_id, party_id)
    references public.participants (id, party_id) on delete cascade
);
create unique index people_one_self_per_participant
  on public.people (created_by_participant_id) where not is_proxy;
create index people_party_idx on public.people (party_id);

create table public.orders (
  id                       uuid primary key default gen_random_uuid(),
  party_id                 uuid not null references public.parties (id) on delete cascade,
  person_id                uuid not null,      -- for_name  = people.name
  picked_by_participant_id uuid not null,      -- picked_by = participants.display_name
  party_item_id            uuid not null,
  qty                      smallint not null check (qty between 1 and 20),
  note                     text check (char_length(note) <= 140),
  is_purchased             boolean not null default false,
  is_handed_out            boolean not null default false,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  unique (person_id, party_item_id),
  foreign key (person_id, party_id)                references public.people (id, party_id)       on delete cascade,
  foreign key (party_item_id, party_id)            references public.party_items (id, party_id)  on delete restrict,
  foreign key (picked_by_participant_id, party_id) references public.participants (id, party_id) on delete cascade
);
create index orders_party_idx on public.orders (party_id);
create index orders_item_idx  on public.orders (party_item_id);

-- Host-facing flattened view (RLS of the underlying tables applies)
create view public.party_order_lines with (security_invoker = true) as
select o.id, o.party_id, o.qty, o.note, o.is_purchased, o.is_handed_out, o.created_at,
       o.person_id,  pe.name        as for_name, pe.is_proxy,
       o.picked_by_participant_id,  pa.display_name as picked_by_name,
       o.party_item_id, mi.name     as item_name, mi.image_path,
       coalesce(pi.price_override, pi.base_price)         as unit_price,
       o.qty * coalesce(pi.price_override, pi.base_price) as line_total
from public.orders o
join public.people       pe on pe.id = o.person_id
join public.participants pa on pa.id = o.picked_by_participant_id
join public.party_items  pi on pi.id = o.party_item_id
join public.menu_items   mi on mi.id = pi.menu_item_id;

-- ---------------------------------------------------------------------
-- 2. Private helpers & triggers
-- ---------------------------------------------------------------------
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.hosts (id) values (new.id) on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

create function private.hash_token(p_token text) returns bytea
language sql immutable set search_path = '' as $$
  select extensions.digest(p_token, 'sha256')
$$;

create function private.clean_name(p text) returns text
language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(coalesce(p, ''), '\s+', ' ', 'g'))
$$;

create function private.is_party_host(p_party_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.parties
                 where id = p_party_id and host_id = (select auth.uid()))
$$;

create function private.require_participant(p_party_id uuid, p_token text)
returns public.participants
language plpgsql stable security definer set search_path = '' as $$
declare v public.participants;
begin
  if p_token is null or char_length(p_token) <> 64 then
    raise exception 'invalid_session';
  end if;
  select * into v from public.participants
   where party_id = p_party_id and session_token_hash = private.hash_token(p_token);
  if not found then raise exception 'invalid_session'; end if;
  return v;
end $$;

-- Row-locks the party so a concurrent "lock" can't race a pick.
create function private.assert_picking_open(p_party_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_status public.party_status;
begin
  select status into v_status from public.parties where id = p_party_id for share;
  if v_status is distinct from 'picking' then raise exception 'party_not_open'; end if;
end $$;

-- Status machine: lobby→picking→locked⇄picking, any→closed (terminal)
create function private.parties_before_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status = 'closed' then raise exception 'party_closed'; end if;
  if new.status is distinct from old.status then
    if not (   (old.status = 'lobby'   and new.status = 'picking')
            or (old.status = 'picking' and new.status = 'locked')
            or (old.status = 'locked'  and new.status = 'picking')
            or  new.status = 'closed') then
      raise exception 'invalid_status_transition';
    end if;
    new.locked_at := case when new.status = 'locked'  then now()
                          when new.status = 'picking' then null
                          else old.locked_at end;
    if new.status = 'closed' then new.closed_at := now(); end if;
  end if;
  return new;
end $$;
create trigger parties_status_guard before update on public.parties
  for each row execute function private.parties_before_update();

-- Server-side lock enforcement for orders & party_items.
create function private.guard_party_writes() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  rec     jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_party public.parties;
  v_host  boolean;
begin
  select * into v_party from public.parties where id = (rec->>'party_id')::uuid;
  if not found then  -- parent is being deleted (cascade)
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  v_host := coalesce(auth.uid() = v_party.host_id, false);
  if v_party.status = 'closed' and not (v_host and tg_op = 'DELETE') then
    raise exception 'party_closed';
  end if;
  if v_party.status <> 'picking' and not v_host then
    raise exception 'party_not_open';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger orders_guard before insert or update or delete on public.orders
  for each row execute function private.guard_party_writes();
create trigger party_items_guard before insert or update or delete on public.party_items
  for each row execute function private.guard_party_writes();

create function private.party_items_set_base_price() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select price into new.base_price from public.menu_items where id = new.menu_item_id;
  return new;
end $$;
create trigger party_items_base_price before insert on public.party_items
  for each row execute function private.party_items_set_base_price();

create function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
create trigger orders_touch before update on public.orders
  for each row execute function private.touch_updated_at();

-- Realtime: payload-free "something changed" signal per party
create function private.broadcast_party_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  rec  jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_id uuid  := case when tg_table_name = 'parties' then (rec->>'id')::uuid
                     else (rec->>'party_id')::uuid end;
begin
  perform realtime.send(
    jsonb_build_object('table', tg_table_name, 'op', tg_op),
    'changed', 'party:' || v_id::text, false);
  return null;
end $$;
create trigger rt_parties      after insert or update or delete on public.parties      for each row execute function private.broadcast_party_change();
create trigger rt_party_items  after insert or update or delete on public.party_items  for each row execute function private.broadcast_party_change();
create trigger rt_participants after insert or update or delete on public.participants for each row execute function private.broadcast_party_change();
create trigger rt_people       after insert or update or delete on public.people       for each row execute function private.broadcast_party_change();
create trigger rt_orders       after insert or update or delete on public.orders       for each row execute function private.broadcast_party_change();

-- ---------------------------------------------------------------------
-- 3. Row Level Security (hosts only; anon has no table access)
-- ---------------------------------------------------------------------
alter table public.hosts        enable row level security;
alter table public.menu_items   enable row level security;
alter table public.parties      enable row level security;
alter table public.party_items  enable row level security;
alter table public.participants enable row level security;
alter table public.people       enable row level security;
alter table public.orders       enable row level security;

create policy hosts_self on public.hosts for all to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy menu_items_owner on public.menu_items for all to authenticated
  using (host_id = (select auth.uid())) with check (host_id = (select auth.uid()));

create policy parties_owner on public.parties for all to authenticated
  using (host_id = (select auth.uid())) with check (host_id = (select auth.uid()));

create policy party_items_host on public.party_items for all to authenticated
  using (private.is_party_host(party_id))
  with check (private.is_party_host(party_id)
              and exists (select 1 from public.menu_items m
                          where m.id = menu_item_id and m.host_id = (select auth.uid())));

create policy participants_host_read on public.participants for select to authenticated using (private.is_party_host(party_id));
create policy participants_host_kick on public.participants for delete to authenticated using (private.is_party_host(party_id));
create policy people_host_read       on public.people       for select to authenticated using (private.is_party_host(party_id));
create policy people_host_delete     on public.people       for delete to authenticated using (private.is_party_host(party_id));
create policy orders_host_read       on public.orders       for select to authenticated using (private.is_party_host(party_id));
create policy orders_host_update     on public.orders       for update to authenticated
  using (private.is_party_host(party_id)) with check (private.is_party_host(party_id));
create policy orders_host_delete     on public.orders       for delete to authenticated using (private.is_party_host(party_id));

-- Column-level privileges: hosts can only touch these columns
revoke all on all tables in schema public from anon, authenticated;

grant select, update (display_name, default_currency)                   on public.hosts        to authenticated;
grant select, delete, insert (name, price, image_path, tags),
      update (name, price, image_path, tags, is_archived)               on public.menu_items   to authenticated;
grant select, delete, insert (host_id, pin, title, currency, sponsor_name, sponsor_budget),
      update (title, currency, sponsor_name, sponsor_budget, status)    on public.parties      to authenticated;
grant select, delete, insert (party_id, menu_item_id, price_override, sort_order),
      update (price_override, is_sold_out, sort_order)                  on public.party_items  to authenticated;
grant select, delete                                                    on public.participants to authenticated;
grant select, delete                                                    on public.people       to authenticated;
grant select, delete, update (qty, note, is_purchased, is_handed_out)   on public.orders       to authenticated;
grant select                                                            on public.party_order_lines to authenticated;

grant usage on schema private to authenticated;
revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_party_host(uuid) to authenticated;   -- used by policies

-- ---------------------------------------------------------------------
-- 4. Host RPC
-- ---------------------------------------------------------------------
-- p_items: [{ "menu_item_id": uuid, "price_override": number|null }, ...]
create function public.create_party(
  p_sponsor_name text, p_items jsonb,
  p_title text default null, p_sponsor_budget numeric default null, p_currency text default 'LKR')
returns public.parties
language plpgsql security invoker set search_path = '' as $$
declare
  v_party public.parties;
  v_pin   text;
  b       bytea;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'no_items';
  end if;
  for attempt in 1..10 loop
    b := extensions.gen_random_bytes(3);
    v_pin := lpad((((get_byte(b, 0) << 16) | (get_byte(b, 1) << 8) | get_byte(b, 2)) % 1000000)::text, 6, '0');
    begin
      insert into public.parties (host_id, pin, title, currency, sponsor_name, sponsor_budget)
      values (auth.uid(), v_pin, nullif(btrim(p_title), ''), coalesce(p_currency, 'LKR'),
              btrim(p_sponsor_name), p_sponsor_budget)
      returning * into v_party;
      exit;
    exception when unique_violation then
      if attempt = 10 then raise exception 'pin_exhausted'; end if;
    end;
  end loop;

  insert into public.party_items (party_id, menu_item_id, price_override, sort_order)
  select v_party.id, (e->>'menu_item_id')::uuid, (e->>'price_override')::numeric, ord::int
  from jsonb_array_elements(p_items) with ordinality as t(e, ord);

  return v_party;
end $$;

-- ---------------------------------------------------------------------
-- 5. Participant RPCs (anon; token-validated)
-- ---------------------------------------------------------------------
create function public.peek_party(p_pin text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('title', title, 'sponsor_name', sponsor_name, 'status', status)
  from public.parties where pin = p_pin and status <> 'closed'
$$;

create function public.join_party(p_pin text, p_name text, p_allow_duplicate boolean default false)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_name   text := private.clean_name(p_name);
  v_party  public.parties;
  v_dup    public.people;
  v_token  text;
  v_pid    uuid;
  v_person uuid;
begin
  if p_pin is null or p_pin !~ '^[0-9]{6}$' then raise exception 'invalid_pin'; end if;
  if char_length(v_name) not between 1 and 40 then raise exception 'invalid_name'; end if;

  select * into v_party from public.parties where pin = p_pin and status <> 'closed';
  if not found then raise exception 'party_not_found'; end if;
  if (select count(*) from public.participants where party_id = v_party.id) >= 300 then
    raise exception 'party_full';
  end if;

  if not coalesce(p_allow_duplicate, false) then
    select * into v_dup from public.people
     where party_id = v_party.id and lower(name) = lower(v_name) limit 1;
    if found then
      return jsonb_build_object('status', 'duplicate_name', 'name', v_dup.name,
        'is_proxy', v_dup.is_proxy,
        'picked_by', (select display_name from public.participants where id = v_dup.created_by_participant_id));
    end if;
  end if;

  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.participants (party_id, display_name, session_token_hash)
  values (v_party.id, v_name, private.hash_token(v_token)) returning id into v_pid;
  insert into public.people (party_id, name, created_by_participant_id, is_proxy)
  values (v_party.id, v_name, v_pid, false) returning id into v_person;

  return jsonb_build_object('status', 'joined', 'party_id', v_party.id,
    'participant_id', v_pid, 'person_id', v_person, 'session_token', v_token);
end $$;

create function public.get_party_state(p_party_id uuid, p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_me public.participants;
begin
  v_me := private.require_participant(p_party_id, p_token);
  return jsonb_build_object(
    'party', (select jsonb_build_object('id', p.id, 'pin', p.pin, 'title', p.title,
                'currency', p.currency, 'sponsor_name', p.sponsor_name, 'status', p.status)
              from public.parties p where p.id = p_party_id),
    'me', jsonb_build_object('participant_id', v_me.id, 'display_name', v_me.display_name),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
               'party_item_id', pi.id, 'name', mi.name, 'image_path', mi.image_path, 'tags', to_jsonb(mi.tags),
               'price', coalesce(pi.price_override, pi.base_price), 'is_sold_out', pi.is_sold_out)
             order by pi.sort_order, mi.name)
      from public.party_items pi join public.menu_items mi on mi.id = pi.menu_item_id
      where pi.party_id = p_party_id), '[]'::jsonb),
    'people', coalesce((
      select jsonb_agg(jsonb_build_object('id', pe.id, 'name', pe.name, 'is_proxy', pe.is_proxy)
             order by pe.is_proxy, pe.created_at)
      from public.people pe where pe.created_by_participant_id = v_me.id), '[]'::jsonb),
    'orders', coalesce((
      select jsonb_agg(jsonb_build_object('id', o.id, 'person_id', o.person_id,
               'party_item_id', o.party_item_id, 'qty', o.qty, 'note', o.note,
               'is_handed_out', o.is_handed_out) order by o.created_at)
      from public.orders o join public.people pe on pe.id = o.person_id
      where pe.created_by_participant_id = v_me.id), '[]'::jsonb),
    'roster', coalesce((
      select jsonb_agg(display_name order by joined_at)
      from public.participants where party_id = p_party_id), '[]'::jsonb)
  );
end $$;

create function public.add_proxy_person(p_party_id uuid, p_token text, p_name text,
                                        p_allow_duplicate boolean default false)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_me   public.participants;
  v_name text := private.clean_name(p_name);
  v_dup  public.people;
  v_id   uuid;
begin
  v_me := private.require_participant(p_party_id, p_token);
  perform private.assert_picking_open(p_party_id);
  if char_length(v_name) not between 1 and 40 then raise exception 'invalid_name'; end if;

  select * into v_dup from public.people
   where party_id = p_party_id and lower(name) = lower(v_name)
   order by (created_by_participant_id = v_me.id) desc limit 1;
  if found then
    if v_dup.created_by_participant_id = v_me.id then
      return jsonb_build_object('status', 'exists', 'person_id', v_dup.id, 'name', v_dup.name);
    elsif not coalesce(p_allow_duplicate, false) then
      return jsonb_build_object('status', 'duplicate_name', 'name', v_dup.name, 'is_proxy', v_dup.is_proxy,
        'picked_by', (select display_name from public.participants where id = v_dup.created_by_participant_id));
    end if;
  end if;

  if (select count(*) from public.people
      where created_by_participant_id = v_me.id and is_proxy) >= 10 then
    raise exception 'too_many_proxies';
  end if;

  insert into public.people (party_id, name, created_by_participant_id, is_proxy)
  values (p_party_id, v_name, v_me.id, true) returning id into v_id;
  return jsonb_build_object('status', 'added', 'person_id', v_id, 'name', v_name);
end $$;

create function public.remove_proxy_person(p_party_id uuid, p_token text, p_person_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_me public.participants;
begin
  v_me := private.require_participant(p_party_id, p_token);
  perform private.assert_picking_open(p_party_id);
  delete from public.people
   where id = p_person_id and party_id = p_party_id
     and created_by_participant_id = v_me.id and is_proxy;
  if not found then raise exception 'not_your_person'; end if;
end $$;

-- qty = 0 removes the line. The client always sends the full desired state.
create function public.set_order(p_party_id uuid, p_token text, p_person_id uuid,
                                 p_party_item_id uuid, p_qty int, p_note text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_me    public.participants;
  v_item  public.party_items;
  v_prev  smallint;
  v_note  text := nullif(btrim(p_note), '');
  v_order public.orders;
begin
  v_me := private.require_participant(p_party_id, p_token);
  perform private.assert_picking_open(p_party_id);
  if p_qty is null or p_qty not between 0 and 20 then raise exception 'invalid_qty'; end if;
  if char_length(v_note) > 140 then raise exception 'invalid_note'; end if;
  if not exists (select 1 from public.people where id = p_person_id and party_id = p_party_id
                 and created_by_participant_id = v_me.id) then
    raise exception 'not_your_person';
  end if;
  select * into v_item from public.party_items where id = p_party_item_id and party_id = p_party_id;
  if not found then raise exception 'item_not_found'; end if;

  select qty into v_prev from public.orders
   where person_id = p_person_id and party_item_id = p_party_item_id;

  if p_qty = 0 then
    delete from public.orders where person_id = p_person_id and party_item_id = p_party_item_id;
    return jsonb_build_object('status', 'removed');
  end if;
  if v_item.is_sold_out and p_qty > coalesce(v_prev, 0) then raise exception 'sold_out'; end if;

  insert into public.orders (party_id, person_id, picked_by_participant_id, party_item_id, qty, note)
  values (p_party_id, p_person_id, v_me.id, p_party_item_id, p_qty, v_note)
  on conflict (person_id, party_item_id)
  do update set qty = excluded.qty, note = excluded.note,
                picked_by_participant_id = excluded.picked_by_participant_id
  returning * into v_order;

  return jsonb_build_object('status', 'saved', 'order', jsonb_build_object(
    'id', v_order.id, 'person_id', v_order.person_id, 'party_item_id', v_order.party_item_id,
    'qty', v_order.qty, 'note', v_order.note));
end $$;

-- Function privileges
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.create_party(text, jsonb, text, numeric, text)            to authenticated;
grant execute on function public.peek_party(text)                                         to anon, authenticated;
grant execute on function public.join_party(text, text, boolean)                          to anon, authenticated;
grant execute on function public.get_party_state(uuid, text)                              to anon, authenticated;
grant execute on function public.add_proxy_person(uuid, text, text, boolean)              to anon, authenticated;
grant execute on function public.remove_proxy_person(uuid, text, uuid)                    to anon, authenticated;
grant execute on function public.set_order(uuid, text, uuid, uuid, int, text)             to anon, authenticated;

-- ---------------------------------------------------------------------
-- 6. Storage: public-read bucket, host writes only to "<uid>/..."
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('menu-images', 'menu-images', true, 2097152, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

create policy "menu-images owner select" on storage.objects for select to authenticated
  using (bucket_id = 'menu-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "menu-images owner insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'menu-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "menu-images owner update" on storage.objects for update to authenticated
  using (bucket_id = 'menu-images' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'menu-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "menu-images owner delete" on storage.objects for delete to authenticated
  using (bucket_id = 'menu-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
