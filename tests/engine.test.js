// Pruebas del motor con números ficticios conocidos. Ejecutar: node tests/engine.test.js
const E = require('../app/engine.js');
let pass = 0, fail = 0;
const near = (a, b, msg, tol = 1e-6) => { if (OBS_RW.has(msg)) { obsoleteRw++; return; } if (Math.abs(a - b) <= tol) pass++; else { fail++; console.log('FALLA', msg, 'obtenido', a, 'esperado', b); } };
const eq = (a, b, msg) => { if (OBS_RW.has(msg)) { obsoleteRw++; return; } if (JSON.stringify(a) === JSON.stringify(b)) pass++; else { fail++; console.log('FALLA', msg, JSON.stringify(a), '!=', JSON.stringify(b)); } };
/* Pruebas obsoletas: se conservan en el archivo como historial, pero no se ejecutan.
   Desde 0.6.1 (25 dic 2026), por regla del propietario: "No quiero que la aplicación lleve el conteo del staking". */
let obsolete = 0; const OBSOLETA = (msg) => { obsolete++; };
/* Pruebas obsoletas desde el 25 dic 2026, 12:37 PM PR, por decisión del propietario: "Las recompensas no se contarán".
   Cada una sigue escrita en su sitio, con su valor original, pero se cuenta como obsoleta en lugar de ejecutarse. */
let obsoleteRw = 0; const OBS_RW = new Set(["ADA staking", "ADA valor staking", "ADA ingreso staking", "ADA valor", "valor posiciones", "valor total", "ganancia total", "rendimiento", "staking restante", "último punto = valor actual", "staking menos comisión", "lotes restantes", "base FIFO abierta", "total = compradas + recompensas (sin duplicar lo bloqueado)", "recompensas aparte", "desbloquear no cambia la cantidad", "Earn no duplica: 100 de apertura + 2 de recompensa", "recompensas 2027 aparte"]);

const assets = [{ symbol: 'ADA', name: 'Cardano' }, { symbol: 'XRP', name: 'XRP' }];
const T = (id, o) => Object.assign({ id, status: 'confirmed', source: 'manual', createdAt: '2026-01-01T00:00:0' + id.length }, o);
const txns = [
  T('d1', { type: 'deposit', asset: 'USD', total: 1000, date: '2026-01-02' }),
  T('b1', { type: 'buy', asset: 'ADA', qty: 1000, price: 0.4, total: 400, fee: 1, date: '2026-01-03' }),
  T('b2', { type: 'buy', asset: 'ADA', qty: 500, price: 0.6, total: 300, fee: 1, date: '2026-01-10' }),
  T('s1', { type: 'sell', asset: 'ADA', qty: 600, price: 0.8, total: 480, fee: 0.5, date: '2026-02-01' }),
  T('k1', { type: 'staking', asset: 'ADA', qty: 10, price: 0.8, date: '2026-02-02' }),
  T('b3', { type: 'buy', asset: 'XRP', qty: 100, price: 2, total: 200, date: '2026-02-03' }),
  T('f1', { type: 'fee', asset: 'XRP', qty: 1, date: '2026-02-04' }),
  T('w1', { type: 'withdraw', asset: 'USD', total: 100, date: '2026-02-05' }),
  T('p1', { type: 'buy', asset: 'ADA', qty: 999, price: 1, total: 999, date: '2026-02-06', status: 'pending' }),
  T('x1', { type: 'buy', asset: 'XRP', qty: 50, price: 2, total: 100, date: '2026-02-07' }),
  T('r1', { type: 'reversal', reversalOf: 'x1', date: '2026-02-08' }),
  T('t1', { type: 'transfer', asset: 'ADA', qty: 100, fee: 0, date: '2026-02-09' })
];
const prices = { ADA: { price: 1, updatedAt: '2026-03-01' }, XRP: { price: 2.5, updatedAt: '2026-03-01' } };
const c = E.compute({ assets, txns, prices });
const A = c.positions.ADA, X = c.positions.XRP;
near(A.spotQty, 900, 'ADA spot'); near(A.stakeQty, 10, 'ADA staking'); near(A.cost, 421.2, 'ADA costo');
near(A.avg, 0.468, 'ADA costo promedio'); near(A.realized, 198.7, 'ADA realizada'); near(A.unreal, 478.8, 'ADA no realizada');
near(A.stakeValue, 10, 'ADA valor staking'); near(A.stakingIncome, 8, 'ADA ingreso staking'); near(A.value, 910, 'ADA valor');
near(X.qty, 99, 'XRP cantidad'); near(X.cost, 198, 'XRP costo'); near(X.feeExpense, 2, 'XRP gasto comisión'); near(X.unreal, 49.5, 'XRP no realizada');
near(c.cash, 477.5, 'liquidez'); near(c.netContrib, 900, 'aportado neto'); near(c.posValue, 1157.5, 'valor posiciones');
near(c.equity, 1635, 'valor total'); near(c.totalPnl, 735, 'ganancia total'); near(c.returnPct, 735 / 900, 'rendimiento');
near(c.reconcileDiff, 0, 'conciliación interna'); eq(c.pending.map(t => t.id), ['p1'], 'pendientes'); eq([...c.reversed], ['x1'], 'revertidos');
near(A.unrealPct, 478.8 / 421.2, 'ADA % no realizado');

// Venta que consume spot y luego staking
const c2 = E.compute({ assets, txns: txns.concat([T('s2', { type: 'sell', asset: 'ADA', qty: 905, price: 1, total: 905, date: '2026-03-02' })]), prices });
near(c2.positions.ADA.spotQty, 0, 'spot agotado'); near(c2.positions.ADA.stakeQty, 5, 'staking restante');
near(c2.positions.ADA.realized, 198.7 + 905 - 421.2, 'realizada tras vender staking'); near(c2.reconcileDiff, 0, 'conciliación 2');

// Venta mayor que el saldo y liquidez negativa
const c3 = E.compute({ assets, txns: [T('b', { type: 'buy', asset: 'ADA', qty: 10, price: 1, total: 10, date: '2026-01-01' }), T('s', { type: 'sell', asset: 'ADA', qty: 20, price: 1, total: 20, date: '2026-01-02' })], prices: {} });
eq(c3.issues.map(i => i.code).sort(), ['negative_cash', 'sell_exceeds'], 'incidencias');

// Estado a una fecha (historial)
const c4 = E.compute({ assets, txns, prices }, { until: '2026-01-10' });
near(c4.positions.ADA.qty, 1500, 'cantidad al 10 ene'); near(c4.positions.ADA.price, 0.6, 'precio conocido al 10 ene');

// Auditoría
const dupe = T('b1b', { type: 'buy', asset: 'ADA', qty: 1000, price: 0.4, total: 400, fee: 1, date: '2026-01-03' });
const muse = T('m1', { type: 'buy', asset: 'XRP', qty: 1, price: 2, total: 2.5, date: '2026-02-10', source: 'muse' });
const codes = E.audit({ assets, txns: txns.concat([dupe, muse]), prices, today: '2026-03-01' }).map(f => f.code).sort();
eq(codes, ['dup_suspect', 'negative_cash', 'no_evidence', 'pending_old', 'total_mismatch'], 'hallazgos auditoría');

// Claves de duplicados
eq(E.museKey('CDC #12345-ab'), 'muse-CDC12345-ab', 'clave muse'); eq(E.museKey(''), null, 'clave vacía');
eq(E.importKey(txns[1]) === E.importKey(Object.assign({}, txns[1], { id: 'zz' })), true, 'clave de importación estable');

// Plan maestro
const pt = [T('a', { type: 'deposit', total: 2000, date: '2027-01-01' }), T('b', { type: 'buy', asset: 'ADA', qty: 100, price: 1, total: 120, date: '2027-01-02' }), T('c', { type: 'buy', asset: 'XRP', qty: 40, price: 2, total: 80, date: '2027-01-09' }), T('d', { type: 'buy', asset: 'ADA', qty: 50, price: 1, total: 50, fee: 0, date: '2027-01-15' })];
const pp = E.planProgress({ assets, txns: pt, prices }, { year: 2027, weeklyBudget: 100, allocation: { ADA: 60, XRP: 40 }, reserve: 500 }, '2027-01-15');
near(pp.weeks, 3, 'semanas transcurridas'); near(pp.expected, 300, 'presupuesto esperado'); near(pp.spent, 250, 'invertido');
near(pp.weekSpent, 50, 'invertido esta semana'); eq(pp.wStart, '2027-01-15', 'inicio de semana'); near(pp.rows[0].actual, 170, 'ADA invertido');
near(pp.rows[0].target, 180, 'ADA meta'); near(pp.cash, 1750, 'liquidez plan'); eq(pp.reserveOk, true, 'reserva cumplida'); near(pp.totalWeeks, 53, 'semanas del año');

// CSV ida y vuelta
const csv = E.toCSV(txns.filter(t => t.type !== 'reversal'));
const back = E.fromCSV(csv);
eq(back.errors, [], 'CSV sin errores'); near(back.txns.length, 11, 'CSV filas');
const c5 = E.compute({ assets, txns: back.txns.filter(t => t.id !== E.importKey(txns.find(t => t.id === 'x1'))), prices });
near(c5.equity, c.equity, 'CSV mismo valor'); near(c5.totalPnl, c.totalPnl, 'CSV misma ganancia');
const bad = E.fromCSV('fecha;tipo;moneda;cantidad;total_usd\n01/05/2026;compra;ADA;10;5\n2026-01-06;compra;;0;0');
near(bad.txns.length, 1, 'CSV fecha MM/DD/AAAA y separador ;'); eq(bad.txns[0].date, '2026-01-05', 'fecha convertida'); near(bad.errors.length, 1, 'fila inválida detectada');

