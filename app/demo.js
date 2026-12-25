/* Datos ficticios para TEST. Cantidades, precios, metas, presupuestos, referencias y análisis son inventados. */
(function (root) {
  'use strict';
  function build() {
    const E = root.MMEngine || (typeof require !== 'undefined' ? require('./engine.js') : null);
    const coins = [
      { symbol: 'ADA', name: 'Cardano', color: '#3b82f6', goal: 1000, base: 0.62, amp: 0.16, w: 10 },
      { symbol: 'XRP', name: 'XRP', color: '#9ca3af', goal: 100, base: 2.1, amp: 0.45, w: 10 },
      { symbol: 'XLM', name: 'Stellar', color: '#22d3ee', goal: 1000, base: 0.32, amp: 0.07, w: 10 },
      { symbol: 'CRO', name: 'Cronos', color: '#2dd4a0', goal: 1000, base: 0.11, amp: 0.03, w: 10 },
      { symbol: 'SAND', name: 'The Sandbox', color: '#f5c451', goal: 500, base: 0.29, amp: 0.07, w: 10 },
      { symbol: 'GALA', name: 'Gala', color: '#a78bfa', goal: 5000, base: 0.018, amp: 0.005, w: 10 }
    ];
    const dec = c => c.base < 0.05 ? 5 : 4;
    const px = (c, i) => +(c.base + c.amp * Math.sin(i / 3 + c.base * 7) + c.amp * 0.4 * Math.cos(i / 1.7)).toFixed(dec(c));
    const txns = []; const prices = {}; let k = 0;
    const T = o => { k++; txns.push(Object.assign({ status: 'confirmed', source: 'manual', createdAt: '2026-12-25T00:' + String(Math.floor(k / 60) % 60).padStart(2, '0') + ':' + String(k % 60).padStart(2, '0') + 'Z', createdBy: 'demo' }, o)); };
    const start = '2026-07-06';
    T({ id: 'demo-dep-0', type: 'deposit', asset: 'USD', total: 1500, date: start, note: 'Depósito inicial (ficticio)' });
    for (let i = 0; i < 25; i++) {
      const d = E.addDays(start, i * 7);
      if (i > 0 && i % 4 === 0) T({ id: 'demo-dep-' + i, type: 'deposit', asset: 'USD', total: 300, date: d, note: 'Aportación mensual (ficticia)' });
      for (const c of coins) {
        const p = px(c, i); (prices[c.symbol] = prices[c.symbol] || { history: [] }).history.push([d, p]);
        // DCA condicionado: compra solo cuando el precio está por debajo de su base (zona de entrada ficticia)
        if (p > c.base * 0.98) continue;
        const usd = +(c.w * (p < c.base * 0.85 ? 1.5 : 1)).toFixed(2), q = +(usd / p).toFixed(4), fee = +(usd * 0.0025).toFixed(2);
        const ref = 'DEMO' + d.replace(/-/g, '') + c.symbol; const viaMuse = i >= 18;
        T({ id: viaMuse ? 'muse-' + ref : 'demo-' + ref, type: 'buy', asset: c.symbol, qty: q, price: p, total: +(q * p).toFixed(2), fee, date: d, ref, source: viaMuse ? 'muse' : 'manual',
          evidence: viaMuse ? { from: 'confirmaciones (ficticio)', subject: 'Compra ' + c.symbol + ' completada (ficticio)', date: d, hash: E.fnv(ref) } : undefined, createdBy: viaMuse ? 'muse-test' : 'demo' });
      }
      if (i % 4 === 3) T({ id: 'demo-stk-' + i, type: 'staking', asset: 'CRO', qty: 12.5, price: px(coins[3], i), date: E.addDays(d, 2), note: 'Recompensa de staking (ficticia)' });
    }
    T({ id: 'demo-sell-1', type: 'sell', asset: 'XRP', qty: 5, price: 2.55, total: 12.75, fee: 0.03, date: '2026-10-20', ref: 'DEMOSELL1', funding: 'external', note: 'Toma parcial de ganancias (ficticia)' });
    T({ id: 'demo-trf-1', type: 'transfer', asset: 'XLM', qty: 100, fee: 0.1, date: '2026-11-03', note: 'Movida a billetera propia (ficticia)' });
    T({ id: 'demo-err-1', type: 'buy', asset: 'ADA', qty: 300, price: 0.6, total: 180, fee: 0.45, date: '2026-12-02', ref: 'DEMOERR1', note: 'Registro con error (ficticio)' });
    T({ id: 'rev-demo-err-1', type: 'reversal', reversalOf: 'demo-err-1', date: '2026-12-03', note: 'Cantidad equivocada (ficticio)' });
    T({ id: 'demo-fix-1', type: 'buy', asset: 'ADA', qty: 30, price: 0.6, total: 18, fee: 0.05, date: '2026-12-02', ref: 'DEMOERR1', correctionOf: 'demo-err-1', note: 'Corrección del registro anterior (ficticio)' });
    T({ id: 'muse-DEMOPEND1', type: 'buy', asset: 'SAND', qty: 25, price: 0.3, total: 7.5, fee: 0.02, date: '2026-12-24', ref: 'DEMOPEND1', status: 'pending', source: 'muse', createdBy: 'muse-test',
      evidence: { from: 'confirmaciones (ficticio)', subject: 'Orden recibida SAND (ficticio)', date: '2026-12-24', hash: E.fnv('DEMOPEND1') } });
    // Estrategia PEPE (ficticia)
    const pepeHist = [['2026-10-05', 0.0000098], ['2026-10-12', 0.0000103], ['2026-10-19', 0.0000095], ['2026-10-26', 0.0000091], ['2026-11-02', 0.0000102], ['2026-11-09', 0.0000111], ['2026-11-16', 0.0000119], ['2026-11-23', 0.0000125], ['2026-11-30', 0.0000116], ['2026-12-07', 0.0000108], ['2026-12-14', 0.0000101], ['2026-12-21', 0.0000112]];
    const pepe = { history: pepeHist.slice() };
    T({ id: 'demo-pepe-b1', type: 'buy', asset: 'PEPE', qty: 8000000, price: 0.0000098, total: 78.4, fee: 0.2, date: '2026-10-05', strategy: 'pepe', note: 'Entrada parcial 1 (ficticia)' });
    T({ id: 'demo-pepe-b2', type: 'buy', asset: 'PEPE', qty: 6000000, price: 0.0000091, total: 54.6, fee: 0.14, date: '2026-10-26', strategy: 'pepe', note: 'Entrada parcial 2 (ficticia)' });
    T({ id: 'demo-pepe-s1', type: 'sell', asset: 'PEPE', qty: 5000000, price: 0.0000125, total: 62.5, fee: 0.16, date: '2026-11-23', strategy: 'pepe', note: 'Toma parcial de beneficios (ficticia)' });
    T({ id: 'demo-stake-1', type: 'stake', asset: 'CRO', qty: 1200, date: '2026-11-01', note: 'Monedas propias bloqueadas en staking (ficticio)' });
    const now = '2026-12-24';
    for (const c of coins) { const h = prices[c.symbol].history; const p = px(c, 25); h.push([now, p]); Object.assign(prices[c.symbol], { price: p, updatedAt: now + 'T12:00:00Z', source: 'demo' }); }
    pepe.history.push([now, 0.0000118]); Object.assign(pepe, { price: 0.0000118, updatedAt: now + 'T12:00:00Z', source: 'demo' }); prices.PEPE = pepe;
    const assets = coins.map(c => ({ symbol: c.symbol, name: c.name, color: c.color, goal: c.goal, kind: 'accumulation', strategy: 'dca', maxEntryPct: 25, indicators: ['1W', '1D'], archived: false }));
    assets.push({ symbol: 'PEPE', name: 'Pepe', color: '#4ade80', goal: 0, kind: 'speculative', strategy: 'pepe', maxEntryPct: 0, indicators: ['1D', '4H', '1H'], archived: false });
    const alloc = Object.fromEntries(coins.map(c => [c.symbol, c.w]));
    const plans = {
      '2026': { year: 2026, start, end: '2026-12-31', weeklyBudget: 60, reserve: 100, alloc, dca: 'conditional', tiers: [25, 25, 50], note: 'Plan ficticio de prueba' },
      '2027': { year: 2027, start: '2027-01-04', end: '2027-12-31', weeklyBudget: 60, reserve: 100, alloc, dca: 'conditional', tiers: [25, 25, 50], pendingApproval: ['alloc', 'tiers', 'distribution', 'reserve'], note: 'Plan ficticio de prueba, por confirmar' }
    };
    const strategies = { pepe: { id: 'pepe', name: 'PEPE', asset: 'PEPE', capital: 200, cycleStart: '2026-10-05', reviewDays: 90, timeframes: ['1D', '4H', '1H'], distribution: { reinvest: 40, expansion: 20, reserves: 40 }, status: 'active', note: 'Estrategia ficticia de prueba' } };
    const st = { assets, txns, prices, plans, strategies, distributions: [] };
    const realized = E.compute(st).realizedById['demo-pepe-s1'];
    const amt = Math.floor(realized * 100) / 100;
    const parts = E.distributeProfit(amt, strategies.pepe, plans['2026'], assets);
    const distributions = { 'dist-demo-1': { id: 'dist-demo-1', strategy: 'pepe', date: '2026-11-24', amount: amt, parts, status: 'confirmed', source: 'manual', note: 'Distribución del beneficio de la venta parcial (ficticia)' } };
    const reserveMoves = { 'adj-demo-1': { id: 'adj-demo-1', asset: 'GALA', amount: -5, kind: 'adjust', date: '2026-12-01', status: 'confirmed', note: 'Ajuste manual de prueba (ficticio)' } };
    const A = (sym, o) => Object.assign({ id: sym + '-' + o.at.replace(/[^0-9]/g, '').slice(0, 12), asset: sym, by: 'muse-test', source: 'muse', status: 'wait', evidence: { note: 'Gráfico de TradingView (ficticio)' } }, o);
    const analysis = {};
    [A('ADA', { at: '2026-12-23T13:00:00Z', trend: 'range', structure: 'Rango entre soporte y resistencia (ficticio)', tf: { '1W': { trend: 'range', rsi: 46, macd: 'neutral', volume: 'bajo', adx: 17 }, '1D': { trend: 'bull', rsi: 54, macd: 'cruce alcista', volume: 'medio', adx: 21 } },
        supports: [0.55, 0.5], resistances: [0.7, 0.78], buyZones: [[0.54, 0.58]], invalidation: 0.48, news: 'Sin noticias relevantes (ficticio)', rating: 'B', recPct: 20, status: 'buy', rationale: 'Precio cerca del soporte con RSI neutral (ficticio)' }),
     A('XRP', { at: '2026-12-23T13:05:00Z', trend: 'bear', structure: 'Máximos decrecientes (ficticio)', tf: { '1W': { trend: 'bear', rsi: 41, macd: 'bajista', volume: 'medio', adx: 26 }, '1D': { trend: 'bear', rsi: 38, macd: 'bajista', volume: 'alto', adx: 29 } },
        supports: [1.5, 1.35], resistances: [1.9, 2.2], buyZones: [[1.38, 1.45]], invalidation: 1.25, news: 'Volatilidad alta (ficticio)', rating: 'C', status: 'wait', rationale: 'Esperar confirmación en soporte (ficticio)' }),
     A('XLM', { at: '2026-12-23T13:10:00Z', trend: 'range', tf: { '1W': { trend: 'range', rsi: 44 }, '1D': { trend: 'range', rsi: 47 } }, supports: [0.22], resistances: [0.3], buyZones: [[0.21, 0.23]], invalidation: 0.19, rating: 'B', recPct: 15, status: 'buy', pendingConfirmation: true, rationale: 'Pendiente de confirmar cierre diario (ficticio)' }),
     A('CRO', { at: '2026-12-23T13:15:00Z', trend: 'bull', tf: { '1W': { trend: 'bull', rsi: 58 }, '1D': { trend: 'bull', rsi: 61 } }, supports: [0.1], resistances: [0.13], buyZones: [[0.1, 0.105]], invalidation: 0.092, rating: 'B', recPct: 10, status: 'buy', rationale: 'Tendencia alcista, entrada pequeña (ficticio)' }),
     A('SAND', { at: '2026-12-23T13:20:00Z', trend: 'bear', tf: { '1W': { trend: 'bear', rsi: 35 }, '1D': { trend: 'bear', rsi: 33 } }, supports: [0.2], resistances: [0.26], invalidation: 0.18, rating: 'C', status: 'suspend', rationale: 'Suspendido hasta recuperar estructura (ficticio)' }),
     A('PEPE', { at: '2026-12-24T09:00:00Z', trend: 'bull', structure: 'Ruptura de rango (ficticio)', tf: { '1D': { trend: 'bull', rsi: 59, macd: 'alcista', volume: 'alto', adx: 27 }, '4H': { trend: 'bull', rsi: 63, adx: 24 }, '1H': { trend: 'range', rsi: 52, adx: 15 } },
        supports: [0.0000105, 0.0000098], resistances: [0.0000128], buyZones: [[0.0000104, 0.0000108]], invalidation: 0.0000095, rating: 'A', recPct: 10, status: 'wait', rationale: 'Esperar retroceso a la zona de entrada (ficticio)' })
    ].forEach(a => analysis[a.id] = a);
    const ev = s => ({ from: 'confirmaciones (ficticio)', subject: s, hash: E.fnv(s) });
    /* Referencia ficticia de capturas: cuadra salvo un residual de ADA, para mostrar cómo se marca una diferencia. */
    const snapDate = '2026-12-04'; const cs = E.compute({ txns, assets, prices, today: snapDate }, { until: snapDate }); const items = {};
    for (const sym of Object.keys(cs.positions)) { const p0 = cs.positions[sym]; if (p0.qty <= 0) continue; items[sym] = { qty: +(p0.qty + (sym === 'ADA' ? 0.75 : 0)).toFixed(8) }; }
    items.USDT = { qty: +cs.cash.toFixed(2) };
    const snapshots = { 'snap-demo-1': { date: snapDate, source: 'Capturas de la app (ficticio)', note: 'Ejemplo: ADA trae un residual de +0.75 sin comprobante.', items, createdAt: '2026-12-04T12:40:00Z' } };
    const museInbox = {
      'in-demo-1': { ref: 'DEMOIN1', type: 'buy', asset: 'XLM', qty: 40, price: 0.25, fee: 0.02, date: '2026-12-24', status: 'confirmed', evidence: ev('Compra XLM completada (ficticio)'), submittedAt: '2026-12-25T06:00:00.000Z', submittedBy: 'muse-test' },
      'in-demo-2': { ref: 'DEMOIN1', type: 'buy', asset: 'XLM', qty: 40, price: 0.25, fee: 0.02, date: '2026-12-24', status: 'confirmed', evidence: ev('Compra XLM completada (ficticio)'), submittedAt: '2026-12-25T06:00:05.000Z', submittedBy: 'muse-test' },
      'in-demo-3': { ref: 'DEMOIN3', type: 'buy', asset: 'GALA', qty: 100, date: '2026-12-24', status: 'confirmed', submittedAt: '2026-12-25T06:00:10.000Z', submittedBy: 'muse-test' }
    };
    return { assets, txns, prices, plans, strategies, distributions, reserveMoves, analysis, reports: {}, audits: {}, museInbox, auditLog: {}, config: {}, snapshots };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { build }; else root.MMDemo = { build };
})(typeof self !== 'undefined' ? self : this);
