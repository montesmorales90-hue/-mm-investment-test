/* Prueba del simulador en el navegador con la cuenta ficticia de ADA: valores en pantalla y que nada se escribe. */
const chromium = require('@sparticuz/chromium'); const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: chromium.args, headless: true });
  const pg = await b.newPage(); await pg.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + (process.argv[2] || '/tmp/simchk') + '/.page-ada.html#coin-ADA--simulador', { waitUntil: 'load' }); await new Promise(r => setTimeout(r, 1200));
  const before = await pg.evaluate(() => JSON.stringify([...window.__store.entries()].sort()));
  const out = async () => pg.evaluate(() => [...document.querySelectorAll('#simout-ADA > div')].map(d => d.textContent.replace(/\s+/g, ' ').trim()));
  const res = {};
  res.chipsVisible = await pg.evaluate(() => { const card = document.querySelector('[data-sim]').getBoundingClientRect(); return [...document.querySelectorAll('[data-preset]')].every(b => { const r = b.getBoundingClientRect(); return r.left >= card.left - 1 && r.right <= card.right + 1 && r.width > 0; }); });
  for (const p of ['usd:5', 'usd:10', 'pct:5', 'pct:10', 'pct:15', 'pct:20', 'pct:25', 'pct:40']) { await pg.click('[data-preset="' + p + '"]'); await new Promise(r => setTimeout(r, 150));
    const f = await pg.evaluate(p => ({ usd: document.querySelector('[data-simf=usd]').value, pct: document.querySelector('[data-simf=pct]').value, pressed: document.querySelector('[data-preset="' + p + '"]').getAttribute('aria-pressed') }), p);
    res[p] = (await out()).slice(1, 5).concat(['campo $ ' + f.usd, 'campo % ' + f.pct, 'marcado ' + f.pressed]); }
  const typ = async (f, v) => { await pg.evaluate((f, v) => { const el = document.querySelector('[data-simf=' + f + ']'); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, f, v); await new Promise(r => setTimeout(r, 200)); return (await out()).join(' | '); };
  res.customUsd = await typ('usd', '33.33'); res.customPct = await typ('pct', '12.5'); res.invalid = await typ('usd', '-5'); res.over = await typ('pct', '140'); res.insuff = await typ('usd', '150');
  await pg.click('[data-preset="pct:20"]'); await new Promise(r => setTimeout(r, 150)); res.hypo = await typ('price', '0.25');
  const after = await pg.evaluate(() => JSON.stringify([...window.__store.entries()].sort()));
  console.log(JSON.stringify({ res, storeUnchanged: before === after, errs }, null, 1));
  await b.close();
})().catch(e => console.log('ERR', e.message));
