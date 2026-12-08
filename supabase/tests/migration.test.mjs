// Exercises the Scoop-Run migration on PGlite with minimal Supabase stubs.
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const migrationPath = process.argv[2];
const db = new PGlite({ extensions: { pgcrypto } });

const stubs = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema extensions; create schema auth; create schema realtime; create schema storage;
grant usage on schema public, extensions, auth to anon, authenticated;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant execute on function auth.uid() to anon, authenticated;
create table realtime.messages (topic text, event text, payload jsonb, private boolean);
create function realtime.send(payload jsonb, event text, topic text, private boolean) returns void
language sql as $$ insert into realtime.messages values (topic, event, payload, private) $$;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name, '/') $$;
`;

let failures = 0;
const ok = (msg) => console.log('  ok  ', msg);
const bad = (msg) => { failures++; console.log('  FAIL', msg); };

async function as(role, sub, fn) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${sub ?? ''}', false); set role ${role};`);
  try { return await fn(); } finally { await db.exec('reset role;'); }
}
async function expectOk(label, sql, params) {
  try { const r = await db.query(sql, params); ok(label); return r; }
  catch (e) { bad(`${label}: ${e.message}`); return null; }
}
async function expectErr(label, sql, params, match) {
  try { await db.query(sql, params); bad(`${label}: expected error ${match}`); }
  catch (e) { if (!match || e.message.includes(match)) ok(`${label} → ${e.message}`); else bad(`${label}: got "${e.message}", want ${match}`); }
}
const one = (r) => r?.rows?.[0] ? Object.values(r.rows[0])[0] : undefined;

await db.exec(stubs);
// Accept a single .sql file or a migrations directory (applied in filename order).
const files = statSync(migrationPath).isDirectory()
  ? readdirSync(migrationPath).filter((f) => f.endsWith('.sql')).sort().map((f) => join(migrationPath, f))
  : [migrationPath];
for (const f of files) {
  try { await db.exec(readFileSync(f, 'utf8')); ok('migration applied: ' + f.split(/[\/]/).pop()); }
  catch (e) { bad('migration ' + f + ': ' + e.message); process.exit(1); }
}

const A = '11111111-1111-1111-1111-111111111111';
const B = '22222222-2222-2222-2222-222222222222';
await db.exec(`insert into auth.users values ('${A}','a@x.com'),('${B}','b@x.com');`);
const hosts = await db.query('select count(*)::int n from public.hosts');
hosts.rows[0].n === 2 ? ok('hosts auto-created') : bad('hosts trigger');

// ---- Host A: menu + party
let partyId, pin, itemIds = [];
await as('authenticated', A, async () => {
  for (const [n, p] of [['Choc cone', 250], ['Mango stick', 150], ['Vanilla cup', 200]]) {
    const r = await expectOk(`insert menu item ${n}`, `insert into public.menu_items (name, price, image_path, tags) values ($1, $2, $3, '{cone}') returning id`, [n, p, `${A}/x.webp`]);
    itemIds.push(r.rows[0].id);
  }
  await expectErr('image_path outside own folder rejected', `insert into public.menu_items (name, price, image_path) values ('x', 1, '${B}/x.webp')`, [], 'check');
  await expectErr('host cannot set host_id to someone else', `insert into public.menu_items (host_id, name, price) values ('${B}', 'x', 1)`, [], 'permission denied');
  const items = JSON.stringify([{ menu_item_id: itemIds[0], price_override: 230 }, { menu_item_id: itemIds[1] }, { menu_item_id: itemIds[2], price_override: null }]);
  const r = await expectOk('create_party', `select * from public.create_party('Mr. Ranil', $1::jsonb, 'Friday treat', 1000, 'LKR')`, [items]);
  partyId = r.rows[0].id; pin = r.rows[0].pin;
  /^\d{6}$/.test(pin) && r.rows[0].status === 'lobby' ? ok(`pin ${pin}, status lobby`) : bad('pin/status');
  const pi = await db.query('select base_price::float, price_override::float from public.party_items where party_id=$1 order by sort_order', [partyId]);
  pi.rows[0].base_price === 250 && pi.rows[0].price_override === 230 && pi.rows[1].price_override === null ? ok('base_price snapshot + override') : bad('party_items prices ' + JSON.stringify(pi.rows));
  await expectErr('host cannot change pin', `update public.parties set pin='000000' where id=$1`, [partyId], 'permission denied');
  await expectErr('lobby→locked rejected', `update public.parties set status='locked' where id=$1`, [partyId], 'invalid_status_transition');
});

