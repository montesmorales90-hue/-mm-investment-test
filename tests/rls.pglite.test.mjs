/* Prueba de RLS sin cuenta de Supabase: corre supabase/schema.sql y supabase/rls-test.sql en Postgres (PGlite, en memoria)
   con un esquema "auth" mínimo que imita a Supabase. Uso: npm install && node tests/rls.pglite.test.mjs */
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const here = dirname(fileURLToPath(import.meta.url));
const sql = f => readFileSync(join(here, '..', 'supabase', f), 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FALLA:', m); } };

const db = new PGlite();
await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth; grant usage on schema auth to anon, authenticated; grant usage on schema public to anon, authenticated;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$
    select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'))::uuid $$;
  grant execute on function auth.uid() to anon, authenticated;
  -- Supabase concede por defecto todo en public a anon/authenticated; el esquema debe quitarlo.
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on functions to anon, authenticated;
`);
await db.exec(sql('schema.sql'));
await db.exec(sql('schema.sql')); /* se puede correr dos veces */
ok(true, 'schema idempotente');

const run = async () => { await db.exec(sql('rls-test.sql')); return (await db.query('select n, prueba, ok, detalle from mmi_rls_result order by n')).rows; };
const rows = await run();
for (const r of rows) ok(r.ok === true, `${r.n} ${r.prueba}: ${r.detalle}`);
ok(rows.length === 12, '12 pruebas de rls-test.sql, salieron ' + rows.length);
const left = await db.query('select (select count(*) from public.mmi_docs)::int d, (select count(*) from public.mmi_allowed)::int a');
ok(left.rows[0].d === 0 && left.rows[0].a === 0, 'la prueba no deja filas ni autorizados');

/* Lo que hace la app (PostgREST): upsert ON CONFLICT como usuario autorizado */
const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222';
await db.exec(`insert into public.mmi_allowed (user_id) values ('${A}'), ('${B}');`);
const as = async (uid, q) => { await db.exec('begin'); try { await db.exec(`select set_config('request.jwt.claims', '{"sub":"${uid}","role":"authenticated"}', true); select set_config('request.jwt.claim.sub', '${uid}', true); set local role authenticated;`); const r = await db.query(q); await db.exec('commit'); return r; } catch (e) { await db.exec('rollback'); throw e; } };
const up = (uid, owner, path, data) => { const i = path.lastIndexOf('/'); return as(uid, `insert into public.mmi_docs (owner, path, coll, doc_id, data) values ('${owner}', '${path}', '${path.slice(0, i)}', '${path.slice(i + 1)}', '${JSON.stringify(data)}') on conflict (owner, path) do update set data = excluded.data returning version`); };
let r = await up(A, A, 'ds/base2027/assets/ADA', { symbol: 'ADA', kind: 'accumulation' }); ok(r.rows[0].version === 1, 'insert versión 1');
r = await up(A, A, 'ds/base2027/assets/ADA', { symbol: 'ADA', kind: 'speculative' }); ok(Number(r.rows[0].version) === 2, 'upsert sube la versión');
r = await as(A, `select data->>'kind' k from public.mmi_docs where path = 'ds/base2027/assets/ADA'`); ok(r.rows[0].k === 'speculative', 'A lee su cambio');
r = await as(B, `select count(*)::int n from public.mmi_docs`); ok(r.rows[0].n === 0, 'B no ve las filas de A');
let denied = false; try { await up(B, A, 'ds/base2027/assets/ADA', { hack: 1 }); } catch (e) { denied = /row-level security|permission/i.test(e.message); } ok(denied, 'B no puede hacer upsert sobre la fila de A');
r = await as(A, `select data->>'kind' k from public.mmi_docs where path = 'ds/base2027/assets/ADA'`); ok(r.rows[0].k === 'speculative', 'la fila de A sigue intacta');
denied = false; try { await up(A, A, 'bad path/x', {}); } catch (e) { denied = /check constraint|violates/i.test(e.message); } ok(denied, 'rutas no válidas rechazadas');
denied = false; try { await as(A, `insert into public.mmi_docs (path, coll, doc_id, data) values ('a/b', 'a', 'b', '[1]')`); } catch (e) { denied = /check constraint|violates/i.test(e.message); } ok(denied, 'data debe ser un objeto');
r = await as(A, `insert into public.mmi_docs (path, coll, doc_id, data) values ('config/app', 'config', 'app', '{"dataset":"base2027"}') returning owner`); ok(r.rows[0].owner === A, 'owner por defecto = auth.uid()');
await db.exec(`delete from public.mmi_allowed where user_id = '${A}'`);
r = await as(A, `select count(*)::int n from public.mmi_docs`); ok(r.rows[0].n === 0, 'si se quita de la lista, ya no ve nada');
denied = false; try { await as('33333333-3333-4333-8333-333333333333', `select public.mmi_whoami() w`).then(x => { denied = x.rows[0].w.allowed === false; }); } catch (e) { denied = false; } ok(denied, 'whoami de un usuario no autorizado: allowed = false');
const g = await db.query(`select has_table_privilege('anon', 'public.mmi_docs', 'select') a, has_table_privilege('authenticated', 'public.mmi_docs', 'delete') d, has_function_privilege('anon', 'public.mmi_whoami()', 'execute') w`);
ok(!g.rows[0].a && !g.rows[0].d && !g.rows[0].w, 'sin permisos de anon ni DELETE, aunque Supabase los conceda por defecto');
console.log(`${pass} comprobaciones de RLS correctas, ${fail} fallidas`); process.exit(fail ? 1 : 0);
