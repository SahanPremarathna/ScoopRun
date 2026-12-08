-- =====================================================================
-- Fix: deleting a host (auth user) failed when they had ever run a party.
--
-- ON DELETE RESTRICT is checked immediately, in the middle of the cascade:
-- the hosts → menu_items branch runs before the hosts → parties → party_items
-- branch, so menu_items → party_items (and party_items → orders) blocked the
-- delete. Making these checks DEFERRABLE INITIALLY DEFERRED moves them to
-- commit time, after the whole cascade has finished. Deleting a menu item or
-- party item that is still in use on its own is still refused (at commit).
--
-- Also lets the guard trigger ignore cascades from a party that is being
-- deleted, even when it is closed and no host session is present (e.g.
-- deleting the user from the Supabase dashboard).
-- =====================================================================

alter table public.party_items
  drop constraint party_items_menu_item_id_fkey,
  add constraint party_items_menu_item_id_fkey
    foreign key (menu_item_id) references public.menu_items (id) on delete no action
    deferrable initially deferred;

alter table public.orders
  drop constraint orders_party_item_id_party_id_fkey,
  add constraint orders_party_item_id_party_id_fkey
    foreign key (party_item_id, party_id) references public.party_items (id, party_id) on delete no action
    deferrable initially deferred;

create or replace function private.guard_party_writes() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  rec     jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_party public.parties;
  v_host  boolean;
begin
  -- Cascaded deletes (party / participant / person / host being removed) are always allowed.
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then
    return old;
  end if;
  select * into v_party from public.parties where id = (rec->>'party_id')::uuid;
  if not found then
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