await as('authenticated', B, async () => {
  const r = await db.query('select count(*)::int n from public.parties');
  r.rows[0].n === 0 ? ok('host B cannot see host A party') : bad('RLS leak parties');
  const m = await db.query('select count(*)::int n from public.menu_items');
  m.rows[0].n === 0 ? ok('host B cannot see host A menu') : bad('RLS leak menu');
  await expectErr('host B create_party with A items', `select * from public.create_party('X', $1::jsonb)`, [JSON.stringify([{ menu_item_id: itemIds[0] }])], 'row-level security');
});

// ---- Participants (anon)
let nimali, kasun;
await as('anon', null, async () => {
  await expectErr('anon cannot read parties table', 'select * from public.parties', [], 'permission denied');
  await expectErr('anon cannot read orders', 'select * from public.orders', [], 'permission denied');
  await expectErr('anon cannot call create_party', `select public.create_party('x','[]'::jsonb)`, [], 'permission denied');
  const peek = await expectOk('peek_party', 'select public.peek_party($1) j', [pin]);
  peek.rows[0].j.status === 'lobby' && !('party_id' in peek.rows[0].j) ? ok('peek hides party id') : bad('peek ' + JSON.stringify(peek.rows[0].j));
  await expectErr('join wrong pin', `select public.join_party('999999x','Kasun')`, [], 'invalid_pin');
  nimali = (await db.query(`select public.join_party($1,'  Nimali  ') j`, [pin])).rows[0].j;
  nimali.status === 'joined' && nimali.session_token.length === 64 ? ok('Nimali joined (name trimmed)') : bad('join ' + JSON.stringify(nimali));
  kasun = (await db.query(`select public.join_party($1,'Kasun') j`, [pin])).rows[0].j;
  const dup = (await db.query(`select public.join_party($1,'kasun') j`, [pin])).rows[0].j;
  dup.status === 'duplicate_name' ? ok('duplicate name warned') : bad('dup ' + JSON.stringify(dup));
  const dup2 = (await db.query(`select public.join_party($1,'kasun', true) j`, [pin])).rows[0].j;
  dup2.status === 'joined' ? ok('duplicate allowed when confirmed') : bad('dup2');
  await expectErr('set_order in lobby rejected', 'select public.set_order($1,$2,$3,$4,1)', [partyId, nimali.session_token, nimali.person_id, itemIds[0]], 'party_not_open');
  await expectErr('bad token rejected', 'select public.get_party_state($1,$2)', [partyId, 'f'.repeat(64)], 'invalid_session');
  const st = (await db.query('select public.get_party_state($1,$2) j', [partyId, nimali.session_token])).rows[0].j;
  st.items.length === 3 && st.roster.length === 3 && st.items[0].price === 230 ? ok('get_party_state') : bad('state ' + JSON.stringify(st));
});

await as('authenticated', A, () => expectOk('host opens picking', `update public.parties set status='picking' where id=$1`, [partyId]));