// Validación
eq(E.validate({ type: 'buy', asset: 'ADA', qty: 1, total: 1, date: '2026-01-01', status: 'confirmed' }), [], 'válido');
eq(E.validate({ type: 'buy', asset: 'USD', qty: 0, date: 'x', status: 'ok' }).sort(), ['asset', 'date', 'qty', 'status', 'total'], 'inválido');

// Línea de tiempo
const tl = E.timeline({ assets, txns, prices, today: '2026-03-01' });
near(tl[tl.length - 1].value, 1635, 'último punto = valor actual'); eq(tl[0].date, '2026-01-02', 'primer punto');


// ---------- Fase 2: reservas, distribución, estrategias, simulador ----------
{
  const assets2 = [{ symbol: 'ADA', kind: 'accumulation', goal: 1000, maxEntryPct: 25 }, { symbol: 'XRP', kind: 'accumulation' }, { symbol: 'PEPE', kind: 'speculative' }];
  const plan = { year: 2027, start: '2027-01-04', end: '2027-12-31', weeklyBudget: 65, alloc: { ADA: 35, XRP: 30 } };
  // Ejemplo del propietario: ADA con $35 de aportaciones y $15 de beneficios de PEPE = $50
  const st = { assets: assets2, plans: { 2027: plan }, txns: [T('dep', { type: 'deposit', total: 500, date: '2027-01-04' })], prices: {},
    distributions: [{ id: 'dist1', strategy: 'pepe', date: '2027-01-06', amount: 15, parts: { ADA: 15 }, status: 'confirmed' }], today: '2027-01-08' };
  const R = E.reserves(st, '2027-01-08');
  near(R.byAsset.ADA.allocTotal, 35, 'reserva ADA aportación semana 1'); near(R.byAsset.ADA.pepeTotal, 15, 'reserva ADA beneficio PEPE');
  near(R.byAsset.ADA.balance, 50, 'reserva ADA disponible $50'); near(R.byAsset.ADA.unusedContrib, 35, 'aportaciones no utilizadas'); near(R.byAsset.ADA.fromProfits, 15, 'de beneficios');
  near(R.byAsset.XRP.balance, 30, 'reserva XRP'); eq(R.byAsset.PEPE, undefined, 'PEPE sin reserva de acumulación');
  // Segunda semana y una compra parcial de ADA con comisión
  st.txns.push(T('bA', { type: 'buy', asset: 'ADA', qty: 10, price: 1, total: 10, fee: 0.05, date: '2027-01-12' }));
  const R2 = E.reserves(st, '2027-01-12');
  near(R2.byAsset.ADA.allocTotal, 70, 'dos semanas asignadas'); near(R2.byAsset.ADA.usedBuys, 10, 'capital usado en compras'); near(R2.byAsset.ADA.fees, 0.05, 'comisiones');
  near(R2.byAsset.ADA.balance, 74.95, 'reserva tras compra'); near(R2.total, 74.95 + 60, 'total reservas');
  // Sin doble contabilización: liquidez real = asignado + sin asignar
  const L = E.liquidity(st, '2027-01-12');
  near(L.cash, 489.95, 'liquidez real'); near(L.reserves + L.expansion + L.strategies + L.unassigned, L.cash, 'asignaciones no duplican el saldo'); eq(L.over, false, 'asignaciones dentro del saldo');
  const st2 = Object.assign({}, st, { txns: [T('dep2', { type: 'deposit', total: 50, date: '2027-01-04' })] });
  eq(E.liquidity(st2, '2027-01-12').over, true, 'detecta asignaciones mayores que la liquidez');
  // Compra fuera de la reserva no la descuenta
  st.txns.push(T('bX', { type: 'buy', asset: 'XRP', qty: 1, price: 2, total: 2, date: '2027-01-12', funding: 'external' }));
  near(E.reserves(st, '2027-01-12').byAsset.XRP.balance, 60, 'compra externa no descuenta reserva');
  // Revertir una distribución la saca de la reserva
  st.distributions[0].status = 'reversed'; near(E.reserves(st, '2027-01-12').byAsset.ADA.pepeTotal, 0, 'distribución revertida'); st.distributions[0].status = 'confirmed';

  // Reparto exacto en centavos
  const sp = E.splitCents(10, { A: 1, B: 1, C: 1 }); near(sp.A + sp.B + sp.C, 10, 'reparto suma exacta'); near(sp.A, 3.34, 'residuo a la primera parte');
  const parts = E.distributeProfit(100, { asset: 'PEPE', distribution: { reinvest: 40, expansion: 20, reserves: 40 } }, plan, assets2);
  near(parts.PEPE, 40, 'reinversión PEPE'); near(parts.EXPANSION, 20, 'fondo de expansión'); near(parts.ADA, 21.54, 'reserva ADA proporcional'); near(parts.XRP, 18.46, 'reserva XRP proporcional');
  near(Object.values(parts).reduce((a, b) => a + b, 0), 100, 'distribución suma 100');

  // Estrategia PEPE: compra, venta parcial, distribución, revisión a 90 días
  const sp1 = { id: 'pepe', name: 'PEPE', asset: 'PEPE', capital: 200, cycleStart: '2027-01-05', reviewDays: 90 };
  const tx = [T('d', { type: 'deposit', total: 1000, date: '2027-01-04' }),
    T('p1', { type: 'buy', asset: 'PEPE', qty: 10000000, price: 0.00001, total: 100, fee: 0.25, date: '2027-01-05' }),
    T('p2', { type: 'buy', asset: 'PEPE', qty: 5000000, price: 0.000008, total: 40, fee: 0.1, date: '2027-01-20' }),
    T('p3', { type: 'sell', asset: 'PEPE', qty: 6000000, price: 0.000012, total: 72, fee: 0.18, date: '2027-02-10' })];
  const stP = { assets: assets2, plans: { 2027: plan }, txns: tx, prices: { PEPE: { price: 0.000011, updatedAt: '2027-04-10', history: [['2027-01-10', 0.000009], ['2027-02-01', 0.0000135], ['2027-03-01', 0.000007]] } },
    strategies: [sp1], distributions: [{ id: 'dp', strategy: 'pepe', date: '2027-02-11', amount: 10, parts: { PEPE: 4, EXPANSION: 2, ADA: 4 }, status: 'confirmed' }] };
  const S = E.strategyStats(stP, sp1, '2027-04-10');
  const avg = 140.35 / 15000000;
  near(S.avg, avg, 'PEPE costo promedio', 1e-12); near(S.qty, 9000000, 'PEPE cantidad'); near(S.committed, avg * 9000000, 'capital comprometido');
  near(S.realized, 72 - 0.18 - avg * 6000000, 'PEPE realizado'); near(S.gains, S.realized, 'beneficios realizados'); near(S.losses, 0, 'pérdidas realizadas');
  near(S.outflow, 6, 'salida por distribución (sin reinversión)'); near(S.operating, 200 + S.realized - 6, 'capital operativo'); near(S.available, S.operating - S.committed, 'capital disponible');
  near(S.entries, 2, 'entradas en el ciclo'); near(S.days, 95, 'duración'); eq(S.reviewDue, true, 'revisión estratégica obligatoria a 90 días'); eq(S.nextReview, '2027-07-04', 'próxima revisión');
  near(S.maxLoss.v, 9000000 * 0.000007 - avg * 9000000, 'pérdida máxima del ciclo', 1e-6); near(S.maxGain.v, 15000000 * 0.0000135 - 140.35, 'ganancia máxima del ciclo', 1e-6);
  near(E.expansionFund(stP), 2, 'fondo de expansión');

  // Capital autorizado según análisis
  near(E.authorized(50, null, { maxEntryPct: 25 }).amount, 12.5, 'autorizado por configuración');
  near(E.authorized(50, { status: 'wait' }, {}).amount, 0, 'esperar = 0 autorizado');
  near(E.authorized(50, { status: 'buy', recPct: 20 }, {}).amount, 10, 'comprar 20%');
  near(E.authorized(50, { status: 'buy', recAmount: 80 }, {}).amount, 50, 'autorizado no supera disponible');
  near(E.authorized(50, { status: 'buy', recPct: 20, pendingConfirmation: true }, {}).amount, 0, 'pendiente de confirmación = 0');

  // Simulador: ejemplo del propietario ($50, 20%)
  const sim = E.simulate({ available: 50, mode: 'pct', value: 20, price: 0.5, feeRate: 0, qty: 100, cost: 60, goal: 1000, portfolioValue: 1000, marketPrice: 0.5 });
  near(sim.amount, 10, 'compra propuesta $10'); near(sim.remaining, 40, 'liquidez restante $40'); near(sim.pctUsed, 20, 'capital utilizado 20%'); near(sim.pctKept, 80, 'capital conservado 80%');
  near(sim.coins, 20, 'ADA estimadas'); near(sim.newAvg, 70 / 120, 'nuevo costo promedio'); near(sim.newQty, 120, 'nueva cantidad'); near(sim.goalAfter, 0.12, 'progreso meta');
  near(sim.weightBefore, 0.05, 'peso antes'); near(sim.weightAfter, 60 / 1010, 'peso después');
  const sim2 = E.simulate({ available: 50, mode: 'usd', value: 5, price: 0.4, feeRate: 0.25, qty: 0, cost: 0 });
  near(sim2.fee, 0.01, 'comisión redondeada'); near(sim2.coins, 4.99 / 0.4, 'monedas tras comisión'); near(sim2.newAvg, 5 / (4.99 / 0.4), 'costo promedio incluye comisión');
  eq(E.simulate({ available: 5, mode: 'usd', value: 10, price: 1 }).exceeds, true, 'simulador avisa si excede');
}

