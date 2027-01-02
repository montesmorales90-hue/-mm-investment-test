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
  if (p === '/app/config.js' && process.env.MMI_E2E_CONFIG) { res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end(process.env.MMI_E2E_CONFIG); }
  const f = path.join(root, p); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FALLA:', m); } };
const F = JSON.parse(fs.readFileSync(path.join(root, 'tests', 'fixtures', 'ada-fase2.json'), 'utf8'));
const byId = (arr, k) => Object.fromEntries(arr.map(x => [x[k || 'id'], x]));
const backup = { app: 'MM Investment', version: '0.8.0 TEST', exportedAt: '2026-12-25T18:00:00Z', data: { assets: byId(F.assets.map(a => Object.assign({ id: a.symbol }, a)), 'id'), plans: byId(F.plans), distributions: byId(F.distributions), txns: byId(F.txns), prices: Object.fromEntries(Object.entries(F.prices).map(([k, v]) => [k, Object.assign({ id: k }, v)])), config: { app: { id: 'app', dataset: 'base2027' } } } };
const bfile = process.env.MMI_BACKUP || path.join(out, 'respaldo-ficticio.json'); if (!process.env.MMI_BACKUP) fs.writeFileSync(bfile, JSON.stringify(backup));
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
  /* intruso con contraseña válida pero sin autorización */
  await typeIn('#mmEmail', 'intruso@ejemplo.test'); await typeIn('#mmPw', 'contraseña-intruso-1'); await pg.click('#mmPwGo'); await sleep(700);
  ok(/no está autorizado/.test(await gateText()), 'intruso con contraseña correcta pero no autorizado: se cierra la sesión'); await pg.click('#mmOk'); await sleep(800);
  await typeIn('#mmEmail', 'dueno@ejemplo.test'); await typeIn('#mmPw', 'adivinando-123'); await pg.click('#mmPwGo'); await sleep(400);
  ok(/Correo o contraseña incorrectos/.test(await gateText()), 'contraseña equivocada rechazada'); ok(await pg.$eval('#mmPw', e => e.value === ''), 'borra la contraseña equivocada del campo');
  /* intruso: existe pero no está autorizado */
  await typeIn('#mmEmail', 'intruso@ejemplo.test'); await pg.evaluate(() => { const d = document.getElementById('mmOtp'); if (d) d.open = true; }); await pg.click('#mmSend'); await sleep(300); await typeIn('#mmCode', '123456'); await pg.click('#mmVerify'); await sleep(600);
  ok(/no está autorizado/.test(await gateText()), 'usuario no autorizado: se cierra la sesión'); await shot('04-intruso-rechazado');
  ok(!(await pg.evaluate(() => Object.keys(localStorage).some(k => k.startsWith('fake-auth:') && localStorage.getItem(k)))), 'no queda sesión del intruso');
  await pg.click('#mmOk'); await sleep(800);
  /* correo que no existe: no se crea cuenta */
  await typeIn('#mmEmail', 'nuevo@ejemplo.test'); await pg.evaluate(() => { const d = document.getElementById('mmOtp'); if (d) d.open = true; }); await pg.click('#mmSend'); await sleep(300); ok(/No se pudo enviar el código/.test(await gateText()), 'correo sin usuario: no envía código ni crea cuenta');
  ok(await pg.evaluate(() => window.__otpOptions && window.__otpOptions.shouldCreateUser === false), 'pide el código con shouldCreateUser = false');
  await typeIn('#mmEmail', 'dueno@ejemplo.test'); await pg.evaluate(() => { const d = document.getElementById('mmOtp'); if (d) d.open = true; }); await pg.click('#mmSend'); await sleep(300); await typeIn('#mmCode', '000000'); await pg.click('#mmVerify'); await sleep(300);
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
  for (const [n, h] of JSON.parse(process.env.EXTRA_ROUTES || '[]')) { await pg.evaluate(x => { location.hash = x; window.scrollTo(0, 0); }, h); await sleep(700); console.log('ruta', n, await shot(n)); }
  /* segunda importación: no duplica */
  await pg.evaluate(() => location.hash = 'datos'); await sleep(400); const in2 = await pg.$('#mmsFile'); await in2.uploadFile(bfile); await pg.click('[data-act="mms-import"]'); await sleep(1200);
  ok(/Importados 0 documentos/.test(await pg.$eval('#mmsOut', e => e.textContent)), 'importar otra vez no duplica');
  const lsKeys = await pg.evaluate(() => Object.keys(localStorage)); ok(!lsKeys.includes('mmi.local.v1'), 'los datos financieros no se guardan en el aparato (solo en Supabase): ' + lsKeys.join(','));
  const srvRows = await pg.evaluate(() => Object.values(window.__fakeServer.rows).filter(r => r.owner !== 'uid-dueno').length); ok(srvRows === 0, 'ninguna fila con otro dueño');
  /* 0.9.6 · Diseño A: periodos de la gráfica de valor (solo datos reales; sin historial → aviso) y cifras con gráficos en la ficha */
  { await pg.evaluate(() => location.hash = 'inicio'); await sleep(500);
    ok(!!(await pg.$('.hero [data-act="vper"][aria-pressed="true"]')), 'Inicio tiene los periodos de la gráfica de valor');
    for (const k of ['7D', 'Y', '1M']) { await pg.$eval('[data-act="vper"][data-v="' + k + '"]', e => e.click()); await sleep(250); ok(await pg.$eval('[data-act="vper"][data-v="' + k + '"]', e => e.getAttribute('aria-pressed') === 'true'), 'periodo ' + k + ' seleccionado'); ok(!!(await pg.$('svg.vchart, .vchart.empty')), 'periodo ' + k + ': gráfica real o aviso de sin historial'); }
    await pg.$eval('[data-act="vper"][data-v="Y"]', e => e.click()); await sleep(300); await shot('17-grafica-anio'); await pg.$eval('[data-act="vper"][data-v="1M"]', e => e.click()); await sleep(200);
    ok(!!(await pg.$('.ringcard')) && !!(await pg.$('.barscard')) && !!(await pg.$('.shortcuts')), 'Inicio: anillo de reparto, barras invertido/valor y accesos');
    await pg.evaluate(() => location.hash = 'coin-ADA'); await sleep(600); ok(!!(await pg.$('.coinviz .cvs')), 'ficha de moneda: cifras con gráficos'); }
  /* 0.9.5 · Pendientes de Claude: pegar un bloque MMI1, revisar y registrar con la sesión del propietario; no repite; bloque alterado se rechaza */
  { const E = require(path.join(root, 'app', 'engine.js'));
    const blk = E.mmi1Build([{ tipo: 'deposito', fecha: '2027-01-02', moneda: 'USDT', cantidad: 61.07, total: 65, comision: 0.93, pago: 'tarjeta', orden: 'E2E-DEP-1', nota: 'Compra semanal' }, { tipo: 'compra', fecha: '2027-01-02', moneda: 'ADA', cantidad: 25, total: 10, comision: 0.04, pago: 'usdt', orden: 'E2E-BUY-1' }], { week: '2027-01-02' });
    await pg.evaluate(() => location.hash = 'movimientos'); await sleep(500); ok(!!(await pg.$('a[href="#movimientos--claude"]')), 'Movimientos tiene el botón «De Claude»');
    await pg.evaluate(() => location.hash = 'movimientos--claude'); await sleep(500); ok(/Pendientes de Claude/.test(await pg.$eval('#view', e => e.textContent)), 'abre Pendientes de Claude');
    let viaClip = false; try { await b.defaultBrowserContext().overridePermissions(base.replace(/\/$/, ''), ['clipboard-read', 'clipboard-write', 'clipboard-sanitized-write']); await pg.bringToFront(); await pg.evaluate(async t => { await navigator.clipboard.writeText(t); }, blk); await pg.$eval('[data-act="mmipaste"]', e => e.click()); await sleep(500); viaClip = /nuevos/.test(await pg.$eval('#mmiOut', e => e.textContent)); } catch (e) { viaClip = false; }
    if (!viaClip) { await pg.$eval('#mmiText', (e, v) => { e.value = v; }, blk); await pg.$eval('[data-act="mmian"]', e => e.click()); await sleep(300); }
    console.log('Pegar desde el portapapeles:', viaClip ? 'sí' : 'no disponible aquí (pegado a mano)');
    let mo = await pg.$eval('#mmiOut', e => e.textContent); ok(/2 nuevos · 0 ya registrados/.test(mo), 'revisión: 2 nuevos: ' + mo.slice(0, 80)); await shot('15-claude-revisar');
    await pg.$eval('[data-act="mmireg"]', e => e.click()); await sleep(900); mo = await pg.$eval('#mmiOut', e => e.textContent); ok(/Registrados 2/.test(mo), 'registra los 2: ' + mo);
    const rows = await pg.evaluate(() => JSON.stringify(Object.values(window.__fakeServer.rows))); ok(rows.includes('cdc-E2E-DEP-1') && rows.includes('cdc-E2E-BUY-1'), 'quedan guardados en la base con su número de orden');
    ok(await pg.evaluate(() => Object.values(window.__fakeServer.rows).every(r => r.owner === 'uid-dueno')), 'guardados con la sesión del propietario');
    await pg.$eval('#mmiText', (e, v) => { e.value = v; }, blk); await pg.$eval('[data-act="mmian"]', e => e.click()); await sleep(300); mo = await pg.$eval('#mmiOut', e => e.textContent);
    ok(/0 nuevos · 2 ya registrados/.test(mo) && !(await pg.$('[data-act="mmireg"]')), 'pegar otra vez no repite: ' + mo.slice(0, 60));
    await pg.$eval('#mmiText', (e, v) => { e.value = v; }, blk.replace('61.07', '71.07')); await pg.$eval('[data-act="mmian"]', e => e.click()); await sleep(300); mo = await pg.$eval('#mmiOut', e => e.textContent);
    ok(/comprobación no coincide/.test(mo) && !(await pg.$('[data-act="mmireg"]')), 'bloque alterado: se rechaza y no ofrece Registrar');
    await pg.evaluate(() => location.hash = 'movimientos'); await sleep(500); const mv = await pg.$eval('#view', e => e.textContent); ok(/Claude/.test(mv), 'los movimientos aparecen marcados como de Claude'); await shot('16-claude-en-movimientos'); }
  /* recargar conserva la sesión y los datos */
  await pg.reload({ waitUntil: 'load' }); await sleep(1500); ok(!(await pg.$('#mmGate')) && /ADA/.test(await pg.$eval('#view', e => e.textContent)), 'al recargar sigue dentro y con datos');
  /* crear contraseña desde la app y entrar con ella (como haría el ícono) */
  await pg.evaluate(() => location.hash = 'datos'); await sleep(400);
  await typeIn('#mmsPw1', 'corta'); await typeIn('#mmsPw2', 'corta'); await pg.click('[data-act="mms-pw"]'); await sleep(300);
  ok(/al menos 10 caracteres/.test(await pg.$eval('#mmsPwOut', e => e.textContent)), 'contraseña corta rechazada');
  await typeIn('#mmsPw1', 'mi-contraseña-de-prueba'); await typeIn('#mmsPw2', 'otra-contraseña-distinta'); await pg.click('[data-act="mms-pw"]'); await sleep(300);
  ok(/no son iguales/.test(await pg.$eval('#mmsPwOut', e => e.textContent)), 'contraseñas distintas rechazadas');
  await typeIn('#mmsPw1', 'mi-contraseña-de-prueba'); await typeIn('#mmsPw2', 'mi-contraseña-de-prueba'); await pg.click('[data-act="mms-pw"]'); await sleep(400);
  ok(/Contraseña guardada/.test(await pg.$eval('#mmsPwOut', e => e.textContent)), 'contraseña guardada'); await shot('14-contrasena');
  await pg.$eval('[data-act="mms-signout"]', e => e.click()); await sleep(1500);
  { const gt = await gateText(); ok(/Entrar/.test(gt), 'cerrar sesión vuelve a Entrar: ' + gt.slice(0, 200) + ' | ' + errs.join(' | ')); } await shot('15-entrar-contrasena');
  await typeIn('#mmEmail', 'dueno@ejemplo.test'); await typeIn('#mmPw', 'mi-contraseña-de-prueba'); await pg.click('#mmPwGo'); await sleep(1500);
  ok(!(await pg.$('#mmGate')) && /ADA/.test(await pg.$eval('#view', e => e.textContent)), 'entra con correo y contraseña, sin enlace de correo');
  await pg.reload({ waitUntil: 'load' }); await sleep(1500); ok(!(await pg.$('#mmGate')), 'al reabrir sigue dentro (sesión guardada)');
  await pg.evaluate(() => location.hash = 'datos'); await sleep(400); await pg.$eval('[data-act="mms-signout"]', e => e.click()); await sleep(1500);
  ok(!csp.length, 'sin bloqueos de la política de seguridad (CSP): ' + csp.slice(0, 2).join(' | ')); ok(!errs.length, 'sin errores en la consola: ' + errs.slice(0, 3).join(' | '));
  console.log(`${pass} pasos del recorrido correctos, ${fail} fallidos`); await b.close(); server.close(); process.exit(fail ? 1 : 0);
});