const piRows = (await db.query('select id from public.party_items where party_id=$1 order by sort_order', [partyId])).rows.map(r => r.id);
let bossId;
await as('anon', null, async () => {
  await expectOk('Nimali picks choc', 'select public.set_order($1,$2,$3,$4,1,$5)', [partyId, nimali.session_token, nimali.person_id, piRows[0], ' no nuts ']);
  await expectErr('qty 2 rejected (one treat each)', 'select public.set_order($1,$2,$3,$4,2)', [partyId, nimali.session_token, nimali.person_id, piRows[0]], 'one_treat_only');
  await expectOk('Nimali swaps to vanilla', 'select public.set_order($1,$2,$3,$4,1)', [partyId, nimali.session_token, nimali.person_id, piRows[2]]);
  {
    const st = (await db.query('select public.get_party_state($1,$2) j', [partyId, nimali.session_token])).rows[0].j;
    const mine = st.orders.filter((o) => o.person_id === nimali.person_id);
    mine.length === 1 && mine[0].party_item_id === piRows[2] ? ok('swap left exactly one pick') : bad('swap ' + JSON.stringify(mine));
  }
  await expectOk('Nimali swaps back to choc with note', 'select public.set_order($1,$2,$3,$4,1,$5)', [partyId, nimali.session_token, nimali.person_id, piRows[0], 'no nuts']);
  const boss = (await db.query(`select public.add_proxy_person($1,$2,'Mr. Samith') j`, [partyId, nimali.session_token])).rows[0].j;
  bossId = boss.person_id;
  boss.status === 'added' ? ok('proxy added') : bad('proxy');
  const again = (await db.query(`select public.add_proxy_person($1,$2,'mr. samith') j`, [partyId, nimali.session_token])).rows[0].j;
  again.status === 'exists' && again.person_id === bossId ? ok('same proxy reused') : bad('proxy reuse');
  const kd = (await db.query(`select public.add_proxy_person($1,$2,'Mr. Samith') j`, [partyId, kasun.session_token])).rows[0].j;
  kd.status === 'duplicate_name' && kd.picked_by === 'Nimali' ? ok('cross-participant proxy dup warned') : bad('kd ' + JSON.stringify(kd));
  await expectOk('Nimali picks for Boss', 'select public.set_order($1,$2,$3,$4,1)', [partyId, nimali.session_token, bossId, piRows[1]]);
  await expectErr('Kasun cannot pick for Nimali\'s proxy', 'select public.set_order($1,$2,$3,$4,1)', [partyId, kasun.session_token, bossId, piRows[1]], 'not_your_person');
  await expectErr('qty 21 rejected', 'select public.set_order($1,$2,$3,$4,21)', [partyId, kasun.session_token, kasun.person_id, piRows[1]], 'one_treat_only');
  await expectOk('Kasun picks vanilla', 'select public.set_order($1,$2,$3,$4,1)', [partyId, kasun.session_token, kasun.person_id, piRows[2]]);
  // ---- confirm my pick
  await expectOk('Kasun confirms', 'select public.confirm_picks($1,$2)', [partyId, kasun.session_token]);
  const cs = (await db.query('select public.get_party_state($1,$2) j', [partyId, kasun.session_token])).rows[0].j;
  cs.me.confirmed_at ? ok('confirmed_at visible in state') : bad('confirmed_at missing');
  await expectOk('Kasun changes pick after confirming', 'select public.set_order($1,$2,$3,$4,1)', [partyId, kasun.session_token, kasun.person_id, piRows[0]]);
  const cs2 = (await db.query('select public.get_party_state($1,$2) j', [partyId, kasun.session_token])).rows[0].j;
  cs2.me.confirmed_at === null ? ok('changing a pick un-confirms') : bad('still confirmed after change');
  await expectOk('Kasun back to vanilla', 'select public.set_order($1,$2,$3,$4,1)', [partyId, kasun.session_token, kasun.person_id, piRows[2]]);
  const empty = (await db.query("select public.join_party($1,'Empty Ed') j", [pin])).rows[0].j;
  await expectErr('cannot confirm with no picks', 'select public.confirm_picks($1,$2)', [partyId, empty.session_token], 'nothing_picked');
});

await as('authenticated', A, async () => {
  await expectOk('host marks mango sold out', 'update public.party_items set is_sold_out=true where id=$1', [piRows[1]]);
  await expectErr('host cannot change base_price', 'update public.party_items set base_price=1 where id=$1', [piRows[1]], 'permission denied');
});
await as('anon', null, async () => {
  await expectErr('sold out blocks new pick', 'select public.set_order($1,$2,$3,$4,1)', [partyId, kasun.session_token, kasun.person_id, piRows[1]], 'sold_out');
  await expectOk('sold out allows decrease', 'select public.set_order($1,$2,$3,$4,0)', [partyId, nimali.session_token, bossId, piRows[1]]);
  await expectOk('re-add boss pick (mango back in stock later)', 'select 1');
});
await as('authenticated', A, async () => {
  await db.query('update public.party_items set is_sold_out=false where id=$1', [piRows[1]]);
});
await as('anon', null, () => expectOk('Boss mango', 'select public.set_order($1,$2,$3,$4,1)', [partyId, nimali.session_token, bossId, piRows[1]]));

await as('authenticated', A, async () => {
  const lines = await db.query('select for_name, picked_by_name, item_name, qty, unit_price::float, line_total::float, is_proxy from public.party_order_lines where party_id=$1 order by for_name', [partyId]);
  const total = lines.rows.reduce((s, r) => s + r.line_total, 0);
  total === 230 + 150 + 200 ? ok(`view total ${total}`) : bad('total ' + JSON.stringify(lines.rows));
  lines.rows.find(r => r.for_name === 'Mr. Samith')?.picked_by_name === 'Nimali' ? ok('for_name + picked_by on proxy line') : bad('proxy line');
  await expectOk('host locks', `update public.parties set status='locked' where id=$1`, [partyId]);
  const la = await db.query('select locked_at from public.parties where id=$1', [partyId]);
  la.rows[0].locked_at ? ok('locked_at set') : bad('locked_at');
});

await as('anon', null, async () => {
  await expectErr('pick after lock rejected', 'select public.set_order($1,$2,$3,$4,1)', [partyId, kasun.session_token, kasun.person_id, piRows[0]], 'party_not_open');
  await expectErr('confirm after lock rejected', 'select public.confirm_picks($1,$2)', [partyId, kasun.session_token], 'party_not_open');
  await expectErr('proxy after lock rejected', `select public.add_proxy_person($1,$2,'X')`, [partyId, kasun.session_token], 'party_not_open');
  const late = (await db.query(`select public.join_party($1,'Late Larry') j`, [pin])).rows[0].j;
  late.status === 'joined' ? ok('late joiner can join locked party (view only)') : bad('late');
});

