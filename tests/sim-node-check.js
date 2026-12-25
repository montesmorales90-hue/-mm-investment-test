// Prueba del simulador solo con Node (sin navegador ni módulos externos). Ejecutar: node tests/sim-node-check.js
const E = require('../app/engine.js'); const F = require('./fixtures/ada-fase2.json');
const st = { assets: F.assets, plans: F.plans, distributions: F.distributions, txns: F.txns, prices: F.prices, today: F.today };
const before = JSON.stringify(st); const R = E.reserves(st, F.today).byAsset.ADA; const P = E.compute(st).positions.ADA;
const sim = o => E.simulate(Object.assign({ available: R.balance, price: 0.5, feeRate: 0, qty: P.qty, spotQty: P.spotQty, cost: P.cost, goal: 2000 }, o));
let ok = 0, bad = 0; const chk = (c, m) => { if (c) ok++; else { bad++; console.log('FALLA', m); } };
const presets = [['usd', 5], ['usd', 10], ['pct', 5], ['pct', 10], ['pct', 15], ['pct', 20], ['pct', 25], ['pct', 40]];
for (const [m, v] of presets) { const r = sim({ mode: m, value: v }); chk(r.amount === v && Math.abs(r.remaining - (100 - v)) < 1e-9, m + ' ' + v + ' → $' + r.amount + ' / resto $' + r.remaining); console.log((m === 'usd' ? '$' + v : v + '%').padEnd(5), '→ compra $' + r.amount.toFixed(2), '· resto $' + r.remaining.toFixed(2), '· usado ' + r.pctUsed.toFixed(2) + '%'); }
const s20 = sim({ mode: 'pct', value: 20 }); chk(s20.amount === 20 && s20.remaining === 80 && s20.pctUsed === 20 && s20.pctKept === 80, 'prueba práctica 20 %');
chk(sim({ mode: 'usd', value: -5 }).error === 'invalid_amount', 'negativo'); chk(sim({ mode: 'pct', value: 140 }).error === 'pct_over_100', 'más de 100 %'); chk(sim({ mode: 'usd', value: 150 }).error === 'insufficient', 'fondos insuficientes');
chk(JSON.stringify(st) === before, 'la simulación no cambia los datos'); chk(E.reserves(st, F.today).byAsset.ADA.balance === 100, 'reserva sigue en $100');
console.log(`${ok} comprobaciones correctas, ${bad} fallidas`); process.exit(bad ? 1 : 0);
