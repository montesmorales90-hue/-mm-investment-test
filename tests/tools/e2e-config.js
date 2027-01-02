/* Comprueba app/config.js en Chromium con Supabase simulado: con URL y clave pública fijas no aparece Conectar; con una clave secreta se rechaza.
   Uso: node tests/tools/e2e-config.js <dirSalidaCapturas> */
const http = require('http'); const fs = require('fs'); const path = require('path');
const chromium = require('@sparticuz/chromium'); const puppeteer = require('puppeteer-core');
const root = path.join(__dirname, '..', '..'); const out = process.argv[2] || '/tmp/e2e-config'; fs.mkdirSync(out, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const fake = fs.readFileSync(path.join(__dirname, 'fake-supabase.js'), 'utf8'); let cfgJs = '';
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p === '/') p = '/index.html';
  if (p.startsWith('/vendor/supabase')) { res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end(fake); }
  if (p === '/app/config.js') { res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end(cfgJs); }
  const f = path.join(root, p); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FALLA:', m); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const jwt = p => 'eyJhbGciOiJIUzI1NiJ9.' + Buffer.from(JSON.stringify(p)).toString('base64url') + '.firma';
server.listen(0, '127.0.0.1', async () => {
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  const b = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: chromium.args, headless: true });
  const run = async (cfg, name) => {
    cfgJs = cfg; const pg = await b.newPage(); await pg.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true });
    await pg.goto(base + 'manifest.webmanifest'); await pg.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error' || /Content Security Policy/.test(m.text())) errs.push(m.text()); });
    await pg.goto(base, { waitUntil: 'load' }); await sleep(700); const txt = await pg.evaluate(() => (document.getElementById('mmGate') || {}).textContent || '');
    await pg.screenshot({ path: path.join(out, name + '.png') }); const chg = !!(await pg.$('#mmChange')); await pg.close(); return { txt, errs, chg };
  };
  const good = await run("self.MMI_CONFIG = { supabaseUrl: 'https://abcdefghijklmnopqrst.supabase.co', supabaseKey: 'sb_publishable_PRUEBA_publica_123' };", '20-config-fija');
  ok(/Entrar/.test(good.txt) && !/Conectar tu base/.test(good.txt), 'con config.js: va directo a Entrar, sin pantalla Conectar');
  ok(!good.chg, 'con config.js: no ofrece «Cambiar de proyecto»'); ok(!good.errs.length, 'sin errores: ' + good.errs.join(' | '));
  const bad = await run("self.MMI_CONFIG = { supabaseUrl: 'https://abcdefghijklmnopqrst.supabase.co', supabaseKey: '" + jwt({ role: 'service_role', ref: 'abcdefghijklmnopqrst' }) + "' };", '21-config-clave-secreta');
  ok(/Conectar tu base/.test(bad.txt) && /clave SECRETA/.test(bad.txt), 'config.js con clave secreta: la rechaza y muestra el aviso');
  const empty = await run("self.MMI_CONFIG = { supabaseUrl: '', supabaseKey: '' };", '22-config-vacia');
  ok(/Conectar tu base/.test(empty.txt), 'config.js vacío: pide Conectar una vez');
  console.log(`${pass} comprobaciones de config.js correctas, ${fail} fallidas`); await b.close(); server.close(); process.exit(fail ? 1 : 0);
});
