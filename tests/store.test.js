/* Pruebas de la capa de datos (app/store.js) con un Supabase simulado que aplica las mismas reglas que schema.sql:
   cada fila es de auth.uid(), solo usuarios autorizados, sin DELETE, anon sin permisos. Uso: node tests/store.test.js */
const S = require('../app/store.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FALLA:', m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + ' → ' + JSON.stringify(a));
const tick = () => new Promise(r => setTimeout(r, 5));

/* ---------- Supabase simulado ---------- */
function fakeServer() { return { rows: new Map(), allowed: new Set(), subs: [], key: (o, p) => o + '|' + p }; }
function fakeClient(srv, uid, opts) {
  opts = opts || {}; const deny = { code: '42501', message: 'permission denied for table mmi_docs' }; const rls = { code: '42501', message: 'new row violates row-level security policy for table "mmi_docs"' };
  const authed = () => !!uid; const allowed = () => authed() && srv.allowed.has(uid);
  const visible = () => [...srv.rows.values()].filter(r => allowed() && r.owner === uid);
  function q(table) {
    const st = { filters: [], op: 'select', range: null, wantRows: true };
    const apply = rows => rows.filter(r => st.filters.every(([k, op, v]) => op === 'eq' ? r[k] === v : r[k] !== v));
    const exec = async () => {
      if (opts.noSchema) return { data: null, error: { code: 'PGRST205', message: 'Could not find the table' } };
      if (table !== 'mmi_docs') return { data: null, error: { code: 'PGRST205' } };
      if (!authed()) return { data: null, error: deny };
      if (st.op === 'select') { let rows = apply(visible()).sort((a, b) => a.path < b.path ? -1 : 1); if (st.range) rows = rows.slice(st.range[0], st.range[1] + 1); if (st.limit) rows = rows.slice(0, st.limit); return { data: rows.map(r => ({ path: r.path, data: r.data, owner: r.owner })), error: null }; }
      if (st.op === 'delete') return { data: [], error: deny };
      if (st.op === 'update') { const rows = apply(visible()); rows.forEach(r => { r.data = st.body.data; r.version++; }); return { data: st.wantSelect ? rows.map(r => ({ path: r.path })) : null, error: null }; }
      const list = Array.isArray(st.body) ? st.body : [st.body];
      for (const b of list) { const owner = b.owner || uid; if (!allowed() || owner !== uid) return { data: null, error: rls }; if (b.path !== b.coll + '/' + b.doc_id) return { data: null, error: { code: '23514', message: 'check' } }; }
      for (const b of list) { const k = srv.key(uid, b.path); const ex = srv.rows.get(k); if (ex && st.op === 'insert') return { data: null, error: { code: '23505', message: 'duplicate' } }; }
      for (const b of list) { const k = srv.key(uid, b.path); const ex = srv.rows.get(k); const row = { owner: uid, path: b.path, coll: b.coll, doc_id: b.doc_id, data: JSON.parse(JSON.stringify(b.data)), version: ex ? ex.version + 1 : 1 }; srv.rows.set(k, row); srv.subs.forEach(s => s(row)); }
      srv.writes = (srv.writes || 0) + 1; return { data: null, error: null };
    };
    const api = {
      select(c) { if (st.op === 'update' || st.op === 'delete') st.wantSelect = true; return api; }, order() { return api; }, range(a, b) { st.range = [a, b]; return api; }, limit(n) { st.limit = n; return api; },
      eq(k, v) { st.filters.push([k, 'eq', v]); return api; }, neq(k, v) { st.filters.push([k, 'neq', v]); return api; },
      upsert(b) { st.op = 'upsert'; st.body = b; return api; }, insert(b) { st.op = 'insert'; st.body = b; return api; }, update(b) { st.op = 'update'; st.body = b; return api; }, delete() { st.op = 'delete'; return api; },
      then(res, rej) { return exec().then(res, rej); }
    };
    return api;
  }
  return {
    from: q,
    rpc: async name => name === 'mmi_whoami' ? (authed() ? { data: { uid, allowed: allowed(), schema: 1 }, error: null } : { data: null, error: deny }) : { data: null, error: { code: '42883' } },
    channel() { const ch = { on(ev, filter, cb) { srv.subs.push(row => { if (row.owner === uid && allowed()) cb({ eventType: 'UPDATE', new: { path: row.path, data: row.data } }); }); return ch; }, subscribe(cb) { cb && cb('SUBSCRIBED'); return ch; } }; return ch; }
  };
}

