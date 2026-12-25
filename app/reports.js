/* MM Investment — informes en Markdown (para descargar o compartir con ChatGPT). */
(function (root) {
  'use strict';
  const E = root.MMEngine || (typeof require !== 'undefined' ? require('./engine.js') : null);
  const W = {
    es: { daily: 'Informe ejecutivo diario', technical: 'Informe técnico', proposal: 'Propuesta semanal de inversión', reconciliation: 'Conciliación de transacciones', weekly: 'Cierre semanal', monthly: 'Auditoría mensual', quarterly: 'Evaluación trimestral', annual: 'Resultados anuales',
      gen: 'Generado', data: 'Datos de TEST, ficticios. Excel sigue siendo el registro oficial.', summary: 'Resumen', value: 'Valor total', contrib: 'Capital histórico aportado', net: 'Aportado neto', invested: 'Capital invertido actualmente', unreal: 'Ganancia no realizada', real: 'Ganancia realizada', ret: 'Rendimiento', cash: 'Liquidez general', reserves: 'Reservas individuales', expansion: 'Fondo de expansión', pepe: 'Capital operativo PEPE', unassigned: 'Liquidez sin asignar',
      asset: 'Moneda', qty: 'Cantidad', avg: 'Costo promedio', price: 'Precio', pos: 'Valor', pnl: 'G/P', pending: 'Pendientes', findings: 'Hallazgos de auditoría', none: 'Sin hallazgos.', reserve: 'Reserva', authorized: 'Autorizado', status: 'Estado', rec: 'Recomendación', plan: 'Plan Maestro', period: 'Periodo', moves: 'Movimientos', buys: 'Compras', sells: 'Ventas', fees: 'Comisiones', trend: 'Tendencia', support: 'Soportes', resist: 'Resistencias', zones: 'Zonas de compra', invalid: 'Invalidación', rating: 'Clasificación', why: 'Justificación', news: 'Noticias', noAnalysis: 'Sin análisis registrado.', compliance: 'Cumplimiento', counts: 'Registros', muse: 'Registrados por Muse', noEvidence: 'Muse sin evidencia', dups: 'Posibles duplicados', reversed: 'Revertidos', review: 'Revisión estratégica', change: 'Cambio del periodo', start: 'Inicio', end: 'Fin', note: 'Las propuestas son configurables y no ejecutan compras. La decisión final es del propietario.',
      wk: 'Meta semanal', acc: 'Meta acumulada', actual: 'Real', date: 'Fecha', type: 'Tipo', weekly2: 'Semanal', opcap: 'Capital operativo', committed: 'Comprometido', avail: 'Disponible',
      st: { buy: 'Comprar', wait: 'Esperar', suspend: 'Suspender' }, tr: { bull: 'Alcista', bear: 'Bajista', range: 'Lateral' } },
    en: { daily: 'Daily executive report', technical: 'Technical report', proposal: 'Weekly investment proposal', reconciliation: 'Transaction reconciliation', weekly: 'Weekly close', monthly: 'Monthly audit', quarterly: 'Quarterly review', annual: 'Annual results',
      gen: 'Generated', data: 'TEST data, fictional. Excel remains the official record.', summary: 'Summary', value: 'Total value', contrib: 'Historical capital contributed', net: 'Net contributed', invested: 'Capital currently invested', unreal: 'Unrealized gain', real: 'Realized gain', ret: 'Return', cash: 'General liquidity', reserves: 'Per-coin reserves', expansion: 'Expansion fund', pepe: 'PEPE operating capital', unassigned: 'Unassigned liquidity',
      asset: 'Coin', qty: 'Quantity', avg: 'Average cost', price: 'Price', pos: 'Value', pnl: 'P/L', pending: 'Pending', findings: 'Audit findings', none: 'No findings.', reserve: 'Reserve', authorized: 'Authorized', status: 'Status', rec: 'Recommendation', plan: 'Master Plan', period: 'Period', moves: 'Transactions', buys: 'Buys', sells: 'Sells', fees: 'Fees', trend: 'Trend', support: 'Supports', resist: 'Resistances', zones: 'Buy zones', invalid: 'Invalidation', rating: 'Rating', why: 'Rationale', news: 'News', noAnalysis: 'No analysis recorded.', compliance: 'Compliance', counts: 'Records', muse: 'Recorded by Muse', noEvidence: 'Muse without evidence', dups: 'Possible duplicates', reversed: 'Reversed', review: 'Strategic review', change: 'Change in period', start: 'Start', end: 'End', note: 'Proposals are configurable and never place orders. The final decision is the owner\u2019s.',
      wk: 'Weekly target', acc: 'Cumulative target', actual: 'Actual', date: 'Date', type: 'Type', weekly2: 'Weekly', opcap: 'Operating capital', committed: 'Committed', avail: 'Available',
      st: { buy: 'Buy', wait: 'Wait', suspend: 'Suspend' }, tr: { bull: 'Bullish', bear: 'Bearish', range: 'Sideways' } }
  };
  const money = (v, lang) => new Intl.NumberFormat(lang === 'en' ? 'en-US' : 'es-PR', { style: 'currency', currency: 'USD', maximumFractionDigits: Math.abs(v) < 1 && v !== 0 ? 6 : 2 }).format(v || 0);
  const num = (v, lang, d = 4) => new Intl.NumberFormat(lang === 'en' ? 'en-US' : 'es-PR', { maximumFractionDigits: d }).format(v || 0);
  const pct = (v, lang) => (v >= 0 ? '+' : '') + num(v * 100, lang, 2) + '%';
  const cell = s => String(s == null ? '' : s).replace(/\|/g, '/').replace(/\n/g, ' ');
  const table = (head, rows) => ['| ' + head.map(cell).join(' | ') + ' |', '|' + head.map(() => '---').join('|') + '|', ...rows.map(r => '| ' + r.map(cell).join(' | ') + ' |')].join('\n');

  function period(kind, today) {
    const d = today; const [y, m] = d.split('-').map(Number);
    if (kind === 'weekly') { const dt = new Date(y, m - 1, +d.slice(8, 10)); const dow = (dt.getDay() + 6) % 7; const s = E.addDays(d, -dow); return [s, E.addDays(s, 6)]; }
    if (kind === 'monthly') return [d.slice(0, 7) + '-01', E.addDays(E.localDay(new Date(y, m, 1)), -1)];
    if (kind === 'quarterly') { const q = Math.floor((m - 1) / 3); const s = y + '-' + String(q * 3 + 1).padStart(2, '0') + '-01'; return [s, E.addDays(E.localDay(new Date(y, q * 3 + 3, 1)), -1)]; }
    if (kind === 'annual') return [y + '-01-01', y + '-12-31'];
    return [d, d];
  }

  function build(kind, state, opts) {
    opts = opts || {}; const lang = opts.lang === 'en' ? 'en' : 'es'; const w = W[lang]; const today = opts.today || state.today || E.localDay(new Date());
    const c = E.compute(state); const L = E.liquidity(state, today); const R = E.reserves(state, today); const out = [];
    const title = w[kind] + (kind === 'technical' && opts.asset ? ' · ' + opts.asset : '');
    out.push('# MM Investment · ' + title, '', w.gen + ': ' + (opts.now || new Date().toISOString()) + ' · ' + w.data, '');
    const assets = (state.assets || []).filter(a => !a.archived);
    const summary = () => {
      out.push('## ' + w.summary, '', table(['', ''], [[w.value, money(c.equity, lang)], [w.contrib, money(c.deposits, lang)], [w.net, money(c.netContrib, lang)], [w.invested, money(c.cost, lang)],
        [w.unreal, money(c.unrealized, lang) + ' (' + pct(c.unrealizedPct, lang) + ')'], [w.real, money(c.realized, lang)], [w.ret, pct(c.returnPct, lang)], [w.cash, money(L.cash, lang)], [w.reserves, money(L.reserves, lang)], [w.pepe, money(L.strategies, lang)], [w.expansion, money(L.expansion, lang)], [w.unassigned, money(L.unassigned, lang)]]), '');
    };
    const positions = () => {
      const rows = Object.values(c.positions).filter(p => p.qty > 0).sort((a, b) => b.value - a.value).map(p => [p.sym, num(p.qty, lang), money(p.avg, lang), money(p.price, lang), money(p.value, lang), money(p.unreal, lang) + ' (' + pct(p.unrealPct, lang) + ')']);
      out.push(table([w.asset, w.qty, w.avg, w.price, w.pos, w.pnl], rows), '');
    };
    const findings = () => { const f = E.audit(state, today); out.push('## ' + w.findings, '', f.length ? f.map(x => '- [' + x.level + '] ' + x.code + (x.id ? ' · ' + x.id : '') + (x.asset ? ' · ' + x.asset : '')).join('\n') : w.none, ''); };
    const txIn = (a, b) => E.effective(state.txns || []).filter(t => t.date.slice(0, 10) >= a && t.date.slice(0, 10) <= b);
    const moves = (a, b) => { const tx = txIn(a, b); const buys = tx.filter(t => t.type === 'buy'), sells = tx.filter(t => t.type === 'sell');
      const sum = l => l.reduce((s, t) => s + E.txTotal(t), 0), fees = tx.reduce((s, t) => s + (+t.fee || 0), 0);
      out.push('## ' + w.moves + ' (' + a + ' → ' + b + ')', '', table(['', ''], [[w.buys, buys.length + ' · ' + money(sum(buys), lang)], [w.sells, sells.length + ' · ' + money(sum(sells), lang)], [w.fees, money(fees, lang)]]), '');
      if (tx.length) out.push(table([w.date, w.type, w.asset, w.qty, 'Total', 'Ref'], tx.map(t => [t.date.slice(0, 10), t.type, t.asset || 'USD', num(+t.qty || 0, lang), money(E.txTotal(t), lang), t.id])), '');
    };
    const change = (a, b) => { const tl = E.timeline(Object.assign({}, state, { today })); const at = d => { let v = null; for (const p of tl) if (p.date <= d) v = p; return v; };
      const s = at(E.addDays(a, -1)) || tl[0], e = at(b) || tl[tl.length - 1]; if (s && e) out.push('## ' + w.change, '', table(['', w.start, w.end], [[w.value, money(s.value, lang), money(e.value, lang)], [w.net, money(s.invested, lang), money(e.invested, lang)]]), ''); };
    const planBlock = () => { const year = today.slice(0, 4); const plan = (state.plans || {})[year]; if (!plan) return; const pp = E.planProgress(state, plan, today);
      out.push('## ' + w.plan + ' ' + year, '', w.compliance + ': ' + num(pp.compliance * 100, lang, 1) + '% · ' + money(pp.spent, lang) + ' / ' + money(pp.expected, lang), '', table([w.asset, w.wk, w.acc, w.actual, w.compliance], pp.rows.map(r => [r.sym, money(r.weekTarget, lang), money(r.target, lang), money(r.actual, lang), num(r.compliance * 100, lang, 1) + '%'])), ''); };

    if (kind === 'daily') { summary(); positions(); out.push('## ' + w.pending, '', c.pending.length ? c.pending.map(t => '- ' + t.date.slice(0, 10) + ' ' + t.type + ' ' + t.asset + ' ' + money(E.txTotal(t), lang) + ' (' + t.id + ')').join('\n') : '0', ''); findings(); }
    else if (kind === 'technical') {
      const sym = String(opts.asset || '').toUpperCase(); const a = E.latestAnalysis(state, sym); const p = c.positions[sym];
      if (p) out.push(table([w.qty, w.avg, w.price, w.pos, w.pnl], [[num(p.qty, lang), money(p.avg, lang), money(p.price, lang), money(p.value, lang), money(p.unreal, lang)]]), '');
      if (!a) out.push(w.noAnalysis); else {
        out.push(table(['', ''], [[w.status, w.st[a.status] || a.status], [w.trend, w.tr[a.trend] || a.trend || ''], [w.rating, a.rating || ''], [w.support, (a.supports || []).join(', ')], [w.resist, (a.resistances || []).join(', ')], [w.zones, (a.buyZones || []).map(z => z.join('–')).join(', ')], [w.invalid, a.invalidation ?? ''], [w.rec, (a.recAmount ? money(a.recAmount, lang) : '') + (a.recPct ? ' ' + a.recPct + '%' : '')], [w.why, a.rationale || ''], [w.news, a.news || ''], [w.date, a.at]]), '');
        const tf = a.tf || {}; const keys = Object.keys(tf); if (keys.length) out.push(table(['TF', w.trend, 'RSI', 'MACD', 'Vol', 'ADX'], keys.map(k => [k, w.tr[tf[k].trend] || tf[k].trend || '', tf[k].rsi ?? '', tf[k].macd ?? '', tf[k].volume ?? '', tf[k].adx ?? ''])), '');
      }
    } else if (kind === 'proposal') {
      out.push(w.note, '');
      const rows = assets.filter(a => (a.kind || 'accumulation') === 'accumulation').map(a => { const s = String(a.symbol).toUpperCase(); const r = R.byAsset[s] || { balance: 0, weekly: 0 }; const an = E.latestAnalysis(state, s); const au = E.authorized(r.balance, an, a);
        return [s, money(r.weekly, lang), money(r.balance, lang), an ? (w.st[an.status] || an.status) + (an.pendingConfirmation ? ' (pend.)' : '') : '—', money(au.amount, lang), an ? an.rationale || '' : ''] });
      out.push(table([w.asset, w.weekly2, w.reserve, w.status, w.authorized, w.why], rows), ''); planBlock();
    } else if (kind === 'reconciliation') {
      const all = state.txns || []; const f = E.audit(state, today);
      out.push(table(['', ''], [[w.counts, all.length], [w.pending, c.pending.length], [w.reversed, c.reversed.size], [w.muse, all.filter(t => t.source === 'muse').length], [w.noEvidence, f.filter(x => x.code === 'no_evidence').length], [w.dups, f.filter(x => x.code === 'dup_suspect').length], [w.cash, money(L.cash, lang)], [w.reserves + ' + ' + w.pepe + ' + ' + w.expansion, money(L.assigned, lang)], [w.unassigned, money(L.unassigned, lang)]]), '');
      findings();
    } else {
      const [a, b] = period(kind, today); out.push(w.period + ': ' + a + ' → ' + b, ''); summary(); change(a, b); moves(a, b);
      if (kind !== 'weekly') positions(); planBlock(); if (kind === 'monthly' || kind === 'quarterly' || kind === 'annual') findings();
      const strats = Object.values(state.strategies || {}); for (const s of strats) { const S = E.strategyStats(state, s, today);
        out.push('## ' + s.name, '', table(['', ''], [[w.opcap, money(S.operating, lang)], [w.committed, money(S.committed, lang)], [w.avail, money(S.available, lang)], [w.real, money(S.realized, lang)], [w.review, S.nextReview + (S.reviewDue ? ' (!)' : '')]]), ''); }
    }
    return { title, md: out.join('\n') };
  }
  const KINDS = ['daily', 'technical', 'proposal', 'reconciliation', 'weekly', 'monthly', 'quarterly', 'annual'];
  const API = { build, KINDS, period };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.MMReports = API;
})(typeof self !== 'undefined' ? self : this);
