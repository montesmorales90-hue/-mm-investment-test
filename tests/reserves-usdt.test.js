/* 0.9.3 · Reparto del USDT entre las reservas por moneda con los porcentajes del plan; con reservePct (30 %) esa parte queda guardada sin tocar. Datos ficticios. Uso: node tests/reserves-usdt.test.js */
const E = require('../app/engine.js');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FALLA:', m); } };
const near = (a, b, m) => ok(Math.abs(a - b) < 0.005, m + ' → ' + a + ' (esperado ' + b + ')');
const alloc = { BTC: 16.25, ETH: 13, ADA: 9.75, XRP: 6.5, SOL: 6.5, USDT: 13 };
const assets = ['BTC', 'ETH', 'ADA', 'XRP', 'SOL', 'PEPE'].map(s => ({ id: s, symbol: s, kind: s === 'PEPE' ? 'speculative' : 'accumulation' }));
const opening = [{ id: 'o-usdt', type: 'opening', asset: 'USDT', qty: 109.35, total: 111.02, date: '2026-12-31', status: 'confirmed' }, { id: 'o-ada', type: 'opening', asset: 'ADA', qty: 100, total: 20, date: '2026-12-31', status: 'confirmed' }];
const prices = { ADA: { price: 0.2 }, BTC: { price: 50000 } };
const plan = extra => Object.assign({ id: '2027', year: 2027, start: '2027-01-01', end: '2027-12-31', weeklyBudget: 65, alloc, openingDate: '2026-12-31' }, extra || {});
const st = (txns, p) => ({ assets, txns: opening.concat(txns || []), prices, plans: [p || plan()], strategies: [], distributions: [], reserveMoves: [] });
const bal = (R, k) => R.byAsset[k].balance;

/* reparto exacto al centavo */
const sp = E.splitExact(109.35, alloc); near(Object.values(sp).reduce((a, v) => a + v, 0), 109.35, 'el reparto suma exacto');
ok(sp.BTC === 27.34 && sp.ETH === 21.87 && sp.ADA === 16.4 && sp.USDT === 21.87 && Math.abs(sp.SOL + sp.XRP - 21.87) < 1e-9, 'BTC 27.34 · ETH 21.87 · ADA 16.40 · USDT 21.87 · SOL+XRP 21.87: ' + JSON.stringify(sp));
ok(Object.keys(E.splitExact(0, alloc)).length === 0 && Object.keys(E.splitExact(10, {})).length === 0, 'sin monto o sin pesos no reparte nada');
near(Object.values(E.splitExact(0.05, alloc)).reduce((a, v) => a + v, 0), 0.05, 'montos pequeños también suman exacto');

/* modo */
ok(E.reserveMode(plan()) === 'cash', 'plan con saldo de apertura (openingDate): reparte todo el USDT');
ok(E.reserveMode(plan({ reserveMode: 'weekly' })) === 'weekly', 'reserveMode weekly manda sobre openingDate');
ok(E.reserveMode({ year: 2027, alloc }) === 'weekly', 'plan sin openingDate: sigue como antes (solo lo semanal)');

/* día 2: todo el USDT repartido, nada sin asignar */
let R = E.reserves(st([]), '2027-01-02');
near(R.total, 109.35, 'reservas = USDT disponible'); near(bal(R, 'BTC'), 27.34, 'BTC'); near(bal(R, 'ETH'), 21.87, 'ETH'); near(bal(R, 'ADA'), 16.4, 'ADA'); near(bal(R, 'USDT'), 21.87, 'USDT');
ok(!R.byAsset.PEPE || bal(R, 'PEPE') === 0, 'PEPE (especulativa) no recibe reserva del plan');
let L = E.liquidity(st([]), '2027-01-02'); ok(!L.over && Math.abs(L.unassigned) < 0.005, 'sin doble conteo: reservas = efectivo, nada sin asignar');
near(R.byAsset.ADA.weekly, 9.75, 'la asignación semanal se sigue mostrando ($9.75 para ADA)');
ok(R.byAsset.ADA.moves.some(m => m.kind === 'opening_cash'), 'el movimiento dice «USDT inicial repartido»');

/* antes de empezar el plan no se reparte */
near(E.reserves(st([]), '2026-12-31').total, 0, 'antes del 1-ene no hay reparto');

/* aportación semanal de $65 en USDT: se suma con los mismos porcentajes */
const dep = { id: 'd1', type: 'deposit', asset: 'USDT', qty: 65, total: 65, date: '2027-01-08', status: 'confirmed' };
R = E.reserves(st([dep]), '2027-01-09'); near(R.total, 174.35, '109.35 + 65 = 174.35');
near(bal(R, 'ADA'), 16.4 + 9.75, 'ADA suma $9.75'); near(bal(R, 'BTC'), 27.34 + 16.25, 'BTC suma $16.25');
near(E.reserves(st([dep]), '2027-01-07').total, 109.35, 'una aportación futura todavía no cuenta');
ok(!E.liquidity(st([dep]), '2027-01-09').over, 'con la aportación, sigue sin pasarse del efectivo');
/* aportación pagada en USD con USDT recibido: cuenta lo que entró al efectivo */
R = E.reserves(st([{ id: 'd2', type: 'deposit', asset: 'USDT', qty: 64.2, total: 65, fee: 0.8, date: '2027-01-08', status: 'confirmed' }]), '2027-01-09'); near(R.total, 109.35 + 64.2, 'se reparte lo recibido (64.20), no lo pagado');