// ---------- Ronda 2/3: PEPE solo SPOT, staking, varios planes, Excel, bordes ----------
{
  // SHORT eliminado: tipos rechazados; registros SHORT antiguos revertidos no cuentan; sin revertir, la auditoría los señala
  eq(E.validate({ type: 'short_open', asset: 'PEPE', qty: 1, total: 1, date: '2027-01-01', status: 'confirmed' }), ['type'], 'SHORT ya no es un tipo válido');
  const legacy = [T('d', { type: 'deposit', total: 100, date: '2027-01-01' }), T('so', { type: 'short_open', asset: 'PEPE', qty: 10, total: 10, fee: 1, date: '2027-01-02' }), T('rso', { type: 'reversal', reversalOf: 'so', date: '2027-01-03' })];
  const c1 = E.compute({ assets: [{ symbol: 'PEPE', kind: 'speculative' }], txns: legacy, prices: {} });
  near(c1.cash, 100, 'SHORT revertido no afecta la liquidez'); eq(c1.issues, [], 'sin incidencias con el SHORT revertido');
  const c2 = E.compute({ assets: [{ symbol: 'PEPE' }], txns: legacy.slice(0, 2), prices: {} });
  eq(c2.issues.map(i => i.code), ['unsupported_type'], 'SHORT sin revertir queda señalado'); near(c2.cash, 100, 'SHORT sin revertir no mueve dinero');
  eq(E.fromCSV('fecha,tipo,moneda,cantidad,total_usd\n2027-01-01,abrir_short,PEPE,10,10').txns.length, 0, 'CSV rechaza SHORT');
  // PEPE solo SPOT: estrategia con entradas escalonadas, comprometido = costo
  const strat = { id: 'pepe', asset: 'PEPE', capital: 300, cycleStart: '2027-02-01', reviewDays: 90 };
  const tx = [T('d', { type: 'deposit', total: 1000, date: '2027-02-01' }), T('b1', { type: 'buy', asset: 'PEPE', qty: 1e7, price: 0.00001, total: 100, fee: 0.25, date: '2027-02-02' }), T('b2', { type: 'buy', asset: 'PEPE', qty: 1e7, price: 0.000008, total: 80, fee: 0.2, date: '2027-02-09' })];
  const S = E.strategyStats({ assets: [{ symbol: 'PEPE', kind: 'speculative' }], txns: tx, prices: { PEPE: { price: 0.000009 } }, strategies: [strat] }, strat, '2027-03-01');
  near(S.committed, 180.45, 'comprometido SPOT'); near(S.entries, 2, 'entradas escalonadas'); near(S.available, 300 - 180.45, 'disponible SPOT'); eq(S.shortQty, undefined, 'sin campos SHORT');
}
{
  // Venta que usa staking; comisión en moneda desde staking (sin costo)
  const tx = [T('d', { type: 'deposit', total: 100, date: '2027-01-01' }), T('b', { type: 'buy', asset: 'CRO', qty: 100, price: 0.1, total: 10, date: '2027-01-02' }),
    T('k', { type: 'staking', asset: 'CRO', qty: 10, price: 0.1, date: '2027-01-03' }), T('s', { type: 'sell', asset: 'CRO', qty: 100, price: 0.2, total: 20, date: '2027-01-04' }),
    T('f', { type: 'fee', asset: 'CRO', qty: 2, date: '2027-01-05' })];
  const c = E.compute({ assets: [{ symbol: 'CRO' }], txns: tx, prices: { CRO: { price: 0.2 } } }); const p = c.positions.CRO;
  near(p.spotQty, 0, 'spot vendido'); near(p.stakeQty, 8, 'staking menos comisión'); near(p.feeExpense, 0, 'comisión desde staking sin costo'); near(p.realized, 10, 'realizada spot'); near(c.reconcileDiff, 0, 'conciliación staking');
}
{
  // Reservas a través de dos planes anuales; semanas solo dentro de cada plan
  const plans = { 2026: { year: 2026, start: '2026-12-21', end: '2026-12-31', weeklyBudget: 10, alloc: { ADA: 10 } }, 2027: { year: 2027, start: '2027-01-04', end: '2027-12-31', weeklyBudget: 65, alloc: { ADA: 15 } } };
  const R = E.reserves({ assets: [{ symbol: 'ADA' }], plans, txns: [] }, '2027-01-12');
  near(R.byAsset.ADA.allocTotal, 10 * 2 + 15 * 2, 'asignaciones de dos planes'); near(R.byAsset.ADA.weekly, 15, 'asignación semanal vigente');
  const R0 = E.reserves({ assets: [{ symbol: 'ADA' }], plans: { 2027: Object.assign({}, plans[2027], { autoAllocate: false }) }, txns: [] }, '2027-02-01');
  near(R0.byAsset.ADA.allocTotal, 0, 'plan sin asignación automática');
  const P = E.planProgress({ assets: [{ symbol: 'ADA' }], txns: [] }, plans[2027], '2027-01-03'); near(P.weeks, 0, 'plan aún no iniciado'); near(P.compliance, 0, 'cumplimiento 0 antes de iniciar');
}
{
  // Excel / CSV con encabezados en español, acentos y formatos de fecha
  const csv = 'Fecha;Operación;Criptomoneda;Unidades;Precio (USD);Importe;Comisión;Estado;Orden;Comentario\n13/01/2027;Compra;ada;100;0,5;;;Confirmado;A1;x\n46391;Depósito;;;;65;;;;\n2027/1/20;Recompensa;CRO;1,5;0,1;;;;;\n2027-01-21;bloquear staking;CRO;1;;;;;;';
  const r = E.fromCSV(csv.replace(/0,5/g, '0.5').replace(/1,5/g, '1.5').replace(/0,1/g, '0.1'));
  eq(r.errors, [], 'Excel sin errores'); eq(r.txns.map(t => t.type), ['buy', 'deposit', 'staking', 'stake'], 'tipos en español reconocidos');
  eq(r.txns.map(t => t.date), ['2027-01-13', '2027-01-04', '2027-01-20', '2027-01-21'], 'fechas DD/MM, serial de Excel y AAAA/M/D'); near(r.txns[0].total, 50, 'total calculado de cantidad × precio');
  eq(r.txns[0].asset, 'ADA', 'símbolo en mayúsculas');
  const back = E.fromCSV(E.toCSV([T('bp', { type: 'buy', asset: 'PEPE', qty: 5, price: 2, total: 10, strategy: 'pepe', date: '2027-01-01' })]));
  eq(back.txns[0].strategy, 'pepe', 'CSV conserva estrategia');
}
{
  // Bordes
  eq(E.splitCents(0, { A: 1 }), {}, 'reparto de cero'); eq(E.distributeProfit(-5, { distribution: { reinvest: 100 } }, null, []), {}, 'no distribuye pérdidas');
  eq(E.tranches(10, [25, 25, 50]), [2.5, 2.5, 5], 'despliegue escalonado'); near(E.tranches(0.05, [25, 25, 50]).reduce((a, b) => a + b, 0), 0.05, 'escalonado suma exacta');
  const z = E.simulate({ available: 10, mode: 'pct', value: 50, price: 0, qty: 1, cost: 1 }); near(z.coins, 0, 'precio cero no rompe el simulador'); near(z.amount, 5, 'importe con precio cero');
  near(E.authorized(-5, null, { maxEntryPct: 25 }).amount, 0, 'reserva negativa no autoriza');
}

