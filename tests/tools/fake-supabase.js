/* Supabase simulado para el navegador (solo pruebas). Aplica las reglas de schema.sql: filas por dueño, lista de autorizados, sin DELETE, anon sin permisos.
   Usuario de prueba: dueno@ejemplo.test con código 123456. Otro usuario: intruso@ejemplo.test (existe pero NO está autorizado). */
(function () {
  const SK = 'fake-supabase-server';
  const srv = JSON.parse(sessionStorage.getItem(SK) || 'null') || { rows: {}, allowed: ['uid-dueno'], users: { 'dueno@ejemplo.test': 'uid-dueno', 'intruso@ejemplo.test': 'uid-intruso' }, passwords: { 'intruso@ejemplo.test': 'contraseña-intruso-1' } };
  const save = () => sessionStorage.setItem(SK, JSON.stringify(srv)); const subs = [];
  window.__fakeServer = srv;
  const deny = { code: '42501', message: 'permission denied for table mmi_docs' }, rls = { code: '42501', message: 'new row violates row-level security policy' };
  function createClient(url, key, opts) {
    const persist = !!(opts && opts.auth && opts.auth.persistSession); const AK = 'fake-auth:' + url;
    let session = persist ? JSON.parse(localStorage.getItem(AK) || 'null') : null; const authL = [];
    const uid = () => session && session.user.id; const allowed = () => !!uid() && srv.allowed.includes(uid());
    const visible = () => Object.values(srv.rows).filter(r => allowed() && r.owner === uid());
    function from(table) {
      const st = { f: [], op: 'select' };
      const apply = rs => rs.filter(r => st.f.every(([k, o, v]) => o === 'eq' ? r[k] === v : r[k] !== v));
      const exec = async () => {
        await new Promise(r => setTimeout(r, 15));
        if (!uid()) return { data: null, error: deny };
        if (st.op === 'select') { let rs = apply(visible()).sort((a, b) => a.path < b.path ? -1 : 1); if (st.range) rs = rs.slice(st.range[0], st.range[1] + 1); if (st.limit) rs = rs.slice(0, st.limit); return { data: rs.map(r => ({ path: r.path, data: r.data, owner: r.owner })), error: null }; }
        if (st.op === 'delete') return { data: [], error: null }; /* sin política DELETE: 0 filas */
        if (st.op === 'update') { const rs = apply(visible()); rs.forEach(r => r.data = st.body.data); save(); return { data: st.sel ? rs.map(r => ({ path: r.path })) : null, error: null }; }
        const list = Array.isArray(st.body) ? st.body : [st.body];
        for (const b of list) if (!allowed() || (b.owner || uid()) !== uid()) return { data: null, error: rls };
        for (const b of list) { const row = { owner: uid(), path: b.path, coll: b.coll, doc_id: b.doc_id, data: JSON.parse(JSON.stringify(b.data)) }; srv.rows[uid() + '|' + b.path] = row; subs.forEach(s => s(row)); }
        save(); return { data: null, error: null };
      };
      const api = { select() { if (st.op !== 'select') st.sel = true; return api; }, order() { return api; }, range(a, b) { st.range = [a, b]; return api; }, limit(n) { st.limit = n; return api; },
        eq(k, v) { st.f.push([k, 'eq', v]); return api; }, neq(k, v) { st.f.push([k, 'neq', v]); return api; },
        upsert(b) { st.op = 'upsert'; st.body = b; return api; }, insert(b) { st.op = 'insert'; st.body = b; return api; }, update(b) { st.op = 'update'; st.body = b; return api; }, delete() { st.op = 'delete'; return api; },
        then(a, b) { return exec().then(a, b); } };
      return api;
    }
    const setS = s => { session = s; if (persist) { if (s) localStorage.setItem(AK, JSON.stringify(s)); else localStorage.removeItem(AK); } };
    return {
      from,
      rpc: async name => name === 'mmi_whoami' && uid() ? { data: { uid: uid(), allowed: allowed(), schema: 1 }, error: null } : { data: null, error: deny },
      channel() { const ch = { on(e, f, cb) { subs.push(row => { if (row.owner === uid()) cb({ eventType: 'UPDATE', new: { path: row.path, data: row.data } }); }); return ch; }, subscribe(cb) { cb && cb('SUBSCRIBED'); return ch; } }; return ch; },
      auth: {
        getSession: async () => ({ data: { session }, error: null }),
        signInWithOtp: async ({ email, options }) => { window.__otpOptions = options; return srv.users[email] ? { data: {}, error: null } : { data: null, error: { message: 'Signups not allowed for otp' } }; },
        verifyOtp: async ({ email, token }) => token === '123456' && srv.users[email] ? (setS({ access_token: 'fake', user: { id: srv.users[email], email } }), { data: { session }, error: null }) : { data: { session: null }, error: { message: 'Token has expired or is invalid' } },
        signInWithPassword: async ({ email, password }) => srv.users[email] && srv.passwords[email] && srv.passwords[email] === password ? (setS({ access_token: 'fake', user: { id: srv.users[email], email } }), { data: { session }, error: null }) : { data: { session: null }, error: { message: 'Invalid login credentials' } },
        updateUser: async ({ password }) => { if (!session) return { data: null, error: { message: 'Auth session missing' } }; srv.passwords[session.user.email] = password; save(); return { data: { user: session.user }, error: null }; },
        signOut: async () => { setS(null); authL.forEach(f => f('SIGNED_OUT')); return { error: null }; },
        onAuthStateChange: f => { authL.push(f); return { data: { subscription: { unsubscribe() { } } } }; }
      }
    };
  }
  window.supabase = { createClient };
})();