/* compra con la reserva de ADA: la descuenta; venta de ADA: vuelve a la reserva de ADA */
const buy = { id: 'b1', type: 'buy', asset: 'ADA', qty: 40, price: 0.25, total: 10, fee: 0.03, date: '2027-01-05', status: 'confirmed' };
R = E.reserves(st([buy]), '2027-01-06'); near(bal(R, 'ADA'), 16.4 - 10 - 0.03, 'comprar ADA con su reserva la descuenta'); near(R.total, 109.35 - 10.03, 'total baja lo gastado');
L = E.liquidity(st([buy]), '2027-01-06'); ok(!L.over && Math.abs(L.unassigned) < 0.005, 'reservas siguen igual al efectivo tras la compra');
const sell = { id: 's1', type: 'sell', asset: 'ADA', qty: 20, price: 0.3, total: 6, fee: 0.02, date: '2027-01-07', status: 'confirmed' };
R = E.reserves(st([buy, sell]), '2027-01-08'); near(bal(R, 'ADA'), 16.4 - 10.03 + 6 - 0.02, 'vender ADA devuelve a la reserva de ADA');
near(bal(R, 'BTC'), 27.34, 'las demás monedas no cambian');

/* retiro de efectivo: se resta con los mismos porcentajes */
R = E.reserves(st([{ id: 'w1', type: 'withdraw', asset: 'USDT', total: 20, date: '2027-01-05', status: 'confirmed' }]), '2027-01-06'); near(R.total, 89.35, 'retirar $20 baja las reservas $20');

/* compra con tarjeta (capital externo): no es USDT, no se reparte */
R = E.reserves(st([{ id: 'b2', type: 'buy', asset: 'BTC', qty: 0.001, price: 50000, total: 50, funding: 'external', date: '2027-01-05', status: 'confirmed' }]), '2027-01-06'); near(R.total, 109.35, 'compra con tarjeta no cambia las reservas');

/* archivado no cuenta */
R = E.reserves(st([Object.assign({}, dep, { archived: true })]), '2027-01-09'); near(R.total, 109.35, 'aportación archivada no se reparte');

/* modo anterior intacto */
R = E.reserves(st([], plan({ reserveMode: 'weekly' })), '2027-01-02'); near(R.total, 65, 'modo semanal: solo $65 de la semana 1');
near(E.reserves(st([], plan({ openingDate: undefined })), '2027-01-02').total, 65, 'plan sin openingDate: igual que antes');

/* 30 % guardado sin tocar (reservePct del plan, decisión del 2-ene-2027): solo el 70 % se reparte */
const p30 = plan({ reservePct: 30 });
R = E.reserves(st([], p30), '2027-01-02');
near(R.kept, 32.81, '30 % de 109.35 guardado = 32.81'); ok(R.keptPct === 30, 'usa el reservePct del plan (30)');
near(R.total, 76.54, 'se reparte el 70 % = 76.54'); near(R.total + R.kept, 109.35, 'guardado + repartido = todo el USDT, al centavo');
near(bal(R, 'BTC'), 19.14, 'BTC 19.14'); near(bal(R, 'ETH'), 15.31, 'ETH 15.31'); near(bal(R, 'USDT'), 15.31, 'USDT 15.31'); near(bal(R, 'ADA'), 11.48, 'ADA 11.48'); near(bal(R, 'XRP'), 7.65, 'XRP 7.65'); near(bal(R, 'SOL'), 7.65, 'SOL 7.65');
L = E.liquidity(st([], p30), '2027-01-02'); ok(!L.over && Math.abs(L.unassigned) < 0.005, 'guardado + reservas = efectivo, sin doble conteo'); near(L.kept, 32.81, 'liquidez muestra el guardado');
R = E.reserves(st([dep], p30), '2027-01-09'); near(R.kept, 32.81 + 19.5, 'de los $65 nuevos se guardan $19.50'); near(R.total, 76.54 + 45.5, 'y se reparten $45.50');
near(bal(R, 'ADA'), 11.48 + 6.825, 'ADA recibe 15 % de 45.50'); near(R.total + R.kept, 174.35, 'todo suma 174.35');
R = E.reserves(st([buy], p30), '2027-01-06'); near(R.kept, 32.81, 'una compra no toca lo guardado'); near(bal(R, 'ADA'), 11.48 - 10.03, 'la compra descuenta la reserva de ADA');
ok(!E.liquidity(st([buy], p30), '2027-01-06').over, 'tras la compra no se pasa del efectivo');
R = E.reserves(st([buy, sell], p30), '2027-01-08'); near(R.kept, 32.81, 'una venta vuelve a su moneda, no a lo guardado'); near(bal(R, 'ADA'), 11.48 - 10.03 + 5.98, 'la venta vuelve a ADA');
R = E.reserves(st([{ id: 'w1', type: 'withdraw', asset: 'USDT', total: 20, date: '2027-01-05', status: 'confirmed' }], p30), '2027-01-06'); near(R.kept + R.total, 89.35, 'un retiro de $20 baja guardado y reservas $20 en total'); near(R.kept, 26.81, 'el retiro sale 30 % de lo guardado');
near(E.reserves(st([], plan({ reservePct: 30, reserveMode: 'weekly' })), '2027-01-02').kept, 0, 'modo semanal: no guarda nada aparte (como antes)');

console.log(`${pass} pruebas del reparto del USDT correctas, ${fail} fallidas`); process.exit(fail ? 1 : 0);