(async () => {
  /* validateConfig: nunca acepta claves secretas */
  const jwt = p => 'eyJhbGciOiJIUzI1NiJ9.' + Buffer.from(JSON.stringify(p)).toString('base64url') + '.sig';
  const U = 'https://abcdefghijklmnopqrst.supabase.co';
  ok(S.validateConfig(U, jwt({ role: 'anon', ref: 'abcdefghijklmnopqrst' })).ok, 'acepta clave anon del mismo proyecto');
  eq(S.validateConfig(U, jwt({ role: 'service_role', ref: 'abcdefghijklmnopqrst' })).code, 'secret_key', 'rechaza service_role');
  eq(S.validateConfig(U, 'sb_secret_abcdefghijklmnop').code, 'secret_key', 'rechaza sb_secret_');
  ok(S.validateConfig(U + '/', 'sb_publishable_abcdefghijklmnop').ok, 'acepta sb_publishable_ (y quita la barra final)');
  eq(S.validateConfig(U, jwt({ role: 'anon', ref: 'otroproyecto' })).code, 'key_other_project', 'rechaza clave de otro proyecto');
  eq(S.validateConfig('http://abcdefghijklmnopqrst.supabase.co', 'sb_publishable_abcdefghijklmnop').code, 'bad_url', 'rechaza http');
  eq(S.validateConfig('https://evil.example.com', 'sb_publishable_abcdefghijklmnop').code, 'bad_url', 'rechaza dominios que no son supabase.co');
  eq(S.validateConfig(U + '/rest/v1', 'sb_publishable_abcdefghijklmnop').code, 'bad_url', 'rechaza URL con ruta');
  eq(S.validateConfig(U, 'hola').code, 'bad_key', 'rechaza texto cualquiera');
  eq(S.validateConfig(U, jwt({ role: 'authenticated' })).code, 'bad_key', 'rechaza un token de sesión');

  /* configuración fija (app/config.js) */
  const pub = 'sb_publishable_abcdefghijklmnop';
  eq(S.resolveConfig({ supabaseUrl: U, supabaseKey: pub }, null).source, 'file', 'usa config.js cuando está completo');
  eq(S.resolveConfig({ supabaseUrl: U, supabaseKey: pub }, { url: 'https://otro-proyecto.supabase.co', key: pub }).cfg.url, U, 'config.js manda sobre lo guardado en el aparato');
  eq(S.resolveConfig({ supabaseUrl: '', supabaseKey: '' }, { url: U, key: pub }).source, 'device', 'config.js vacío: usa lo guardado en el aparato');
  eq(S.resolveConfig(null, null).cfg, null, 'sin nada: pide Conectar');
  const sec = S.resolveConfig({ supabaseUrl: U, supabaseKey: jwt({ role: 'service_role', ref: 'abcdefghijklmnopqrst' }) }, null); eq([sec.cfg, sec.fileError], [null, 'secret_key'], 'config.js con service_role: rechazada y avisa');
  eq(S.resolveConfig({ supabaseUrl: U, supabaseKey: 'sb_secret_abcdefghijklmnop' }, { url: U, key: pub }).fileError, 'secret_key', 'config.js con sb_secret_: rechazada aunque haya otra guardada');
  eq(S.resolveConfig({ supabaseUrl: U, supabaseKey: 'sb_secret_abcdefghijklmnop' }, { url: U, key: pub }).source, 'device', '…y sigue con la clave pública del aparato');
  eq(S.resolveConfig(null, { url: U, key: 'sb_secret_abcdefghijklmnop' }).cfg, null, 'clave secreta guardada en el aparato: tampoco se usa');
  /* contraseña nueva */
  eq(S.checkNewPassword('corta', 'corta'), 'pw_short', 'contraseña corta');
  eq(S.checkNewPassword(' espacio-al-inicio', ' espacio-al-inicio'), 'pw_spaces', 'sin espacios al borde');
  eq(S.checkNewPassword('una-contraseña-larga', 'otra-contraseña-larga'), 'pw_mismatch', 'deben coincidir');
  eq(S.checkNewPassword('una-contraseña-larga', 'una-contraseña-larga'), null, 'contraseña válida');

  /* rutas */
  eq(S.splitPath('ds/base2027/txns/tx-1'), { coll: 'ds/base2027/txns', id: 'tx-1' }, 'ruta de conjunto');
  eq(S.splitPath('config/app'), { coll: 'config', id: 'app' }, 'ruta superior');
  for (const bad of ['', 'x', 'a//b', '../x/y', 'a/b c', 'a/' + 'x'.repeat(200)]) { let t = false; try { S.splitPath(bad); } catch (e) { t = e.code === 'bad_path'; } ok(t, 'ruta inválida rechazada: ' + bad.slice(0, 20)); }

  /* almacén: carga, escucha, escribe, tiempo real */
  const srv = fakeServer(); const A = 'uid-A', B = 'uid-B'; srv.allowed.add(A); srv.allowed.add(B);
  const cA = fakeClient(srv, A); const st = S.createStore(cA); const db = await st.start(A);
  let snaps = []; const un = db.collection('ds/base2027/txns').onSnapshot(s => snaps.push(s.docs.map(d => d.id)));
  await tick(); eq(snaps, [[]], 'primera foto vacía');
  await db.doc('ds/base2027/txns/t1').set({ type: 'buy', qty: 1 }); eq(snaps[snaps.length - 1], ['t1'], 'escribir avisa a la vista');
  const g = await db.doc('ds/base2027/txns/t1').get(); ok(g.exists && g.data().qty === 1, 'leer lo escrito');
  const d1 = g.data(); d1.qty = 99; ok((await db.doc('ds/base2027/txns/t1').get()).data().qty === 1, 'los datos devueltos son copias');
  ok(!(await db.doc('ds/base2027/txns/nada').get()).exists, 'documento inexistente');
  const cA2 = fakeClient(srv, A); const st2 = S.createStore(cA2); const db2 = await st2.start(A); let seen = null; db2.collection('ds/base2027/txns').onSnapshot(s => seen = s.docs.map(d => d.data().qty)); await tick();
  await db.doc('ds/base2027/txns/t1').set({ type: 'buy', qty: 2 }); await tick(); eq(seen, [2], 'otro aparato recibe el cambio en tiempo real');
  un(); const before = snaps.length; await db.doc('ds/base2027/txns/t2').set({ qty: 3 }); ok(snaps.length === before, 'darse de baja deja de avisar');
  let threw = null; try { await db.doc('mal/ruta con espacio').set({}); } catch (e) { threw = e.code; } eq(threw, 'bad_path', 'no escribe rutas inválidas');
  threw = null; try { await db.doc('x/y').set([1, 2]); } catch (e) { threw = e.code; } eq(threw, 'bad_data', 'no escribe arreglos');
  threw = null; try { await db.doc('x/y').set({ big: 'x'.repeat(950000) }); } catch (e) { threw = e.code; } eq(threw, 'doc_too_big', 'no escribe documentos enormes');

  /* cerrojo de la bandeja */
  const l1 = await db.doc('config/muse-applier').acquire({ holder: 'tab1', ttlMs: 20000 }); const l2 = await db.doc('config/muse-applier').acquire({ holder: 'tab2', ttlMs: 20000 });
  ok(l1.acquired && !l2.acquired, 'el cerrojo lo tiene una sola pestaña');

  /* aislamiento entre usuarios */
  const cB = fakeClient(srv, B); const sB = S.createStore(cB); const dbB = await sB.start(B);
  ok(!(await dbB.doc('ds/base2027/txns/t1').get()).exists, 'B no ve los datos de A');
  const cC = fakeClient(srv, 'uid-C'); const sC = S.createStore(cC); await sC.start('uid-C'); threw = null;
  try { await sC.db.doc('x/y').set({ a: 1 }); } catch (e) { threw = e.code; } eq(threw, 'denied', 'usuario no autorizado no escribe');
  const cAnonNoSchema = fakeClient(srv, null, { noSchema: true }); threw = null; try { await S.createStore(cAnonNoSchema).start('uid-A'); } catch (e) { threw = e.code; } eq(threw, 'no_schema', 'detecta que falta schema.sql');

  /* comprobación de seguridad */
  const anon = fakeClient(srv, null);
  const chk = await st.securityCheck(anon, 'uid-OTRO');
  ok(chk.passed, 'comprobación aprobada con reglas correctas: ' + JSON.stringify(chk.results.filter(r => !r.ok)));
  eq(chk.results.map(r => r.id), ['anon_read', 'anon_write', 'anon_whoami', 'other_owner_write', 'other_owner_read', 'other_owner_update', 'own_write_read', 'no_delete'], 'ocho pruebas de acceso');
  /* con un servidor sin RLS la comprobación debe fallar */
  const leaky = fakeServer(); leaky.allowed.add(A); leaky.rows.set('uid-X|x/y', { owner: 'uid-X', path: 'x/y', coll: 'x', doc_id: 'y', data: {}, version: 1 });
  const leakyClient = fakeClient(leaky, A); const origFrom = leakyClient.from; leakyClient.from = t => { const q = origFrom(t); const sel = q.select; q.neq = () => { q.then = (res) => Promise.resolve({ data: [{ path: 'x/y' }], error: null }).then(res); return q; }; return q; };
  const lst = S.createStore(leakyClient); await lst.start(A); const bad = await lst.securityCheck(fakeClient(leaky, null), 'uid-OTRO');
  ok(!bad.passed && bad.failed.includes('other_owner_read'), 'detecta si se ven datos ajenos');
  eq(S.summarizeChecks([]).passed, false, 'sin pruebas no hay aprobado');

  /* importación del respaldo de la página TEST (datos ficticios) */
  const backup = JSON.stringify({ app: 'MM Investment', version: '0.8.0 TEST', exportedAt: '2026-12-25T18:00:00Z', data: {
    assets: { ADA: { id: 'ADA', symbol: 'ADA', kind: 'accumulation' }, ZZZ: { id: 'ZZZ', symbol: 'ZZZ' } },
    txns: { o1: { id: 'o1', type: 'opening', asset: 'ADA', qty: 10, price: 0.5 } },
    prices: { ADA: { id: 'ADA', price: 0.4 } }, config: { app: { id: 'app', dataset: 'base2027' }, 'muse-applier': { holder: 'x' } }, raro: { a: {} } } });
  const plan = S.planImport(backup, 'base2027');
  eq(plan.docs.map(d => d.path).sort(), ['config/app', 'ds/base2027/assets/ADA', 'ds/base2027/assets/ZZZ', 'ds/base2027/txns/o1', 'ds/real/prices/ADA'], 'rutas de destino');
  eq(plan.skipped.map(s => s.reason).sort(), ['config_local', 'unknown_collection'], 'omite el cerrojo y colecciones desconocidas');
  eq(S.planImport(backup, 'real').docs.some(d => d.coll === 'config'), false, 'importar el historial no cambia el conjunto activo');
  for (const [txt, code] of [['no json', 'bad_json'], ['{"app":"Otra","data":{}}', 'bad_format'], ['{"app":"MM Investment","data":{"txns":{"mal id":{}}}}', 'bad_id'], ['{"app":"MM Investment","data":{}}', 'empty']]) { let c = null; try { S.planImport(txt, 'base2027'); } catch (e) { c = e.code; } eq(c, code, 'respaldo inválido: ' + code); }
  threw = null; try { S.planImport(backup, 'demo'); } catch (e) { threw = e.code; } eq(threw, 'bad_target', 'solo base2027 o real');

  const fresh = fakeServer(); fresh.allowed.add(A); const fc = fakeClient(fresh, A); const fs = S.createStore(fc); await fs.start(A);
  threw = null; try { await fs.importBackup(backup, 'base2027', null); } catch (e) { threw = e.code; } eq(threw, 'check_required', 'no importa sin comprobación de seguridad');
  const failedChk = Object.assign({}, chk, { passed: false, uid: A }); threw = null; try { await fs.importBackup(backup, 'base2027', failedChk); } catch (e) { threw = e.code; } eq(threw, 'check_required', 'no importa con comprobación fallida');
  const fchk = await fs.securityCheck(fakeClient(fresh, null), 'uid-OTRO');
  const oldChk = Object.assign({}, fchk, { at: '2020-01-01T00:00:00Z' }); threw = null; try { await fs.importBackup(backup, 'base2027', oldChk); } catch (e) { threw = e.code; } eq(threw, 'check_old', 'la comprobación caduca a las 24 horas');
  const otherChk = Object.assign({}, fchk, { uid: 'uid-B' }); threw = null; try { await fs.importBackup(backup, 'base2027', otherChk); } catch (e) { threw = e.code; } eq(threw, 'check_required', 'la comprobación debe ser del mismo usuario');
  const res = await fs.importBackup(backup, 'base2027', fchk);
  ok(res.verified && res.written === 5, 'importa y verifica 5 documentos: ' + JSON.stringify(res));
  ok((await fs.db.doc('ds/base2027/txns/o1').get()).data().qty === 10, 'el movimiento importado se lee igual');
  eq((await fs.db.doc('config/app').get()).data().dataset, 'base2027', 'la app queda en la Base 2027');
  ok([...fresh.rows.keys()].some(k => k.includes('/auditLog/log-import-')), 'deja registro de auditoría de la importación');
  const again = await fs.importBackup(backup, 'base2027', fchk); ok(again.written === 0 && again.unchanged === 5 && again.verified, 'importar dos veces no duplica ni cambia nada');
  await fs.db.doc('ds/base2027/txns/o1').set({ id: 'o1', type: 'opening', asset: 'ADA', qty: 11, price: 0.5 });
  const writesBefore = fresh.writes; threw = null; let conf = null;
  try { await fs.importBackup(backup, 'base2027', fchk); } catch (e) { threw = e.code; conf = e.conflicts; } eq(threw, 'conflict', 'no sobrescribe datos distintos'); eq(conf, ['ds/base2027/txns/o1'], 'dice qué documento choca');
  ok(fresh.writes === writesBefore, 'con conflicto no escribe nada');
  ok((await fs.db.doc('ds/base2027/txns/o1').get()).data().qty === 11, 'el dato existente queda intacto');
  ok(S.fnv(S.stable({ b: 1, a: [1, { d: 2, c: 3 }] })) === S.fnv(S.stable({ a: [1, { c: 3, d: 2 }], b: 1 })), 'huella independiente del orden de claves');

  /* sin borrados: el almacén no ofrece borrar */
  ok(typeof db.doc('x/y').delete === 'undefined', 'la capa de datos no tiene borrar');

  console.log(`${pass} pruebas de la capa de datos correctas, ${fail} fallidas`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
