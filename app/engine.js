/* MM Investment — motor de cálculo (sin red, sin DOM).
   Método: costo promedio ponderado por moneda. Staking en saldo aparte con costo cero.
   Solo cuentan movimientos confirmados; los revertidos no suman. */
(function (root) {
  'use strict';
  const EPS = 1e-9;
  const CRYPTO_TYPES = ['buy', 'sell', 'fee', 'staking', 'transfer', 'stake', 'unstake', 'opening'];
  const TYPES = ['buy', 'sell', 'deposit', 'withdraw', 'transfer', 'fee', 'staking', 'reversal', 'stake', 'unstake', 'opening'];
  const n = v => { const x = typeof v === 'string' ? parseFloat(v.replace(/,/g, '')) : Number(v); return isFinite(x) ? x : 0; };
  const r2 = v => Math.round(v * 100) / 100;
  const day = d => String(d || '').slice(0, 10);
  const CASH = ['USD', 'USDT', 'USDC']; const isUSD = a => !a || CASH.includes(String(a).toUpperCase());

  function fnv(str) {
    let h1 = 0x811c9dc5, h2 = 0x01000193 ^ 0x5bd1e995;
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
      h2 = Math.imul(h2 ^ c, 2246822519) >>> 0;
    }
    return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
  }

  function txTotal(t) {
    const tot = n(t.total);
    return tot > 0 ? tot : n(t.qty) * n(t.price);
  }

  function fingerprint(t) {
    return [t.type, String(t.asset || 'USD').toUpperCase(), day(t.date), n(t.qty).toFixed(8), r2(txTotal(t)).toFixed(2)].join('|');
  }

  function cleanRef(ref) { return String(ref || '').trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80); }
  function museKey(ref) { const c = cleanRef(ref); return c ? 'muse-' + c : null; }
  function importKey(t) { return 'imp-' + fnv(fingerprint(t) + '|' + cleanRef(t.ref)); }

  function reversedSet(txns) {
    const s = new Set();
    for (const t of txns) if (t.type === 'reversal' && t.reversalOf && t.status !== 'pending') s.add(t.reversalOf);
    return s;
  }

  function sortTx(a, b) {
    const da = String(a.date || ''), db = String(b.date || '');
    if (da !== db) return da < db ? -1 : 1;
    const ta = String(a.time || ''), tb = String(b.time || ''); if (ta !== tb) return ta < tb ? -1 : 1;
    const ca = String(a.createdAt || ''), cb = String(b.createdAt || '');
    if (ca !== cb) return ca < cb ? -1 : 1;
    return String(a.id) < String(b.id) ? -1 : 1;
  }

  function effective(txns) {
    const rev = reversedSet(txns);
    /* Los registros archivados se conservan pero no cuentan. */
    return txns.filter(t => t.status !== 'pending' && t.type !== 'reversal' && !rev.has(t.id) && !t.inOpening && !t.archived).slice().sort(sortTx);
  }

  function blankPos(sym) {
    return { sym, spotQty: 0, stakeQty: 0, cost: 0, realized: 0, boughtUsd: 0, buyQty: 0, soldUsd: 0, feeExpense: 0, feesUsd: 0, stakingIncome: 0, stakingQtyIn: 0, lastTxPrice: 0, count: 0, lockedQty: 0, lots: [], fifoRealized: 0 };
  }

  function consumeLots(p, q) { let left = q, basis = 0; for (const l of p.lots) { if (left <= EPS) break; if (l.remaining <= EPS) continue; const take = Math.min(l.remaining, left); l.remaining -= take; left -= take; basis += take * l.unit; if (l.remaining < EPS) l.remaining = 0; } return basis; }

  /* Recorre el libro y devuelve posiciones, liquidez e incidencias. */
  function ledger(txns, untilDate) {
    const pos = {}; let cash = 0, deposits = 0, withdrawals = 0, usdFees = 0, cashValDiff = 0, minCash = 0, minCashDate = null;
    const issues = []; const realizedById = {};
    const P = s => (pos[s] = pos[s] || blankPos(s));
    for (const t of effective(txns)) {
      if (untilDate && day(t.date) > untilDate) break;
      const sym = String(t.asset || 'USD').toUpperCase();
      const q = n(t.qty), fee = n(t.fee), tot = txTotal(t);
      switch (t.type) {
        case 'buy': {
          const p = P(sym); p.spotQty += q; p.cost += tot + fee; p.boughtUsd += tot + fee; p.buyQty += q; p.feesUsd += fee;
          if (q > 0) p.lots.push({ txId: t.id, date: day(t.date), kind: 'buy', qty: q, remaining: q, unit: (tot + fee) / q, source: t.source || '' });
          if (q > 0) p.lastTxPrice = tot / q; p.count++; cash -= tot + fee;
          if (t.funding === 'external') { cash += tot + fee; deposits += tot + fee; } break;
        }
        case 'sell': {
          const p = P(sym); const have = p.spotQty + p.stakeQty;
          let qq = q;
          if (q > have + EPS) { issues.push({ code: 'sell_exceeds', id: t.id, asset: sym, qty: q, have }); qq = have; }
          else if (q > have - p.lockedQty + EPS) issues.push({ code: 'sell_locked', id: t.id, asset: sym, qty: q, have: have - p.lockedQty });
          const basis = consumeLots(p, qq); p.fifoRealized += tot - fee - basis;
          const avg = p.spotQty > EPS ? p.cost / p.spotQty : 0;
          const fromSpot = Math.min(qq, p.spotQty), fromStake = qq - fromSpot;
          const costOut = avg * fromSpot;
          p.cost -= costOut; p.spotQty -= fromSpot; p.stakeQty -= fromStake;
          if (p.spotQty < EPS) { p.spotQty = 0; p.cost = 0; }
          if (p.stakeQty < EPS) p.stakeQty = 0;
          p.realized += tot - fee - costOut; realizedById[t.id] = tot - fee - costOut; p.soldUsd += tot; p.feesUsd += fee;
          if (p.lockedQty > p.spotQty + p.stakeQty) p.lockedQty = p.spotQty + p.stakeQty;
          if (q > 0) p.lastTxPrice = tot / q; p.count++; cash += tot - fee; break;
        }
        /* Regla del propietario (25 dic 2026): las recompensas no se cuentan. El registro se conserva, pero no suma monedas,
           ingreso ni ganancia. */
        case 'staking': {
          P(sym).count++; break;
        }
        case 'fee': {
          if (isUSD(sym)) { const v = tot || fee; cash -= v; usdFees += v; break; }
          const p = P(sym); const have = p.spotQty + p.stakeQty; let qq = q;
          if (q > have + EPS) { issues.push({ code: 'fee_exceeds', id: t.id, asset: sym, qty: q, have }); qq = have; }
          consumeLots(p, qq);
          const avg = p.spotQty > EPS ? p.cost / p.spotQty : 0;
          const fromSpot = Math.min(qq, p.spotQty), fromStake = qq - fromSpot;
          const c = avg * fromSpot; p.cost -= c; p.feeExpense += c; p.spotQty -= fromSpot; p.stakeQty -= fromStake;
          if (p.spotQty < EPS) { p.spotQty = 0; p.cost = 0; } if (p.stakeQty < EPS) p.stakeQty = 0; p.count++; break;
        }
        case 'transfer': {
          if (!isUSD(sym)) P(sym).count++;
          if (fee > 0) { cash -= fee; usdFees += fee; if (!isUSD(sym)) P(sym).feesUsd += fee; }
          break;
        }
        /* Regla del propietario (25 dic 2026): la app no lleva el conteo del staking. Bloquear o desbloquear no cambia cantidades,
           no aparta monedas y no genera avisos; solo una comisión en dólares, si la hubo, se registra como gasto real. */
        case 'stake':
        case 'unstake': {
          const p = P(sym); p.count++; if (fee) { cash -= fee; usdFees += fee; p.feesUsd += fee; } break;
        }
        case 'deposit':
          /* Con unidades recibidas (qty): la diferencia entre lo pagado sin comisiones y las unidades es tipo de cambio USD/USDT, no comisión. */
          if (isUSD(sym) && q > 0 && tot > 0) { cash += q; deposits += tot; if (fee) usdFees += fee; cashValDiff += q - (tot - fee); break; }
          cash += tot; deposits += tot; if (fee) { cash -= fee; usdFees += fee; } break;
        case 'opening': {
          /* Saldo de apertura tomado de una referencia (capturas): entra con su costo de referencia como capital ya invertido. */
          if (isUSD(sym)) { const units = q || tot, paid = tot > 0 ? tot : units; cash += units; deposits += paid; cashValDiff += units - paid; break; }
          const p = P(sym); const c0 = tot; p.spotQty += q; p.cost += c0; p.boughtUsd += c0; p.buyQty += q; deposits += c0; p.openingQty = (p.openingQty || 0) + q; if (t.costPending) p.costPending = true;
          if (q > 0) p.lots.push({ txId: t.id, date: day(t.date), kind: 'opening', qty: q, remaining: q, unit: c0 / q, source: t.source || '' }); p.count++; break;
        }
        case 'withdraw': {
          if (isUSD(sym)) { cash -= tot; withdrawals += tot; if (fee) { cash -= fee; usdFees += fee; } break; }
          /* Retiro de monedas a una billetera externa: salen al costo promedio, sin resultado realizado. */
          const p = P(sym); const have = p.spotQty + p.stakeQty; let qq = q;
          if (q > have + EPS) { issues.push({ code: 'withdraw_exceeds', id: t.id, asset: sym, qty: q, have }); qq = have; }
          else if (q > have - p.lockedQty + EPS) issues.push({ code: 'sell_locked', id: t.id, asset: sym, qty: q, have: have - p.lockedQty });
          consumeLots(p, qq);
          const avg = p.spotQty > EPS ? p.cost / p.spotQty : 0; const fromSpot = Math.min(qq, p.spotQty), fromStake = qq - fromSpot; const c = avg * fromSpot;
          p.cost -= c; p.spotQty -= fromSpot; p.stakeQty -= fromStake; withdrawals += c; p.withdrawnQty = (p.withdrawnQty || 0) + qq; p.withdrawnCost = (p.withdrawnCost || 0) + c;
          if (p.spotQty < EPS) { p.spotQty = 0; p.cost = 0; } if (p.stakeQty < EPS) p.stakeQty = 0; if (p.lockedQty > p.spotQty + p.stakeQty) p.lockedQty = p.spotQty + p.stakeQty;
          if (fee) { cash -= fee; usdFees += fee; p.feesUsd += fee; } p.count++; break;
        }
        default: issues.push({ code: 'unsupported_type', id: t.id, type: t.type });
      }
      if (cash < minCash - 0.005) { minCash = cash; minCashDate = day(t.date); }
    }
    if (minCash < -0.005) issues.push({ code: 'negative_cash', date: minCashDate, amount: minCash });
    return { pos, cash, deposits, withdrawals, usdFees, cashValDiff, issues, realizedById };
  }

  function priceOf(sym, prices, pos, atDate) {
    const pr = prices && prices[sym];
    if (pr) {
      if (atDate && Array.isArray(pr.history) && pr.history.length) {
        let best = null;
        for (const [d, v] of pr.history) if (day(d) <= atDate && (!best || d > best[0])) best = [d, v];
        if (best) return n(best[1]);
        if (pr.updatedAt && day(pr.updatedAt) <= atDate) return n(pr.price);
        return pos ? pos.lastTxPrice : 0;
      }
      if (!atDate && n(pr.price) > 0) return n(pr.price);
    }
    return pos ? pos.lastTxPrice : 0;
  }

  function compute(state, opts) {
    opts = opts || {};
    const txns = state.txns || [], assets = state.assets || [], prices = state.prices || {};
    const L = ledger(txns, opts.until);
    const out = {}; const syms = new Set(assets.filter(a => !a.archived).map(a => String(a.symbol).toUpperCase()));
    Object.keys(L.pos).forEach(s => { if (!isUSD(s)) syms.add(s); });
    let posValue = 0, cost = 0, unreal = 0, realized = 0, stakeValue = 0, stakingIncome = 0, feeExpense = 0; let pendUnreal = 0, pendCost = 0; const pendSyms = [];
    for (const s of syms) {
      const p = L.pos[s] || blankPos(s); const a = assets.find(x => String(x.symbol).toUpperCase() === s) || {};
      const price = priceOf(s, prices, p, opts.until);
      const qty = p.spotQty + p.stakeQty;
      const spotValue = p.spotQty * price, sv = p.stakeQty * price;
      const u = spotValue - p.cost;
      const goal = n(a.goal);
      out[s] = Object.assign({}, p, {
        name: a.name || s, color: a.color || '', goal, qty, price, hasPrice: !!(prices[s] && n(prices[s].price) > 0),
        priceUpdatedAt: prices[s] ? prices[s].updatedAt : null,
        avg: p.spotQty > EPS ? p.cost / p.spotQty : 0, value: spotValue + sv, spotValue, stakeValue: sv,
        unreal: u, unrealPct: p.cost > EPS ? u / p.cost : 0,
        availQty: Math.max(0, qty - p.lockedQty), rewardQty: p.stakeQty, lotsOpen: p.lots.filter(l => l.remaining > EPS),
        fifoBasisOpen: p.lots.reduce((s2, l) => s2 + l.remaining * l.unit, 0),
        totalPnl: u + p.realized + sv - p.feeExpense, goalPct: goal > 0 ? qty / goal : 0
      });
      posValue += spotValue + sv; cost += p.cost; unreal += u; realized += p.realized; stakeValue += sv;
      if (p.costPending) { pendUnreal += u; pendCost += p.cost; pendSyms.push(s); }
      stakingIncome += p.stakingIncome; feeExpense += p.feeExpense;
    }
    const netContrib = L.deposits - L.withdrawals;
    const equity = posValue + L.cash;
    const totalPnl = equity - netContrib;
    const identity = unreal + realized + stakeValue - feeExpense - L.usdFees + L.cashValDiff;
    const rev = reversedSet(txns);
    return {
      positions: out, cash: L.cash, deposits: L.deposits, withdrawals: L.withdrawals, netContrib,
      posValue, equity, cost, unrealized: unreal, unrealizedPct: cost > EPS ? unreal / cost : 0,
      realized, stakeValue, stakingIncome, feeExpense, usdFees: L.usdFees, cashValDiff: L.cashValDiff,
      totalPnl, returnPct: netContrib > EPS ? totalPnl / netContrib : 0,
      reconcileDiff: totalPnl - identity,
      costPendingSyms: pendSyms, unrealizedVerified: unreal - pendUnreal, unrealizedVerifiedPct: cost - pendCost > EPS ? (unreal - pendUnreal) / (cost - pendCost) : 0, totalPnlVerified: totalPnl - pendUnreal, returnPctVerified: netContrib > EPS ? (totalPnl - pendUnreal) / netContrib : 0,
      pending: txns.filter(t => t.status === 'pending' && t.type !== 'reversal' && !rev.has(t.id)).sort(sortTx),
      reversed: rev, issues: L.issues, realizedById: L.realizedById
    };
  }

  function timeline(state) {
    const txns = effective(state.txns || []);
    const dates = new Set(txns.map(t => day(t.date)));
    for (const s in (state.prices || {})) for (const h of (state.prices[s].history || [])) dates.add(day(h[0]));
    const today = opts_today(state);
    dates.add(today);
    const first = txns.length ? day(txns[0].date) : today;
    return [...dates].filter(d => d && d >= first && d <= today).sort().map(d => {
      const c = compute(state, { until: d === today ? null : d });
      return { date: d, value: c.equity, invested: c.netContrib, cost: c.cost };
    });
  }
  function opts_today(state) { return state.today || localDay(new Date()); }
  function localDay(dt) { const z = x => String(x).padStart(2, '0'); return dt.getFullYear() + '-' + z(dt.getMonth() + 1) + '-' + z(dt.getDate()); }
  function addDays(d, k) { const [y, m, dd] = d.split('-').map(Number); const x = new Date(y, m - 1, dd + k); return localDay(x); }
  function diffDays(a, b) { const p = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); }; return Math.round((p(b) - p(a)) / 864e5); }

  /* Plan Maestro: cumplimiento del presupuesto semanal y la distribución DCA. */
  function planProgress(state, plan, today) {
    today = today || opts_today(state);
    if (!plan) return null;
    const start = plan.start || (plan.year + '-01-01'), end = plan.end || (plan.year + '-12-31');
    const weekly = n(plan.weeklyBudget);
    const totalWeeks = Math.max(1, Math.ceil((diffDays(start, end) + 1) / 7));
    const started = today >= start;
    const weeks = !started ? 0 : Math.min(totalWeeks, Math.floor(diffDays(start, today > end ? end : today) / 7) + 1);
    const weekIdx = weeks ? weeks - 1 : 0;
    const wStart = addDays(start, weekIdx * 7), wEnd = addDays(wStart, 6);
    const spec = new Set((state.assets || []).filter(a => a.kind === 'speculative').map(a => String(a.symbol).toUpperCase()));
    const buys = effective(state.txns || []).filter(t => t.type === 'buy' && !spec.has(String(t.asset).toUpperCase()) && day(t.date) >= start && day(t.date) <= end);
    const spent = buys.reduce((s, t) => s + txTotal(t) + n(t.fee), 0);
    const weekSpent = started ? buys.filter(t => day(t.date) >= wStart && day(t.date) <= wEnd).reduce((s, t) => s + txTotal(t) + n(t.fee), 0) : 0;
    const expected = weeks * weekly, annual = totalWeeks * weekly;
    const al = planAlloc(plan); const by = {};
    for (const t of buys) { const s = String(t.asset).toUpperCase(); by[s] = (by[s] || 0) + txTotal(t) + n(t.fee); }
    const syms = new Set([...Object.keys(al), ...Object.keys(by)]);
    const c = compute(state);
    /* Una asignación a USDT o USD no se compra: se conserva como reserva de liquidez identificada. */
    const rows = [...syms].map(s => {
      const wk = al[s] || 0; const pct = weekly > EPS ? wk / weekly * 100 : 0; const target = weeks * wk; const cashRow = isUSD(s);
      const actual = cashRow ? Math.min(target, Math.max(0, c.cash)) : (by[s] || 0);
      return { sym: s, pct, target, actual, actualPct: spent > EPS && !cashRow ? actual / spent * 100 : 0, compliance: target > EPS ? actual / target : 0, weekTarget: wk, reserve: cashRow };
    }).sort((a, b) => b.weekTarget - a.weekTarget);
    const allocSum = Object.values(al).reduce((s, v) => s + n(v), 0);
    return { start, end, weekly, totalWeeks, weeks, wStart, wEnd, spent, weekSpent, expected, annual, compliance: expected > EPS ? spent / expected : 0, rows, allocSum, reserveTarget: n(plan.reserve), cash: c.cash, reserveOk: c.cash >= n(plan.reserve) };
  }

  /* Auditoría: incidencias que alguien debe revisar. */
  function audit(state, today) {
    today = today || opts_today(state);
    const txns = state.txns || []; const c = compute(state); const f = [];
    const known = new Set((state.assets || []).map(a => String(a.symbol).toUpperCase()));
    for (const i of c.issues) f.push(Object.assign({ level: 'high' }, i));
    for (const t of c.pending) { const age = diffDays(day(t.date), today); if (age > 3) f.push({ level: 'med', code: 'pending_old', id: t.id, days: age }); }
    const live = txns.filter(t => t.type !== 'reversal' && !c.reversed.has(t.id));
    const seen = {};
    for (const t of live) {
      if (t.source === 'muse' && !(t.evidence && (t.evidence.hash || t.evidence.subject))) f.push({ level: 'med', code: 'no_evidence', id: t.id });
      if (CRYPTO_TYPES.includes(t.type) && !isUSD(t.asset) && !known.has(String(t.asset).toUpperCase())) f.push({ level: 'med', code: 'unknown_asset', id: t.id, asset: t.asset });
      if ((t.type === 'buy' || t.type === 'sell') && n(t.total) > 0 && n(t.price) > 0) {
        const calc = n(t.qty) * n(t.price); if (Math.abs(calc - n(t.total)) > Math.max(0.01, n(t.total) * 0.01)) f.push({ level: 'low', code: 'total_mismatch', id: t.id, calc, total: n(t.total) });
      }
      if (n(t.qty) < 0 || n(t.total) < 0 || n(t.fee) < 0) f.push({ level: 'high', code: 'negative_value', id: t.id });
      const fp = fingerprint(t); const rk = cleanRef(t.ref); if (seen[fp] && !(rk && seen[fp].ref && seen[fp].ref !== rk)) f.push({ level: 'med', code: 'dup_suspect', id: t.id, other: seen[fp].id }); else if (!seen[fp]) seen[fp] = { id: t.id, ref: rk };
    }
    for (const s in c.positions) { const p = c.positions[s]; if (p.qty > EPS && !p.hasPrice) f.push({ level: 'low', code: 'missing_price', asset: s }); if (p.costPending) f.push({ level: 'med', code: 'opening_cost_pending', asset: s });
      const lotQty = (p.lots || []).reduce((a, l) => a + l.remaining, 0); if (Math.abs(lotQty - p.qty) > 1e-6 * Math.max(1, p.qty)) f.push({ level: 'high', code: 'lots_mismatch', asset: s, amount: lotQty - p.qty }); }
    if (Math.abs(c.reconcileDiff) > 0.01) f.push({ level: 'high', code: 'reconcile', amount: c.reconcileDiff });
    if (state.plans) {
      const R = reserves(state, today); for (const s in R.byAsset) if (R.byAsset[s].balance < -0.005) f.push({ level: 'med', code: 'reserve_negative', asset: s, amount: R.byAsset[s].balance });
      const L = liquidity(state, today); if (L.over) f.push({ level: 'high', code: 'reserves_exceed_cash', amount: L.assigned - L.cash });
    }
    for (const d of liveList(state.distributions)) { const sum = Object.values(d.parts || {}).reduce((a, v) => a + n(v), 0); if (Math.abs(sum - n(d.amount)) > 0.005) f.push({ level: 'high', code: 'distribution_mismatch', id: d.id }); if (n(d.amount) <= 0) f.push({ level: 'high', code: 'distribution_nonpositive', id: d.id }); }
    const snap = latestSnapshot(state); if (snap) for (const r of reconcileSnapshot(state, snap).rows) if (r.status === 'diff') f.push({ level: 'med', code: 'snapshot_diff', asset: r.sym, id: snap.id, units: r.diff });
    return f;
  }

  /* Conciliación contra una referencia (capturas de la app del exchange): nunca corrige, solo compara. */
  function latestSnapshot(state) { return liveList(state.snapshots).sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.id).localeCompare(String(a.id)))[0] || null; }
  function reconcileSnapshot(state, snap) {
    const d = day(snap.date); const c = compute(state, { until: d }); const items = snap.items || {}; const rows = [];
    const syms = new Set(Object.keys(items).map(x => x.toUpperCase()));
    for (const s in c.positions) if (c.positions[s].qty > EPS) syms.add(s);
    for (const s of [...syms].sort()) {
      const it = items[s] || items[s.toLowerCase()] || null; const p = c.positions[s] || { qty: 0, avg: 0, cost: 0 };
      if (isUSD(s)) continue;
      if (!it || it.qty === '' || it.qty == null) { rows.push({ sym: s, calc: p.qty, ref: null, diff: null, status: 'missing' }); continue; }
      const ref = n(it.qty), diff = ref - p.qty; const tol = Math.max(1e-6, Math.abs(ref) * 1e-9);
      const row = { sym: s, calc: p.qty, ref, diff, status: Math.abs(diff) <= tol ? 'ok' : 'diff' };
      if (n(it.price) > 0) { row.theoretical = ref * n(it.price); if (n(it.value) > 0) row.valueDiff = n(it.value) - row.theoretical; }
      if (n(it.avg) > 0) { row.avgApp = n(it.avg); row.avgCalc = p.avg; row.avgDiff = n(it.avg) - p.avg; }
      rows.push(row);
    }
    let cash = null; const cu = items.USDT || items.USD; if (cu && cu.qty !== '' && cu.qty != null) { const diff = n(cu.qty) - c.cash; cash = { calc: c.cash, ref: n(cu.qty), diff, status: Math.abs(diff) <= 0.005 ? 'ok' : 'diff' }; }
    return { date: d, rows, cash, ok: rows.filter(r => r.status === 'ok').length, diffs: rows.filter(r => r.status === 'diff').length, missing: rows.filter(r => r.status === 'missing').length };
  }

  /* Meta de acumulación con horizonte (año). */
  function goalStatus(qty, asset, today) {
    const goal = n(asset && asset.goal); if (!(goal > 0)) return { status: 'none' };
    const year = n(asset.goalYear) || null; const remaining = Math.max(0, goal - qty);
    const status = qty > goal + EPS ? 'exceeded' : Math.abs(qty - goal) <= EPS ? 'reached' : 'pending';
    let weeksLeft = null, perWeek = null;
    if (year) { const end = year + '-12-31'; const dd = diffDays(today, end); weeksLeft = dd >= 0 ? Math.max(1, Math.ceil((dd + 1) / 7)) : 0; perWeek = weeksLeft > 0 ? remaining / weeksLeft : null; }
    return { goal, year, qty, pct: qty / goal, remaining, status, weeksLeft, perWeek, late: !!year && weeksLeft === 0 && remaining > EPS };
  }

  /* Valida un movimiento antes de guardarlo. Devuelve lista de errores (códigos). */
  function validate(t) {
    const e = [];
    if (!TYPES.includes(t.type)) e.push('type');
    if (!/^\d{4}-\d{2}-\d{2}/.test(String(t.date || ''))) e.push('date');
    if (t.type === 'reversal') { if (!t.reversalOf) e.push('reversalOf'); return e; }
    if (['buy', 'sell', 'staking', 'stake', 'unstake'].includes(t.type)) { if (isUSD(t.asset)) e.push('asset'); if (!(n(t.qty) > 0)) e.push('qty'); }
    if (['buy', 'sell'].includes(t.type) && !(txTotal(t) > 0)) e.push('total');
    if (t.type === 'opening' && !(n(t.qty) > 0)) e.push('qty');
    if (t.type === 'deposit' && !(n(t.total) > 0)) e.push('total');
    if (t.type === 'withdraw') { if (isUSD(t.asset)) { if (!(n(t.total) > 0)) e.push('total'); } else if (!(n(t.qty) > 0)) e.push('qty'); }
    if (t.type === 'fee' && !isUSD(t.asset) && !(n(t.qty) > 0)) e.push('qty');
    if (!['pending', 'confirmed'].includes(t.status)) e.push('status');
    return e;
  }

  /* CSV: plantilla para el libro de Excel. */
  const CSV_HEAD = ['fecha', 'tipo', 'moneda', 'cantidad', 'precio_usd', 'total_usd', 'comision_usd', 'estado', 'referencia', 'nota', 'estrategia'];
  const TYPE_ES = { buy: 'compra', sell: 'venta', deposit: 'deposito', withdraw: 'retiro', transfer: 'transferencia', fee: 'comision', staking: 'staking', reversal: 'reversion', stake: 'bloquear_staking', unstake: 'desbloquear_staking' };
  const deacc = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const TYPE_IN = Object.assign({}, ...Object.entries(TYPE_ES).map(([k, v]) => ({ [v]: k, [k]: k })), {
    comprar: 'buy', compras: 'buy', vender: 'sell', ventas: 'sell', aporte: 'deposit', aportacion: 'deposit', deposit: 'deposit', retirar: 'withdraw', withdrawal: 'withdraw',
    transferir: 'transfer', comisiones: 'fee', recompensa: 'staking', 'recompensa staking': 'staking', reward: 'staking', 'bloquear staking': 'stake', 'desbloquear staking': 'unstake', stake: 'stake', unstake: 'unstake' });
  const HEAD_IN = { date: 'fecha', dia: 'fecha', type: 'tipo', operacion: 'tipo', movimiento: 'tipo', asset: 'moneda', coin: 'moneda', activo: 'moneda', cripto: 'moneda', criptomoneda: 'moneda', simbolo: 'moneda', symbol: 'moneda',
    qty: 'cantidad', quantity: 'cantidad', unidades: 'cantidad', amount: 'cantidad', price: 'precio_usd', price_usd: 'precio_usd', precio: 'precio_usd', precio_unitario: 'precio_usd', precio_de_compra: 'precio_usd',
    total: 'total_usd', importe: 'total_usd', monto: 'total_usd', monto_usd: 'total_usd', importe_usd: 'total_usd', inversion: 'total_usd', fee: 'comision_usd', fee_usd: 'comision_usd', comision: 'comision_usd', comisiones: 'comision_usd',
    status: 'estado', ref: 'referencia', reference: 'referencia', orden: 'referencia', id_orden: 'referencia', order_id: 'referencia', note: 'nota', notas: 'nota', comentario: 'nota', comentarios: 'nota',
    strategy: 'estrategia', fecha_operacion: 'fecha', fecha_de_operacion: 'fecha', importe_bruto: 'bruto', comision_trading: 'comision_usd', 'comision_tarjeta/otros': 'comision2', comision_tarjeta: 'comision2',
    'costo_total_/_ingreso_total': 'costo_total', costo_total: 'costo_total', id_transaccion: 'referencia', id: 'referencia', transaction_id: 'referencia', 'fuente_/_comprobante': 'fuente', fuente: 'fuente', comprobante: 'fuente',
    metodo_de_pago: 'metodo', metodo: 'metodo', payment_method: 'metodo' };
  /* Fila de encabezados: la primera que tiene tipo y activo o moneda (el Historial trae títulos arriba). */
  function findHeaderRow(rows) {
    for (let i = 0; i < Math.min((rows || []).length, 30); i++) {
      const h = (rows[i] || []).map(c => { const k = deacc(c).replace(/\(.*?\)/g, '').trim().replace(/[\s.]+/g, '_'); return HEAD_IN[k] || k; });
      if (h.includes('tipo') && (h.includes('moneda') || h.includes('fecha'))) return i;
    }
    return 0;
  }
  function normDate(v) {
    const x = String(v || '').trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(x)) return x.slice(0, 10);
    let m = x.match(/^(\d{4})[\/.](\d{1,2})[\/.](\d{1,2})$/); if (m) return m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0');
    m = x.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
    if (m) { let a = +m[1], b = +m[2]; if (a > 12 && b <= 12) [a, b] = [b, a]; return m[3] + '-' + String(a).padStart(2, '0') + '-' + String(b).padStart(2, '0'); }
    if (/^\d{5}(\.\d+)?$/.test(x)) { const serial = Math.floor(+x); if (serial > 30000 && serial < 80000) { const d = new Date(Date.UTC(1899, 11, 30) + serial * 864e5); return d.toISOString().slice(0, 10); } }
    return x;
  }
  function tranches(amount, tiers) { const w = {}; (tiers || []).forEach((p, i) => { if (n(p) > 0) w['t' + i] = n(p); }); const sp = splitCents(amount, w); return Object.keys(w).map(k => sp[k] || 0); }
  function csvCell(v) { const s = v == null ? '' : String(v); return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
  function toCSV(txns) {
    const rows = [CSV_HEAD.join(',')];
    for (const t of txns.slice().sort(sortTx)) rows.push([day(t.date), TYPE_ES[t.type] || t.type, t.asset || 'USD', t.qty ?? '', t.price ?? '', t.total ?? '', t.fee ?? '', t.status === 'pending' ? 'pendiente' : 'confirmado', t.ref || '', t.note || '', t.strategy || ''].map(csvCell).join(','));
    return rows.join('\n');
  }
  function parseCSVText(text) {
    const out = []; let row = [], cell = '', q = false;
    const sep = (text.split('\n')[0].match(/;/g) || []).length > (text.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
      else if (ch === '"') q = true;
      else if (ch === sep) { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); out.push(row); row = []; cell = ''; }
      else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); out.push(row); }
    return out.filter(r => r.some(c => c.trim() !== ''));
  }
  function fromCSV(text) {
    const all = parseCSVText(String(text || '').replace(/^\uFEFF/, ''));
    if (!all.length) return { txns: [], errors: [{ line: 0, code: 'empty' }] };
    const hi = findHeaderRow(all); const rows = all.slice(hi);
    const head = rows[0].map(h => { const k = deacc(h).replace(/\(.*?\)/g, '').trim().replace(/[\s.]+/g, '_'); return HEAD_IN[k] || k; });
    const missing = ['fecha', 'tipo'].filter(h => !head.includes(h));
    if (missing.length) return { txns: [], errors: [{ line: 1, code: 'headers', missing }] };
    const txns = [], errors = [], skipped = [], seenRef = new Set();
    rows.slice(1).forEach((r, i) => {
      const o = {}; head.forEach((h, j) => o[h] = (r[j] || '').trim());
      if (!Object.values(o).some(v => v !== '')) return;
      const st = deacc(o.estado);
      if (/^(anulad|rechazad|cancelad|descartad|void|cancel|reject)/.test(st)) { skipped.push({ line: i + 2 + hi, code: 'skipped_status', fields: [o.estado] }); return; }
      const t = {
        type: TYPE_IN[deacc(o.tipo)] || TYPE_IN[deacc(o.tipo).replace(/_/g, ' ')] || deacc(o.tipo), asset: (o.moneda || 'USD').toUpperCase(),
        qty: n(o.cantidad), price: n(o.precio_usd), total: n(o.total_usd), fee: r2(n(o.comision_usd) + n(o.comision2)), date: o.fecha,
        status: (st.startsWith('pend')) ? 'pending' : 'confirmed', ref: o.referencia || '', note: o.nota || '', source: 'import'
      };
      const metodo = deacc(o.metodo), ref = String(o.referencia || ''); const swap = /intercambio|swap|convert/.test(metodo) || /-(salida|entrada)$/i.test(ref);
      if (!t.total && n(o.bruto) > 0) t.total = n(o.bruto);
      if (!t.total && n(o.costo_total) !== 0 && ['buy', 'sell'].includes(t.type)) t.total = r2(t.type === 'buy' ? Math.abs(n(o.costo_total)) - t.fee : Math.abs(n(o.costo_total)) + t.fee);
      if (!t.total && t.qty && t.price && ['buy', 'sell'].includes(t.type)) t.total = r2(t.qty * t.price);
      if (t.fee <= 0) delete t.fee;
      if (t.type === 'buy' && /mastercard|visa|tarjeta|card/.test(metodo) && !/sin tarjeta|no card/.test(metodo)) t.funding = 'external';
      if (isUSD(t.asset) && t.type === 'buy') {
        if (swap) { skipped.push({ line: i + 2 + hi, code: 'swap_cash_leg', fields: [ref] }); return; }
        const paid = n(o.costo_total) > 0 ? Math.abs(n(o.costo_total)) : r2(n(t.total) + n(t.fee)); const got = n(t.qty) > 0 ? n(t.qty) : r2(n(t.total));
        /* Comisiones = las del comprobante (trading + tarjeta). La diferencia restante es el tipo de cambio USD/USDT: va como diferencia de valoración, no como comisión. */
        const feeDoc = n(t.fee); t.type = 'deposit'; t.total = r2(paid); if (n(t.qty) > 0 && feeDoc > 0) { t.qty = got; t.fee = r2(feeDoc); } else { t.fee = r2(Math.max(0, paid - got)); delete t.qty; } if (!(t.fee > 0)) delete t.fee; delete t.funding; delete t.price;
      }
      if (isUSD(t.asset) && t.type === 'sell') { if (swap) { skipped.push({ line: i + 2 + hi, code: 'swap_cash_leg', fields: [ref] }); return; } t.type = 'withdraw'; delete t.qty; delete t.price; }
      if (t.type === 'withdraw' && !isUSD(t.asset)) { delete t.total; delete t.price; }
      if (swap) t.note = (t.note ? t.note + ' · ' : '') + 'Intercambio ' + ref.replace(/-(salida|entrada)$/i, '');
      if (o.fuente) t.evidence = { source: String(o.fuente).slice(0, 120) };
      if (o.estrategia) t.strategy = o.estrategia.toLowerCase();
      { const tm = String(o.fecha || '').match(/[T ](\d{1,2}:\d{2}(?::\d{2})?)/); if (tm) t.time = tm[1].padStart(tm[1].length === 4 || tm[1].length === 7 ? tm[1].length + 1 : tm[1].length, '0'); }
      t.date = normDate(t.date);
      const e = validate(t);
      const rk = cleanRef(t.ref);
      if (e.length) errors.push({ line: i + 2 + hi, code: 'invalid', fields: e }); else if (rk && seenRef.has(rk)) skipped.push({ line: i + 2 + hi, code: 'dup_ref', fields: [t.ref] }); else { if (rk) seenRef.add(rk); t.id = importKey(t); txns.push(t); }
    });
    return { txns, errors, skipped };
  }


  /* ---------- Asignaciones del plan (USD por semana y moneda) ---------- */
  function planAlloc(plan) {
    const out = {}; if (!plan) return out;
    if (plan.alloc && Object.keys(plan.alloc).length) { for (const k in plan.alloc) out[String(k).toUpperCase()] = n(plan.alloc[k]); return out; }
    const w = n(plan.weeklyBudget); for (const k in (plan.allocation || {})) out[String(k).toUpperCase()] = r2(w * n(plan.allocation[k]) / 100);
    return out;
  }
  function plansList(state) { const p = state.plans || {}; return (Array.isArray(p) ? p : Object.values(p)).filter(x => x && !x.archived); }
  function planRange(plan) { return { start: plan.start || (plan.year + '-01-01'), end: plan.end || (plan.year + '-12-31') }; }
  function weeksStarted(plan, today) {
    const { start, end } = planRange(plan); if (today < start) return [];
    const out = []; for (let d = start; d <= end && d <= today; d = addDays(d, 7)) out.push(d); return out;
  }
  function liveList(list) { const arr = Array.isArray(list) ? list : Object.values(list || {}); return arr.filter(x => x && x.status !== 'reversed' && x.status !== 'pending' && !x.voided); }

  /* Reparte un beneficio en partes exactas (centavos). El residuo va a la parte mayor. */
  /* Reparto al centavo por restos mayores: cada parte = floor(monto × peso) y los centavos sobrantes van a los restos más grandes. La suma es exacta. */
  function splitExact(amount, weights) {
    const keys = Object.keys(weights).filter(k => n(weights[k]) > 0).sort(); const tot = keys.reduce((s, k) => s + n(weights[k]), 0);
    const cents = Math.round(n(amount) * 100); const out = {}; if (!keys.length || tot <= 0 || cents <= 0) return out;
    const raw = keys.map(k => ({ k, v: cents * n(weights[k]) / tot })); let used = 0; raw.forEach(r => { out[r.k] = Math.floor(r.v + 1e-9); used += out[r.k]; });
    raw.sort((a, b) => (b.v - Math.floor(b.v + 1e-9)) - (a.v - Math.floor(a.v + 1e-9)) || n(weights[b.k]) - n(weights[a.k]) || (a.k < b.k ? -1 : 1));
    for (let i = 0; used < cents; i = (i + 1) % raw.length) { out[raw[i].k]++; used++; }
    for (const k in out) out[k] = out[k] / 100; return out;
  }
  function reserveMode(plan) { return plan && (plan.reserveMode === 'cash' || plan.reserveMode === 'weekly') ? plan.reserveMode : (plan && plan.openingDate ? 'cash' : 'weekly'); }
  function splitCents(amount, weights) {
    const keys = Object.keys(weights).filter(k => n(weights[k]) > 0); const tot = keys.reduce((s, k) => s + n(weights[k]), 0);
    const cents = Math.round(n(amount) * 100); const out = {}; if (!keys.length || tot <= 0 || cents <= 0) return out;
    let used = 0; keys.forEach(k => { out[k] = Math.floor(cents * n(weights[k]) / tot); used += out[k]; });
    const order = keys.slice().sort((a, b) => n(weights[b]) - n(weights[a]) || (a < b ? -1 : 1));
    for (let i = 0; used < cents; i = (i + 1) % order.length) { out[order[i]]++; used++; }
    for (const k in out) out[k] = out[k] / 100; return out;
  }
  function distributeProfit(amount, strategy, plan, assets) {
    if (!(n(amount) > 0)) return {};
    const d = (strategy && strategy.distribution) || { reinvest: 40, expansion: 20, reserves: 40 };
    const top = splitCents(amount, { REINVEST: n(d.reinvest), EXPANSION: n(d.expansion), RESERVES: n(d.reserves) });
    const parts = {}; if (top.REINVEST) parts[(strategy && strategy.asset || 'PEPE').toUpperCase()] = top.REINVEST; if (top.EXPANSION) parts.EXPANSION = top.EXPANSION;
    if (top.RESERVES) {
      const acc = new Set((assets || []).filter(a => !a.archived && (a.kind || 'accumulation') === 'accumulation').map(a => String(a.symbol).toUpperCase()));
      const w = {}; const al = planAlloc(plan); for (const k in al) if (acc.has(k)) w[k] = al[k];
      if (!Object.keys(w).length) acc.forEach(k => w[k] = 1);
      Object.assign(parts, splitCents(top.RESERVES, w));
    }
    return parts;
  }

  /* ---------- Reservas individuales (asignaciones contables, no saldo nuevo) ---------- */
  function reserves(state, today) {
    today = today || opts_today(state);
    const assets = state.assets || []; const out = {};
    const acc = assets.filter(a => (a.kind || 'accumulation') === 'accumulation');
    const R = s => (out[s] = out[s] || { sym: s, weekly: 0, allocTotal: 0, pepeTotal: 0, stratTotal: 0, salesTotal: 0, adjust: 0, usedBuys: 0, fees: 0, balance: 0, moves: [] });
    acc.forEach(a => R(String(a.symbol).toUpperCase()));
    const plans = plansList(state); let resStart = null;
    for (const p of plans) for (const s in planAlloc(p)) if (isUSD(s)) { R(s).cashReserve = true; }
    const cashPlans = []; let kept = 0, keptPct = 0; const keptMoves = [];
    for (const p of plans) {
      if (p.autoAllocate === false) continue;
      const al = planAlloc(p); const ws = weeksStarted(p, today); const { start, end } = planRange(p);
      if (!resStart || start < resStart) resStart = start;
      const cashMode = reserveMode(p) === 'cash'; if (cashMode) cashPlans.push(p);
      for (const s in al) { if (!out[s]) continue; if (today >= start && today <= end) out[s].weekly = al[s];
        if (cashMode) continue; /* modo «todo el USDT»: no se asignan semanas virtuales, se reparte el efectivo real */
        for (const w of ws) { out[s].allocTotal += al[s]; out[s].moves.push({ date: w, kind: 'allocation', amount: al[s], ref: 'plan-' + p.year }); } }
    }
    /* 0.9.3 · Modo «todo el USDT» (decisión del propietario, 2-ene-2027): el USDT que había al empezar el plan y cada aportación
       posterior en USD/USDT se reparten entre las reservas con los porcentajes del plan (al centavo, sin sobrante). */
    if (cashPlans.length) {
      cashPlans.sort((a, b) => planRange(a).start < planRange(b).start ? -1 : 1);
      const first = cashPlans[0], fStart = planRange(first).start;
      const planOn = d => { let hit = null; for (const p of cashPlans) { const r = planRange(p); if (d >= r.start && d <= r.end) return p; if (r.start <= d) hit = p; } return hit || first; };
      /* Regla del plan (decisión del propietario, 2-ene-2027): el reservePct del plan (30 %) de cada entrada de USDT queda guardado sin tocar; solo el resto se reparte. */
      const spread = (amount, p, date, kind, ref) => { if (!(Math.abs(amount) > 0.004)) return; const w = {}; const al = planAlloc(p); for (const k in al) if (out[k] && al[k] > 0) w[k] = al[k];
        const sg = amount < 0 ? -1 : 1; const cents = Math.round(Math.abs(amount) * 100); const pct = Math.min(100, Math.max(0, n(p.reservePct))); if (pct > keptPct) keptPct = pct;
        const keepC = Math.round(cents * pct / 100); if (keepC) { kept += sg * keepC / 100; keptMoves.push({ date, kind, amount: r2(sg * keepC / 100), ref, pct }); }
        const parts = splitExact((cents - keepC) / 100, w); for (const k in parts) { out[k].allocTotal += sg * parts[k]; out[k].moves.push({ date, kind, amount: r2(sg * parts[k]), ref }); } };
      if (today >= fStart) spread(compute(state, { until: addDays(fStart, -1) }).cash, first, fStart, 'opening_cash', 'plan-' + first.year);
      for (const t of effective(state.txns || [])) { const d = day(t.date); if (d < fStart || d > today) continue; const sym = String(t.asset || 'USD').toUpperCase(); const q = n(t.qty), tot = n(t.total), fee = n(t.fee);
        if (t.type === 'deposit') spread(isUSD(sym) && q > 0 && tot > 0 ? q : tot - fee, planOn(d), d, 'contribution', t.id);
        else if (t.type === 'withdraw' && isUSD(sym)) spread(-(tot + fee), planOn(d), d, 'withdrawal', t.id); }
    }
    for (const d of liveList(state.distributions)) { if (day(d.date) > today) continue; /* Fase 2: lo futuro no cuenta en la reserva a una fecha */
      const kind = String(d.strategy || '').toLowerCase() === 'pepe' ? 'pepe_profit' : 'strategy_profit';
      for (const s in (d.parts || {})) { const o = out[String(s).toUpperCase()]; if (!o) continue; const v = n(d.parts[s]);
        if (kind === 'pepe_profit') o.pepeTotal += v; else o.stratTotal += v; o.moves.push({ date: day(d.date), kind, amount: v, ref: d.id }); }
    }
    for (const m of liveList(state.reserveMoves)) { if (day(m.date) > today) continue; const o = out[String(m.asset).toUpperCase()]; if (!o) continue; o.adjust += n(m.amount); o.moves.push({ date: day(m.date), kind: m.kind || 'adjust', amount: n(m.amount), ref: m.id, note: m.note }); }
    for (const t of effective(state.txns || [])) {
      /* Fase 2: lo que deja la venta de una moneda vuelve a la reserva de esa misma moneda (salvo proceedsTo distinto). */
      if (t.type === 'sell') { const o = out[String(t.asset).toUpperCase()]; if (!o || (resStart && day(t.date) < resStart) || (t.proceedsTo && t.proceedsTo !== 'asset')) continue;
        const tot = txTotal(t), fee = n(t.fee); o.salesTotal += tot; o.fees += fee; o.moves.push({ date: day(t.date), kind: 'sale', amount: tot, ref: t.id }); if (fee) o.moves.push({ date: day(t.date), kind: 'fee', amount: -fee, ref: t.id }); continue; }
      if (t.type !== 'buy' || t.funding === 'external') continue; const o = out[String(t.asset).toUpperCase()]; if (!o) continue;
      if (resStart && day(t.date) < resStart) continue;
      const tot = txTotal(t), fee = n(t.fee); o.usedBuys += tot; o.fees += fee;
      o.moves.push({ date: day(t.date), kind: 'buy', amount: -tot, ref: t.id }); if (fee) o.moves.push({ date: day(t.date), kind: 'fee', amount: -fee, ref: t.id });
    }
    let total = 0;
    for (const s in out) { const o = out[s]; o.balance = r2(o.allocTotal + o.pepeTotal + o.stratTotal + o.salesTotal + o.adjust - o.usedBuys - o.fees);
      const spent = o.usedBuys + o.fees; o.unusedContrib = r2(Math.max(0, Math.min(o.balance, o.allocTotal + o.adjust - spent))); o.fromProfits = r2(Math.max(0, o.balance - o.unusedContrib)); o.capitalUsed = r2(o.usedBuys);
      o.moves.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0); total += Math.max(0, o.balance); }
    return { byAsset: out, total: r2(total), start: resStart, kept: r2(kept), keptPct, keptMoves };
  }

  /* Capital autorizado: depende del último análisis (comprar/esperar/suspender) y de la configuración del activo. */
  function latestAnalysis(state, sym) {
    const list = liveList(state.analysis).filter(a => String(a.asset).toUpperCase() === sym);
    list.sort((a, b) => String(a.at) < String(b.at) ? 1 : -1); return list[0] || null;
  }
  function authorized(available, analysis, asset) {
    const av = Math.max(0, n(available));
    if (!analysis) { const pct = n(asset && asset.maxEntryPct) || 0; return { amount: r2(av * pct / 100), basis: 'config', pct }; }
    if (analysis.status !== 'buy' || analysis.pendingConfirmation) return { amount: 0, basis: analysis.pendingConfirmation ? 'pending' : analysis.status, pct: 0 };
    if (n(analysis.recAmount) > 0) return { amount: r2(Math.min(av, n(analysis.recAmount))), basis: 'analysis', pct: av > 0 ? Math.min(100, n(analysis.recAmount) / av * 100) : 0 };
    const pct = n(analysis.recPct) || n(asset && asset.maxEntryPct) || 0; return { amount: r2(av * pct / 100), basis: 'analysis', pct };
  }

  /* ---------- Estrategias especulativas (PEPE y futuras) ---------- */
  function strategyStats(state, strat, today) {
    today = today || opts_today(state);
    const sym = String(strat.asset || 'PEPE').toUpperCase(); const c = compute(state); const p = c.positions[sym] || { qty: 0, cost: 0, avg: 0, unreal: 0, unrealPct: 0, realized: 0, price: 0, value: 0 };
    const realizedAll = p.realized;
    const cycleStart = strat.cycleStart || null;
    const tx = effective(state.txns || []).filter(t => String(t.asset).toUpperCase() === sym);
    const inCycle = tx.filter(t => !cycleStart || day(t.date) >= cycleStart);
    let gains = 0, losses = 0; for (const t of tx) if (t.type === 'sell') { const v = c.realizedById[t.id] || 0; if (v >= 0) gains += v; else losses += v; }
    const dists = liveList(state.distributions).filter(d => String(d.strategy || '').toLowerCase() === String(strat.id || '').toLowerCase());
    const distributed = dists.reduce((s, d) => s + n(d.amount), 0);
    const outflow = dists.reduce((s, d) => s + Object.entries(d.parts || {}).filter(([k]) => k.toUpperCase() !== sym).reduce((x, [, v]) => x + n(v), 0), 0);
    const operating = n(strat.capital) + realizedAll - outflow;
    const committed = p.cost; const available = operating - committed;
    let maxGain = null, maxLoss = null;
    const hist = ((state.prices || {})[sym] || {}).history || [];
    const pts = hist.filter(h => !cycleStart || day(h[0]) >= cycleStart).map(h => day(h[0]));
    for (const d of pts) { const cc = compute(state, { until: d }).positions[sym]; if (!cc || cc.qty <= EPS) continue; const pl = cc.spotValue + cc.stakeValue - cc.cost;
      if (maxGain === null || pl > maxGain.v) maxGain = { v: pl, date: d }; if (maxLoss === null || pl < maxLoss.v) maxLoss = { v: pl, date: d }; }
    if (p.qty > EPS) { const pl = p.unreal; if (maxGain === null || pl > maxGain.v) maxGain = { v: pl, date: today }; if (maxLoss === null || pl < maxLoss.v) maxLoss = { v: pl, date: today }; }
    const firstEntry = inCycle.find(t => t.type === 'buy'); const startD = cycleStart || (firstEntry && day(firstEntry.date)) || null;
    const days = startD ? diffDays(startD, today) : 0; const reviewDays = n(strat.reviewDays) || 90;
    const nextReview = startD ? addDays(startD, reviewDays * Math.max(1, Math.ceil((days + 1) / reviewDays))) : null;
    const reviewDue = !!startD && days >= reviewDays && !(strat.lastReview && diffDays(strat.lastReview, today) < reviewDays);
    return { sym, qty: p.qty, avg: p.avg, price: p.price, value: p.value, unreal: p.unreal, unrealPct: p.unrealPct, realized: realizedAll, gains, losses,
      capital: n(strat.capital), operating, committed, available, entries: inCycle.filter(t => t.type === 'buy').length, trades: tx.slice().reverse(),
      maxGain, maxLoss, startD, days, reviewDays, nextReview, reviewDue, distributed, undistributed: realizedAll - distributed, outflow, dists };
  }
  function expansionFund(state) {
    let v = 0; for (const d of liveList(state.distributions)) v += n((d.parts || {}).EXPANSION);
    for (const m of liveList(state.reserveMoves)) if (String(m.asset).toUpperCase() === 'EXPANSION') v += n(m.amount); return r2(v);
  }
  /* Vista de liquidez: el saldo real se reparte en asignaciones, nunca se suma dos veces. */
  function liquidity(state, today) {
    const c = compute(state); const R = reserves(state, today); const exp = expansionFund(state);
    const strats = (Array.isArray(state.strategies) ? state.strategies : Object.values(state.strategies || {})).filter(s => s && !s.archived);
    let stratCash = 0; for (const s of strats) stratCash += Math.max(0, strategyStats(state, s, today).available);
    const kept = R.kept || 0; const assigned = R.total + kept + exp + stratCash; return { cash: c.cash, reserves: R.total, kept, keptPct: R.keptPct || 0, expansion: exp, strategies: stratCash, assigned, unassigned: c.cash - assigned, over: assigned > c.cash + 0.005 };
  }

  /* ---------- Simulador (no escribe nada) ---------- */
  function simulate(o) {
    const avail = Math.max(0, n(o.available)), price = n(o.price), feeRate = n(o.feeRate) / 100;
    /* Fase 2: importes y porcentajes inválidos no simulan nada (ni negativos, ni cero, ni más del 100 %, ni comisión fuera de 0–100 %). */
    const rawV = Number(o.value), rawF = o.feeRate == null || o.feeRate === '' ? 0 : Number(o.feeRate);
    const error = !isFinite(rawV) || rawV <= 0 ? 'invalid_amount' : (o.mode === 'pct' && rawV > 100) ? 'pct_over_100' : (!isFinite(rawF) || rawF < 0 || rawF >= 100) ? 'invalid_fee' : '';
    if (error) return { error, amount: 0, fee: 0, coins: 0, newQty: n(o.qty), newAvg: n(o.spotQty != null ? o.spotQty : o.qty) > EPS ? n(o.cost) / n(o.spotQty != null ? o.spotQty : o.qty) : 0, avgBefore: n(o.spotQty != null ? o.spotQty : o.qty) > EPS ? n(o.cost) / n(o.spotQty != null ? o.spotQty : o.qty) : 0, remaining: avail, pctUsed: 0, pctKept: 100, exceeds: false, goalBefore: n(o.goal) > 0 ? n(o.qty) / n(o.goal) : 0, goalAfter: n(o.goal) > 0 ? n(o.qty) / n(o.goal) : 0, weightBefore: 0, weightAfter: 0 };
    let amount = o.mode === 'pct' ? avail * n(o.value) / 100 : n(o.value); amount = r2(amount);
    const fee = r2(amount * feeRate); const coins = price > 0 ? (amount - fee) / price : 0;
    const qty = n(o.qty), spotQty = n(o.spotQty != null ? o.spotQty : o.qty), cost = n(o.cost);
    const newQty = qty + coins, newAvg = (spotQty + coins) > EPS ? (cost + amount) / (spotQty + coins) : 0;
    const mkt = n(o.marketPrice || price); const value = n(o.value0 != null ? o.value0 : qty * mkt); const port = n(o.portfolioValue);
    const add = coins * mkt;
    return { amount, fee, coins, newQty, newAvg, avgBefore: spotQty > EPS ? cost / spotQty : 0, remaining: r2(avail - amount), pctUsed: o.mode === 'pct' ? n(o.value) : avail > 0 ? amount / avail * 100 : 0, pctKept: o.mode === 'pct' ? 100 - n(o.value) : avail > 0 ? (avail - amount) / avail * 100 : 0,
      exceeds: amount > avail + 0.001, error: amount > avail + 0.001 ? 'insufficient' : !(price > 0) ? 'no_price' : '', goalBefore: n(o.goal) > 0 ? qty / n(o.goal) : 0, goalAfter: n(o.goal) > 0 ? newQty / n(o.goal) : 0,
      weightBefore: port > EPS ? value / port : 0, weightAfter: (port + add) > EPS ? (value + add) / (port + add) : 0 };
  }

  /* ---------- Bandeja de Muse: Muse propone, la app valida y aplica ---------- */
  const MUSE_TYPES = ['buy', 'sell', 'staking', 'deposit', 'withdraw', 'transfer', 'fee', 'stake', 'unstake'];
  const MUSE_FIELDS = ['ref', 'type', 'asset', 'qty', 'price', 'total', 'fee', 'date', 'status', 'evidence', 'note', 'submittedAt', 'submittedBy', 'processed', 'result', 'processedAt', 'id'];
  function processInbox(items, state, opts) {
    opts = opts || {}; const txns = {}; (state.txns || []).forEach(t => txns[t.id] = t); const rev = reversedSet(state.txns || []);
    const out = []; const seen = new Map();
    for (const it of (items || []).slice().sort((a, b) => String(a.submittedAt || '').localeCompare(String(b.submittedAt || '')))) {
      if (it.processed) continue;
      if (opts.enabled === false) { out.push({ inboxId: it.id, action: 'held' }); continue; }
      const reasons = [];
      const extra = Object.keys(it).filter(k => !MUSE_FIELDS.includes(k)); if (extra.length) reasons.push('fields:' + extra.join(','));
      if (!MUSE_TYPES.includes(it.type)) reasons.push('type');
      const key = museKey(it.ref); if (!key) reasons.push('ref');
      if (!(it.evidence && (it.evidence.hash || it.evidence.subject))) reasons.push('evidence');
      const t = { type: it.type, asset: String(it.asset || 'USD').toUpperCase(), qty: n(it.qty) || undefined, price: n(it.price) || undefined, total: n(it.total) || undefined, fee: n(it.fee) || undefined,
        date: day(it.date), status: it.status === 'pending' ? 'pending' : 'confirmed', ref: it.ref, source: 'muse', createdBy: it.submittedBy || 'muse', evidence: it.evidence, note: it.note, inboxId: it.id };
      if (!t.total && t.qty && t.price && (t.type === 'buy' || t.type === 'sell')) t.total = r2(t.qty * t.price);
      validate(t).forEach(e => reasons.push(e));
      if (reasons.length) { out.push({ inboxId: it.id, action: 'reject', key, reasons }); continue; }
      t.id = key;
      if (seen.has(key)) { const prev = seen.get(key);
        if (prev.fp !== fingerprint(t)) { out.push({ inboxId: it.id, action: 'discrepancy', key, reasons: ['values'] }); continue; }
        if (prev.rec.action === 'create' && prev.rec.txn.status === 'pending' && t.status === 'confirmed') { prev.rec.txn.status = 'confirmed'; prev.rec.txn.confirmEvidence = t.evidence; out.push({ inboxId: it.id, action: 'confirm', key, evidence: t.evidence, merged: true }); continue; }
        if (prev.rec.action === 'create') { out.push({ inboxId: it.id, action: 'duplicate', key }); continue; } }
      const ex = txns[key]; if (!seen.has(key)) seen.set(key, { fp: fingerprint(t), rec: { action: 'other' } });
      if (!ex) { const rec = { inboxId: it.id, action: 'create', key, txn: t }; seen.get(key).rec = rec; out.push(rec); continue; }
      if (rev.has(key)) { out.push({ inboxId: it.id, action: 'discrepancy', key, reasons: ['reversed'] }); continue; }
      if (fingerprint(ex) !== fingerprint(t)) { out.push({ inboxId: it.id, action: 'discrepancy', key, reasons: ['values'] }); continue; }
      if (ex.status === 'pending' && t.status === 'confirmed') { out.push({ inboxId: it.id, action: 'confirm', key, evidence: t.evidence }); continue; }
      out.push({ inboxId: it.id, action: 'duplicate', key });
    }
    return out;
  }

  /* Journal individual de una moneda: cada movimiento con costo promedio antes y después, resultado realizado y reserva disponible. */
  function journal(state, sym, from) {
    sym = String(sym).toUpperCase(); const list = effective(state.txns || []); const out = [];
    const assets = state.assets || []; const hasRes = (state.plans && Object.keys(state.plans).length) || state.plan;
    for (let i = 0; i < list.length; i++) {
      const t = list[i]; const s = String(t.asset || 'USD').toUpperCase(); if (s !== sym) continue; if (from && day(t.date) < from) continue;
      const before = compute(Object.assign({}, state, { txns: list.slice(0, i) })).positions[sym];
      const afterState = Object.assign({}, state, { txns: list.slice(0, i + 1) }); const after = compute(afterState).positions[sym];
      let reserve = null, reserveBefore = null; if (hasRes) { try { const r = reserves(afterState, day(t.date)).byAsset[sym]; reserve = r ? r.balance : null; const r0 = reserves(Object.assign({}, state, { txns: list.slice(0, i) }), day(t.date)).byAsset[sym]; reserveBefore = r0 ? r0.balance : null; } catch (e) { reserve = null; reserveBefore = null; } }
      out.push({ id: t.id, date: day(t.date), time: t.time || '', type: t.type, qty: n(t.qty), price: n(t.price), total: txTotal(t), fee: n(t.fee), funding: t.funding || (t.type === 'opening' ? 'reference' : ''),
        avgBefore: before ? before.avg : 0, avgAfter: after ? after.avg : 0, qtyAfter: after ? after.qty : 0, realized: (after ? after.realized : 0) - (before ? before.realized : 0), reserve, reserveBefore,
        evidence: (t.evidence && (t.evidence.source || t.evidence.url)) || t.source || '', status: t.status || 'confirmed', estimated: !!t.costEstimated, ref: t.ref || '' });
    }
    return out;
  }
  /* Resumen de la base 2027: separa el capital de referencia (saldos de apertura) de lo ocurrido desde el inicio del plan. */
  function baseSummary(state, start) {
    start = start || '2027-01-01'; const eff = effective(state.txns || []); const opens = eff.filter(t => t.type === 'opening');
    const dayBefore = addDays(start, -1); const c = compute(state); const c0 = compute(state, { until: dayBefore });
    const ref = { cost: 0, value: 0, netInvested: 0, unrealized: 0, n: opens.length, at: opens.length ? opens.map(t => day(t.date)).sort()[0] : null, estimated: opens.some(t => t.costEstimated) };
    for (const t of opens) { ref.cost += txTotal(t) || n(t.qty); const r = t.refCdc || {}; ref.value += n(r.value); ref.netInvested += n(r.netInvested); ref.unrealized += n(r.unrealized); }
    const started = (state.today || localDay(new Date())) >= start;
    const after = eff.filter(t => day(t.date) >= start); const buysInternal = after.filter(t => t.type === 'buy' && t.funding !== 'external').reduce((a, t) => a + txTotal(t) + n(t.fee), 0);
    const contrib = c.deposits - c0.deposits, withdrawn = c.withdrawals - c0.withdrawals;
    return { start, started, ref, equity: c.equity, posValue: c.posValue, cash: c.cash,
      contrib2027: contrib, withdrawn2027: withdrawn, realized2027: c.realized - c0.realized, rewards2027: c.stakingIncome - c0.stakingIncome, rewardsTotal: c.stakingIncome,
      fees2027: (c.feeExpense + c.usdFees) - (c0.feeExpense + c0.usdFees), planReturn: started ? c.totalPnl - c0.totalPnl : 0, sinceRef: c.equity - ref.cost - contrib + withdrawn,
      personalCapital: ref.cost + contrib - withdrawn, cashValDiff: c.cashValDiff,
      /* Lo reinvertido sale de beneficios ya realizados: nunca se suma otra vez como aportación. */
      reinvested2027: Math.max(0, Math.min(Math.max(0, c.realized - c0.realized), buysInternal)), buysInternal2027: buysInternal };
  }
  /* Indicadores de la meta de capital, cada uno por separado y con su porcentaje. Ninguno se suma a otro. */
  /* Fase 2: ficha individual. Capital de referencia (apertura) separado de lo invertido desde el inicio del plan. */
  function coinSummary(state, sym, start) {
    sym = String(sym).toUpperCase(); start = start || '2027-01-01'; const eff = effective(state.txns || []).filter(t => String(t.asset || '').toUpperCase() === sym);
    const o = { refCost: 0, refQty: 0, refEstimated: false, buys: 0, buysQty: 0, buysFees: 0, sales: 0, salesQty: 0, n: 0 };
    for (const t of eff) { const tot = txTotal(t), fee = n(t.fee);
      if (t.type === 'opening') { o.refCost += tot; o.refQty += n(t.qty); o.refEstimated = o.refEstimated || !!t.costEstimated; continue; }
      if (day(t.date) < start) continue; o.n++;
      if (t.type === 'buy') { o.buys += tot + fee; o.buysQty += n(t.qty); o.buysFees += fee; } else if (t.type === 'sell') { o.sales += tot - fee; o.salesQty += n(t.qty); } }
    return o;
  }
  function goalIndicators(bs, goal, snapValue) {
    goal = n(goal) || 0; const pct = v => goal > 0 ? v / goal : 0;
    const rows = [
      { key: 'netInvested', value: bs.ref.netInvested, provisional: true },
      { key: 'costBase', value: bs.ref.cost, estimated: true },
      { key: 'valueNow', value: bs.equity },
      { key: 'valueRef', value: n(snapValue != null ? snapValue : bs.ref.value) },
      { key: 'contrib2027', value: bs.contrib2027 - bs.withdrawn2027 },
      { key: 'realized2027', value: bs.realized2027 },
      { key: 'reinvested2027', value: bs.reinvested2027 }
    ];
    return { goal, rows: rows.map(r => Object.assign(r, { pct: pct(r.value) })) };
  }

  /* 0.9.5 · Bloque MMI1: movimientos que Claude prepara desde los correos de Crypto.com; el dueño los pega y los registra con su propia sesión.
     MMI1|semana=AAAA-MM-DD|n=N
     tipo|fecha|moneda|cantidad|total_usd|comision_usd|pago|orden|nota      (una línea por movimiento)
     FIN|<comprobación de 16 hex = fnv de las líneas anteriores unidas con \n> */
  const MMI1_TYPES = { deposito: 'deposit', compra: 'buy', venta: 'sell', retiro: 'withdraw' };
  const MMI1_PAY = { usdt: 'reserve', tarjeta: 'external', '': '' };
  const mmi1Clean = v => String(v == null ? '' : v).replace(/[|\r\n]/g, ' ').trim();
  const mmi1Num = v => { const s = String(v == null ? '' : v).trim(); if (s === '') return 0; return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN; };
  function mmi1Key(orden) { const c = cleanRef(orden); return c ? 'cdc-' + c : null; }
  function mmi1Build(items, meta) {
    const lines = ['MMI1|semana=' + mmi1Clean((meta && meta.week) || '') + '|n=' + items.length];
    for (const it of items) lines.push([it.tipo, it.fecha, String(it.moneda || '').toUpperCase(), it.cantidad == null ? '' : it.cantidad, it.total == null ? '' : it.total, it.comision == null ? '' : it.comision, it.pago || '', it.orden, it.nota || ''].map(mmi1Clean).join('|'));
    return lines.join('\n') + '\nFIN|' + fnv(lines.join('\n'));
  }
  function mmi1Parse(text) {
    const raw = String(text || '').replace(/^\uFEFF/, '').replace(/[\u00a0\u2028\u2029]/g, ' ').split(/\r?\n/).map(l => l.trim()).filter(l => l && !/^```/.test(l));
    const a = raw.findIndex(l => /^MMI1\|/.test(l)); const b = raw.findIndex((l, i) => i > a && /^FIN\|/.test(l));
    if (a < 0) return { ok: false, error: 'no_block', items: [] };
    if (b < 0) return { ok: false, error: 'no_end', items: [] };
    const lines = raw.slice(a, b); const sum = raw[b].split('|')[1] || '';
    if (fnv(lines.join('\n')) !== sum.trim().toLowerCase()) return { ok: false, error: 'checksum', items: [] };
    const head = {}; lines[0].split('|').slice(1).forEach(kv => { const i = kv.indexOf('='); if (i > 0) head[kv.slice(0, i).trim()] = kv.slice(i + 1).trim(); });
    const body = lines.slice(1); if (String(body.length) !== String(head.n)) return { ok: false, error: 'count', items: [], week: head.semana || '' };
    const items = []; const seen = new Set();
    body.forEach((l, i) => {
      const f = l.split('|'); const errs = []; if (f.length < 8 || f.length > 9) { items.push({ line: i + 1, errors: ['fields'], raw: l }); return; }
      const [tipo, fecha, moneda, cant, tot, com, pago, orden, nota] = f.map(x => x.trim());
      const type = MMI1_TYPES[deacc(tipo)]; if (!type) errs.push('type');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) errs.push('date');
      const qty = mmi1Num(cant), total = mmi1Num(tot), fee = mmi1Num(com); if ([qty, total, fee].some(x => isNaN(x) || x < 0)) errs.push('number');
      const pay = MMI1_PAY[deacc(pago)]; if (pay === undefined) errs.push('pago');
      const id = mmi1Key(orden); if (!id) errs.push('orden'); else if (seen.has(id)) errs.push('dup_in_block'); if (id) seen.add(id);
      const asset = String(moneda || '').toUpperCase(); if (!/^[A-Z0-9]{2,12}$/.test(asset)) errs.push('asset');
      const t = { id, type, asset, date: fecha, status: 'confirmed', ref: String(orden || '').slice(0, 80), note: String(nota || '').slice(0, 160), source: 'claude', createdBy: 'claude-paste', evidence: { source: 'Correo de Crypto.com (preparado por Claude)' } };
      if (type === 'deposit') { if (!isUSD(asset)) errs.push('asset'); if (qty > 0) t.qty = qty; t.total = total; if (pay === 'reserve') errs.push('pago'); }
      else if (type === 'withdraw') { if (isUSD(asset)) t.total = total; else t.qty = qty; }
      else { t.qty = qty; t.total = total; if (qty > 0 && total > 0) t.price = Number((total / qty).toPrecision(10)); if (type === 'buy' && pay === 'external') t.funding = 'external'; if (type === 'sell' && pay === 'external') errs.push('pago'); }
      if (fee > 0) t.fee = r2(fee);
      if (!errs.length) errs.push(...validate(t));
      items.push(errs.length ? { line: i + 1, errors: errs, raw: l } : { line: i + 1, errors: [], txn: t });
    });
    return { ok: true, week: head.semana || '', items, valid: items.filter(x => x.txn).map(x => x.txn), invalid: items.filter(x => !x.txn) };
  }
  const API = { mmi1Parse, mmi1Build, mmi1Key, splitExact, reserveMode, compute, ledger, timeline, planProgress, audit, validate, fingerprint, museKey, importKey, toCSV, fromCSV, effective, reversedSet, txTotal, fnv, localDay, addDays, diffDays, TYPES, CSV_HEAD, planAlloc, splitCents, normDate, tranches, distributeProfit, reserves, latestAnalysis, authorized, strategyStats, expansionFund, liquidity, simulate, liveList, processInbox, MUSE_TYPES, findHeaderRow, isUSD, latestSnapshot, reconcileSnapshot, goalStatus, journal, baseSummary, goalIndicators, coinSummary };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.MMEngine = API;
})(typeof self !== 'undefined' ? self : this);
