/* 0.9.5 · Bloque MMI1 (Pendientes de Claude): formato, comprobación, reglas de los correos de Crypto.com y efecto en las reservas. Datos ficticios. Uso: node tests/mmi1.test.js */
const E = require('../app/engine.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FALLA:', m); } };
const near = (a, b, m) => ok(Math.abs(a - b) < 0.005, m + ' → ' + a + ' (esperado ' + b + ')');
const dep = { tipo: 'deposito', fecha: '2027-01-08', moneda: 'USDT', cantidad: 61.07, total: 65, comision: 0.93, pago: 'tarjeta', orden: 'ORD-100', nota: 'Compra semanal' };
const buyR = { tipo: 'compra', fecha: '2027-01-08', moneda: 'ada', cantidad: 25, total: 10, comision: 0.04, pago: 'usdt', orden: 'ORD-101' };
const buyC = { tipo: 'compra', fecha: '2027-01-08', moneda: 'BTC', cantidad: 0.0002, total: 20, comision: 0.5, pago: 'tarjeta', orden: 'ORD-102' };
const blk = E.mmi1Build([dep, buyR, buyC], { week: '2027-01-08' });

/* formato */
const L = blk.split('\n'); ok(L[0] === 'MMI1|semana=2027-01-08|n=3', 'cabecera: ' + L[0]); ok(/^FIN\|[0-9a-f]{16}$/.test(L[L.length - 1]), 'termina con FIN y 16 hex'); ok(L.length === 5, '1 cabecera + 3 movimientos + FIN');
let r = E.mmi1Parse(blk); ok(r.ok && r.valid.length === 3 && r.invalid.length === 0, 'se lee completo'); ok(r.week === '2027-01-08', 'semana');
/* tolera lo que trae el iPhone al copiar: texto alrededor, ``` , saltos CRLF, espacios */
r = E.mmi1Parse('Aquí va tu semana:\r\n```\r\n' + blk.split('\n').map(x => '  ' + x + ' ').join('\r\n') + '\r\n```\r\nGracias'); ok(r.ok && r.valid.length === 3, 'acepta texto alrededor, ``` y CRLF');
/* comprobación */
ok(E.mmi1Parse(blk.replace('61.07', '61.70')).error === 'checksum', 'una cifra cambiada: se rechaza todo');
ok(E.mmi1Parse(blk.split('\n').filter((x, i) => i !== 2).join('\n')).error === 'checksum', 'una línea quitada: se rechaza');
ok(E.mmi1Parse('hola').error === 'no_block', 'sin bloque'); ok(E.mmi1Parse(L.slice(0, -1).join('\n')).error === 'no_end', 'sin FIN');
{ const lines = ['MMI1|semana=2027-01-08|n=4', ...L.slice(1, -1)]; const bad = lines.join('\n') + '\nFIN|' + E.fnv(lines.join('\n')); ok(E.mmi1Parse(bad).error === 'count', 'n no coincide con las líneas'); }
/* reglas de los correos */
const [d, b1, b2] = E.mmi1Parse(blk).valid;
ok(d.type === 'deposit' && d.asset === 'USDT' && d.qty === 61.07 && d.total === 65 && d.fee === 0.93, 'compra de USDT con tarjeta = aportación: USDT recibidos y lo pagado');
ok(!d.funding, 'la aportación no lleva origen de tarjeta');
ok(b1.type === 'buy' && b1.asset === 'ADA' && !b1.funding && b1.price === 0.4, 'compra con USDT = compra desde la reserva (precio calculado 0.40)');
ok(b2.type === 'buy' && b2.funding === 'external', 'compra con tarjeta = capital externo');
ok(d.id === 'cdc-ORD-100' && b1.id === 'cdc-ORD-101', 'el id sale del número de orden de Crypto.com (no repite)');
ok(d.source === 'claude' && d.status === 'confirmed' && d.evidence && /Crypto\.com/.test(d.evidence.source), 'marcado como preparado por Claude, confirmado');
ok([d, b1, b2].every(x => E.validate(x).length === 0), 'pasan la validación normal de la app');
/* errores por línea */
const one = it => E.mmi1Parse(E.mmi1Build([it], { week: '2027-01-08' })).invalid[0];
ok(one(Object.assign({}, dep, { moneda: 'ADA' })).errors.includes('asset'), 'aportación en una moneda que no es efectivo: error');
ok(one(Object.assign({}, dep, { pago: 'usdt' })).errors.includes('pago'), 'aportación pagada con USDT: error');
ok(one(Object.assign({}, buyR, { orden: '' })).errors.includes('orden'), 'sin número de orden: error');
ok(one(Object.assign({}, buyR, { cantidad: 'abc' })).errors.includes('number'), 'cantidad no numérica: error');
ok(one(Object.assign({}, buyR, { cantidad: '1,5' })).errors.includes('number'), 'coma decimal: error (solo punto)');
ok(one(Object.assign({}, buyR, { tipo: 'staking' })).errors.includes('type'), 'tipo no permitido (staking): error');
ok(one(Object.assign({}, buyR, { fecha: '08/01/2027' })).errors.includes('date'), 'fecha no AAAA-MM-DD: error');
ok(one(Object.assign({}, buyR, { moneda: 'USDT' })).errors.includes('asset'), 'comprar USDT como moneda: error (va como aportación)');
ok(one(Object.assign({}, buyR, { cantidad: 0 })).errors.includes('qty'), 'compra sin cantidad: error');
{ const r2 = E.mmi1Parse(E.mmi1Build([buyR, buyR], { week: 'x' })); ok(r2.valid.length === 1 && r2.invalid[0].errors.includes('dup_in_block'), 'misma orden dos veces en el bloque: la segunda es error'); }
{ const r3 = E.mmi1Parse(E.mmi1Build([buyR, Object.assign({}, buyC, { tipo: 'nada' })], { week: 'x' })); ok(r3.ok && r3.valid.length === 1 && r3.invalid.length === 1, 'una línea con error no impide revisar las demás'); }
ok(E.mmi1Build([Object.assign({}, dep, { nota: 'a|b\nc' })], {}).split('\n').length === 3, 'la nota no puede romper el formato (| y saltos se limpian)');
/* venta y retiro */
{ const v = E.mmi1Parse(E.mmi1Build([{ tipo: 'venta', fecha: '2027-01-09', moneda: 'ADA', cantidad: 10, total: 5, comision: 0.01, pago: '', orden: 'V1' }, { tipo: 'retiro', fecha: '2027-01-09', moneda: 'USDT', cantidad: '', total: 20, comision: '', pago: '', orden: 'W1' }], {})).valid;
  ok(v.length === 2 && v[0].type === 'sell' && v[1].type === 'withdraw' && v[1].total === 20, 'venta y retiro de USDT se leen'); }