{
  // Lotes de adquisición (historial para auditoría y referencia fiscal) junto al costo promedio operativo
  const tx = [T('d1', { type: 'deposit', total: 1000, date: '2026-01-02' }), T('b1', { type: 'buy', asset: 'ADA', qty: 1000, price: 0.4, total: 400, fee: 1, date: '2026-01-03' }),
    T('b2', { type: 'buy', asset: 'ADA', qty: 500, price: 0.6, total: 300, fee: 1, date: '2026-01-10' }), T('s1', { type: 'sell', asset: 'ADA', qty: 600, price: 0.8, total: 480, fee: 0.5, date: '2026-02-01' }),
    T('k1', { type: 'staking', asset: 'ADA', qty: 10, price: 0.8, date: '2026-02-02' })];
  const c = E.compute({ assets: [{ symbol: 'ADA' }], txns: tx, prices: { ADA: { price: 1 } } }); const p = c.positions.ADA;
  near(p.realized, 198.7, 'realizada por costo promedio (operativa)'); near(p.fifoRealized, 480 - 0.5 - 600 * 0.401, 'realizada por lotes FIFO (referencia)');
  eq(p.lots.map(l => [l.kind, +l.remaining.toFixed(4)]), [['buy', 400], ['buy', 500], ['reward', 10]], 'lotes restantes');
  near(p.lots.reduce((a, l) => a + l.remaining, 0), p.qty, 'lotes suman la cantidad'); near(p.fifoBasisOpen, 400 * 0.401 + 301 + 8, 'base FIFO abierta');
  eq(E.audit({ assets: [{ symbol: 'ADA' }], txns: tx, prices: { ADA: { price: 1 } } }, '2026-03-01').filter(f => f.code === 'lots_mismatch'), [], 'lotes cuadran en auditoría');
}
{
  // Staking: bloquear monedas propias no las duplica; recompensas aparte; no se vende lo bloqueado
  const tx = [T('d', { type: 'deposit', total: 100, date: '2027-01-01' }), T('b', { type: 'buy', asset: 'CRO', qty: 100, price: 0.1, total: 10, date: '2027-01-02' }),
    T('lk', { type: 'stake', asset: 'CRO', qty: 80, date: '2027-01-03' }), T('rw', { type: 'staking', asset: 'CRO', qty: 4, price: 0.1, date: '2027-01-10' })];
  const st = { assets: [{ symbol: 'CRO' }], txns: tx, prices: { CRO: { price: 0.1 } } };
  const p = E.compute(st).positions.CRO;
  near(p.qty, 104, 'total = compradas + recompensas (sin duplicar lo bloqueado)'); OBSOLETA("near(p.lockedQty, 80, 'bloqueado en staking')"); OBSOLETA("near(p.availQty, 24, 'disponible')");
  near(p.rewardQty, 4, 'recompensas aparte'); near(p.cost, 10, 'recompensas sin costo en el promedio'); near(p.avg, 0.1, 'promedio solo de aportaciones');
  const sold = E.compute(Object.assign({}, st, { txns: tx.concat([T('s', { type: 'sell', asset: 'CRO', qty: 50, price: 0.1, total: 5, date: '2027-01-11' })]) }));
  OBSOLETA("eq(sold.issues.map(i => i.code), ['sell_locked'], 'avisa venta de monedas bloqueadas')");
  const un = E.compute(Object.assign({}, st, { txns: tx.concat([T('u', { type: 'unstake', asset: 'CRO', qty: 80, date: '2027-01-12' })]) })).positions.CRO;
  near(un.lockedQty, 0, 'desbloqueo'); near(un.qty, 104, 'desbloquear no cambia la cantidad');
  OBSOLETA("eq(... type: 'stake', qty: 500 ...).issues, ['stake_exceeds'], 'no se bloquea más de lo que hay')");
}
{
  // Bandeja de Muse
  const base = [T('muse-A1', { type: 'buy', asset: 'ADA', qty: 10, price: 0.5, total: 5, date: '2027-01-04', status: 'pending', source: 'muse', ref: 'A1' })];
  const ev = { from: 'x', subject: 'Compra ADA', hash: 'h1' };
  const items = [
    { id: 'i1', ref: 'A1', type: 'buy', asset: 'ada', qty: 10, price: 0.5, total: 5, date: '2027-01-04', status: 'confirmed', evidence: ev, submittedAt: '1' },
    { id: 'i2', ref: 'A2', type: 'buy', asset: 'XRP', qty: 2, price: 2, date: '2027-01-05', status: 'confirmed', evidence: ev, submittedAt: '2' },
    { id: 'i3', ref: 'A2', type: 'buy', asset: 'XRP', qty: 2, price: 2, date: '2027-01-05', status: 'confirmed', evidence: ev, submittedAt: '3' },
    { id: 'i4', ref: 'A1', type: 'buy', asset: 'ADA', qty: 11, price: 0.5, total: 5.5, date: '2027-01-04', status: 'confirmed', evidence: ev, submittedAt: '4' },
    { id: 'i5', ref: 'A5', type: 'sell', asset: 'ADA', qty: 1, total: 1, date: '2027-01-06', status: 'confirmed', submittedAt: '5' },
    { id: 'i6', ref: 'A6', type: 'short_open', asset: 'PEPE', qty: 1, total: 1, date: '2027-01-06', evidence: ev, submittedAt: '6' },
    { id: 'i7', ref: 'A7', type: 'deposit', total: 65, date: '2027-01-06', evidence: ev, submittedAt: '7', order: 'BUY BTC' },
    { id: 'i8', ref: 'A8', type: 'buy', asset: 'ADA', qty: 1, total: 1, date: '2027-01-06', evidence: ev, submittedAt: '8', processed: true }];
  const acts = E.processInbox(items, { txns: base });
  eq(acts.map(a => a.inboxId + ':' + a.action), ['i1:confirm', 'i2:create', 'i3:duplicate', 'i4:discrepancy', 'i5:reject', 'i6:reject', 'i7:reject'], 'acciones de la bandeja');
  eq(acts.find(a => a.inboxId === 'i2').txn.id, 'muse-A2', 'clave de Muse'); near(acts.find(a => a.inboxId === 'i2').txn.total, 4, 'total calculado');
  eq(acts.find(a => a.inboxId === 'i5').reasons, ['evidence'], 'sin evidencia se rechaza'); eq(acts.find(a => a.inboxId === 'i6').reasons.includes('type'), true, 'Muse no puede registrar SHORT');
  eq(acts.find(a => a.inboxId === 'i7').reasons, ['fields:order'], 'campos no permitidos se rechazan (sin órdenes)');
  eq(E.processInbox(items.slice(0, 2), { txns: base }, { enabled: false }).map(a => a.action), ['held', 'held'], 'acceso de Muse revocado retiene todo');
  { const ev2 = { subject: 'Crypto.com: orden recibida', hash: 'h9' };
    const b2 = E.processInbox([{ id: 'j1', ref: 'B1', type: 'buy', asset: 'ADA', qty: 10, price: 0.5, date: '2027-01-07', status: 'pending', evidence: ev2, submittedAt: '1' }, { id: 'j2', ref: 'B1', type: 'buy', asset: 'ADA', qty: 10, price: 0.5, date: '2027-01-07', status: 'confirmed', evidence: ev2, submittedAt: '2' }, { id: 'j3', ref: 'B1', type: 'buy', asset: 'ADA', qty: 10, price: 0.5, date: '2027-01-07', status: 'confirmed', evidence: ev2, submittedAt: '3' }], { txns: [] });
    eq(b2.map(a => a.action), ['create', 'confirm', 'duplicate'], 'pendiente y confirmado en el mismo lote: se crea una sola vez');
    eq(b2[0].txn.status, 'confirmed', 'el lote fusiona la confirmación en el registro creado'); eq(b2[1].merged, true, 'confirmación fusionada');
    const b3 = E.processInbox([{ id: 'k1', ref: 'C1', type: 'buy', asset: 'ADA', qty: 1, price: 1, date: '2027-01-07', status: 'pending', evidence: ev2, submittedAt: '1' }, { id: 'k2', ref: 'C1', type: 'buy', asset: 'ADA', qty: 1, price: 1, date: '2027-01-07', status: 'confirmed', evidence: ev2, submittedAt: '2' }], { txns: [T('muse-C1', { type: 'buy', asset: 'ADA', qty: 1, price: 1, total: 1, date: '2027-01-07', status: 'pending', ref: 'C1' })] });
    eq(b3.map(a => a.action), ['duplicate', 'confirm'], 'registro pendiente existente se confirma aunque llegue antes una copia');
  }
  eq(E.processInbox([items[1]], { txns: base.concat([T('muse-A2', { type: 'buy', asset: 'XRP', qty: 2, price: 2, total: 4, date: '2027-01-05', ref: 'A2' }), T('rv', { type: 'reversal', reversalOf: 'muse-A2', date: '2027-01-06' })]) }).map(a => a.action + ':' + (a.reasons || []).join()), ['discrepancy:reversed'], 'registro revertido no se reactiva');
}

