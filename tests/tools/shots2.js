/* Capturas con la base simulada en memoria (sin Supabase). Uso: node tests/tools/shots2.js <raízDelRepo> <dirSalida> <base|ada> <dark|light> [prefijo]
   «ada» usa la cuenta ficticia de tests/fixtures. «base» necesita datos privados FUERA del repositorio: MMI_BASE_DOCS=<docs.json> y MMI_BASE_PRICES=<prices.json>. */
const fs = require('fs'); const path = require('path'); const chromium = require('@sparticuz/chromium'); const puppeteer = require('puppeteer-core');
const [dir, out, ds, theme, pre = ''] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
let html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
html = html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '').replace(/<link rel="(manifest|icon|apple-touch-icon)"[^>]*>/g, '').replace('<link rel="stylesheet" href="app/styles.css">', () => '<style>' + fs.readFileSync(path.join(dir, 'app', 'styles.css'), 'utf8') + '</style>')
  .replace(/<script src="(vendor\/supabase[^"]*|app\/config\.js|app\/store\.js|app\/pwa\.js)"><\/script>/g, '');
const store = {};
if (ds === 'base') {
  if (!process.env.MMI_BASE_DOCS) { console.log('Falta MMI_BASE_DOCS (datos privados fuera del repositorio)'); process.exit(2); }
  const D = JSON.parse(fs.readFileSync(process.env.MMI_BASE_DOCS, 'utf8'));
  store['config/app'] = { dataset: 'base2027' };
  for (const [c, arr] of Object.entries(D)) for (const x of arr) store['ds/base2027/' + c + '/' + x.id] = x;
  const PJ = process.env.MMI_BASE_PRICES && fs.existsSync(process.env.MMI_BASE_PRICES) ? JSON.parse(fs.readFileSync(process.env.MMI_BASE_PRICES, 'utf8')) : {};
  for (const [k, v] of Object.entries(PJ)) store['ds/real/prices/' + k] = v;
} else {
  const F = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'ada-fase2.json'), 'utf8'));
  store['config/app'] = { dataset: 'demo' };
  for (const c of ['assets', 'plans', 'distributions', 'txns']) for (const x of F[c]) store[c + '/' + x.id] = x;
  for (const [k, v] of Object.entries(F.prices)) store['prices/' + k] = v;
}
const mock = `(()=>{const store=new Map(Object.entries(${JSON.stringify(store)}));const L=[];const snap=(id,d)=>({id,exists:d!==undefined,data:()=>d,metadata:{fromCache:false,hasPendingWrites:false}});
const db={doc(p){return{get:async()=>snap(p.split('/').pop(),store.get(p)),set:async d=>{store.set(p,d);L.forEach(f=>f())},update:async d=>{store.set(p,Object.assign({},store.get(p),d));L.forEach(f=>f())},acquire:async()=>({acquired:true})}},
collection(c){return{onSnapshot(next){const fire=()=>{const docs=[...store.entries()].filter(([k])=>k.startsWith(c+'/')&&k.split('/').length===c.split('/').length+1).map(([k,v])=>snap(k.split('/').pop(),v));next({docs,metadata:{fromCache:false}})};L.push(fire);setTimeout(fire,5);return()=>{}}}}};
window.__store=store;window.claude={use:async n=>n==='db'?db:null};})();`;
for (const f of ['engine.js', 'reports.js', 'demo.js', 'app.js']) { const code = fs.readFileSync(path.join(dir, 'app', f), 'utf8'); html = html.replace('<script src="app/' + f + '"></script>', () => '<script>' + code + '</script>'); }
html = html.replace('<head>', () => '<head><script>' + mock + '</script>');
const page = path.join(out, '.page-' + ds + '.html'); fs.writeFileSync(page, html);
const routes = ds === 'base'
  ? (process.env.BROUTES ? JSON.parse(process.env.BROUTES) : [['inicio', 'inicio'], ['portafolio', 'portafolio'], ['estrategias', 'estrategias'], ['movimientos', 'movimientos'], ['mas', 'mas'], ['moneda-ADA', 'coin-ADA'], ['plan-2027', 'plan-2027']])
  : (process.env.ROUTES ? JSON.parse(process.env.ROUTES) : [['ada-ficha', 'coin-ADA'], ['ada-simulador-20', 'coin-ADA--simulador'], ['ada-liquidez', 'coin-ADA--reserva'], ['ada-journal', 'coin-ADA--journal']]);
(async () => {
  const b = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: chromium.args, headless: true });
  const pg = await b.newPage(); const vp = { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }; await pg.setViewport(vp);
  await pg.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: theme }]);
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto('file://' + page + '#inicio', { waitUntil: 'load' }); await new Promise(r => setTimeout(r, 1200));
  const res = [];
  for (const [name, r] of routes) {
    await pg.setViewport(vp); await pg.evaluate(h => { location.hash = h; window.scrollTo(0, 0); }, r); await new Promise(r => setTimeout(r, 700));
    if (name.includes('simulador-20')) { await pg.evaluate(() => { const b = document.querySelector('[data-preset="pct:20"]'); if (b) b.click(); }); await new Promise(r => setTimeout(r, 400)); }
    const info = await pg.evaluate(() => { const bad = []; const rows = [...document.querySelectorAll('.item, .kv, .g2 > *, .top, .head, .chips')];
      for (const row of rows) { const k = [...row.children].filter(e => e.getBoundingClientRect().width > 0); for (let i = 0; i < k.length; i++) for (let j = i + 1; j < k.length; j++) { const a = k[i].getBoundingClientRect(), c = k[j].getBoundingClientRect(); if (a.right > c.left + 1 && a.left < c.right - 1 && a.bottom > c.top + 1 && a.top < c.bottom - 1) bad.push((k[i].textContent || '').slice(0, 30) + '|' + (k[j].textContent || '').slice(0, 30)); } }
      return { h: document.documentElement.scrollHeight, sw: document.documentElement.scrollWidth, bad: bad.slice(0, 5) }; });
    const hh = Math.min(Math.max(info.h, 844), 7000); await pg.setViewport(Object.assign({}, vp, { height: hh })); await new Promise(r => setTimeout(r, 300));
    const file = path.join(out, pre + name + '-' + theme + '.png'); await pg.screenshot({ path: file });
    res.push({ name, theme, height: info.h, scrollWidth: info.sw, overlaps: info.bad.length, bad: info.bad });
  }
  console.log(JSON.stringify({ res, errors: errs.slice(0, 5) }));
  await b.close();
})().catch(e => console.log('ERR', e.message));
