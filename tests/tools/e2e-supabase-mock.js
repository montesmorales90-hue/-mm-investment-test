/* Recorrido completo en Chromium con el index.html real (con su CSP) y un Supabase simulado (tests/tools/fake-supabase.js):
   conectar → clave secreta rechazada → entrar con código → intruso rechazado → comprobación de seguridad → importar respaldo FICTICIO → app con datos.
   Uso: node tests/tools/e2e-supabase-mock.js <dirSalidaCapturas> [dark|light] */
const http = require('http'); const fs = require('fs'); const path = require('path');
const chromium = require('@sparticuz/chromium'); const puppeteer = require('puppeteer-core');
const root = path.join(__dirname, '..', '..'); const out = process.argv[2] || '/tmp/e2e'; const theme = process.argv[3] || 'dark'; fs.mkdirSync(out, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
const fake = fs.readFileSync(path.join(__dirname, 'fake-supabase.js'), 'utf8');
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p === '/') p = '/index.html';
  if (p.startsWith('/vendor/supabase')) { res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end(fake); }
  const f = path.join(root, p); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FALLA:', m); } };
const F = JSON.parse(fs.readFileSync(path.join(root, 'tests', 'fixtures', 'ada-fase2.json'), 'utf8'));
const byId = (arr, k) => Object.fromEntries(arr.map(x => [x[k || 'id'], x]));
const backup = { app: 'MM Investment', version: '0.8.0 TEST', exportedAt: '2026-12-25T18:00:00Z', data: { assets: byId(F.assets.map(a => Object.assign({ id: a.symbol }, a)), 'id'), plans: byId(F.plans), distributions: byId(F.distributions), txns: byId(F.txns), prices: Object.fromEntries(Object.entries(F.prices).map(([k, v]) => [k, Object.assign({ id: k }, v)])), config: { app: { id: 'app', dataset: 'base2027' } } } };
const bfile = path.join(out, 'respaldo-ficticio.json'); fs.writeFileSync(bfile, JSON.stringify(backup));
const sleep = ms => new Promise(r => setTimeout(r, ms));
server.listen(0, '127.0.0.1', async () => {
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  const b = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: chromium.args, headless: true });
  const pg = await b.newPage(); await pg.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await pg.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: theme }]);
  const errs = [], csp = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { const t = m.text(); if (/Content Security Policy|Refused to/i.test(t)) csp.push(t); else if (m.type() === 'error') errs.push(t); });
  const shot = async n => { const h = await pg.evaluate(() => Math.max(document.documentElement.scrollHeight, (document.getElementById('mmGate') || {}).scrollHeight || 0)); await pg.setViewport({ width: 390, height: Math.min(Math.max(h, 844), 4000), deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await pg.screenshot({ path: path.join(out, n + '-' + theme + '.png') }); await pg.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); return h; };
  const gateText = () => pg.evaluate(() => (document.getElementById('mmGate') || {}).textContent || '');
  const typeIn = async (sel, v) => { await pg.$eval(sel, e => e.value = ''); await pg.type(sel, v); };
  await pg.goto(base, { waitUntil: 'load' }); await sleep(600);
  ok(/Conectar tu base privada/.test(await gateText()), 'aparece la pantalla Conectar'); await shot('01-conectar');
  const jwt = p => 'eyJhbGciOiJIUzI1NiJ9.' + Buffer.from(JSON.stringify(p)).toString('base64url') + '.firma';
  await typeIn('#mmUrl', 'https://abcdefghijklmnopqrst.supabase.co'); await typeIn('#mmKey', jwt({ role: 'service_role', ref: 'abcdefghijklmnopqrst' })); await pg.click('#mmGo'); await sleep(200);
  ok(/clave SECRETA/.test(await gateText()), 'rechaza la clave service_role'); ok(!(await pg.evaluate(() => localStorage.getItem('mmi.supabase.v1'))), 'no guarda la clave secreta'); await shot('02-clave-secreta-rechazada');
  await typeIn('#mmKey', 'sb_publishable_PRUEBA_publica_123'); await pg.click('#mmGo'); await sleep(500);
  ok(/Entrar/.test(await gateText()), 'pasa a Entrar'); await shot('03-entrar');
  /* intruso: existe pero no está autorizado */
  await typeIn('#mmEmail', 'intruso@ejemplo.test'); await pg.click('#mmSend'); await sleep(300); await typeIn('#mmCode', '123456'); await pg.click('#mmVerify'); await sleep(600);
  ok(/no está autorizado/.test(await gateText()), 'usuario no autorizado: se cierra la sesión'); await shot('04-intruso-rechazado');
  ok(!(await pg.evaluate(() => Object.keys(localStorage).some(k => k.startsWith('fake-auth:') && localStorage.getItem(k)))), 'no queda sesión del intruso');
  await pg.click('#mmOk'); await sleep(800);
  /* correo que no existe: no se crea cuenta */
  await typeIn('#mmEmail', 'nuevo@ejemplo.test'); await pg.click('#mmSend'); await sleep(300); ok(/No se pudo enviar el código/.test(await gateText()), 'correo sin usuario: no envía código ni crea cuenta');
  ok(await pg.evaluate(() => window.__otpOptions && window.__otpOptions.shouldCreateUser === false), 'pide el código con shouldCreateUser = false');
  await typeIn('#mmEmail', 'dueno@ejemplo.test'); await pg.click('#mmSend'); await sleep(300); await typeIn('#mmCode', '000000'); await pg.click('#mmVerify'); await sleep(300);
  ok(/Código no válido/.test(await gateText()), 'código equivocado rechazado');
  await typeIn('#mmCode', '123456'); await pg.click('#mmVerify'); await sleep(1500);
  ok(!(await pg.$('#mmGate')), 'el propietario entra'); ok(/Todavía no hay datos/.test(await pg.$eval('#view', e => e.textContent)), 'base vacía con botón de importar'); await shot('05-vacio');
  await pg.evaluate(() => location.hash = 'datos'); await sleep(400);
  ok(/Primero pasa la comprobación/.test(await pg.$eval('#view', e => e.textContent)), 'importar bloqueado antes de la comprobación');
  ok(await pg.$eval('[data-act="mms-import"]', e => e.disabled), 'botón Importar desactivado');
  await pg.click('[data-act="mms-check"]'); await sleep(1500);
  const vt = await pg.$eval('#view', e => e.textContent); ok(/Aprobada/.test(vt), 'comprobación de seguridad aprobada'); ok((vt.match(/✓/g) || []).length === 8, '8 pruebas en verde'); await shot('06-seguridad');
  const input = await pg.$('#mmsFile'); await input.uploadFile(bfile); await pg.click('[data-act="mms-import"]'); await sleep(1500);
  const io = await pg.$eval('#mmsOut', e => e.textContent); ok(/Verificación: correcta/.test(io), 'importación verificada: ' + io); await shot('07-importado');
  await pg.evaluate(() => location.hash = 'inicio'); await sleep(800); const home = await pg.$eval('#view', e => e.textContent);
  ok(/ADA/.test(home) && !/Todavía no hay datos/.test(home), 'Inicio muestra los datos importados'); await shot('08-inicio');
  await pg.evaluate(() => location.hash = 'coin-ADA'); await sleep(700); await shot('09-ada');
  /* segunda importación: no duplica */
  await pg.evaluate(() => location.hash = 'datos'); await sleep(400); const in2 = await pg.$('#mmsFile'); await in2.uploadFile(bfile); await pg.click('[data-act="mms-import"]'); await sleep(1200);
  ok(/Importados 0 documentos/.test(await pg.$eval('#mmsOut', e => e.textContent)), 'importar otra vez no duplica');
  const lsKeys = await pg.evaluate(() => Object.keys(localStorage)); ok(!lsKeys.includes('mmi.local.v1'), 'los datos financieros no se guardan en el aparato (solo en Supabase): ' + lsKeys.join(','));
  const srvRows = await pg.evaluate(() => Object.values(window.__fakeServer.rows).filter(r => r.owner !== 'uid-dueno').length); ok(srvRows === 0, 'ninguna fila con otro dueño');
  /* recargar conserva la sesión y los datos */
  await pg.reload({ waitUntil: 'load' }); await sleep(1500); ok(!(await pg.$('#mmGate')) && /ADA/.test(await pg.$eval('#view', e => e.textContent)), 'al recargar sigue dentro y con datos');
  await pg.evaluate(() => location.hash = 'datos'); await sleep(400); await pg.click('[data-act="mms-signout"]'); await sleep(1500);
  ok(/Entrar/.test(await gateText()), 'cerrar sesión vuelve a Entrar');
  ok(!csp.length, 'sin bloqueos de la política de seguridad (CSP): ' + csp.slice(0, 2).join(' | ')); ok(!errs.length, 'sin errores en la consola: ' + errs.slice(0, 3).join(' | '));
  console.log(`${pass} pasos del recorrido correctos, ${fail} fallidos`); await b.close(); server.close(); process.exit(fail ? 1 : 0);
});