/* Estructura del Historial del libro maestro (fixture ficticio) */
{
  const fs = require('fs'); const path = require('path');
  const r = E.fromCSV(fs.readFileSync(path.join(__dirname, 'fixtures', 'historial-ficticio.csv'), 'utf8'));
  eq(r.errors, [], 'Historial ficticio sin errores');
  eq(r.skipped.map(x => x.code), ['swap_cash_leg', 'dup_ref', 'skipped_status'], 'se omiten la pata USDT del intercambio, el ID repetido y la fila anulada');
  eq(r.txns.map(t => t.type + ':' + t.asset), ['buy:ADA', 'deposit:USDT', 'buy:XRP', 'sell:ADA', 'sell:XRP', 'buy:ETH', 'withdraw:ADA', 'buy:SOL'], 'tipos del Historial convertidos');
  eq(r.txns[0].funding, 'external', 'compra con tarjeta = capital externo'); near(r.txns[0].fee, 0.25, 'comisión trading + tarjeta');
  eq(r.txns[1].total, 30.6, 'compra de USDT con tarjeta = depósito por el costo total'); eq(r.txns[6].funding, undefined, 'retiro sin tarjeta no es capital externo');
  eq(r.txns[7].status, 'pending', 'estado pendiente se respeta');
  const c = E.compute({ txns: r.txns.map(t => Object.assign({}, t, { createdAt: 'x' })), assets: [], prices: {}, today: '2027-01-10' });
  near(c.cash, 27.83, 'liquidez del Historial ficticio'); near(c.deposits, 40.85, 'capital aportado incluye compras con tarjeta'); near(c.withdrawals, 2.5625, 'retiro de monedas sale al costo promedio');
  near(c.positions.ADA.qty, 5, 'ADA tras venta y retiro'); near(c.positions.ADA.cost, 2.5625, 'costo ADA restante'); near(c.positions.ADA.realized, 0.845, 'G/P realizada ADA');
  near(c.positions.XRP.realized, 0.48, 'G/P realizada XRP en intercambio'); near(c.reconcileDiff, 0, 'conciliación interna del Historial ficticio');
  eq(E.findHeaderRow([['Título'], ['Nota'], ['Fecha operación (AST)', 'Tipo', 'Activo']]), 2, 'encuentra la fila de encabezados del Historial');
  eq(E.isUSD('USDT'), true, 'USDT cuenta como liquidez');
}
/* Conciliación con capturas, metas con horizonte y reserva USDT del plan */
{
  const tx = [T('a1', { type: 'deposit', total: 100, date: '2027-01-01' }), T('a2', { type: 'buy', asset: 'ADA', qty: 10, total: 5, date: '2027-01-02' }), T('a3', { type: 'buy', asset: 'XRP', qty: 2, total: 4, date: '2027-01-05' })];
  const st = { txns: tx, assets: [{ symbol: 'ADA' }, { symbol: 'XRP' }], prices: {}, today: '2027-01-10', snapshots: [{ id: 's1', date: '2027-01-03', items: { ADA: { qty: 10, price: 0.6, value: 6.1, avg: 0.49 }, XRP: { qty: 0 }, USDT: { qty: 95 } } }] };
  const r = E.reconcileSnapshot(st, st.snapshots[0]);
  eq(r.rows.map(x => x.sym + ':' + x.status), ['ADA:ok', 'XRP:ok'], 'captura del 3 de enero concilia con lo calculado a esa fecha');
  near(r.rows[0].valueDiff, 0.1, 'diferencia de valoración reportado menos teórico'); near(r.rows[0].avgDiff, -0.01, 'diferencia de costo promedio contra la app'); eq(r.cash.status, 'ok', 'liquidez USDT concilia');
  const st2 = Object.assign({}, st, { snapshots: [{ id: 's2', date: '2027-01-06', items: { ADA: { qty: 10.75 }, XRP: { qty: 2 } } }] });
  const r2 = E.reconcileSnapshot(st2, st2.snapshots[0]); eq(r2.rows.map(x => x.status), ['diff', 'ok'], 'residual de ADA marcado como diferencia'); near(r2.rows[0].diff, 0.75, 'diferencia en unidades');
  eq(E.audit(st2).filter(f => f.code === 'snapshot_diff').map(f => f.asset), ['ADA'], 'la auditoría avisa la diferencia, sin corregir nada');
  eq(E.compute(st2).positions.ADA.qty, 10, 'la captura no cambia el saldo calculado');
  const g = E.goalStatus(10, { goal: 62, goalYear: 2027 }, '2027-01-10'); eq(g.status, 'pending', 'meta pendiente'); eq(g.weeksLeft, 51, 'semanas hasta fin del horizonte'); near(g.perWeek, 52 / 51, 'cantidad por semana para llegar');
  eq(E.goalStatus(70, { goal: 62 }, '2027-01-10').status, 'exceeded', 'meta superada'); eq(E.goalStatus(1, { goal: 5, goalYear: 2026 }, '2027-01-10').late, true, 'horizonte vencido sin llegar');
  const plan = { year: 2027, weeklyBudget: 10, alloc: { ADA: 8, USDT: 2 } };
  const pp = E.planProgress(Object.assign({}, st, { plans: { 2027: plan } }), plan, '2027-01-10');
  const ur = pp.rows.find(x => x.sym === 'USDT'); eq(ur.reserve, true, 'la asignación a USDT es reserva'); near(ur.actual, 4, 'reserva USDT cumplida con la liquidez (2 semanas × 2)');
  const R = E.reserves(Object.assign({}, st, { plans: { 2027: plan } }), '2027-01-10'); near(R.byAsset.USDT.allocTotal, 4, 'reserva USDT acumulada en las reservas');
}

/* Auditoría 0.5: saldos de referencia, retiros de monedas, orden por hora, USDT con tarjeta (números ficticios) */
{
  const as = [{ symbol: 'AAA' }, { symbol: 'BBB' }];
  const tx = [
    T('o1', { type: 'opening', asset: 'AAA', qty: 1000, total: 200, date: '2027-01-01', time: '08:00:00' }),
    T('o2', { type: 'opening', asset: 'BBB', qty: 10, total: 0, costPending: true, date: '2027-01-01', time: '08:00:00' }),
    T('h1', { type: 'buy', asset: 'AAA', qty: 50, total: 10, date: '2026-12-20', inOpening: true, funding: 'external' }),
    T('b1', { type: 'buy', asset: 'AAA', qty: 500, total: 50, fee: 0, date: '2027-01-05', time: '10:00:00', funding: 'external' }),
    T('w1', { type: 'withdraw', asset: 'AAA', qty: 300, date: '2027-01-05', time: '11:00:00' }),
    T('w0', { type: 'withdraw', asset: 'AAA', qty: 1400, date: '2027-01-05', time: '09:00:00', status: 'pending' }),
    T('u1', { type: 'deposit', asset: 'USDT', total: 10, fee: 0.6, date: '2027-01-06' }),
    T('b2', { type: 'buy', asset: 'AAA', qty: 20, total: 4, fee: 0, date: '2027-01-07' })
  ];
  const st = { assets: as, txns: tx, prices: { AAA: { price: 0.3 }, BBB: { price: 5 } }, today: '2027-01-10' };
  const c = E.compute(st); const a = c.positions.AAA, b = c.positions.BBB;
  near(a.qty, 1000 + 500 - 300 + 20, 'saldo de referencia + compras − retiro; la compra incluida en la referencia no se suma');
  // costo: 200 + 50 = 250 por 1500 → retiro 300 a 1/6 = 50 → 200; +4 = 204
  near(a.cost, 204, 'el retiro sale al costo promedio ponderado de toda la posición', 1e-9);
  near(c.realized, 0, 'un retiro a billetera propia no genera resultado realizado');
  near(c.withdrawals, 50, 'el costo retirado cuenta como retiro de capital');
  near(c.deposits, 200 + 50 + 10, 'aportes: costo de la referencia + compra con tarjeta + USDT pagado');
  near(c.cash, 10 - 0.6 - 4, 'USDT recibido (pagado − prima) menos la compra pagada con USDT');
  near(c.usdFees, 0.6, 'la prima de la compra de USDT con tarjeta va como comisión');
  eq(b.costPending, true, 'saldo de referencia sin costo queda marcado como costo pendiente');
  near(b.cost, 0, 'no se inventa costo para un saldo de referencia sin costo');
  const codes = E.audit(st).map(f => f.code); eq(codes.includes('opening_cost_pending'), true, 'la auditoría avisa del costo pendiente');
  // orden por hora el mismo día: si el retiro fuera antes que la compra, excedería el saldo disponible
  const tx2 = tx.filter(x => x.id !== 'w0').map(x => x.id === 'w1' ? Object.assign({}, x, { qty: 1400 }) : x);
  const c2 = E.compute(Object.assign({}, st, { txns: tx2 }));
  near(c2.positions.AAA.qty, 1000 + 500 - 1400 + 20, 'la compra de las 10:00 va antes del retiro de las 11:00');
  eq(E.audit(Object.assign({}, st, { txns: tx2 })).some(f => f.code === 'withdraw_exceeds'), false, 'sin aviso de retiro excedido con el orden por hora');
  const tx3 = tx2.map(x => x.id === 'w1' ? Object.assign({}, x, { time: '09:00:00' }) : x);
  eq(E.audit(Object.assign({}, st, { txns: tx3 })).some(f => f.code === 'withdraw_exceeds'), true, 'retiro antes de la compra: se avisa que excede');
  // captura más reciente
  const snaps = [{ id: 's1', date: '2027-01-01', items: { AAA: { qty: 1000 } } }, { id: 's2', date: '2027-01-08', items: { AAA: { qty: 1220 } } }];
  const ls = E.latestSnapshot(Object.assign({}, st, { snapshots: snaps })); eq(ls && ls.id, 's2', 'la captura más reciente es la última por fecha');
  const rc = E.reconcileSnapshot(Object.assign({}, st, { snapshots: snaps }), ls); const ra = (rc.rows || []).find(r => r.sym === 'AAA'); eq(ra && ra.status, 'ok', 'la captura de 1220 concilia con el saldo');
}