/* efecto en la app: la aportación reparte 30/70 lo recibido; la compra descuenta la reserva de ADA */
const alloc = { BTC: 16.25, ETH: 13, ADA: 9.75, XRP: 6.5, SOL: 6.5, USDT: 13 };
const assets = ['BTC', 'ETH', 'ADA', 'XRP', 'SOL'].map(s => ({ id: s, symbol: s, kind: 'accumulation' }));
const st = txns => ({ assets, txns: [{ id: 'o-usdt', type: 'opening', asset: 'USDT', qty: 109.35, total: 111.02, date: '2026-12-31', status: 'confirmed' }, { id: 'o-ada', type: 'opening', asset: 'ADA', qty: 100, total: 20, date: '2026-12-31', status: 'confirmed' }].concat(txns), prices: { ADA: { price: 0.4 }, BTC: { price: 100000 } }, plans: [{ id: '2027', year: 2027, start: '2027-01-01', end: '2027-12-31', weeklyBudget: 65, alloc, openingDate: '2026-12-31', reservePct: 30 }], strategies: [], distributions: [], reserveMoves: [] });
let R = E.reserves(st([d]), '2027-01-09'); near(R.kept, 32.81 + 18.32, 'de los 61.07 USDT recibidos se guardan 18.32'); near(R.total, 76.54 + 42.75, 'y se reparten 42.75');
R = E.reserves(st([d, b1]), '2027-01-09'); near(R.byAsset.ADA.balance, 11.48 + 6.41 - 10.04, 'la compra de ADA con USDT descuenta su reserva (con comisión)');
R = E.reserves(st([d, b2]), '2027-01-09'); near(R.total, 76.54 + 42.75, 'la compra con tarjeta no toca las reservas');
ok(!E.liquidity(st([d, b1, b2]), '2027-01-09').over, 'nada se cuenta dos veces');

console.log(`${pass} pruebas del bloque MMI1 correctas, ${fail} fallidas`); process.exit(fail ? 1 : 0);
