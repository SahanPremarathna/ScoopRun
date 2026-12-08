-- =====================================================================
-- One treat per person + "confirm my pick".
--
-- * set_order only accepts qty 0 or 1. Picking a different item for the
--   same person swaps the choice (the previous pick is removed in the same
--   transaction, with the person row-locked so quick taps can't race).
-- * A trigger enforces the rule for every write path (including hosts
--   editing orders directly): qty can't exceed 1 and a person can't have
--   two orders. It only fires when qty/person/item change, so ticking
--   "bought" / "handed out" on older parties keeps working.
-- * participants.confirmed_at: set by confirm_picks(); cleared whenever the
--   participant changes a pick, so the host always sees an up-to-date state.
-- =====================================================================

alter table public.participants add column confirmed_at timestamptz;

create or replace function private.enforce_one_treat() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.qty > 1 then
    raise exception 'one_treat_only';
  end if;
  if exists (select 1 from public.orders o where o.person_id = new.person_id and o.id <> new.id) then
    raise exception 'one_treat_only';
  end if;
  return new;
end $$;

create trigger orders_one_treat
  before insert or update of qty, person_id, party_item_id on public.orders
  for each row execute function private.enforce_one_treat();

-- qty = 0 removes the pick; qty = 1 sets/swaps it. The note is kept with the pick.
create or replace function public.set_order(p_party_id uuid, p_token text, p_person_id uuid,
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
  if p_qty is null or p_qty not between 0 and 1 then raise exception 'one_treat_only'; end if;
  if char_length(v_note) > 140 then raise exception 'invalid_note'; end if;
  -- Row-lock the person so two quick taps on different items can't both win.
  perform 1 from public.people where id = p_person_id and party_id = p_party_id
     and created_by_participant_id = v_me.id for update;
  if not found then raise exception 'not_your_person'; end if;
  select * into v_item from public.party_items where id = p_party_item_id and party_id = p_party_id;
  if not found then raise exception 'item_not_found'; end if;

  select qty into v_prev from public.orders
   where person_id = p_person_id and party_item_id = p_party_item_id;

  if p_qty = 0 then
    delete from public.orders where person_id = p_person_id and party_item_id = p_party_item_id;
    update public.participants set confirmed_at = null where id = v_me.id and confirmed_at is not null;
    return jsonb_build_object('status', 'removed');
  end if;
  if v_item.is_sold_out and v_prev is null then raise exception 'sold_out'; end if;

  -- Swap: drop this person's other pick(s) before saving the new one.
  delete from public.orders where person_id = p_person_id and party_item_id <> p_party_item_id;

  insert into public.orders (party_id, person_id, picked_by_participant_id, party_item_id, qty, note)
  values (p_party_id, p_person_id, v_me.id, p_party_item_id, 1, v_note)
  on conflict (person_id, party_item_id)
  do update set qty = 1, note = excluded.note,
                picked_by_participant_id = excluded.picked_by_participant_id
  returning * into v_order;

  update public.participants set confirmed_at = null where id = v_me.id and confirmed_at is not null;

  return jsonb_build_object('status', 'saved', 'order', jsonb_build_object(
    'id', v_order.id, 'person_id', v_order.person_id, 'party_item_id', v_order.party_item_id,
    'qty', v_order.qty, 'note', v_order.note));
end $$;

revoke execute on function public.set_order(uuid, text, uuid, uuid, int, text) from public;
grant execute on function public.set_order(uuid, text, uuid, uuid, int, text) to anon, authenticated;

-- Confirm (or un-confirm) "I'm done picking". Confirming needs at least one pick.
create function public.confirm_picks(p_party_id uuid, p_token text, p_confirmed boolean default true)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_me public.participants;
  v_at timestamptz;
begin
  v_me := private.require_participant(p_party_id, p_token);
  perform private.assert_picking_open(p_party_id);
  if coalesce(p_confirmed, true) then
    if not exists (select 1 from public.orders o join public.people pe on pe.id = o.person_id
                   where pe.created_by_participant_id = v_me.id) then
      raise exception 'nothing_picked';
    end if;
    v_at := now();
  end if;
  update public.participants set confirmed_at = v_at where id = v_me.id;
  return jsonb_build_object('confirmed_at', v_at);
end $$;

revoke execute on function public.confirm_picks(uuid, text, boolean) from public;
grant execute on function public.confirm_picks(uuid, text, boolean) to anon, authenticated;

-- Participants now also see whether they confirmed.
create or replace function public.get_party_state(p_party_id uuid, p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_me public.participants;
begin
  v_me := private.require_participant(p_party_id, p_token);
  return jsonb_build_object(
    'party', (select jsonb_build_object('id', p.id, 'pin', p.pin, 'title', p.title,
                'currency', p.currency, 'sponsor_name', p.sponsor_name, 'status', p.status)
              from public.parties p where p.id = p_party_id),
    'me', jsonb_build_object('participant_id', v_me.id, 'display_name', v_me.display_name,
                             'confirmed_at', v_me.confirmed_at),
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