/* Base 2027: saldos de apertura estimados, USDT con prima, Earn sin duplicar, journal y resumen del plan (números ficticios) */
{
  const as = [{ symbol: 'AAA' }, { symbol: 'BBB' }, { symbol: 'ZZZ', pendingBalance: true }];
  const tx = [
    T('oa', { type: 'opening', asset: 'AAA', qty: 1000, total: 1000 * 0.2, costEstimated: true, refCdc: { value: 150, netInvested: 300, unrealized: -60 }, date: '2026-12-25', time: '11:45:00' }),
    T('ou', { type: 'opening', asset: 'USDT', qty: 50, total: 50 * 1.02, costEstimated: true, refCdc: { value: 50.5, netInvested: 80, unrealized: 0 }, date: '2026-12-25', time: '11:45:00' }),
    T('ob', { type: 'opening', asset: 'BBB', qty: 100, total: 100, costEstimated: true, refCdc: { value: 90, netInvested: 120, unrealized: -10 }, date: '2026-12-25', time: '11:45:00' }),
    T('eb', { type: 'stake', asset: 'BBB', qty: 90, date: '2026-12-25', time: '11:46:00' }),
    T('b1', { type: 'buy', asset: 'AAA', qty: 100, price: 0.1, total: 10, fee: 0.5, funding: 'external', date: '2027-01-08', time: '10:00:00' }),
    T('s1', { type: 'sell', asset: 'AAA', qty: 100, price: 0.3, total: 30, fee: 0, date: '2027-01-15', time: '10:00:00' }),
    T('r1', { type: 'staking', asset: 'BBB', qty: 2, price: 1, date: '2027-01-20' })
  ];
  const st = { assets: as, txns: tx, prices: { AAA: { price: 0.25 }, BBB: { price: 1 } }, today: '2027-01-31' };
  const c = E.compute(st);
  near(c.cash, 50 + 30, 'USDT de apertura cuenta por sus unidades; la venta suma efectivo');
  near(c.positions.BBB.qty, 102, 'Earn no duplica: 100 de apertura + 2 de recompensa');
  OBSOLETA("near(c.positions.BBB.lockedQty, 90, 'lo que está en Earn queda bloqueado dentro del total')");
  eq(c.positions.ZZZ ? c.positions.ZZZ.qty : 0, 0, 'una moneda con saldo pendiente no recibe saldo inventado');
  const bs = E.baseSummary(st, '2027-01-01');
  near(bs.ref.cost, 200 + 51 + 100, 'capital de referencia = suma de bases estimadas, USDT con su costo promedio');
  near(bs.ref.netInvested, 500, 'la inversión neta de Crypto.com se guarda aparte');
  near(bs.ref.unrealized, -70, 'la G/P reportada por Crypto.com se guarda aparte');
  near(bs.contrib2027, 10.5, 'aportación personal 2027 = compra con tarjeta + comisión');
  near(bs.personalCapital, 351 + 10.5, 'capital personal = referencia + aportaciones 2027');
  near(bs.realized2027, 30 - 100 * ((200 + 10.5) / 1100), 'realizado 2027 con costo promedio ponderado');
  near(bs.rewards2027, 2, 'recompensas 2027 aparte');
  eq(bs.started, true, 'el plan empezó el 1 de enero');
  near(c.usdFees, 0, 'la diferencia USD/USDT del saldo de apertura no es comisión'); near(c.cashValDiff, -1, 'queda como diferencia de valoración del USDT, sin romper la identidad');
  near(c.reconcileDiff, 0, 'la conciliación interna cuadra con la base nueva', 1e-9);
  const J = E.journal(st, 'AAA');
  eq(J.map(j => j.type), ['opening', 'buy', 'sell'], 'el journal de la moneda empieza con su apertura');
  near(J[1].avgBefore, 0.2, 'costo promedio anterior en el journal');
  near(J[1].avgAfter, 210.5 / 1100, 'costo promedio actualizado en el journal');
  near(J[2].realized, 30 - 100 * (210.5 / 1100), 'resultado realizado de la fila de venta');
  eq(J[0].estimated, true, 'la apertura queda marcada como estimada');
  const st0 = Object.assign({}, st, { today: '2026-12-28' }); const b0 = E.baseSummary(st0, '2027-01-01');
  eq(b0.started, false, 'antes del 1 de enero el plan no ha empezado'); near(b0.planReturn, 0, 'sin rendimiento del plan antes de empezar');
}

/* Ajustes 0.6.1: meta con indicadores separados, reinversión sin doble conteo, USDT con tipo de cambio (números ficticios) */
{
  const as = [{ symbol: 'AAA' }];
  const tx = [
    T('oa', { type: 'opening', asset: 'AAA', qty: 1000, total: 400, costEstimated: true, refCdc: { value: 300, netInvested: 600, unrealized: -100 }, date: '2026-12-25' }),
    T('ou', { type: 'opening', asset: 'USDT', qty: 100, total: 101.5, costEstimated: true, refCdc: { value: 101.4, netInvested: 110, unrealized: 0 }, date: '2026-12-25' }),
    T('u1', { type: 'deposit', asset: 'USDT', qty: 18.79, total: 20, fee: 0.93, date: '2027-01-02' }),
    T('b1', { type: 'buy', asset: 'AAA', qty: 100, price: 0.5, total: 50, fee: 0, funding: 'external', date: '2027-01-03' }),
    T('s1', { type: 'sell', asset: 'AAA', qty: 200, price: 0.6, total: 120, fee: 0, date: '2027-01-10' }),
    T('b2', { type: 'buy', asset: 'AAA', qty: 50, price: 0.6, total: 30, fee: 0, date: '2027-01-12' })
  ];
  const st = { assets: as, txns: tx, prices: { AAA: { price: 0.6 } }, today: '2027-01-15' };
  const c = E.compute(st);
  near(c.usdFees, 0.93, 'solo las comisiones del comprobante cuentan como comisión del USDT');
  near(c.cashValDiff, (100 - 101.5) + (18.79 - (20 - 0.93)), 'el tipo de cambio USD/USDT queda como diferencia de valoración');
  near(c.cash, 100 + 18.79 + 120 - 30, 'el efectivo cuenta las unidades de USDT recibidas');
  near(c.reconcileDiff, 0, 'la identidad interna cuadra con la diferencia de valoración', 1e-9);
  const bs = E.baseSummary(st, '2027-01-01'); const avg = (400 + 50) / 1100; const real = 120 - 200 * avg;
  near(bs.realized2027, real, 'realizado 2027');
  near(bs.reinvested2027, 30, 'reinvertido = compra pagada con el efectivo de la venta, hasta el realizado');
  near(bs.contrib2027, 20 + 50, 'aportaciones personales 2027: USDT con tarjeta y compra con tarjeta');
  near(bs.personalCapital, 501.5 + 70, 'el capital personal no incluye lo reinvertido');
  const G = E.goalIndicators(bs, 10000, 401.4); const g = k => G.rows.find(r => r.key === k);
  near(g('netInvested').value, 710, 'meta: inversión neta reportada aparte'); near(g('netInvested').pct, 0.071, 'porcentaje de la inversión neta');
  near(g('costBase').value, 501.5, 'meta: base estimada aparte'); near(g('costBase').pct, 0.05015, 'porcentaje de la base estimada');
  near(g('valueRef').value, 401.4, 'meta: valor de la captura aparte');
  near(g('valueNow').value, c.equity, 'meta: valor actual a precios de mercado');
  near(g('contrib2027').value, 70, 'meta: aportaciones 2027 aparte'); near(g('reinvested2027').value, 30, 'meta: reinvertido aparte');
  eq(g('netInvested').provisional, true, 'la inversión neta se marca como referencia provisional');
  const tx2 = tx.filter(x => x.id !== 'b2').concat([T('b3', { type: 'buy', asset: 'AAA', qty: 50, price: 0.6, total: 30, fee: 0, funding: 'external', date: '2027-01-12' })]);
  eq(E.baseSummary(Object.assign({}, st, { txns: tx2 }), '2027-01-01').reinvested2027, 0, 'una compra con dinero nuevo no cuenta como reinversión');
  const tx3 = tx.concat([T('b4', { type: 'buy', asset: 'AAA', qty: 1000, price: 0.6, total: 600, fee: 0, date: '2027-01-13' })]);
  near(E.baseSummary(Object.assign({}, st, { txns: tx3 }), '2027-01-01').reinvested2027, Math.max(0, E.baseSummary(Object.assign({}, st, { txns: tx3 }), '2027-01-01').realized2027), 'lo reinvertido nunca supera lo realizado');
}

