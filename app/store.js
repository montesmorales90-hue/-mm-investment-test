/* MM Investment — conexión privada con Supabase.
   - No hay ninguna URL de proyecto, clave ni correo en este archivo: el propietario escribe la URL y la clave PÚBLICA
     (anon / publishable) en su propio aparato, y se guardan solo en ese aparato.
   - Se rechazan las claves secretas (service_role / sb_secret_): nunca deben estar en el navegador.
   - La URL y la clave pública pueden ir fijas en app/config.js (no son secretas: RLS protege los datos); si faltan, la pantalla Conectar las pide una vez.
   - Entrada obligatoria con correo y contraseña (dentro de la app instalada) o con código/enlace al correo, solo para usuarios ya creados y autorizados (lista mmi_allowed).
   - Los datos viven en la tabla mmi_docs, protegida con Row Level Security: cada fila pertenece a auth.uid().
   - La app nunca borra filas: la tabla no permite DELETE a los usuarios.
   Expone self.MMStore con la misma interfaz mínima que usaba la base de la página TEST:
   db.doc(ruta).get() / .set(datos) / .acquire(), db.collection(ruta).onSnapshot(fn, err). */
(function (root) {
  'use strict';
  const CFG_KEY = 'mmi.supabase.v1', CHECK_KEY = 'mmi.security.v1', TABLE = 'mmi_docs', SCHEMA_VERSION = 1, PAGE = 1000;
  const SEG = '[A-Za-z0-9._:@-]{1,160}', COLL_SEG = '[A-Za-z0-9_-]{1,60}';
  const ID_RE = new RegExp('^' + SEG + '$');
  const COLL_RE = new RegExp('^' + COLL_SEG + '(/' + SEG + '/' + COLL_SEG + ')*$');
  const MAX_DOC_BYTES = 900000, MAX_IMPORT_DOCS = 5000, MAX_IMPORT_BYTES = 6000000;
  const IMPORT_COLLS = ['assets', 'txns', 'prices', 'plans', 'strategies', 'distributions', 'reserveMoves', 'analysis', 'reports', 'audits', 'museInbox', 'auditLog', 'config', 'snapshots'];
  const TOP = new Set(['config', 'museInbox']);

  /* ---------- utilidades puras (probadas en Node) ---------- */
  function err(code, message, cause) { const e = new Error(message || code); e.code = code; if (cause) e.cause = cause; return e; }
  function b64urlJson(part) {
    const s = String(part).replace(/-/g, '+').replace(/_/g, '/'); const pad = s + '==='.slice((s.length + 3) % 4);
    const txt = typeof atob === 'function' ? atob(pad) : Buffer.from(pad, 'base64').toString('binary');
    return JSON.parse(decodeURIComponent(Array.prototype.map.call(txt, c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join('')));
  }
  /* Valida lo que el propietario escribe. Devuelve { ok, url, key, code }. */
  function validateConfig(url, key) {
    url = String(url || '').trim().replace(/\/+$/, ''); key = String(key || '').trim();
    let u; try { u = new URL(url); } catch (e) { return { ok: false, code: 'bad_url' }; }
    if (u.protocol !== 'https:' || !/^[a-z0-9-]+\.supabase\.co$/i.test(u.hostname) || (u.pathname && u.pathname !== '/') || u.search || u.hash || u.username || u.password) return { ok: false, code: 'bad_url' };
    if (/^sb_secret_/i.test(key)) return { ok: false, code: 'secret_key' };
    if (/^sb_publishable_[A-Za-z0-9_-]{10,}$/.test(key)) return { ok: true, url: 'https://' + u.hostname.toLowerCase(), key };
    const parts = key.split('.');
    if (parts.length === 3) {
      let p; try { p = b64urlJson(parts[1]); } catch (e) { return { ok: false, code: 'bad_key' }; }
      if (p && p.role === 'service_role') return { ok: false, code: 'secret_key' };
      if (p && p.role === 'anon') { const ref = u.hostname.split('.')[0].toLowerCase(); if (p.ref && String(p.ref).toLowerCase() !== ref) return { ok: false, code: 'key_other_project' }; return { ok: true, url: 'https://' + u.hostname.toLowerCase(), key }; }
    }
    return { ok: false, code: 'bad_key' };
  }
  function splitPath(path) {
    const p = String(path || ''); const i = p.lastIndexOf('/');
    if (i <= 0) throw err('bad_path', 'Ruta no válida: ' + p);
    const coll = p.slice(0, i), id = p.slice(i + 1);
    if (!COLL_RE.test(coll) || !ID_RE.test(id)) throw err('bad_path', 'Ruta no válida: ' + p);
    return { coll, id };
  }
  function checkColl(coll) { if (!COLL_RE.test(String(coll || ''))) throw err('bad_path', 'Colección no válida: ' + coll); return coll; }
  const clone = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  function stable(v) { if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']'; if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}'; return JSON.stringify(v === undefined ? null : v); }
  function fnv(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return ('0000000' + h.toString(16)).slice(-8); }
  const byteLen = s => (typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(s).length : Buffer.byteLength(s, 'utf8'));
  const isPlain = v => v && typeof v === 'object' && !Array.isArray(v);
  const rlsDenied = e => !!e && (e.code === '42501' || /row-level security|permission denied/i.test(String(e.message || '')));

  /* Prepara un respaldo JSON exportado desde la página TEST (Más → Datos → Respaldo JSON) para escribirlo en Supabase.
     No escribe nada: devuelve la lista de documentos y sus rutas. target: 'base2027' (base vigente) o 'real' (historial archivado). */
  function planImport(text, target) {
    if (target !== 'base2027' && target !== 'real') throw err('bad_target', 'Destino no válido');
    if (byteLen(String(text || '')) > MAX_IMPORT_BYTES) throw err('too_big', 'El respaldo pasa de 6 MB');
    let j; try { j = JSON.parse(text); } catch (e) { throw err('bad_json', 'El archivo no es un JSON válido'); }
    if (!isPlain(j) || j.app !== 'MM Investment' || !isPlain(j.data)) throw err('bad_format', 'No es un respaldo de MM Investment');
    const docs = [], skipped = [];
    for (const c of Object.keys(j.data)) {
      if (!IMPORT_COLLS.includes(c)) { skipped.push({ coll: c, reason: 'unknown_collection' }); continue; }
      const group = j.data[c]; if (!isPlain(group)) throw err('bad_format', 'Colección no válida: ' + c);
      for (const id of Object.keys(group)) {
        const d = group[id];
        if (!ID_RE.test(id)) throw err('bad_id', 'Identificador no válido en ' + c + ': ' + id.slice(0, 40));
        if (!isPlain(d)) throw err('bad_format', 'Documento no válido: ' + c + '/' + id);
        if (c === 'config' && (target === 'real' || (id !== 'app' && id !== 'muse'))) { skipped.push({ coll: c, id, reason: 'config_local' }); continue; }
        const coll = TOP.has(c) ? c : c === 'prices' ? 'ds/real/prices' : 'ds/' + target + '/' + c;
        const data = clone(d);
        if (c === 'config' && id === 'app') { data.dataset = target; data.changedBy = 'import'; }
        const s = JSON.stringify(data); if (byteLen(s) > MAX_DOC_BYTES) throw err('doc_too_big', 'Documento demasiado grande: ' + c + '/' + id);
        docs.push({ coll, id, path: coll + '/' + id, data, fp: fnv(stable(data)), src: c });
      }
    }
    if (!docs.length) throw err('empty', 'El respaldo no trae documentos');
    if (docs.length > MAX_IMPORT_DOCS) throw err('too_many', 'El respaldo trae demasiados documentos');
    const counts = {}; docs.forEach(d => counts[d.src] = (counts[d.src] || 0) + 1);
    return { docs, skipped, counts, exportedAt: j.exportedAt || null, version: j.version || null, fingerprint: fnv(docs.map(d => d.path + ':' + d.fp).sort().join('|')) };
  }
  /* Decide qué configuración usar: primero app/config.js, luego la guardada en el aparato. Una clave secreta en config.js se rechaza. */
  function resolveConfig(fileCfg, localCfg) {
    let fileError = null;
    if (fileCfg && (String(fileCfg.supabaseUrl || '').trim() || String(fileCfg.supabaseKey || '').trim())) {
      const v = validateConfig(fileCfg.supabaseUrl, fileCfg.supabaseKey); if (v.ok) return { cfg: v, source: 'file', fileError: null }; fileError = v.code;
    }
    const l = localCfg && validateConfig(localCfg.url, localCfg.key); if (l && l.ok) return { cfg: l, source: 'device', fileError };
    return { cfg: null, source: null, fileError };
  }
  /* Reglas de la contraseña nueva: al menos 10 caracteres, iguales las dos veces, sin espacios al principio o al final. */
  function checkNewPassword(p1, p2) {
    p1 = String(p1 || ''); p2 = String(p2 || '');
    if (p1.length < 10) return 'pw_short'; if (p1 !== p1.trim()) return 'pw_spaces'; if (p1 !== p2) return 'pw_mismatch'; return null;
  }
  /* Evalúa el resultado de la comprobación de seguridad. */
  function summarizeChecks(results) { const failed = results.filter(r => !r.ok); return { passed: results.length > 0 && !failed.length, failed: failed.map(r => r.id), total: results.length }; }

  /* ---------- almacén sobre un cliente de Supabase ---------- */
  function createStore(client, opts) {
    opts = opts || {};
    const cache = new Map(); /* ruta → { coll, id, data } */
    const listeners = new Map(); /* colección → Set(fn) */
    let uid = null, loaded = false, channel = null, lastLoad = 0;
    const now = opts.now || (() => Date.now());
    function docsOf(coll) { const out = []; for (const [, v] of cache) if (v.coll === coll) out.push({ id: v.id, exists: true, data: () => clone(v.data) }); return out; }
    function notify(coll) { const fns = listeners.get(coll); if (!fns) return; const snap = { docs: docsOf(coll), metadata: { fromCache: false, hasPendingWrites: false } }; fns.forEach(f => { try { f.next(snap); } catch (e) { /* la vista no debe romper el almacén */ } }); }
    function notifyErr(e) { listeners.forEach(fns => fns.forEach(f => { try { f.error && f.error(e); } catch (x) { } })); }
    function applyRow(row) { if (!row || !row.path) return null; let sp; try { sp = splitPath(row.path); } catch (e) { return null; } if (row.data === undefined) return null; cache.set(row.path, { coll: sp.coll, id: sp.id, data: row.data }); return sp.coll; }

    async function load() {
      const fresh = new Map(); let from = 0;
      for (;;) {
        const { data, error } = await client.from(TABLE).select('path,data').order('path', { ascending: true }).range(from, from + PAGE - 1);
        if (error) throw err(error.code === 'PGRST205' || error.code === '42P01' ? 'no_schema' : rlsDenied(error) ? 'denied' : 'load_failed', error.message, error);
        for (const row of data || []) { try { const sp = splitPath(row.path); fresh.set(row.path, { coll: sp.coll, id: sp.id, data: row.data }); } catch (e) { /* ruta ajena: se ignora */ } }
        if (!data || data.length < PAGE) break; from += PAGE;
      }
      const changed = new Set();
      for (const [p, v] of fresh) { const old = cache.get(p); if (!old || stable(old.data) !== stable(v.data)) changed.add(v.coll); }
      for (const [p, v] of cache) if (!fresh.has(p)) changed.add(v.coll);
      cache.clear(); fresh.forEach((v, k) => cache.set(k, v)); loaded = true; lastLoad = now();
      if (opts.forceNotify) listeners.forEach((_, c) => changed.add(c));
      changed.forEach(notify);
      return cache.size;
    }
    function subscribe() {
      if (!client.channel || !uid) return;
      try {
        channel = client.channel('mmi-' + uid).on('postgres_changes', { event: '*', schema: 'public', table: TABLE, filter: 'owner=eq.' + uid }, payload => {
          const row = payload && (payload.new && payload.new.path ? payload.new : null);
          if (row) { const c = applyRow(row); if (c) notify(c); }
        }).subscribe(status => { if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') { /* sin tiempo real: se recarga al volver a la app */ } });
      } catch (e) { channel = null; }
    }
    async function write(path, data) {
      const { coll, id } = splitPath(path);
      if (!isPlain(data)) throw err('bad_data', 'Los datos deben ser un objeto');
      const body = clone(data); if (byteLen(JSON.stringify(body)) > MAX_DOC_BYTES) throw err('doc_too_big', 'Documento demasiado grande');
      const { error } = await client.from(TABLE).upsert({ owner: uid, path, coll, doc_id: id, data: body }, { onConflict: 'owner,path' });
      if (error) throw err(rlsDenied(error) ? 'denied' : 'write_failed', error.message, error);
      cache.set(path, { coll, id, data: body }); notify(coll);
    }
    const db = {
      doc(path) {
        return {
          async get() { const sp = splitPath(path); const v = cache.get(path); return { id: sp.id, exists: !!v, data: () => (v ? clone(v.data) : undefined) }; },
          async set(data) { await write(path, data); },
          /* Cerrojo sencillo (un solo usuario): evita que dos pestañas procesen a la vez la bandeja de Muse. */
          async acquire(o) { o = o || {}; const v = cache.get(path); const t = now(); if (v && v.data && v.data.holder && v.data.holder !== o.holder && Date.parse(v.data.until) > t) return { acquired: false }; await write(path, { holder: String(o.holder || 'app'), until: new Date(t + (o.ttlMs || 20000)).toISOString() }); return { acquired: true }; }
        };
      },
      collection(coll) {
        checkColl(coll);
        return {
          onSnapshot(next, error) {
            const f = { next, error }; if (!listeners.has(coll)) listeners.set(coll, new Set()); listeners.get(coll).add(f);
            if (loaded) setTimeout(() => { if (listeners.get(coll) && listeners.get(coll).has(f)) next({ docs: docsOf(coll), metadata: { fromCache: false, hasPendingWrites: false } }); }, 0);
            return () => { const s = listeners.get(coll); if (s) s.delete(f); };
          }
        };
      }
    };
    async function start(userId) {
      uid = userId; if (!uid) throw err('no_session', 'Sin sesión');
      await load(); subscribe(); return db;
    }
    async function refresh() { try { await load(); } catch (e) { notifyErr(e); } }

    /* Comprobación de acceso no autorizado. anonClient: cliente sin sesión con la misma URL y clave pública.
       No borra nada: solo intenta leer/escribir donde no debe y confirma que falla. */
    async function securityCheck(anonClient, randomId) {
      const R = []; const add = (id, ok, detail) => R.push({ id, ok: !!ok, detail: detail || '' });
      const other = randomId || (root.crypto && root.crypto.randomUUID ? root.crypto.randomUUID() : '00000000-0000-4000-8000-' + String(Math.floor(Math.random() * 1e12)).padStart(12, '0'));
      const probe = 'zz-prueba-seguridad/' + Date.now().toString(36);
      /* 1-3: sin sesión, solo con la clave pública */
      try { const r = await anonClient.from(TABLE).select('path').limit(5); add('anon_read', !!r.error || !(r.data || []).length, r.error ? r.error.code || 'error' : (r.data || []).length + ' filas'); } catch (e) { add('anon_read', true, 'rechazado'); }
      try { const r = await anonClient.from(TABLE).insert({ owner: other, path: probe + 'a', coll: 'zz-prueba-seguridad', doc_id: probe.split('/')[1] + 'a', data: { test: true } }); add('anon_write', !!r.error, r.error ? r.error.code || 'error' : 'ESCRIBIÓ'); } catch (e) { add('anon_write', true, 'rechazado'); }
      try { const r = await anonClient.rpc('mmi_whoami'); add('anon_whoami', !!r.error || !(r.data && r.data.allowed), r.error ? r.error.code || 'error' : JSON.stringify(r.data)); } catch (e) { add('anon_whoami', true, 'rechazado'); }
      /* 4-6: con la sesión del propietario, intentando tocar datos de otro usuario */
      try { const r = await client.from(TABLE).insert({ owner: other, path: probe + 'b', coll: 'zz-prueba-seguridad', doc_id: probe.split('/')[1] + 'b', data: { test: true } }); add('other_owner_write', !!r.error && rlsDenied(r.error), r.error ? r.error.code || 'error' : 'ESCRIBIÓ COMO OTRO USUARIO'); } catch (e) { add('other_owner_write', true, 'rechazado'); }
      try { const r = await client.from(TABLE).select('path').neq('owner', uid).limit(5); add('other_owner_read', !r.error && !(r.data || []).length, r.error ? r.error.code || 'error' : (r.data || []).length + ' filas ajenas'); } catch (e) { add('other_owner_read', false, String(e && e.message || e)); }
      try { const r = await client.from(TABLE).update({ data: { test: true } }).neq('owner', uid).select('path'); add('other_owner_update', !!r.error || !(r.data || []).length, r.error ? r.error.code || 'error' : (r.data || []).length + ' filas cambiadas'); } catch (e) { add('other_owner_update', true, 'rechazado'); }
      /* 7-8: el propietario sí puede escribir y leer lo suyo; borrar está bloqueado */
      const mine = 'security/lastCheck';
      try { await write(mine, { at: new Date(now()).toISOString(), by: 'app', note: 'Comprobación de seguridad' }); const r = await client.from(TABLE).select('path,owner').eq('path', mine).limit(1); add('own_write_read', !r.error && (r.data || []).length === 1 && r.data[0].owner === uid, r.error ? r.error.code || 'error' : ''); } catch (e) { add('own_write_read', false, String(e && e.code || e)); }
      try { const r = await client.from(TABLE).delete().eq('path', mine).select('path'); const still = await client.from(TABLE).select('path').eq('path', mine).limit(1); add('no_delete', (!!r.error || !(r.data || []).length) && (still.data || []).length === 1, r.error ? r.error.code || 'error' : (r.data || []).length + ' borradas'); } catch (e) { add('no_delete', true, 'rechazado'); }
      const s = summarizeChecks(R); const out = { at: new Date(now()).toISOString(), uid, schema: SCHEMA_VERSION, results: R, passed: s.passed, failed: s.failed };
      try { await write(mine, { at: out.at, by: 'app', passed: out.passed, failed: out.failed, results: R.map(r => ({ id: r.id, ok: r.ok })) }); } catch (e) { /* el resultado sigue en el aparato */ }
      return out;
    }

    /* Importa un respaldo. Exige una comprobación de seguridad aprobada. No sobrescribe documentos distintos: si una ruta ya existe con otro contenido, se detiene. */
    async function importBackup(text, target, check) {
      if (!check || !check.passed || check.uid !== uid) throw err('check_required', 'Primero pasa la comprobación de seguridad');
      if (now() - Date.parse(check.at) > 24 * 3600 * 1000) throw err('check_old', 'La comprobación de seguridad tiene más de 24 horas; repítela');
      const plan = planImport(text, target);
      await load();
      const conflicts = [], toWrite = [], same = [];
      for (const d of plan.docs) { const cur = cache.get(d.path); if (!cur) toWrite.push(d); else if (stable(cur.data) === stable(d.data)) same.push(d.path); else if (d.path === 'config/app') toWrite.push(d); else conflicts.push(d.path); }
      if (conflicts.length) throw Object.assign(err('conflict', 'Ya hay datos distintos en ' + conflicts.length + ' documentos; no se sobrescribe nada'), { conflicts: conflicts.slice(0, 20) });
      for (let i = 0; i < toWrite.length; i += 200) {
        const batch = toWrite.slice(i, i + 200).map(d => ({ owner: uid, path: d.path, coll: d.coll, doc_id: d.id, data: d.data }));
        const { error } = await client.from(TABLE).upsert(batch, { onConflict: 'owner,path' });
        if (error) throw Object.assign(err(rlsDenied(error) ? 'denied' : 'write_failed', error.message, error), { written: i });
      }
      await load(); /* relee del servidor y compara huella por documento */
      const mism = plan.docs.filter(d => { const v = cache.get(d.path); return !v || fnv(stable(v.data)) !== d.fp; }).map(d => d.path);
      const res = { written: toWrite.length, unchanged: same.length, skipped: plan.skipped, counts: plan.counts, fingerprint: plan.fingerprint, verified: !mism.length, mismatches: mism.slice(0, 20), target };
      try { await write('ds/' + target + '/auditLog/log-import-' + new Date(now()).toISOString().replace(/[^0-9]/g, '').slice(0, 14), { at: new Date(now()).toISOString(), by: 'app', action: 'import', coll: 'all', docId: 'backup', counts: plan.counts, written: res.written, fingerprint: plan.fingerprint, verified: res.verified, exportedAt: plan.exportedAt }); } catch (e) { }
      return res;
    }
    return { start, refresh, securityCheck, importBackup, db, get uid() { return uid; }, get size() { return cache.size; }, get lastLoad() { return lastLoad; }, _cache: cache };
  }

  /* ---------- interfaz: conectar, entrar, panel de seguridad ---------- */
  const T = {
    es: {
      title: 'MM Investment', conn: 'Conectar tu base privada', connP: 'Escribe la URL de tu proyecto de Supabase y su clave pública (anon o publishable). Se guardan solo en este aparato; no van al código ni a GitHub.',
      url: 'URL del proyecto', key: 'Clave pública (anon / publishable)', connect: 'Conectar', login: 'Entrar', loginP: 'Te enviamos un código de acceso a tu correo. Solo entra un usuario ya creado y autorizado.',
      email: 'Correo', send: 'Enviar código', code: 'Código del correo', verify: 'Entrar con el código', sent: 'Revisa tu correo: llegó un código (y un enlace). Escribe el código aquí; el enlace solo sirve si lo abres en este mismo navegador.',
      changeProj: 'Cambiar de proyecto', notAllowed: 'Este usuario no está autorizado para MM Investment. Se cerró la sesión.', checking: 'Comprobando…', loading: 'Cargando tus datos…',
      pw: 'Contraseña', pwLogin: 'Entrar', orCode: 'Entrar con código o enlace al correo', loginPw: 'Entra con tu correo y tu contraseña. Si todavía no tienes contraseña, entra una vez con el enlace del correo en Safari y créala en Más → Importar y exportar.',
      pwCard: 'Contraseña de la app', pwCardP: 'Con contraseña entras directamente desde el ícono de la pantalla de inicio, sin enlaces de correo. Usa una que no uses en otro sitio (mínimo 10 caracteres).', pwNew: 'Contraseña nueva', pwNew2: 'Repítela', pwSave: 'Guardar contraseña', pwOk: 'Contraseña guardada. Ya puedes entrar con correo y contraseña.', pwSet: 'Crea tu contraseña', pwSetP: 'Abriste el enlace para poner contraseña. Escríbela dos veces.', offline: 'Sin conexión con Supabase. Revisa tu internet.', retry: 'Reintentar',
      cfgFile: 'Proyecto fijado en la app', cfgDevice: 'Proyecto guardado en este aparato',
      e: { pw_short: 'La contraseña debe tener al menos 10 caracteres.', pw_spaces: 'Sin espacios al principio o al final.', pw_mismatch: 'Las dos contraseñas no son iguales.', pw_bad: 'Correo o contraseña incorrectos.', pw_save: 'No se pudo guardar la contraseña. Vuelve a entrar con el enlace del correo e inténtalo otra vez.', bad_url: 'La URL debe ser https://<proyecto>.supabase.co', bad_key: 'Esa no parece una clave pública de Supabase.', secret_key: 'Esa es una clave SECRETA. Nunca la pongas en la app: usa la clave pública (anon o publishable).', key_other_project: 'La clave es de otro proyecto.', no_schema: 'Falta crear las tablas: corre supabase/schema.sql en el SQL Editor.', denied: 'Acceso denegado.', load_failed: 'No se pudieron leer los datos.', network: 'Sin conexión con Supabase.', otp: 'No se pudo enviar el código. Revisa el correo o espera un minuto.', badcode: 'Código no válido o vencido.' },
      panel: 'Conexión segura', project: 'Proyecto', account: 'Cuenta', docs: 'Documentos guardados', runCheck: 'Comprobar seguridad', lastCheck: 'Última comprobación', never: 'Todavía no se ha comprobado', passed: 'Aprobada', failed: 'Falló', signOut: 'Cerrar sesión',
      imp: 'Importar respaldo de la página TEST', impP: 'En la página TEST: Más → Datos → Respaldo JSON → Descargar. Luego elige ese archivo aquí. Antes hay que pasar la comprobación de seguridad. No se sobrescribe nada que ya exista con otro contenido.',
      target: 'Destino', tBase: 'Base 2027 (vigente)', tReal: 'Historial del Excel (archivado)', doImport: 'Importar', needCheck: 'Primero pasa la comprobación de seguridad.', impOk: (n, u) => 'Importados ' + n + ' documentos (' + u + ' ya estaban iguales). Verificación: correcta.', impBad: 'La verificación encontró diferencias: no uses estos datos y avisa a Claude.',
      checks: { anon_read: 'Sin sesión no se puede leer', anon_write: 'Sin sesión no se puede escribir', anon_whoami: 'Sin sesión no hay identidad', other_owner_write: 'No se puede escribir como otro usuario', other_owner_read: 'No se ven datos de otros usuarios', other_owner_update: 'No se pueden cambiar datos de otros', own_write_read: 'Tus datos se guardan y se leen', no_delete: 'La app no puede borrar definitivamente' }
    },
    en: {
      title: 'MM Investment', conn: 'Connect your private database', connP: 'Enter your Supabase project URL and its public key (anon or publishable). They are stored only on this device, never in the code or on GitHub.',
      url: 'Project URL', key: 'Public key (anon / publishable)', connect: 'Connect', login: 'Sign in', loginP: 'We send an access code to your email. Only an existing, authorized user can sign in.',
      email: 'Email', send: 'Send code', code: 'Code from the email', verify: 'Sign in with code', sent: 'Check your email: a code (and a link) arrived. Type the code here; the link only works if opened in this same browser.',
      changeProj: 'Change project', notAllowed: 'This user is not authorized for MM Investment. Signed out.', checking: 'Checking…', loading: 'Loading your data…',
      pw: 'Password', pwLogin: 'Sign in', orCode: 'Sign in with a code or email link', loginPw: 'Sign in with your email and password. If you have no password yet, sign in once with the email link in Safari and create it in More → Import and export.',
      pwCard: 'App password', pwCardP: 'With a password you sign in straight from the Home Screen icon, no email links. Use one you do not use elsewhere (at least 10 characters).', pwNew: 'New password', pwNew2: 'Repeat it', pwSave: 'Save password', pwOk: 'Password saved. You can now sign in with email and password.', pwSet: 'Create your password', pwSetP: 'You opened the link to set a password. Type it twice.', offline: 'Cannot reach Supabase. Check your internet.', retry: 'Retry',
      cfgFile: 'Project fixed in the app', cfgDevice: 'Project saved on this device',
      e: { pw_short: 'The password must be at least 10 characters.', pw_spaces: 'No spaces at the start or end.', pw_mismatch: 'The two passwords do not match.', pw_bad: 'Wrong email or password.', pw_save: 'Could not save the password. Sign in again with the email link and retry.', bad_url: 'The URL must be https://<project>.supabase.co', bad_key: 'That does not look like a Supabase public key.', secret_key: 'That is a SECRET key. Never put it in the app: use the public key (anon or publishable).', key_other_project: 'The key belongs to another project.', no_schema: 'Tables missing: run supabase/schema.sql in the SQL Editor.', denied: 'Access denied.', load_failed: 'Could not read the data.', network: 'Cannot reach Supabase.', otp: 'Could not send the code. Check the email or wait a minute.', badcode: 'Invalid or expired code.' },
      panel: 'Secure connection', project: 'Project', account: 'Account', docs: 'Saved documents', runCheck: 'Run security check', lastCheck: 'Last check', never: 'Not checked yet', passed: 'Passed', failed: 'Failed', signOut: 'Sign out',
      imp: 'Import backup from the TEST page', impP: 'On the TEST page: More → Data → JSON backup → Download. Then choose that file here. The security check must pass first. Nothing that already exists with different content is overwritten.',
      target: 'Target', tBase: 'Base 2027 (current)', tReal: 'Excel history (archived)', doImport: 'Import', needCheck: 'Run the security check first.', impOk: (n, u) => 'Imported ' + n + ' documents (' + u + ' were already identical). Verification: OK.', impBad: 'Verification found differences: do not use this data and tell Claude.',
      checks: { anon_read: 'No reading without a session', anon_write: 'No writing without a session', anon_whoami: 'No identity without a session', other_owner_write: 'Cannot write as another user', other_owner_read: 'Other users\u2019 data is not visible', other_owner_update: 'Cannot change other users\u2019 data', own_write_read: 'Your data saves and reads back', no_delete: 'The app cannot hard-delete' }
    }
  };
  const lang = () => { try { const p = JSON.parse(localStorage.getItem('mmi.prefs') || '{}'); return p.lang === 'en' ? 'en' : 'es'; } catch (e) { return 'es'; } };
  const L = () => T[lang()];
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const getCfg = () => { let local = null; try { local = JSON.parse(localStorage.getItem(CFG_KEY) || 'null'); } catch (e) { local = null; } return resolveConfig(root.MMI_CONFIG || null, local); };
  let client = null, anon = null, store = null, account = null, lastImport = null, cfgSource = null, pwMsg = null;
  const makeClient = (cfg, persist) => root.supabase.createClient(cfg.url, cfg.key, { auth: persist ? { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce', storageKey: 'mmi-auth' } : { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'mmi-anon-probe' } });

  function gate(html) { let g = document.getElementById('mmGate'); if (!g) { g = document.createElement('div'); g.id = 'mmGate'; g.className = 'mmgate'; document.body.appendChild(g); } g.innerHTML = '<div class="mmgate-in"><div class="brand"><span class="logo" aria-hidden="true">MM</span><span>Investment</span><span class="chip test">TEST</span></div>' + html + '</div>'; return g; }
  function okGate(html) { const g = gate(html + '<button class="btn" id="mmOk" type="button">OK</button>'); g.querySelector('#mmOk').onclick = () => location.reload(); }
  function ungate() { const g = document.getElementById('mmGate'); if (g) g.remove(); }
  const msg = (code, kind) => '<div class="msg ' + (kind || 'err') + '">' + esc((L().e[code]) || code) + '</div>';

  function connectScreen(prefill, code) {
    return new Promise(resolve => {
      const t = L();
      const g = gate('<h1>' + esc(t.conn) + '</h1><p class="mute">' + esc(t.connP) + '</p>' + (code ? msg(code) : '') +
        '<label class="f">' + esc(t.url) + '<input id="mmUrl" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://xxxx.supabase.co" value="' + esc(prefill && prefill.url || '') + '"></label>' +
        '<label class="f">' + esc(t.key) + '<input id="mmKey" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="sb_publishable_… / eyJ…"></label>' +
        '<div id="mmMsg"></div><button class="btn" id="mmGo" type="button">' + esc(t.connect) + '</button>');
      g.querySelector('#mmGo').onclick = () => {
        const v = validateConfig(g.querySelector('#mmUrl').value, g.querySelector('#mmKey').value);
        if (!v.ok) { g.querySelector('#mmMsg').innerHTML = msg(v.code); return; }
        localStorage.setItem(CFG_KEY, JSON.stringify({ url: v.url, key: v.key, savedAt: new Date().toISOString() })); resolve(v);
      };
    });
  }
  function loginScreen(cfg) {
    return new Promise(resolve => {
      const t = L();
      const g = gate('<h1>' + esc(t.login) + '</h1><p class="mute">' + esc(t.loginPw) + '</p><p class="mute" style="font-size:12px">' + esc(t.project) + ': ' + esc(cfg.url.replace('https://', '')) + '</p>' +
        '<form id="mmPwForm" style="display:grid;gap:12px;margin:0" novalidate><label class="f">' + esc(t.email) + '<input id="mmEmail" name="username" type="email" inputmode="email" autocomplete="username" autocapitalize="off" spellcheck="false"></label>' +
        '<label class="f">' + esc(t.pw) + '<input id="mmPw" name="password" type="password" autocomplete="current-password"></label><button class="btn" id="mmPwGo" type="submit">' + esc(t.pwLogin) + '</button></form>' +
        '<details id="mmOtp"><summary class="mute" style="cursor:pointer;padding:6px 0">' + esc(t.orCode) + '</summary><p class="mute" style="font-size:13px">' + esc(t.loginP) + '</p><button class="btn ghost" id="mmSend" type="button">' + esc(t.send) + '</button>' +
        '<div id="mmCodeBox" hidden><p class="mute">' + esc(t.sent) + '</p><label class="f">' + esc(t.code) + '<input id="mmCode" inputmode="numeric" autocomplete="one-time-code" maxlength="10"></label><button class="btn" id="mmVerify" type="button">' + esc(t.verify) + '</button></div></details>' +
        '<div id="mmMsg"></div>' + (cfgSource === 'device' ? '<button class="btn ghost sm" id="mmChange" type="button">' + esc(t.changeProj) + '</button>' : ''));
      const m = g.querySelector('#mmMsg');
      g.querySelector('#mmPwForm').onsubmit = async ev => {
        ev.preventDefault(); const email = g.querySelector('#mmEmail').value.trim().toLowerCase(); const password = g.querySelector('#mmPw').value;
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !password) { m.innerHTML = msg('pw_bad'); return; }
        m.innerHTML = '<p class="mute">' + esc(t.checking) + '</p>';
        let r; try { r = await client.auth.signInWithPassword({ email, password }); } catch (e) { r = { error: e }; }
        if (r.error || !r.data || !r.data.session) { m.innerHTML = msg(r.error && isNet(r.error) ? 'network' : 'pw_bad'); g.querySelector('#mmPw').value = ''; return; }
        resolve(r.data.session);
      };
      g.querySelector('#mmSend').onclick = async () => {
        const email = g.querySelector('#mmEmail').value.trim().toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { m.innerHTML = msg('otp'); return; }
        m.innerHTML = '<p class="mute">' + esc(t.checking) + '</p>';
        const r = await client.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: location.origin + location.pathname } });
        if (r.error) { m.innerHTML = msg('otp'); return; } m.innerHTML = ''; g.querySelector('#mmCodeBox').hidden = false; g.dataset.email = email; g.querySelector('#mmCode').focus();
      };
      g.querySelector('#mmVerify').onclick = async () => {
        const token = g.querySelector('#mmCode').value.replace(/\D/g, ''); if (token.length < 6) { m.innerHTML = msg('badcode'); return; }
        const r = await client.auth.verifyOtp({ email: g.dataset.email, token, type: 'email' });
        if (r.error || !r.data || !r.data.session) { m.innerHTML = msg('badcode'); return; } resolve(r.data.session);
      };
      const ch = g.querySelector('#mmChange'); if (ch) ch.onclick = () => { localStorage.removeItem(CFG_KEY); location.reload(); };
    });
  }
  /* Pantalla para poner contraseña al llegar desde el correo de recuperación (evento PASSWORD_RECOVERY). */
  function setPasswordScreen() {
    return new Promise(resolve => {
      const t = L();
      const g = gate('<h1>' + esc(t.pwSet) + '</h1><p class="mute">' + esc(t.pwSetP) + '</p><form id="mmSetForm" style="display:grid;gap:12px;margin:0" novalidate><input type="email" name="username" autocomplete="username" value="' + esc(account && account.email || '') + '" hidden>' +
        '<label class="f">' + esc(t.pwNew) + '<input id="mmNew1" type="password" autocomplete="new-password"></label><label class="f">' + esc(t.pwNew2) + '<input id="mmNew2" type="password" autocomplete="new-password"></label><div id="mmMsg"></div><button class="btn" type="submit">' + esc(t.pwSave) + '</button></form>');
      g.querySelector('#mmSetForm').onsubmit = async ev => { ev.preventDefault(); const code = await savePassword(g.querySelector('#mmNew1').value, g.querySelector('#mmNew2').value); if (code) { g.querySelector('#mmMsg').innerHTML = msg(code); return; } resolve(); };
    });
  }
  async function savePassword(p1, p2) {
    const code = checkNewPassword(p1, p2); if (code) return code;
    let r; try { r = await client.auth.updateUser({ password: p1 }); } catch (e) { r = { error: e }; }
    return r && r.error ? 'pw_save' : null;
  }
  function offlineScreen() { return new Promise(resolve => { const t = L(); const g = gate('<p>' + esc(t.offline) + '</p><button class="btn" id="mmRetry" type="button">' + esc(t.retry) + '</button>'); g.querySelector('#mmRetry').onclick = () => resolve(); }); }
  const isNet = e => !!e && /fetch|network|Failed|timeout/i.test(String(e.message || e));

  async function ready() {
    if (!root.supabase || !root.supabase.createClient) throw err('no_library', 'Falta vendor/supabase.js');
    let rc = getCfg(), cfg = rc.cfg, problem = rc.fileError; cfgSource = rc.source; let recovering = false;
    for (;;) {
      if (!cfg) { cfg = await connectScreen(null, problem); cfgSource = 'device'; }
      client = makeClient(cfg, true); anon = makeClient(cfg, false);
      client.auth.onAuthStateChange(ev => { if (ev === 'PASSWORD_RECOVERY') recovering = true; }); /* enlace «poner contraseña» del correo */
      gate('<p class="mute">' + esc(L().checking) + '</p>');
      /* Comprueba que el esquema existe sin necesitar sesión (sin sesión debe fallar por permisos, no por tabla inexistente). */
      let probe; try { probe = await anon.from(TABLE).select('path').limit(1); } catch (e) { probe = { error: e }; }
      if (probe.error && (probe.error.code === 'PGRST205' || probe.error.code === '42P01')) { problem = 'no_schema'; if (cfgSource === 'device') localStorage.removeItem(CFG_KEY); cfg = null; continue; }
      if (probe.error && !rlsDenied(probe.error) && isNet(probe.error)) { await offlineScreen(); continue; } /* sin internet: no se olvida el proyecto */
      break;
    }
    let { data: { session } } = await client.auth.getSession();
    if (!session) session = await loginScreen(cfg);
    let who;
    for (;;) { try { who = await client.rpc('mmi_whoami'); } catch (e) { who = { error: e }; } if (who.error && isNet(who.error)) { await offlineScreen(); continue; } break; }
    if (who.error || !who.data || !who.data.allowed) { await client.auth.signOut(); okGate(msg('denied') + '<p>' + esc(L().notAllowed) + '</p>'); throw err('not_allowed', 'not allowed'); }
    account = { email: session.user && session.user.email, uid: session.user.id, project: cfg.url.replace('https://', '') };
    if (recovering || /type=recovery/.test(location.hash + location.search)) { await setPasswordScreen(); pwMsg = { ok: true, text: L().pwOk }; }
    gate('<p class="mute">' + esc(L().loading) + '</p>');
    store = createStore(client);
    let db; try { db = await store.start(session.user.id); } catch (e) { okGate(msg(e.code || 'load_failed')); throw e; }
    client.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT') location.reload(); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') store.refresh(); });
    ungate(); return db;
  }

  /* Panel en Más → Datos */
  const lastCheck = () => { try { const c = JSON.parse(localStorage.getItem(CHECK_KEY) || 'null'); return c && account && c.uid === account.uid ? c : null; } catch (e) { return null; } };
  function panelHtml() {
    if (!account) return ''; const t = L(); const c = lastCheck();
    let h = '<div class="card"><div class="ct">' + esc(t.panel) + '</div><dl class="kv"><dt>' + esc(t.project) + '</dt><dd>' + esc(account.project) + '<br><span class="mute" style="font-size:12px">' + esc(cfgSource === 'file' ? t.cfgFile : t.cfgDevice) + '</span></dd><dt>' + esc(t.account) + '</dt><dd>' + esc(account.email || '') + '</dd><dt>' + esc(t.docs) + '</dt><dd>' + (store ? store.size : 0) + '</dd><dt>' + esc(t.lastCheck) + '</dt><dd>' + (c ? '<span class="tag ' + (c.passed ? 'pos' : 'neg') + '">' + esc(c.passed ? t.passed : t.failed) + '</span> ' + esc(new Date(c.at).toLocaleString()) : esc(t.never)) + '</dd></dl>';
    if (c) h += '<div class="list" style="margin-top:8px">' + c.results.map(r => '<div class="item" style="grid-template-columns:22px minmax(0,1fr)"><span class="' + (r.ok ? 'pos' : 'neg') + '">' + (r.ok ? '✓' : '✗') + '</span><span style="font-size:13px">' + esc(t.checks[r.id] || r.id) + '</span></div>').join('') + '</div>';
    h += '<div class="row" style="margin-top:10px"><button class="btn sm" data-act="mms-check">' + esc(t.runCheck) + '</button><button class="btn sm ghost" data-act="mms-signout">' + esc(t.signOut) + '</button></div></div>';
    h += '<div class="card"><div class="ct">' + esc(t.pwCard) + '</div><p class="mute" style="font-size:12.5px;margin:0 0 8px">' + esc(t.pwCardP) + '</p><form id="mmsPwForm" novalidate><input type="email" name="username" autocomplete="username" value="' + esc(account.email || '') + '" hidden>' +
      '<label class="f">' + esc(t.pwNew) + '<input id="mmsPw1" type="password" autocomplete="new-password"></label><label class="f">' + esc(t.pwNew2) + '<input id="mmsPw2" type="password" autocomplete="new-password"></label>' +
      '<div id="mmsPwOut">' + (pwMsg ? '<div class="msg ' + (pwMsg.ok ? 'ok' : 'err') + '">' + esc(pwMsg.text) + '</div>' : '') + '</div><button class="btn sm" type="button" data-act="mms-pw">' + esc(t.pwSave) + '</button></form></div>';
    const ok = c && c.passed && (Date.now() - Date.parse(c.at) < 24 * 3600 * 1000);
    h += '<div class="card"><div class="ct">' + esc(t.imp) + '</div><p class="mute" style="font-size:12.5px;margin:0 0 8px">' + esc(t.impP) + '</p>' + (ok ? '' : '<div class="msg warn" style="margin-bottom:8px">' + esc(t.needCheck) + '</div>') +
      '<label class="f">' + esc(t.target) + '<select id="mmsTarget"><option value="base2027">' + esc(t.tBase) + '</option><option value="real">' + esc(t.tReal) + '</option></select></label><input type="file" id="mmsFile" accept=".json,application/json"' + (ok ? '' : ' disabled') + '><div id="mmsOut">' + (lastImport ? '<div class="msg ' + (lastImport.ok ? 'ok' : 'err') + '">' + esc(lastImport.text) + '</div>' : '') + '</div><button class="btn sm" data-act="mms-import"' + (ok ? '' : ' disabled') + '>' + esc(t.doImport) + '</button></div>';
    return h;
  }
  async function handle(act, el, app) {
    const t = L(); const toast = (app && app.toast) || (() => { }); const rerender = (app && app.render) || (() => { });
    if (act === 'mms-pw') { const p1 = document.getElementById('mmsPw1').value, p2 = document.getElementById('mmsPw2').value; const code = await savePassword(p1, p2); pwMsg = code ? { ok: false, text: t.e[code] } : { ok: true, text: t.pwOk }; toast(pwMsg.text); rerender(); return; }
    if (act === 'mms-signout') { await client.auth.signOut(); location.reload(); return; }
    if (act === 'mms-check') { toast(t.checking); const r = await store.securityCheck(anon); localStorage.setItem(CHECK_KEY, JSON.stringify(r)); toast(r.passed ? t.passed : t.failed); rerender(); return; }
    if (act === 'mms-import') {
      const f = document.getElementById('mmsFile'); const out = document.getElementById('mmsOut'); if (!f || !f.files || !f.files[0]) return;
      const text = await f.files[0].text(); const target = document.getElementById('mmsTarget').value;
      try { const r = await store.importBackup(text, target, lastCheck()); lastImport = { ok: r.verified, text: r.verified ? t.impOk(r.written, r.unchanged) : t.impBad + ' ' + r.mismatches.join(', ') }; toast(lastImport.text); }
      catch (e) { lastImport = { ok: false, text: String(e.message || e) + (e.conflicts ? ' · ' + e.conflicts.join(', ') : '') }; }
      rerender();
    }
  }

  const API = { validateConfig, resolveConfig, checkNewPassword, splitPath, planImport, summarizeChecks, createStore, fnv, stable, TABLE, SCHEMA_VERSION };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.MMStore = Object.assign(API, { ready, panelHtml, handle, account: () => account });
})(typeof self !== 'undefined' ? self : globalThis);