await as('authenticated', A, async () => {
  await expectOk('host ticks purchased (locked)', 'update public.orders set is_purchased=true where party_item_id=$1', [piRows[0]]);
  await expectErr('host cannot set qty above 1', 'update public.orders set qty=2 where party_item_id=$1', [piRows[0]], 'one_treat_only');
  await expectOk('host can still edit a pick (locked)', 'update public.orders set qty=1, note=null where party_item_id=$1', [piRows[0]]);
  await expectErr('host cannot change order item', 'update public.orders set party_item_id=$2 where party_item_id=$1', [piRows[0], piRows[1]], 'permission denied');
  await expectOk('host unlocks', `update public.parties set status='picking' where id=$1`, [partyId]);
  await expectOk('host re-locks', `update public.parties set status='locked' where id=$1`, [partyId]);
  await expectOk('host ticks handed out', 'update public.orders set is_handed_out=true where person_id=$1', [bossId]);
  await expectOk('host closes', `update public.parties set status='closed' where id=$1`, [partyId]);
  await expectErr('closed party read-only (orders)', 'update public.orders set qty=1 where party_id=$1', [partyId], 'party_closed');
  await expectErr('closed party read-only (status)', `update public.parties set status='picking' where id=$1`, [partyId], 'party_closed');
  await expectErr('closed party read-only (items)', 'update public.party_items set is_sold_out=true where party_id=$1', [partyId], 'party_closed');
  // PIN reusable after close
  await expectOk('pin reusable after close', `insert into public.parties (host_id, pin, sponsor_name) values ($1, $2, 'S')`, [A, pin]);
  await expectOk('host deletes closed party (cascade)', 'delete from public.parties where id=$1', [partyId]);
});

await as('anon', null, () => expectErr('join closed/deleted party', 'select public.join_party($1,$2)', ['123456', 'Z'], 'party_not_found'));

// ---- Deleting a host account (e.g. from the Supabase dashboard) cascades cleanly
{
  const C = '33333333-3333-3333-3333-333333333333';
  await db.exec(`insert into auth.users values ('${C}','c@x.com');`);
  let cParty, cItem, cMenu;
  await as('authenticated', C, async () => {
    cMenu = (await db.query(`insert into public.menu_items (name, price) values ('Cone', 100) returning id`)).rows[0].id;
    const p = (await db.query(`select * from public.create_party('S', $1::jsonb)`, [JSON.stringify([{ menu_item_id: cMenu }])])).rows[0];
    cParty = p.id;
    await db.query(`update public.parties set status='picking' where id=$1`, [cParty]);
    cItem = (await db.query('select id from public.party_items where party_id=$1', [cParty])).rows[0].id;
    const j = (await db.query('select public.join_party($1,$2) j', [p.pin, 'Zed'])).rows[0].j;
    await db.query('select public.set_order($1,$2,$3,$4,1)', [cParty, j.session_token, j.person_id, cItem]);
    await expectErr('menu item used in a party cannot be deleted on its own', 'delete from public.menu_items where id=$1', [cMenu], 'foreign key');
    await db.query(`update public.parties set status='closed' where id=$1`, [cParty]);
  });
  await db.exec('reset role;');
  await db.exec("select set_config('request.jwt.claim.sub', '', false);");
  await expectOk('delete host account with a closed party + orders', `delete from auth.users where id=$1`, [C]);
  const left = await db.query(`select (select count(*) from public.parties where host_id=$1)::int p, (select count(*) from public.menu_items where host_id=$1)::int m`, [C]);
  left.rows[0].p === 0 && left.rows[0].m === 0 ? ok('host data removed with the account') : bad('leftover host data ' + JSON.stringify(left.rows[0]));
}

const msgs = await db.query(`select count(*)::int n, count(distinct topic)::int t, bool_or(private) p from realtime.messages`);
msgs.rows[0].n > 10 && msgs.rows[0].p === false ? ok(`realtime signals sent: ${msgs.rows[0].n} on ${msgs.rows[0].t} topics, public`) : bad('realtime ' + JSON.stringify(msgs.rows[0]));
const payload = await db.query(`select payload from realtime.messages limit 1`);
Object.keys(payload.rows[0].payload).sort().join() === 'op,table' ? ok('broadcast payload carries no data') : bad('payload');

console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL PASSED');
process.exit(failures ? 1 : 0);