/* Importación: compra de USDT con tarjeta separa comisiones del tipo de cambio (fila ficticia) */
{
  const csv = 'Fecha operación (AST),Fecha registro,Tipo,Activo,Cantidad,Precio unitario (USD),Importe bruto (USD),Comisión trading (USD),Comisión tarjeta/otros (USD),Costo total / Ingreso total (USD),ID transacción (único),Fuente / comprobante,Método de pago,Estado\n2027-02-01,2027-02-01,Compra,USDT,18.79,1.0149,19.07,0.16,0.77,20,FICT-USDT-RATE,Correo ficticio,Mastercard ••0000,Confirmada\n';
  const r = E.fromCSV(csv); const u = r.txns[0];
  eq([u.type, u.qty, u.total], ['deposit', 18.79, 20], 'USDT con tarjeta: unidades recibidas y total pagado');
  near(u.fee, 0.93, 'comisión = trading + tarjeta del comprobante');
  const c = E.compute({ txns: [Object.assign({ createdAt: 'x', status: 'confirmed' }, u)], assets: [], prices: {}, today: '2027-02-02' });
  near(c.cashValDiff, 18.79 - 19.07, 'el tipo de cambio queda como diferencia de valoración, no comisión'); near(c.usdFees, 0.93, 'comisiones reales');
}
/* 0.6.1 · Sin conteo de staking (regla del propietario, 25 dic 2026): cada moneda muestra solo su cantidad total y nada se duplica */
{
  const as = [{ symbol: 'VVV' }, { symbol: 'EEE' }];
  const base = [
    T('ov', { type: 'opening', asset: 'VVV', qty: 12345.67, total: 12345.67 * 0.0073, costEstimated: true, date: '2026-12-25', time: '11:45:00' }),
    T('oe', { type: 'opening', asset: 'EEE', qty: 0.0421337, total: 0.0421337 * 3000, costEstimated: true, date: '2026-12-25', time: '11:45:00' })
  ];
  const st = tx => ({ assets: as, txns: tx, prices: { VVV: { price: 0.0047 }, EEE: { price: 3000 } }, today: '2027-01-02' });
  const c0 = E.compute(st(base));
  // Registro de Earn activo (como el antiguo de la Base 2027): no cambia nada
  const withStake = base.concat([T('ev', { type: 'stake', asset: 'VVV', qty: 12340.5, date: '2026-12-25', time: '11:46:00' })]);
  const c1 = E.compute(st(withStake));
  near(c1.positions.VVV.qty, 12345.67, 'staking: la cantidad es el total, sin separar Earn');
  near(c1.positions.VVV.availQty, 12345.67, 'staking: no se aparta nada como bloqueado');
  near(c1.positions.VVV.lockedQty, 0, 'staking: no hay cantidad bloqueada');
  near(c1.positions.VVV.cost, c0.positions.VVV.cost, 'staking: la base de costo no cambia');
  near(c1.posValue, c0.posValue, 'staking: el valor total no cambia (no se duplica)');
  near(c1.cash, c0.cash, 'staking: la liquidez no cambia');
  eq(c1.issues, [], 'staking: no genera avisos');
  near(c1.reconcileDiff, 0, 'staking: la conciliación cuadra', 1e-9);
  // Vender después de un registro de staking ya no avisa de monedas bloqueadas
  const sold = E.compute(st(withStake.concat([T('sv', { type: 'sell', asset: 'VVV', qty: 1000, price: 0.005, total: 5, date: '2027-01-02' })])));
  eq(sold.issues.map(i => i.code), [], 'staking: vender no choca con un bloqueo');
  // Desbloquear tampoco cambia la cantidad
  near(E.compute(st(withStake.concat([T('uv', { type: 'unstake', asset: 'VVV', qty: 12340.5, date: '2027-01-02' })]))).positions.VVV.qty, 12345.67, 'staking: desbloquear no cambia el total');
  // Registro archivado: se conserva pero no cuenta, ni siquiera su comisión
  const arch = base.concat([T('ea', { type: 'stake', asset: 'VVV', qty: 12340.5, fee: 1, archived: true, archivedReason: 'sin conteo de staking', date: '2026-12-25' })]);
  const c2 = E.compute(st(arch));
  near(c2.cash, c0.cash, 'archivado: no cuenta ni su comisión'); near(c2.positions.VVV.qty, 12345.67, 'archivado: total intacto');
  eq(E.effective(arch).some(t => t.id === 'ea'), false, 'archivado: fuera del libro efectivo'); eq(arch.length, 3, 'archivado: el registro sigue guardado');
  // Una compra archivada tampoco cuenta (el archivo vale para cualquier registro, no solo staking)
  near(E.compute(st(base.concat([T('ba', { type: 'buy', asset: 'EEE', qty: 1, price: 3000, total: 3000, archived: true, date: '2027-01-02' })]))).positions.EEE.qty, 0.0421337, 'archivado: una compra archivada no suma');
  // Meta: los indicadores no cambian por un registro de staking
  const g0 = E.goalIndicators(E.baseSummary(st(base), '2027-01-01'), 10000), g1 = E.goalIndicators(E.baseSummary(st(withStake), '2027-01-01'), 10000);
  eq(g1.rows.map(r => +r.value.toFixed(6)), g0.rows.map(r => +r.value.toFixed(6)), 'meta: el staking no altera ningún indicador');
}
/* 25 dic 2026 · Decisiones del propietario: recompensas sin contar, USDT clasificado, VTHO fuera */
{
  // El escenario base con su recompensa de 10 ADA: ahora la recompensa no suma nada
  const c3 = E.compute({ assets, txns, prices }); const A3 = c3.positions.ADA;
  near(A3.qty, 900, 'recompensas: la recompensa no suma monedas'); near(A3.stakingIncome, 0, 'recompensas: sin ingreso por recompensa');
  near(A3.value, 900, 'recompensas: valor sin la recompensa'); near(c3.posValue, 1147.5, 'recompensas: valor de posiciones');
  near(c3.equity, 1625, 'recompensas: valor total'); near(c3.totalPnl, 725, 'recompensas: ganancia total'); near(c3.returnPct, 725 / 900, 'recompensas: rendimiento');
  near(c3.reconcileDiff, 0, 'recompensas: la conciliación cuadra', 1e-9); eq(E.timeline({ assets, txns, prices }).slice(-1)[0].value, 1625, 'recompensas: último punto = valor actual');
  eq(A3.lots.map(l => l.kind), ['buy', 'buy'], 'recompensas: no crean lote'); near(A3.fifoBasisOpen, 400 * 0.401 + 301, 'recompensas: base FIFO sin recompensa');
  eq(txns.some(t => t.id === 'k1'), true, 'recompensas: el registro sigue guardado');
  // Meta: lo reinvertido solo puede venir de lo realizado en 2027
  const as = [{ symbol: 'AAA' }];
  const tx = [
    T('oa', { type: 'opening', asset: 'AAA', qty: 1000, total: 200, costEstimated: true, date: '2026-12-25' }),
    T('ou', { type: 'opening', asset: 'USDT', qty: 100, total: 100, costEstimated: true, date: '2026-12-25' }),
    T('rw', { type: 'staking', asset: 'AAA', qty: 500, price: 1, date: '2027-01-05' }),
    T('bi', { type: 'buy', asset: 'AAA', qty: 100, price: 0.5, total: 50, date: '2027-01-06' })
  ];
  const st = { assets: as, txns: tx, prices: { AAA: { price: 0.5 } }, today: '2027-01-31' };
  const bs = E.baseSummary(st, '2027-01-01');
  near(bs.rewards2027, 0, 'meta: recompensas 2027 = 0'); near(bs.realized2027, 0, 'meta: nada realizado'); near(bs.reinvested2027, 0, 'meta: sin realizado no hay reinvertido aunque llegue una recompensa');
  eq(E.goalIndicators(bs, 10000).rows.some(r => r.key === 'rewards2027'), false, 'meta: no hay indicador de recompensas');
  const tx2 = tx.concat([T('sv', { type: 'sell', asset: 'AAA', qty: 100, price: 1, total: 100, date: '2027-01-07' }), T('b2', { type: 'buy', asset: 'AAA', qty: 50, price: 1, total: 50, date: '2027-01-08' })]);
  const bs2 = E.baseSummary(Object.assign({}, st, { txns: tx2 }), '2027-01-01');
  near(bs2.reinvested2027, Math.min(bs2.realized2027, 100), 'meta: reinvertido limitado a lo realizado');
  // Una moneda archivada (VTHO) no cuenta y no queda como pendiente de costo
  const cv = E.compute({ assets: [{ symbol: 'AAA' }, { symbol: 'VTHO', pendingBalance: true, archived: true }], txns: tx.slice(0, 2), prices: { AAA: { price: 0.5 }, VTHO: { price: 0.002 } } });
  eq(Object.keys(cv.positions).includes('VTHO'), false, 'VTHO archivado: fuera de las posiciones'); eq(cv.costPendingSyms, [], 'VTHO archivado: no deja totales "sin VTHO"');
}
/* Fase 2 (25 dic 2026) · Módulo individual por moneda con la cuenta FICTICIA de ADA (tests/fixtures/ada-fase2.json) */
{
  const F = require('./fixtures/ada-fase2.json'); const clone = o => JSON.parse(JSON.stringify(o));
  const base = () => ({ assets: clone(F.assets), plans: clone(F.plans), distributions: clone(F.distributions), txns: clone(F.txns), prices: clone(F.prices), today: F.today });
  const st = base(); const R0 = E.reserves(st, F.today).byAsset.ADA; const c0 = E.compute(st); const P0 = c0.positions.ADA;
  // Cuenta individual de liquidez: origen de cada dólar
  near(R0.weekly, 10, 'F2 liquidez: aportación semanal asignada a ADA'); near(R0.allocTotal, 50, 'F2 liquidez: aportaciones acumuladas $50');
  near(R0.pepeTotal, 25, 'F2 liquidez: ganancias de PEPE $25'); near(R0.salesTotal, 25, 'F2 liquidez: ventas de ADA $25'); near(R0.stratTotal, 0, 'F2 liquidez: futuras estrategias $0');
  near(R0.usedBuys, 0, 'F2 liquidez: capital utilizado $0'); near(R0.fees, 0, 'F2 liquidez: comisiones $0'); near(R0.balance, 100, 'F2 liquidez: reserva total $100');
  near(R0.unusedContrib, 50, 'F2 liquidez: aportaciones no utilizadas $50');
  eq(R0.moves.map(m => m.kind).filter((k, i, a) => a.indexOf(k) === i).sort(), ['allocation', 'pepe_profit', 'sale'], 'F2 liquidez: cada movimiento lleva su origen');
  near(Object.values(F.plans[0].alloc).reduce((a, v) => a + v, 0), F.plans[0].weeklyBudget, 'F2 liquidez: el plan reparte exactamente su presupuesto semanal');
  const L0 = E.liquidity(st, F.today); eq(L0.over, false, 'F2 liquidez: las reservas no superan el USDT general'); near(L0.cash, 425, 'F2 liquidez: el USDT general se cuenta una sola vez');
  near(L0.unassigned, L0.cash - L0.assigned, 'F2 liquidez: sin asignar = general − reservas (sin duplicar)');
  // Simulador: compra del 20 % (prueba práctica obligatoria)
  const sim = o => E.simulate(Object.assign({ available: R0.balance, price: 0.5, feeRate: 0, qty: P0.qty, spotQty: P0.spotQty, cost: P0.cost, goal: 2000, portfolioValue: c0.posValue, marketPrice: 0.5, value0: P0.value }, o));
  const s20 = sim({ mode: 'pct', value: 20 });
  near(s20.amount, 20, 'F2 prueba ADA: compra propuesta $20'); near(s20.remaining, 80, 'F2 prueba ADA: reserva restante $80');
  near(s20.pctUsed, 20, 'F2 prueba ADA: capital utilizado 20 %'); near(s20.pctKept, 80, 'F2 prueba ADA: capital conservado 80 %');
  near(s20.coins, 40, 'F2 prueba ADA: 40 ADA estimadas a $0.50'); near(s20.newAvg, 400 * 0.95 / 950 * 0 + (380 + 20) / 990, 'F2 prueba ADA: nuevo costo promedio');
  near(s20.goalBefore, 950 / 2000, 'F2 prueba ADA: meta antes'); near(s20.goalAfter, 990 / 2000, 'F2 prueba ADA: meta proyectada'); eq(s20.error, '', 'F2 prueba ADA: sin error');
  eq(JSON.stringify(st), JSON.stringify(Object.assign(base(), {})), 'F2 la simulación no modifica los datos');
  near(E.reserves(st, F.today).byAsset.ADA.balance, 100, 'F2 la simulación no toca la reserva'); near(E.compute(st).positions.ADA.qty, 950, 'F2 la simulación no toca la cantidad');
  // Todas las opciones del simulador
  eq([['usd', 5], ['usd', 10], ['pct', 5], ['pct', 10], ['pct', 15], ['pct', 20], ['pct', 25], ['pct', 40]].map(([m, v]) => sim({ mode: m, value: v }).amount), [5, 10, 5, 10, 15, 20, 25, 40], 'F2 simulador: $5, $10 y 5/10/15/20/25/40 %');
  near(sim({ mode: 'usd', value: 33.33 }).amount, 33.33, 'F2 simulador: importe personalizado'); near(sim({ mode: 'pct', value: 12.5 }).amount, 12.5, 'F2 simulador: porcentaje personalizado');
  const sh = sim({ mode: 'pct', value: 20, price: 0.25 }); near(sh.coins, 80, 'F2 simulador: precio hipotético cambia las monedas'); near(sh.newAvg, 400 / 1030, 'F2 simulador: precio hipotético cambia el promedio');
  const sf = sim({ mode: 'pct', value: 20, feeRate: 0.5 }); near(sf.fee, 0.1, 'F2 simulador: comisión estimada 0.5 %'); near(sf.coins, 19.9 / 0.5, 'F2 simulador: la comisión reduce las monedas'); near(sf.remaining, 80, 'F2 simulador: la comisión va dentro del importe');
  // Importes inválidos y fondos insuficientes
  eq(['-5', 0, 'abc', ''].map(v => sim({ mode: 'usd', value: v }).error), ['invalid_amount', 'invalid_amount', 'invalid_amount', 'invalid_amount'], 'F2 inválidos: negativo, cero, texto y vacío');
  eq(sim({ mode: 'pct', value: 140 }).error, 'pct_over_100', 'F2 inválidos: más del 100 %'); eq(sim({ mode: 'pct', value: 20, feeRate: -1 }).error, 'invalid_fee', 'F2 inválidos: comisión negativa');
  near(sim({ mode: 'usd', value: -5 }).amount, 0, 'F2 inválidos: un importe inválido no propone compra');
  const si = sim({ mode: 'usd', value: 150 }); eq([si.exceeds, si.error], [true, 'insufficient'], 'F2 fondos insuficientes: el simulador avisa');
  eq(['qty', 'total'].every(k => E.validate({ type: 'buy', asset: 'ADA', qty: 0, total: 0, date: '2026-12-25', status: 'confirmed' }).includes(k)), true, 'F2 inválidos: una compra sin cantidad ni importe no se acepta');
  // Compra ficticia confirmada: actualiza cantidad, costo, liquidez, reserva y journal
  const buy = { id: 'f-buy-ada', type: 'buy', asset: 'ADA', qty: 40, price: 0.5, total: 20, fee: 0, funding: 'reserve', date: '2026-12-25', time: '12:00:00', status: 'confirmed', source: 'ficticio', evidence: { source: 'Compra ficticia confirmada' }, createdAt: '2026-12-25T12:00:00Z' };
  const s2 = base(); s2.txns.push(buy); const c2 = E.compute(s2); const R2 = E.reserves(s2, F.today).byAsset.ADA;
  near(c2.positions.ADA.qty, 990, 'F2 compra confirmada: cantidad 990'); near(c2.positions.ADA.avg, 400 / 990, 'F2 compra confirmada: costo promedio actualizado');
  near(c2.cash, 405, 'F2 compra confirmada: el USDT general baja $20'); near(R2.balance, 80, 'F2 compra confirmada: reserva de ADA $80'); near(R2.capitalUsed, 20, 'F2 compra confirmada: capital utilizado $20');
  near(c2.reconcileDiff, 0, 'F2 compra confirmada: la conciliación cuadra', 1e-9);
  const J = E.journal(s2, 'ADA'); const jb = J[J.length - 1];
  eq([jb.type, jb.time, jb.funding, jb.status, jb.evidence], ['buy', '12:00:00', 'reserve', 'confirmed', 'Compra ficticia confirmada'], 'F2 journal: fecha, tipo, origen, estado y evidencia');
  near(jb.reserveBefore, 100, 'F2 journal: reserva anterior $100'); near(jb.reserve, 80, 'F2 journal: reserva posterior $80');
  near(jb.avgBefore, 0.4, 'F2 journal: costo promedio anterior'); near(jb.avgAfter, 400 / 990, 'F2 journal: costo promedio actualizado');
  const js = J.find(j => j.type === 'sell'); near(js.realized, 25 - 50 * 0.4, 'F2 journal: ganancia realizada de la venta'); near(js.reserveBefore, 55, 'F2 journal: reserva al 12 dic antes de la venta (3 semanas + PEPE)'); near(js.reserve, 80, 'F2 journal: la venta suma $25 a la reserva');
  const jo = J.find(j => j.type === 'opening'); eq([jo.reserveBefore, jo.reserve], [0, 0], 'F2 journal: la reserva a una fecha no cuenta lo que llega después');
  const cs = E.coinSummary(s2, 'ADA', '2026-11-27'); eq([cs.refCost, cs.refQty, cs.refEstimated, cs.buys, cs.sales], [400, 1000, true, 20, 25], 'F2 ficha: capital de referencia, compras y ventas del periodo');
  // Comisiones en una compra confirmada
  const s3 = base(); s3.txns.push(Object.assign({}, buy, { id: 'f-buy-fee', fee: 0.1 })); const R3 = E.reserves(s3, F.today).byAsset.ADA;
  near(R3.fees, 0.1, 'F2 comisiones: se descuentan de la reserva'); near(R3.balance, 79.9, 'F2 comisiones: reserva $79.90'); near(E.compute(s3).positions.ADA.cost, 400.1, 'F2 comisiones: entran en el costo');
  // Fondos insuficientes confirmados: la auditoría lo señala
  const s4 = base(); s4.txns.push(Object.assign({}, buy, { id: 'f-buy-big', qty: 300, total: 150 }));
  eq(E.audit(s4, F.today).some(f => f.code === 'reserve_negative' && f.asset === 'ADA'), true, 'F2 fondos insuficientes: la auditoría marca la reserva negativa');
  // Movimiento duplicado: misma huella
  eq(E.fingerprint(buy) === E.fingerprint(Object.assign({}, buy, { id: 'otro-id', createdAt: 'x' })), true, 'F2 duplicados: la misma compra tiene la misma huella');
  eq(E.fingerprint(buy) === E.fingerprint(Object.assign({}, buy, { qty: 41 })), false, 'F2 duplicados: otra cantidad es otro movimiento');
  // Reversión: todo vuelve a como estaba
  const s5 = base(); s5.txns.push(buy, { id: 'rev-f-buy-ada', type: 'reversal', reversalOf: 'f-buy-ada', date: '2026-12-25', status: 'confirmed', createdAt: '2026-12-25T13:00:00Z' });
  const c5 = E.compute(s5); near(c5.positions.ADA.qty, 950, 'F2 reversión: cantidad original'); near(c5.cash, 425, 'F2 reversión: USDT original'); near(E.reserves(s5, F.today).byAsset.ADA.balance, 100, 'F2 reversión: reserva vuelve a $100');
  eq(E.journal(s5, 'ADA').some(j => j.id === 'f-buy-ada'), false, 'F2 reversión: la compra revertida sale del journal'); eq(s5.txns.length, 6, 'F2 reversión: los dos registros se conservan');
  // Venta con destino distinto: no entra en la reserva de la moneda
  const s6 = base(); s6.txns[3].proceedsTo = 'general'; near(E.reserves(s6, F.today).byAsset.ADA.salesTotal, 0, 'F2 ventas: proceedsTo distinto no suma a la reserva');
}
console.log(`${pass} pruebas correctas, ${fail} fallidas · obsoletas conservadas sin ejecutar: ${obsolete} de conteo de staking y ${obsoleteRw} de recompensas`);
process.exit(fail ? 1 : 0);
