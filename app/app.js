/* MM Investment — interfaz. Datos: Supabase privado (app/store.js) en GitHub Pages; base de la página de Claude en la página TEST; o modo local de respaldo. */
{
  const E = self.MMEngine, RP = self.MMReports, DEMO = self.MMDemo;
  const VERSION = '0.9.6 TEST';
  const COLLS = ['assets', 'txns', 'prices', 'plans', 'strategies', 'distributions', 'reserveMoves', 'analysis', 'reports', 'audits', 'museInbox', 'auditLog', 'config', 'snapshots'];
  const S = {}; COLLS.forEach(c => S[c] = {});
  let dataset = 'demo', unsubs = [];
  const TOP = new Set(['config', 'museInbox']);
  /* Conjuntos: «base2027» (base contable nueva), «real» (historial importado del Excel, archivado y de solo lectura), «demo» (ficticios). Los precios de mercado son compartidos entre los conjuntos reales. */
  const DATASETS = ['base2027', 'real', 'demo']; const isRealDs = () => dataset !== 'demo';
  const dpath = c => TOP.has(c) || dataset === 'demo' ? c : c === 'prices' ? 'ds/real/prices' : 'ds/' + dataset + '/' + c;
  const readOnlyDs = () => dataset === 'real';
  let mode = 'connecting', db = null, dl = null, synced = false, lastSync = null, dbErr = null, slow = false, ver = 0, memo = { v: -1 };
  const waiting = new Set(COLLS);

  /* ---------- utilidades ---------- */
  const $ = s => document.querySelector(s);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ls = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } } };
  const prefs = Object.assign({ lang: 'es', theme: 'auto', feeRate: 0.25 }, ls.get('mmi.prefs', {}));
  const savePrefs = () => ls.set('mmi.prefs', prefs);
  const today = () => E.localDay(new Date());
  const nowIso = () => new Date().toISOString();
  const num = v => { const x = parseFloat(String(v == null ? '' : v).replace(/,/g, '')); return isFinite(x) ? x : 0; };
  const vals = c => Object.values(S[c]);
  const safeUrl = u => /^https:\/\/[^\s"'<>]+$/.test(String(u || '')) ? String(u) : '';
  const safeImg = u => /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(String(u || '')) && String(u).length < 40000 ? String(u) : '';

  /* ---------- idiomas ---------- */
  const I = {
    es: {
      home: 'Inicio', portfolio: 'Portafolio', strategies: 'Estrategias', moves: 'Movimientos', more: 'Más',
      totalValue: 'Valor actual del portafolio', histContrib: 'Capital histórico aportado', investedNow: 'Capital invertido en monedas', investedNowSub: 'Sin USDT. La meta usa la base con USDT.', unreal: 'No realizada', real: 'Realizada', ret: 'Rendimiento',
      cash: 'Liquidez general', reserves: 'Reservas individuales', pepeCap: 'Capital operativo PEPE', expansion: 'Fondo de expansión', unassigned: 'Sin asignar', staking: 'Staking',
      distribution: 'Distribución por activo', performance: 'Rendimiento del portafolio', valueLine: 'Valor total', contribLine: 'Aportado neto', planProgress: 'Plan Maestro de Inversión', recent: 'Transacciones recientes',
      lastUpdate: 'Última actualización', seeAll: 'Ver todo', pendingN: n => n + (n === 1 ? ' movimiento pendiente de confirmar' : ' movimientos pendientes de confirmar'),
      findingsN: n => n + (n === 1 ? ' hallazgo de auditoría por revisar' : ' hallazgos de auditoría por revisar'), liqSplit: 'Cómo se reparte la liquidez', liqNote: 'Las reservas son asignaciones contables dentro de la liquidez general; no suman saldo adicional.',
      overAssigned: 'Las asignaciones superan la liquidez real', week: 'Semana', thisWeek: 'Esta semana', compliance: 'Cumplimiento', budget: 'Presupuesto', spent: 'Invertido',
      qty: 'Cantidad total', avail: 'Disponible', inStaking: 'En staking', invested: 'Capital invertido', avg: 'Costo promedio', price: 'Precio actual', posValue: 'Valor de la posición', pnl: 'Ganancia / pérdida', weight: 'Peso en el portafolio', goal: 'Meta de acumulación', goalPct: 'Cumplimiento de la meta', noGoal: 'Sin meta',
      reserveTitle: 'Reserva de liquidez (USDT)', weeklyAssigned: 'Aportación semanal asignada', unused: 'Aportaciones no utilizadas', pepeProfit: 'Beneficios de PEPE', stratProfit: 'Beneficios de otras estrategias', usedBuys: 'Usado en compras', fees: 'Comisiones', availTotal: 'Capital disponible', authorized: 'Autorizado para invertir',
      authBasis: { config: 'según la configuración del activo (sin análisis)', analysis: 'según el último análisis', wait: 'el análisis dice esperar', suspend: 'el análisis dice suspender', pending: 'pendiente de confirmación' },
      reserveMoves: 'Movimientos de la reserva', adjust: 'Ajuste', allocation: 'Asignación del plan', opening_cash: 'USDT inicial repartido', contribution: 'Aportación repartida', withdrawal: 'Retiro de efectivo', pepe_profit: 'Beneficio PEPE', strategy_profit: 'Beneficio estrategia', buy: 'Compra', fee: 'Comisión', release: 'Liberación', addAdjust: 'Ajustar reserva',
      simulator: 'Simulador de compra', simNote: 'Solo simula: no cambia saldos ni registra movimientos.', custom$: 'Importe', customPct: '%', hypoPrice: 'Precio hipotético', feeRate: 'Comisión estimada %',
      sAmount: 'Compra propuesta', sUsed: 'Capital utilizado', sKept: 'Capital conservado', sCoins: 'Monedas estimadas', sFee: 'Comisión estimada', sAvg: 'Nuevo costo promedio', sQty: 'Nueva cantidad', sLeft: 'Liquidez restante', sGoal: 'Progreso hacia la meta', sWeight: 'Peso en el portafolio', sExceeds: 'La compra supera el capital disponible.', sNoReserve: 'Esta moneda no tiene capital disponible en su reserva.',
      ta: 'Análisis técnico', taNone: 'Todavía no hay análisis registrado para esta moneda.', taAdd: 'Registrar análisis', taHistory: 'Análisis anteriores', trend: 'Tendencia', structure: 'Estructura', supports: 'Soportes', resistances: 'Resistencias', zones: 'Zonas de compra', invalidation: 'Invalidación', news: 'Noticias y hallazgos', rating: 'Clasificación', recommended: 'Recomendado', rationale: 'Justificación', evidence: 'Evidencia', status: 'Estado', by: 'Por', at: 'Fecha',
      st: { buy: 'Comprar', wait: 'Esperar', suspend: 'Suspender' }, tr: { bull: 'Alcista', bear: 'Bajista', range: 'Lateral' }, pendConf: 'Pendiente de confirmación', void: 'Anular', voided: 'Anulado',
      history: 'Historial de transacciones', charts: 'Evolución del capital', capLine: 'Capital invertido', valLine: 'Valor de la posición',
      dca: 'DCA y Plan Maestro', specs: 'Estrategias especulativas', newStrategy: 'Nueva estrategia', operating: 'Capital operativo', committed: 'Capital comprometido', entries: 'Entradas realizadas', curReturn: 'Rentabilidad actual',
      maxGain: 'Ganancia máxima del ciclo', maxLoss: 'Pérdida máxima del ciclo', duration: 'Duración', days: 'días', nextReview: 'Próxima revisión estratégica', gains: 'Beneficios realizados', losses: 'Pérdidas realizadas', trades: 'Historial de operaciones',
      dists: 'Distribución de beneficios', distribute: 'Distribuir beneficio', undistributed: 'Beneficio sin distribuir', reviewDue: 'Revisión estratégica obligatoria', reviewNote: 'Llegar al plazo no cierra la operación: pide una revisión.', markReviewed: 'Marcar revisión hecha', reinvest: 'Reinversión', reserveParts: 'Reservas', distRule: 'Regla de distribución',
      plan: 'Plan Maestro', year: 'Año', weekly: 'Presupuesto semanal', start: 'Inicio', end: 'Fin', reserveTarget: 'Reserva de liquidez', dcaMode: 'Modo DCA', conditional: 'Condicionado a oportunidades', fixed: 'Fijo', tiers: 'Despliegue escalonado (%)', allocs: 'Distribución semanal por activo (USD)', pendingApproval: 'Parámetros por aprobar: se pueden editar y no son reglas automáticas definitivas.', newPlanYear: 'Nuevo plan para el año', allocMismatch: 'La suma de la distribución no coincide con el presupuesto semanal.',
      reports: 'Informes', audit: 'Auditoría', muse: 'Integración con Muse', assets: 'Administrar activos', data: 'Importar y exportar', settings: 'Configuración',
      generate: 'Generar', copy: 'Copiar', download: 'Descargar', copied: 'Copiado', saved: 'Guardado', schedule: 'Calendario operativo',
      sched: ['Lunes a jueves, 8:00 a. m.: informe ejecutivo', 'Viernes, 8:00 a. m.: propuesta detallada de inversión', 'Viernes, 9:00 a. m.: verificación de transacciones', 'Viernes, 7:00 p. m.: informe de cierre semanal'],
      rk: { daily: 'Informe ejecutivo diario', technical: 'Informe técnico individual', proposal: 'Propuesta semanal de inversión', reconciliation: 'Conciliación de transacciones', weekly: 'Cierre semanal', monthly: 'Auditoría mensual', quarterly: 'Evaluación trimestral', annual: 'Resultados anuales' },
      storedReports: 'Informes guardados por Muse', noReports: 'Muse aún no ha guardado informes.', saveAudit: 'Guardar auditoría', pastAudits: 'Auditorías guardadas', noFindings: 'Sin hallazgos. Los cálculos cuadran.',
      fc: { sell_exceeds: 'Venta mayor que el saldo', fee_exceeds: 'Comisión mayor que el saldo', negative_cash: 'La liquidez quedó negativa', pending_old: 'Pendiente hace más de 3 días', no_evidence: 'Registro de Muse sin evidencia', unknown_asset: 'Moneda no registrada', total_mismatch: 'Total no cuadra con cantidad × precio', negative_value: 'Valor negativo', dup_suspect: 'Posible duplicado', missing_price: 'Moneda sin precio actual', reconcile: 'La conciliación interna no cuadra', reserve_negative: 'Reserva negativa', reserves_exceed_cash: 'Asignaciones mayores que la liquidez real', distribution_mismatch: 'Las partes no suman el total distribuido', distribution_nonpositive: 'Distribución sin beneficio', unsupported_type: 'Tipo no admitido (por ejemplo SHORT sin revertir)', sell_locked: 'Venta de monedas bloqueadas en staking', stake_exceeds: 'Bloqueo mayor que el saldo', unstake_exceeds: 'Desbloqueo mayor que lo bloqueado', lots_mismatch: 'Los lotes no cuadran con el saldo', withdraw_exceeds: 'Retiro de monedas mayor que el saldo', snapshot_diff: 'Diferencia con la última captura de la app', opening_cost_pending: 'Costo de referencia pendiente en el Excel' },
      envReal: 'TEST · REAL', testNoteReal: 'TEST privado · datos reales del libro maestro. Excel sigue siendo el registro oficial.', dataset: 'Datos que ves', dsRealShort: 'Reales', dsDemoShort: 'Ficticios', dsReal: 'Mostrando datos reales', dsDemo: 'Mostrando datos ficticios', datasetNote: 'Los datos reales y los ficticios están separados y no se mezclan. Muse no tiene acceso a los reales.', museRealOff: 'En los datos reales Muse no tiene ningún acceso. La bandeja y las pruebas de Muse están solo en los datos ficticios.', openingT: 'Saldo de referencia', inOpeningT: 'Incluido en la referencia',
      recon: 'Conciliación con capturas', reconNote: 'Compara lo calculado con lo que muestra la app del exchange en una fecha. Nunca corrige nada: las diferencias quedan para revisión.', newSnap: 'Nueva referencia', snapDate: 'Fecha de la captura', snapSource: 'Fuente', calcQty: 'Calculado', refQty: 'Referencia', diffQty: 'Diferencia', stOk: 'Conciliado', stDiff: 'Diferencia, revisar', stMissing: 'Sin dato', valueDiff: 'Valoración (reportado − teórico)', avgVsApp: 'Costo promedio app − calculado', noSnaps: 'Todavía no hay referencias. Añade una con las cantidades de tus capturas.', earlier: 'Referencias anteriores', liquidityRow: 'Liquidez USDT', goalYear: 'Año del horizonte', horizon: 'Horizonte', remainingQty: 'Faltan', perWeekNeed: 'por semana hasta el horizonte', gst: { exceeded: 'Superada', reached: 'Alcanzada', pending: 'Pendiente' }, lateGoal: 'Horizonte vencido', cashReserveRow: 'Reserva USDT', reserveTag: 'Reserva',
      skippedN: 'omitidas a propósito', skipC: { swap_cash_leg: 'pata USDT de un intercambio (ya se refleja en la liquidez)', dup_ref: 'ID de transacción repetido (cuenta solo la primera)', skipped_status: 'estado anulado o rechazado' },
      types: { buy: 'Compra', sell: 'Venta', deposit: 'Depósito', withdraw: 'Retiro', transfer: 'Transferencia', fee: 'Comisión', staking: 'Recompensa de staking', reversal: 'Reversión', stake: 'Bloquear en staking', unstake: 'Desbloquear de staking', opening: 'Saldo de referencia' },
      locked: 'Bloqueado en staking', rewards: 'Recompensas de staking', availNow: 'Disponible para vender', spotBook: 'Posición SPOT', lotsTitle: 'Historial de adquisiciones (lotes)', lotsNote: 'El costo promedio ponderado es el oficial para el seguimiento. Los lotes se guardan para auditorías y cálculos fiscales futuros; el resultado FIFO es solo de referencia.', lotDate: 'Fecha', lotKind: 'Origen', lotQty: 'Comprado', lotLeft: 'Queda', lotUnit: 'Costo unitario', lotBuy: 'Compra', lotReward: 'Recompensa', fifoReal: 'Resultado realizado FIFO (referencia)', fifoOpen: 'Costo FIFO de lotes abiertos', openLots: 'lotes abiertos', spotOnly: 'Estrategia solo SPOT: sin SHORT ni apalancamiento.',
      inbox: 'Bandeja de Muse', inboxNote: 'Muse solo puede dejar registros en esta bandeja. Esta página los revisa y, si son válidos, crea o confirma el movimiento. Muse no puede leer ni cambiar tus movimientos, activos, planes ni estrategias.', processNow: 'Procesar ahora', museOn: 'Acceso de Muse activo', museOff: 'Acceso de Muse revocado', revoke: 'Revocar acceso', enable: 'Activar acceso', processed: 'Procesado', unprocessed: 'Sin procesar', act: { create: 'Creado', confirm: 'Confirmado', duplicate: 'Duplicado ignorado', discrepancy: 'Discrepancia, revisar', reject: 'Rechazado', held: 'Retenido (acceso revocado)' }, auditLog: 'Historial de cambios', auditLogNote: 'Cada escritura de la app o de Muse queda registrada aquí y no se borra.', who: 'Quién', autoApply: 'Las entradas válidas se aplican solas mientras tienes esta página abierta.', heldNote: 'Con el acceso revocado, las entradas nuevas se quedan retenidas sin aplicarse.',
      approvals: 'Aprobación de parámetros', approved: 'Aprobado', pendingOk: 'Por aprobar', tranches: 'Despliegue escalonado del autorizado', tranche: 'Tramo', xlsxNote: 'Acepta .xlsx y .csv. Reconoce la hoja «Historial» del libro maestro: compras con tarjeta, intercambios por pares, retiros de monedas, ID único y estado. En TEST importa solo datos ficticios; los datos reales esperan tu autorización.', sheet: 'Hoja', loadingLib: 'Cargando lector de Excel…', libFail: 'No se pudo cargar el lector de Excel; exporta la hoja como CSV.',
      pa: { alloc: 'Distribución por activo', tiers: 'Despliegue escalonado', distribution: 'Distribución de beneficios', reserve: 'Reserva de liquidez', weekly: 'Presupuesto semanal' },
      all: 'Todos', pending: 'Pendientes', confirmed: 'Confirmado', reversed: 'Revertido', cashF: 'Efectivo', newTx: 'Nuevo movimiento', type: 'Tipo', asset: 'Moneda', date: 'Fecha', amountQty: 'Cantidad', priceUsd: 'Precio USD', totalUsd: 'Total USD', feeUsd: 'Comisión USD', ref: 'Referencia', note: 'Nota', funding: 'Origen del dinero', fromReserve: 'Reserva de la moneda', external: 'Fuera de la reserva', strategy: 'Estrategia', none: 'Ninguna',
      save: 'Guardar', cancel: 'Cancelar', saveAnyway: 'Guardar de todos modos', dupWarn: 'Ya existe un movimiento igual ese día. Revisa que no sea un duplicado.', confirmTx: 'Confirmar', reverse: 'Revertir', correct: 'Corregir', source: 'Origen', created: 'Creado', reversalOf: 'Revierte a', correctionOf: 'Corrige a', reverseAsk: 'Esto crea un registro de reversión. El original queda visible y deja de contar.',
      errs: { type: 'Elige un tipo', date: 'Fecha inválida', asset: 'Elige una moneda', qty: 'Cantidad mayor que cero', total: 'Total mayor que cero', status: 'Estado inválido', reversalOf: 'Falta el registro original' },
      addAsset: 'Añadir activo', editAsset: 'Editar activo', symbol: 'Símbolo', name: 'Nombre', color: 'Color', icon: 'Icono (imagen)', kind: 'Tipo de activo', accumulation: 'Acumulación patrimonial', speculative: 'Especulativo', maxEntry: 'Entrada máxima por defecto (%)', indicators: 'Temporalidades de análisis', archived: 'Archivado', active: 'Activo', revertLast: 'Revertir último cambio', changes: 'Historial de cambios', weeklyBudgetAsset: 'Presupuesto semanal (plan del año)',
      nothingPending: 'No queda nada por verificar.', investedShort: 'Invertido', distShort: 'Reparto', weightShort: 'Peso', invVsVal: 'Invertido vs. valor', costShort: 'Costo', valueToday: 'Valor hoy', valueShort: 'Valor', keptShort: 'Guardado', weekShort: 'Sem', ofN: n => 'de ' + n, noHist: 'Sin historial aún: la línea se llena con tus datos día a día', noHistShort: 'Sin historial de precio aún', periodT: 'Periodo de la gráfica', yearShort: 'Año', qtyShort: 'Cantidad', avgShort: 'Costo prom.', canInvest: 'Puedes invertir hoy', ofPlanRing: 'Su parte del plan', worthPct: p => 'Vale el ' + p + ' % de lo que costó', worthMore: r => 'Vale ' + r.toFixed(2) + ' veces lo que costó', claudeBtn: 'De Claude', claudeT: 'Pendientes de Claude', claudeSub: 'Movimientos de tus correos de Crypto.com, listos para revisar', claudePaste: 'Bloque que te dejó Claude en el chat', claudePasteBtn: 'Pegar', claudeCheck: 'Revisar', claudeHow: 'Copia el bloque que empieza con MMI1 en el chat, toca Pegar y revisa. Nada se guarda hasta que tocas Registrar; se guarda con tu propia sesión y no repite lo que ya está registrado.', mmiErr: { no_block: 'No encontré un bloque MMI1. Copia el bloque completo, desde MMI1 hasta FIN.', no_end: 'Falta la línea FIN. Copia el bloque completo.', checksum: 'La comprobación no coincide: el bloque se copió incompleto o cambió. No se registró nada.', count: 'El número de movimientos no coincide con el bloque. No se registró nada.' }, mmiBad: 'Con error', mmiNew: 'Nuevo', mmiDup: 'Ya registrado', mmiCard: '(tarjeta)', mmiNewCoin: 'moneda nueva', mmiSum: (w, a, d, b) => 'Semana ' + (w || '—') + ': ' + a + ' nuevos · ' + d + ' ya registrados' + (b ? ' · ' + b + ' con error' : ''), mmiReg: n => 'Registrar ' + n + (n === 1 ? ' movimiento' : ' movimientos'), mmiDone: (n, s) => 'Registrados ' + n + '.' + (s ? ' Omitidos ' + s + ' (ya estaban).' : ''), mmiManual: 'Mantén presionado el cuadro y elige Pegar', navShort: { recent: 'Recientes', perf: 'Rendimiento', liq: 'Reparto de liquidez' }, perCoinT: 'Cuánto puedes invertir en cada moneda', ofPlan: 'del plan', modeCash: k => (k > 0 ? 'El ' + k + ' % de todo tu USDT queda guardado sin tocar y el ' + (100 - k) + ' % se reparte con los porcentajes del plan. Cada aportación nueva se reparte igual.' : 'Todo tu USDT se reparte con los porcentajes del plan, y cada aportación nueva se suma con los mismos porcentajes.') + ' Las ventas vuelven a la reserva de su moneda y las compras la descuentan.', keptT: k => 'Liquidez guardada (' + k + ' %, no se toca)', keptRowT: k => 'Guardado · ' + k + ' %', keptSub: 'No se toca para compras', modeWeekly: 'Solo se reparte la asignación semanal del plan; el resto del USDT queda sin asignar.', useCash: 'Repartir todo el USDT', useWeekly: 'Repartir solo lo semanal', investedTotalSub: 'Desde siempre · provisional', coinsCost: 'Costo de tus monedas', costBaseEst: 'Base de costo estimada', costBasePlus: 'Base de costo estimada + aportaciones', reservesShort: 'Reservas', noUsdt: 'Sin USDT', liquidityShort: 'Liquidez', assetsN: 'activos', others: 'Otras', daysShort: 'días', fewPrices: 'Todavía hay pocos precios guardados para la gráfica; se completa con la actualización cada 6 horas.', liqShort: 'Liquidez', simShort: 'Simular', taShort: 'Análisis', stratPending: 'Capital operativo y reparto de ganancias de PEPE pendientes de tu aprobación. La estrategia es solo SPOT y se revisa cada 90 días; no cierra sola.', coinSummaryT: 'Resumen de la moneda', qtyAcc: 'Cantidad acumulada', refCapitalCoin: 'Capital histórico de referencia', newInv27: 'Nuevas inversiones 2027', noGoal: 'Sin meta definida', srcShort: (u, p, v) => 'Aportaciones ' + u + ' · PEPE ' + p + ' · ventas ' + v, salesOwn: s => 'Liquidez por ventas de ' + s, capUsed: 'Capital utilizado', sale: 'Venta del activo', simErr: { invalid_amount: 'Importe no válido: escribe un número mayor que cero.', pct_over_100: 'El porcentaje no puede pasar del 100 %.', invalid_fee: 'La comisión debe estar entre 0 y 100 %.', no_price: 'Sin precio: escribe un precio hipotético para estimar las monedas.' }, planShort: 'Plan Maestro', weekN: (a, b) => 'semana ' + a + ' de ' + b, qtyTotalOnly: 'Cantidad total. La app no cuenta staking ni recompensas.', rewardsF: 'Recompensas', archivedF: 'Archivados', archivedTag: 'Archivado', archivedNote: 'Registro archivado: se conserva como historial y no cuenta en los saldos.', updatePrice: 'Actualizar precio', marketPrice: 'Precio de mercado', gi: { netInvested: 'Inversión neta histórica reportada', costBase: 'Base de costo estimada', valueNow: 'Valor actual (precios de mercado)', valueRef: 'Valor en las capturas de apertura', contrib2027: 'Aportaciones personales 2027', realized2027: 'Beneficios realizados 2027', reinvested2027: 'Beneficios reinvertidos 2027' }, giSep: 'Cada indicador se mide por separado; ninguno se suma a otro.', provisionalT: 'Provisional', usdtValT: 'Valoración del USDT', toClassify: 'Por clasificar', usdtValDiff: 'Diferencia de valoración no realizada', usdtValNote: 'Clasificación aprobada por el propietario: las comisiones de trading y tarjeta son comisión; el tipo de cambio USD/USDT forma parte del costo del USDT; la diferencia contra el precio de valoración es una diferencia de valoración no realizada.', classified: 'Clasificado', archivedRO: 'El historial importado está archivado y es de solo lectura.', archivedNote: 'Estás viendo el historial importado del Excel, archivado y de solo lectura. La base vigente es la Base 2027.', testNoteBase: 'TEST privado · Base 2027. El Excel sigue intacto como respaldo histórico.', testNoteArch: 'TEST privado · historial importado del Excel (archivado, solo lectura).', envT: { base2027: 'TEST · 2027', real: 'TEST · ARCHIVO', demo: 'TEST' }, dsT: { base2027: 'Mostrando la Base 2027', real: 'Mostrando el historial archivado', demo: 'Mostrando datos ficticios' }, dsBaseShort: 'Base 2027', dsArchShort: 'Archivo', base27: 'Base 2027', base27Sub: 'Capital de referencia separado de lo que pase desde el 1 de enero', startsOn: d => 'Empieza ' + d, refCapital: 'Capital histórico de referencia', estimatedT: 'Estimado', contrib27: 'Aportaciones 2027', planReturn: 'Rendimiento desde el inicio del plan', realized27: 'Realizadas 2027', rewardsAcc: 'Recompensas acumuladas', rewards27: 'Recompensas 2027', goalCap: 'Meta de capital', personalCap: 'Capital personal', reinvested: 'Beneficios reinvertidos', apart: '(aparte, no se suman)', openProvisional: 'Saldos de apertura del 25 dic: provisionales hasta conciliar lo que pase entre el 25 dic y el 1 ene.', refBlock: 'Saldos de apertura', refAt: 'Fecha de referencia', coinsN: 'monedas', estNote: 'Base estimada = cantidad × costo promedio observado en Crypto.com. No es costo histórico auditado. VTHO no se cuenta, por decisión del propietario.', cdcBlock: 'Indicadores de Crypto.com (independientes)', cdcNet: 'Inversión neta (Net invested)', cdcPl: 'G/P no realizada reportada', cdcValue: 'Valor en las capturas', cdcNote: 'Se guardan tal como los mostró Crypto.com. No se mezclan con la base de costo ni con las aportaciones.', since27: 'Desde el inicio del plan', valueNow: 'Valor actual', withdrawn27: 'Retiros 2027', fees27: 'Comisiones 2027', sinceRef: 'Cambio desde la referencia', remainingGoal: 'Falta para la meta', goalNote: 'Reinvertido = compras de 2027 pagadas con efectivo propio, hasta lo realizado en 2027. Las recompensas no se cuentan. No se suma a las aportaciones, para no contar dos veces el mismo dinero. La inversión neta de Crypto.com es una referencia provisional.', pendingBal: 'Saldo pendiente', pendingNotZero: 'No se cuenta como cero en los totales: los totales se muestran sin esta moneda.', earnLocked: (a, b) => 'En Earn: ' + a + ' · fuera de Earn: ' + b + '. Ya están dentro del total, sin duplicar.', journalT: 'Journal', journalSum: 'Apertura y movimientos con costo promedio', journalNone: 'Sin movimientos todavía.', journalNote: 'Cada fila: fecha, tipo, cantidad, precio, comisión, origen de los fondos, costo promedio antes y después, resultado realizado, reserva disponible y evidencia.', fundingT: { external: 'Tarjeta', reserve: 'Reserva', reference: 'Saldo de referencia' }, reserveShort: 'Reserva', localWarn: 'Modo local: lo que guardes aquí se queda solo en este dispositivo y no se sincroniza.', exclPend: x => 'La ganancia no incluye ' + x + ': falta su costo de referencia.', exclShort: x => 'sin ' + x, exclBal: x => 'Totales sin ' + x + ': saldo pendiente.', cashReg: 'USDT registrado', cashUnv: 'Sin saldo verificado', pendChecks: 'Por verificar', pendChecksSub: 'Datos que solo la app de Crypto.com puede confirmar. No se inventa ningún valor.', pendChecksN: n => n + (n === 1 ? ' dato por verificar con la app de Crypto.com' : ' datos por verificar con la app de Crypto.com'), pk: { cost: 'Costo pendiente', cash: 'Saldo sin verificar', balance: 'Saldo pendiente', earn: 'Earn pendiente' }, pkq: { cost: s => 'Falta el costo del saldo de referencia del 4-dic. Dato necesario: costo promedio o inversión neta que muestra la app para ' + s + '.', cash: s => 'El monto sale solo del Historial. Dato necesario: saldo total de ' + s + ' en la app, incluido Earn.', balance: s => 'No aparece en las capturas de referencia. Dato necesario: cantidad y valor de ' + s + ' en la app.' }, inOpeningShort: 'En saldo 4-dic', costPend: 'Costo pendiente', costPendNote: 'Falta el costo del saldo de referencia del 4 de diciembre. La ganancia de esta moneda sale inflada hasta que se registre.', adjust: 'Ajustar', manualPrice: 'Ajuste manual', manualTag: 'Manual', staleTag: 'Desactualizado', currentPrice: 'Precio actual', autoWas: 'Último precio automático:', manualPriceUsd: 'Precio manual USD', priceNote: 'El precio manual se usa hasta la próxima actualización automática. El precio del simulador es aparte y nunca se guarda.', saveManual: 'Guardar precio manual', backAuto: 'Volver al automático', topHoldings: 'Principales monedas', unrealGain: 'Ganancia no realizada', movesN: 'movimientos', showMore: 'Ver más', details: 'Detalle', planParams: 'Parámetros del plan', exportJson: 'Exportar respaldo JSON', exportCsv: 'Exportar movimientos CSV', importCsv: 'Importar movimientos CSV', analyze: 'Analizar', importN: n => 'Importar ' + n + ' movimientos', csvTemplate: 'Plantilla CSV para el libro de Excel', valid: 'válidos', dups: 'ya existen', invalid: 'con errores',
      lang: 'Idioma', theme: 'Tema', auto: 'Automático', light: 'Claro', dark: 'Oscuro', storage: 'Almacenamiento', modeDb: 'Base de datos central (sincronizada)', modeLocal: 'Modo local (solo este navegador)', loadDemo: 'Cargar datos de demostración', version: 'Versión',
      syncOk: 'Sincronizado', syncing: 'Sincronizando…', local: 'Local', offline: 'Sin conexión', connecting: 'Conectando…', slowConn: 'La base de datos tarda en responder. Los datos pueden estar desactualizados.', useLocal: 'Usar modo local',
      emptyAll: 'Todavía no hay datos.', importFirst: 'Comprobar seguridad e importar el respaldo', testNote: 'TEST · datos ficticios. Excel sigue siendo el registro oficial.', back: 'Regresar', perWeek: '/sem', ofTotal: 'del total',
      museIntro: 'Muse registra y audita; nunca compra ni vende. En TEST, Claude simula a Muse con datos ficticios.', museCan: 'Lo que Muse puede escribir', museRules: ['Movimientos con clave muse-REFERENCIA: la base de datos rechaza crear dos veces la misma clave.', 'Primero como pendiente; pasa a confirmado con el correo de confirmación.', 'Cada registro guarda su evidencia: remitente, asunto, fecha y huella del correo.', 'Análisis técnicos nuevos (nunca sobrescribe los anteriores).', 'Precios actuales e informes descargables.', 'No puede cambiar activos, planes ni estrategias, ni conectarse a un exchange.'],
      museAccess: 'Acceso persistente de Muse', museAccessNote: 'Diseño restringido en TEST: Muse solo escribe en su bandeja y puedes revocarlo aquí. El acceso permanente con una cuenta propia de Muse espera tu autorización.', museRecent: 'Registros recientes de Muse', museStats: 'Resumen',
      addRes: 'Ajuste de reserva', amountSigned: 'Importe (negativo para restar)', capital: 'Capital asignado', reviewDays: 'Días hasta revisión', timeframes: 'Temporalidades', id: 'Identificador', distReinvest: 'Reinversión %', distExpansion: 'Expansión %', distReserves: 'Reservas %', parts: 'Reparto',
      install: 'Instalación en el iPhone', installNote: 'En iPhone: abre la app en Safari, toca Compartir → Añadir a pantalla de inicio. Tus datos viven en tu Supabase privado; la app solo guarda en el aparato la URL del proyecto, la clave pública y tu sesión.'
    },
    en: {}
  };
  I.en = Object.assign({}, I.es, {
    home: 'Home', portfolio: 'Portfolio', strategies: 'Strategies', moves: 'Activity', more: 'More',
    totalValue: 'Current portfolio value', histContrib: 'Historical capital contributed', investedNow: 'Capital invested in coins', investedNowSub: 'Excludes USDT. The goal uses the basis with USDT.', unreal: 'Unrealized', real: 'Realized', ret: 'Return',
    cash: 'General liquidity', reserves: 'Per-coin reserves', pepeCap: 'PEPE operating capital', expansion: 'Expansion fund', unassigned: 'Unassigned', staking: 'Staking',
    distribution: 'Allocation by asset', performance: 'Portfolio performance', valueLine: 'Total value', contribLine: 'Net contributed', planProgress: 'Investment Master Plan', recent: 'Recent transactions',
    lastUpdate: 'Last update', seeAll: 'See all', pendingN: n => n + (n === 1 ? ' transaction awaiting confirmation' : ' transactions awaiting confirmation'),
    findingsN: n => n + (n === 1 ? ' audit finding to review' : ' audit findings to review'), liqSplit: 'How liquidity is split', liqNote: 'Reserves are accounting allocations inside general liquidity; they add no extra balance.',
    overAssigned: 'Allocations exceed real liquidity', week: 'Week', thisWeek: 'This week', compliance: 'Compliance', budget: 'Budget', spent: 'Invested',
    qty: 'Total quantity', avail: 'Available', inStaking: 'Staked', invested: 'Capital invested', avg: 'Average cost', price: 'Current price', posValue: 'Position value', pnl: 'Gain / loss', weight: 'Portfolio weight', goal: 'Accumulation goal', goalPct: 'Goal progress', noGoal: 'No goal',
    reserveTitle: 'Liquidity reserve (USDT)', weeklyAssigned: 'Weekly allocation', unused: 'Unused contributions', pepeProfit: 'PEPE profits', stratProfit: 'Other strategy profits', usedBuys: 'Used in buys', fees: 'Fees', availTotal: 'Available capital', authorized: 'Authorized to invest',
    authBasis: { config: 'by asset settings (no analysis)', analysis: 'by latest analysis', wait: 'analysis says wait', suspend: 'analysis says suspend', pending: 'awaiting confirmation' },
    reserveMoves: 'Reserve activity', adjust: 'Adjustment', allocation: 'Plan allocation', opening_cash: 'Starting USDT split', contribution: 'Contribution split', withdrawal: 'Cash withdrawal', pepe_profit: 'PEPE profit', strategy_profit: 'Strategy profit', buy: 'Buy', fee: 'Fee', release: 'Release', addAdjust: 'Adjust reserve',
    simulator: 'Buy simulator', simNote: 'Simulation only: balances and records do not change.', custom$: 'Amount', hypoPrice: 'Hypothetical price', feeRate: 'Estimated fee %',
    sAmount: 'Proposed buy', sUsed: 'Capital used', sKept: 'Capital kept', sCoins: 'Estimated coins', sFee: 'Estimated fee', sAvg: 'New average cost', sQty: 'New quantity', sLeft: 'Remaining liquidity', sGoal: 'Goal progress', sWeight: 'Portfolio weight', sExceeds: 'The buy exceeds available capital.', sNoReserve: 'This coin has no capital available in its reserve.',
    ta: 'Technical analysis', taNone: 'No analysis recorded for this coin yet.', taAdd: 'Record analysis', taHistory: 'Earlier analyses', trend: 'Trend', structure: 'Structure', supports: 'Supports', resistances: 'Resistances', zones: 'Buy zones', invalidation: 'Invalidation', news: 'News and findings', rating: 'Rating', recommended: 'Recommended', rationale: 'Rationale', evidence: 'Evidence', status: 'Status', by: 'By', at: 'Date',
    st: { buy: 'Buy', wait: 'Wait', suspend: 'Suspend' }, tr: { bull: 'Bullish', bear: 'Bearish', range: 'Sideways' }, pendConf: 'Awaiting confirmation', void: 'Void', voided: 'Voided',
    history: 'Transaction history', charts: 'Capital over time', capLine: 'Capital invested', valLine: 'Position value',
    dca: 'DCA and Master Plan', specs: 'Speculative strategies', newStrategy: 'New strategy', operating: 'Operating capital', committed: 'Committed capital', entries: 'Entries made', curReturn: 'Current return',
    maxGain: 'Max gain this cycle', maxLoss: 'Max loss this cycle', duration: 'Duration', days: 'days', nextReview: 'Next strategic review', gains: 'Realized profits', losses: 'Realized losses', trades: 'Trade history',
    dists: 'Profit distribution', distribute: 'Distribute profit', undistributed: 'Undistributed profit', reviewDue: 'Mandatory strategic review', reviewNote: 'Reaching the deadline does not close the trade: it calls for a review.', markReviewed: 'Mark review done', reinvest: 'Reinvest', reserveParts: 'Reserves', distRule: 'Distribution rule',
    plan: 'Master Plan', year: 'Year', weekly: 'Weekly budget', start: 'Start', end: 'End', reserveTarget: 'Liquidity reserve', dcaMode: 'DCA mode', conditional: 'Conditional on opportunities', fixed: 'Fixed', tiers: 'Staged deployment (%)', allocs: 'Weekly allocation per asset (USD)', pendingApproval: 'Parameters awaiting approval: editable, not final automatic rules.', newPlanYear: 'New plan for year', allocMismatch: 'Allocation total does not match the weekly budget.',
    reports: 'Reports', audit: 'Audit', muse: 'Muse integration', assets: 'Manage assets', data: 'Import and export', settings: 'Settings',
    generate: 'Generate', copy: 'Copy', download: 'Download', copied: 'Copied', saved: 'Saved', schedule: 'Operating calendar',
    sched: ['Monday to Thursday, 8:00 AM: executive report', 'Friday, 8:00 AM: detailed investment proposal', 'Friday, 9:00 AM: transaction verification', 'Friday, 7:00 PM: weekly close report'],
    rk: { daily: 'Daily executive report', technical: 'Per-coin technical report', proposal: 'Weekly investment proposal', reconciliation: 'Transaction reconciliation', weekly: 'Weekly close', monthly: 'Monthly audit', quarterly: 'Quarterly review', annual: 'Annual results' },
    storedReports: 'Reports saved by Muse', noReports: 'Muse has not saved reports yet.', saveAudit: 'Save audit', pastAudits: 'Saved audits', noFindings: 'No findings. The numbers reconcile.',
    fc: { sell_exceeds: 'Sell larger than balance', fee_exceeds: 'Fee larger than balance', negative_cash: 'Liquidity went negative', pending_old: 'Pending for more than 3 days', no_evidence: 'Muse record without evidence', unknown_asset: 'Unregistered coin', total_mismatch: 'Total differs from quantity × price', negative_value: 'Negative value', dup_suspect: 'Possible duplicate', missing_price: 'Coin without current price', reconcile: 'Internal reconciliation does not match', reserve_negative: 'Negative reserve', reserves_exceed_cash: 'Allocations exceed real liquidity', distribution_mismatch: 'Parts do not add up to the distributed total', distribution_nonpositive: 'Distribution without profit', unsupported_type: 'Unsupported type (for example an unreversed SHORT)', sell_locked: 'Sell of coins locked in staking', stake_exceeds: 'Lock larger than balance', unstake_exceeds: 'Unlock larger than locked', lots_mismatch: 'Lots do not match the balance', withdraw_exceeds: 'Coin withdrawal larger than balance', snapshot_diff: 'Difference with the latest app screenshot', opening_cost_pending: 'Reference cost pending in the Excel' },
    envReal: 'TEST · REAL', testNoteReal: 'Private TEST · real data from the master workbook. Excel remains the official record.', dataset: 'Data shown', dsRealShort: 'Real', dsDemoShort: 'Fictional', dsReal: 'Showing real data', dsDemo: 'Showing fictional data', datasetNote: 'Real and fictional data are kept apart and never mix. Muse has no access to the real data.', museRealOff: 'Muse has no access at all to the real data. Muse’s inbox and tests exist only in the fictional data.', openingT: 'Reference balance', inOpeningT: 'Included in the reference',
    recon: 'Reconciliation with screenshots', reconNote: 'Compares the computed figures with what the exchange app shows on a date. It never corrects anything: differences stay for review.', newSnap: 'New reference', snapDate: 'Screenshot date', snapSource: 'Source', calcQty: 'Computed', refQty: 'Reference', diffQty: 'Difference', stOk: 'Reconciled', stDiff: 'Difference, review', stMissing: 'No data', valueDiff: 'Valuation (reported − theoretical)', avgVsApp: 'App average cost − computed', noSnaps: 'No references yet. Add one with the quantities from your screenshots.', earlier: 'Earlier references', liquidityRow: 'USDT liquidity', goalYear: 'Horizon year', horizon: 'Horizon', remainingQty: 'Remaining', perWeekNeed: 'per week until the horizon', gst: { exceeded: 'Exceeded', reached: 'Reached', pending: 'Pending' }, lateGoal: 'Horizon passed', cashReserveRow: 'USDT reserve', reserveTag: 'Reserve',
    skippedN: 'skipped on purpose', skipC: { swap_cash_leg: 'USDT leg of a swap (already reflected in liquidity)', dup_ref: 'repeated transaction ID (only the first counts)', skipped_status: 'cancelled or rejected status' },
    types: { buy: 'Buy', sell: 'Sell', deposit: 'Deposit', withdraw: 'Withdrawal', transfer: 'Transfer', fee: 'Fee', staking: 'Staking reward', reversal: 'Reversal', stake: 'Lock in staking', unstake: 'Unlock from staking', opening: 'Reference balance' },
    locked: 'Locked in staking', rewards: 'Staking rewards', availNow: 'Available to sell', spotBook: 'SPOT position', lotsTitle: 'Acquisition history (lots)', lotsNote: 'Weighted average cost is the official figure for tracking. Lots are kept for future audits and tax calculations; the FIFO result is for reference only.', lotDate: 'Date', lotKind: 'Source', lotQty: 'Acquired', lotLeft: 'Left', lotUnit: 'Unit cost', lotBuy: 'Buy', lotReward: 'Reward', fifoReal: 'FIFO realized result (reference)', fifoOpen: 'FIFO cost of open lots', openLots: 'open lots', spotOnly: 'SPOT-only strategy: no SHORT and no leverage.',
    inbox: 'Muse inbox', inboxNote: 'Muse can only drop records into this inbox. This page checks them and, if valid, creates or confirms the transaction. Muse cannot read or change your transactions, assets, plans or strategies.', processNow: 'Process now', museOn: 'Muse access active', museOff: 'Muse access revoked', revoke: 'Revoke access', enable: 'Enable access', processed: 'Processed', unprocessed: 'Unprocessed', act: { create: 'Created', confirm: 'Confirmed', duplicate: 'Duplicate ignored', discrepancy: 'Discrepancy, review', reject: 'Rejected', held: 'Held (access revoked)' }, auditLog: 'Change history', auditLogNote: 'Every write by the app or by Muse is recorded here and never deleted.', who: 'Who', autoApply: 'Valid entries apply on their own while this page is open.', heldNote: 'With access revoked, new entries are held and not applied.',
    approvals: 'Parameter approval', approved: 'Approved', pendingOk: 'Awaiting approval', tranches: 'Staged deployment of the authorized amount', tranche: 'Tranche', xlsxNote: 'Accepts .xlsx and .csv. Recognizes the master workbook «Historial» sheet: card buys, paired swaps, coin withdrawals, unique ID and status. In TEST import fictional data only; real data awaits your authorization.', sheet: 'Sheet', loadingLib: 'Loading Excel reader…', libFail: 'The Excel reader could not load; export the sheet as CSV.',
    pa: { alloc: 'Allocation per asset', tiers: 'Staged deployment', distribution: 'Profit distribution', reserve: 'Liquidity reserve', weekly: 'Weekly budget' },
    all: 'All', pending: 'Pending', confirmed: 'Confirmed', reversed: 'Reversed', cashF: 'Cash', newTx: 'New transaction', type: 'Type', asset: 'Coin', date: 'Date', amountQty: 'Quantity', priceUsd: 'Price USD', totalUsd: 'Total USD', feeUsd: 'Fee USD', ref: 'Reference', note: 'Note', funding: 'Source of funds', fromReserve: 'Coin reserve', external: 'Outside the reserve', strategy: 'Strategy', none: 'None',
    save: 'Save', cancel: 'Cancel', saveAnyway: 'Save anyway', dupWarn: 'An identical transaction exists that day. Check it is not a duplicate.', confirmTx: 'Confirm', reverse: 'Reverse', correct: 'Correct', source: 'Source', created: 'Created', reversalOf: 'Reverses', correctionOf: 'Corrects', reverseAsk: 'This creates a reversal record. The original stays visible and stops counting.',
    errs: { type: 'Choose a type', date: 'Invalid date', asset: 'Choose a coin', qty: 'Quantity above zero', total: 'Total above zero', status: 'Invalid status', reversalOf: 'Missing original record' },
    addAsset: 'Add asset', editAsset: 'Edit asset', symbol: 'Symbol', name: 'Name', color: 'Color', icon: 'Icon (image)', kind: 'Asset type', accumulation: 'Long-term accumulation', speculative: 'Speculative', maxEntry: 'Default max entry (%)', indicators: 'Analysis timeframes', archived: 'Archived', active: 'Active', revertLast: 'Revert last change', changes: 'Change history', weeklyBudgetAsset: 'Weekly budget (this year’s plan)',
    nothingPending: 'Nothing left to verify.', investedShort: 'Invested', distShort: 'Allocation', weightShort: 'Weight', invVsVal: 'Invested vs. value', costShort: 'Cost', valueToday: 'Value today', valueShort: 'Value', keptShort: 'Kept', weekShort: 'Wk', ofN: n => 'of ' + n, noHist: 'No history yet: the line fills in with your data day by day', noHistShort: 'No price history yet', periodT: 'Chart period', yearShort: 'Year', qtyShort: 'Quantity', avgShort: 'Avg cost', canInvest: 'You can invest today', ofPlanRing: 'Its share of the plan', worthPct: p => 'Worth ' + p + '% of what it cost', worthMore: r => 'Worth ' + r.toFixed(2) + '× what it cost', claudeBtn: 'From Claude', claudeT: 'Pending from Claude', claudeSub: 'Movements from your Crypto.com emails, ready to review', claudePaste: 'Block Claude left you in the chat', claudePasteBtn: 'Paste', claudeCheck: 'Review', claudeHow: 'Copy the block that starts with MMI1 in the chat, tap Paste and review. Nothing is saved until you tap Register; it saves with your own session and skips what is already recorded.', mmiErr: { no_block: 'No MMI1 block found. Copy the whole block, from MMI1 to FIN.', no_end: 'The FIN line is missing. Copy the whole block.', checksum: 'The check does not match: the block was copied incompletely or changed. Nothing was recorded.', count: 'The number of movements does not match the block. Nothing was recorded.' }, mmiBad: 'Error', mmiNew: 'New', mmiDup: 'Already recorded', mmiCard: '(card)', mmiNewCoin: 'new coin', mmiSum: (w, a, d, b) => 'Week ' + (w || '—') + ': ' + a + ' new · ' + d + ' already recorded' + (b ? ' · ' + b + ' with errors' : ''), mmiReg: n => 'Register ' + n + (n === 1 ? ' movement' : ' movements'), mmiDone: (n, s) => 'Registered ' + n + '.' + (s ? ' Skipped ' + s + ' (already there).' : ''), mmiManual: 'Press and hold the box and choose Paste', navShort: { recent: 'Recent', perf: 'Performance', liq: 'Cash split' }, perCoinT: 'How much you can invest in each coin', ofPlan: 'of plan', modeCash: k => (k > 0 ? k + '% of all your USDT is kept untouched and ' + (100 - k) + '% is split with the plan percentages. Each new contribution is split the same way.' : 'All your USDT is split with the plan percentages, and each new contribution is added the same way.') + ' Sales go back to their coin\u2019s reserve and buys draw it down.', keptT: k => 'Kept liquidity (' + k + '%, untouched)', keptRowT: k => 'Kept · ' + k + '%', keptSub: 'Not used for buys', modeWeekly: 'Only the plan\u2019s weekly allocation is split; the rest of the USDT stays unassigned.', useCash: 'Split all USDT', useWeekly: 'Split weekly only', investedTotalSub: 'All-time · provisional', coinsCost: 'Cost of your coins', costBaseEst: 'Estimated cost basis', costBasePlus: 'Estimated cost basis + contributions', reservesShort: 'Reserves', noUsdt: 'Excl. USDT', liquidityShort: 'Liquidity', assetsN: 'assets', others: 'Other', daysShort: 'days', fewPrices: 'Few saved prices for the chart yet; it fills in with the 6-hour update.', liqShort: 'Liquidity', simShort: 'Simulate', taShort: 'Analysis', stratPending: 'PEPE operating capital and profit split pending your approval. SPOT only, reviewed every 90 days; it never closes by itself.', coinSummaryT: 'Coin summary', qtyAcc: 'Accumulated quantity', refCapitalCoin: 'Historical reference capital', newInv27: 'New 2027 investments', noGoal: 'No goal set', srcShort: (u, p, v) => 'Contributions ' + u + ' · PEPE ' + p + ' · sales ' + v, salesOwn: s => 'Liquidity from ' + s + ' sales', capUsed: 'Capital used', sale: 'Asset sale', simErr: { invalid_amount: 'Invalid amount: enter a number above zero.', pct_over_100: 'The percentage cannot exceed 100%.', invalid_fee: 'The fee must be between 0 and 100%.', no_price: 'No price: enter a hypothetical price to estimate coins.' }, planShort: 'Master Plan', weekN: (a, b) => 'week ' + a + ' of ' + b, qtyTotalOnly: 'Total quantity. The app does not count staking or rewards.', rewardsF: 'Rewards', archivedF: 'Archived', archivedTag: 'Archived', archivedNote: 'Archived record: kept as history and not counted in balances.', updatePrice: 'Update price', marketPrice: 'Market price', gi: { netInvested: 'Reported historical net investment', costBase: 'Estimated cost basis', valueNow: 'Current value (market prices)', valueRef: 'Value in the opening captures', contrib2027: '2027 personal contributions', realized2027: '2027 realized profits', reinvested2027: '2027 reinvested profits' }, giSep: 'Each indicator is measured on its own; none is added to another.', provisionalT: 'Provisional', usdtValT: 'USDT valuation', toClassify: 'To classify', usdtValDiff: 'Unrealized valuation difference', usdtValNote: 'Classification approved by the owner: trading and card fees are fees; the USD/USDT exchange rate is part of the USDT cost; the gap against the valuation price is an unrealized valuation difference.', classified: 'Classified', archivedRO: 'The imported history is archived and read-only.', archivedNote: 'You are viewing the history imported from Excel, archived and read-only. The current base is Base 2027.', testNoteBase: 'Private TEST · Base 2027. The Excel stays untouched as the historical backup.', testNoteArch: 'Private TEST · history imported from Excel (archived, read-only).', envT: { base2027: 'TEST · 2027', real: 'TEST · ARCHIVE', demo: 'TEST' }, dsT: { base2027: 'Showing Base 2027', real: 'Showing the archived history', demo: 'Showing fictional data' }, dsBaseShort: 'Base 2027', dsArchShort: 'Archive', base27: 'Base 2027', base27Sub: 'Reference capital kept apart from what happens from January 1', startsOn: d => 'Starts ' + d, refCapital: 'Historical reference capital', estimatedT: 'Estimated', contrib27: '2027 contributions', planReturn: 'Return since plan start', realized27: '2027 realized', rewardsAcc: 'Accumulated rewards', rewards27: '2027 rewards', goalCap: 'Capital goal', personalCap: 'Personal capital', reinvested: 'Reinvested profits', apart: '(shown apart, not added)', openProvisional: 'Dec 25 opening balances: provisional until what happens between Dec 25 and Jan 1 is reconciled.', refBlock: 'Opening balances', refAt: 'Reference date', coinsN: 'coins', estNote: 'Estimated basis = quantity × average cost shown by Crypto.com. Not an audited historical cost. VTHO is not counted, per the owner.', cdcBlock: 'Crypto.com indicators (independent)', cdcNet: 'Net invested', cdcPl: 'Reported unrealized P/L', cdcValue: 'Value in the captures', cdcNote: 'Kept exactly as Crypto.com showed them. Not mixed with cost basis or contributions.', since27: 'Since plan start', valueNow: 'Current value', withdrawn27: '2027 withdrawals', fees27: '2027 fees', sinceRef: 'Change since reference', remainingGoal: 'Left to goal', goalNote: 'Reinvested = 2027 buys paid with own cash, capped at 2027 realized profits. Rewards are not counted. Not added to contributions, so the same money is not counted twice. Crypto.com net investment is a provisional reference.', pendingBal: 'Balance pending', pendingNotZero: 'Not counted as zero: totals are shown without this coin.', earnLocked: (a, b) => 'In Earn: ' + a + ' · outside Earn: ' + b + '. Already inside the total, not duplicated.', journalT: 'Journal', journalSum: 'Opening and moves with average cost', journalNone: 'No moves yet.', journalNote: 'Each row: date, type, quantity, price, fee, source of funds, average cost before and after, realized result, available reserve and evidence.', fundingT: { external: 'Card', reserve: 'Reserve', reference: 'Reference balance' }, reserveShort: 'Reserve', localWarn: 'Local mode: what you save stays on this device only and does not sync.', exclPend: x => 'Gain excludes ' + x + ': its reference cost is missing.', exclShort: x => 'excl. ' + x, exclBal: x => 'Totals exclude ' + x + ': balance pending.', cashReg: 'Recorded USDT', cashUnv: 'Balance not verified', pendChecks: 'To verify', pendChecksSub: 'Data only the Crypto.com app can confirm. No value is made up.', pendChecksN: n => n + (n === 1 ? ' item to verify with the Crypto.com app' : ' items to verify with the Crypto.com app'), pk: { cost: 'Cost pending', cash: 'Balance unverified', balance: 'Balance pending', earn: 'Earn pending' }, pkq: { cost: s => 'The cost of the Dec 4 reference balance is missing. Needed: the average cost or net invested the app shows for ' + s + '.', cash: s => 'The amount comes only from the history. Needed: total ' + s + ' balance in the app, including Earn.', balance: s => 'Not in the reference captures. Needed: ' + s + ' quantity and value in the app.' }, inOpeningShort: 'In Dec 4 balance', costPend: 'Cost pending', costPendNote: 'The cost of the December 4 reference balance is missing. This coin\'s gain is overstated until it is entered.', adjust: 'Adjust', manualPrice: 'Manual override', manualTag: 'Manual', staleTag: 'Out of date', currentPrice: 'Current price', autoWas: 'Last automatic price:', manualPriceUsd: 'Manual price USD', priceNote: 'A manual price is used until the next automatic update. The simulator price is separate and never saved.', saveManual: 'Save manual price', backAuto: 'Back to automatic', topHoldings: 'Top coins', unrealGain: 'Unrealized gain', movesN: 'transactions', showMore: 'Show more', details: 'Details', planParams: 'Plan parameters', exportJson: 'Export JSON backup', exportCsv: 'Export transactions CSV', importCsv: 'Import transactions CSV', analyze: 'Analyze', importN: n => 'Import ' + n + ' transactions', csvTemplate: 'CSV template for the Excel workbook', valid: 'valid', dups: 'already exist', invalid: 'with errors',
    lang: 'Language', theme: 'Theme', auto: 'Automatic', light: 'Light', dark: 'Dark', storage: 'Storage', modeDb: 'Central database (synced)', modeLocal: 'Local mode (this browser only)', loadDemo: 'Load demo data', version: 'Version',
    syncOk: 'Synced', syncing: 'Syncing…', local: 'Local', offline: 'Offline', connecting: 'Connecting…', slowConn: 'The database is slow to respond. Data may be out of date.', useLocal: 'Use local mode',
    emptyAll: 'No data yet.', importFirst: 'Run the security check and import the backup', testNote: 'TEST · fictional data. Excel remains the official record.', back: 'Back', perWeek: '/wk', ofTotal: 'of total',
    museIntro: 'Muse records and audits; it never buys or sells. In TEST, Claude simulates Muse with fictional data.', museCan: 'What Muse can write', museRules: ['Transactions keyed muse-REFERENCE: the database refuses to create the same key twice.', 'First as pending; confirmed once the confirmation email arrives.', 'Every record keeps its evidence: sender, subject, date and email fingerprint.', 'New technical analyses (never overwrites earlier ones).', 'Current prices and downloadable reports.', 'Cannot change assets, plans or strategies, or connect to an exchange.'],
    museAccess: 'Muse persistent access', museAccessNote: 'Restricted design in TEST: Muse only writes to its inbox and you can revoke it here. Permanent access with Muse’s own account awaits your authorization.', museRecent: 'Recent Muse records', museStats: 'Summary',
    addRes: 'Reserve adjustment', amountSigned: 'Amount (negative to subtract)', capital: 'Assigned capital', reviewDays: 'Days until review', timeframes: 'Timeframes', id: 'Identifier', distReinvest: 'Reinvest %', distExpansion: 'Expansion %', distReserves: 'Reserves %', parts: 'Split',
    install: 'Installing on iPhone', installNote: 'On iPhone: open the app in Safari, tap Share → Add to Home Screen. Your data lives in your private Supabase; the app only stores the project URL, the public key and your session on the device.'
  });
  const t = k => (I[prefs.lang] && I[prefs.lang][k] != null ? I[prefs.lang][k] : I.es[k] != null ? I.es[k] : k);

  /* ---------- formato ---------- */
  const loc = () => prefs.lang === 'en' ? 'en-US' : 'es-PR';
  const usd = (v, d) => new Intl.NumberFormat(loc(), { style: 'currency', currency: 'USD', minimumFractionDigits: d != null ? d : 2, maximumFractionDigits: d != null ? d : 2 }).format(v || 0);
  const pxf = v => { const a = Math.abs(v || 0); if (a > 0 && a < 0.01) return new Intl.NumberFormat(loc(), { style: 'currency', currency: 'USD', maximumSignificantDigits: 4 }).format(v); const d = a === 0 ? 2 : a < 1 ? 4 : 2; return usd(v, d); };
  const ago = d => { const x = new Date(d); if (isNaN(x)) return ''; const m = Math.max(0, Math.round((Date.now() - x) / 60000)); const en = prefs.lang === 'en'; if (m < 1) return en ? 'just now' : 'ahora'; if (m < 60) return (en ? '' : 'hace ') + m + ' min' + (en ? ' ago' : ''); const h = Math.round(m / 60); if (h < 48) return (en ? '' : 'hace ') + h + ' h' + (en ? ' ago' : ''); return df(d); };
  const qf = v => new Intl.NumberFormat(loc(), { maximumFractionDigits: Math.abs(v) >= 1000 ? 2 : 4 }).format(v || 0);
  const pf = (v, sign) => (sign && v > 0 ? '+' : '') + new Intl.NumberFormat(loc(), { maximumFractionDigits: 2, minimumFractionDigits: 1 }).format((v || 0) * 100) + '%';
  const cls = v => v > 0.004 ? 'pos' : v < -0.004 ? 'neg' : 'mute';
  const df = d => { if (!d) return ''; const s = String(d); const [y, m, dd] = s.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, dd).toLocaleDateString(loc(), { day: 'numeric', month: 'short', year: 'numeric' }); };
  const dtf = d => { if (!d) return '—'; const x = new Date(d); return isNaN(x) ? df(d) : x.toLocaleString(loc(), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }); };

  /* ---------- iconos (trazo, estilo MM Finance) ---------- */
  const P = {
    home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>', pie: '<path d="M12 3a9 9 0 1 0 9 9h-9z"/><path d="M14 3.2A9 9 0 0 1 20.8 10H14z"/>', target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
    swap: '<path d="M7 4L3 8l4 4"/><path d="M3 8h14"/><path d="M17 20l4-4-4-4"/><path d="M21 16H7"/>', dots: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>', back: '<path d="M15 5l-7 7 7 7"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', chart: '<path d="M4 19V5"/><path d="M4 19h16"/><path d="M7 15l4-4 3 3 5-6"/>', wallet: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M16 12h5"/><path d="M3 9h15V6"/>',
    shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>', file: '<path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4"/><path d="M9 13h6M9 17h6"/>', robot: '<rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 4v4"/><circle cx="9.5" cy="13" r="1"/><circle cx="14.5" cy="13" r="1"/>',
    coins: '<ellipse cx="9" cy="7" rx="6" ry="3"/><path d="M3 7v5c0 1.7 2.7 3 6 3s6-1.3 6-3V7"/><path d="M9 15v2c0 1.7 2.7 3 6 3s6-1.3 6-3v-5c0-1.7-2.7-3-6-3"/>', db: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>', cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    flask: '<path d="M9 3h6M10 3v6l-6 10a1.5 1.5 0 0 0 1.3 2h13.4a1.5 1.5 0 0 0 1.3-2L14 9V3"/><path d="M7 15h10"/>', sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>', moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4 6.5 6.5 0 0 0 20 14.5z"/>', autoT: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18" /><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/>',
    trend: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>', layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>', rocket: '<path d="M5 15c-1.5 1.5-2 4.5-2 6 1.5 0 4.5-.5 6-2"/><path d="M9 15l-3-3c1-4 5-9 12-9 0 7-5 11-9 12z"/><circle cx="14.5" cy="9.5" r="1.5"/>'
  };
  const ic = (k, extra) => '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"' + (extra || '') + '>' + (P[k] || '') + '</svg>';

  /* ---------- estado derivado ---------- */
  const PAL = ['#3b82f6', '#9ca3af', '#22d3ee', '#2dd4a0', '#f5c451', '#a78bfa', '#4ade80', '#f97316', '#ec4899', '#eab308'];
  const state = () => ({ assets: vals('assets'), txns: vals('txns'), prices: S.prices, plans: S.plans, strategies: S.strategies, distributions: vals('distributions'), reserveMoves: vals('reserveMoves'), analysis: vals('analysis'), snapshots: vals('snapshots'), today: today() });
  function D() {
    if (memo.v === ver && memo.day === today()) return memo;
    const st = state(); const c = E.compute(st); const R = E.reserves(st); const L = E.liquidity(st); const A = E.audit(st);
    const assets = st.assets.slice().sort((a, b) => (a.archived - b.archived) || String(a.symbol).localeCompare(String(b.symbol)));
    memo = { v: ver, day: today(), st, c, R, L, A, assets };
    return memo;
  }
  const assetOf = sym => S.assets[sym] || { symbol: sym, name: sym };
  const colorOf = sym => { const a = S.assets[sym]; if (a && /^#[0-9a-fA-F]{6}$/.test(a.color || '')) return a.color; const keys = Object.keys(S.assets).sort(); const i = Math.max(0, keys.indexOf(sym)); return PAL[i % PAL.length]; };
  const coinBadge = (sym, lg) => { const a = S.assets[sym]; const img = a && safeImg(a.icon); return '<span class="coin' + (lg ? ' lg' : '') + '" style="background:' + colorOf(sym) + '">' + (img ? '<img alt="" src="' + img + '">' : esc(String(sym).slice(0, 4))) + '</span>'; };
  const lastUpdate = () => { let m = lastSync ? lastSync.toISOString() : ''; for (const c of COLLS) for (const d of Object.values(S[c])) { const x = d.updatedAt || d.createdAt || d.at; if (x && String(x) > m) m = String(x); } return m; };

  /* ---------- almacenamiento ---------- */
  const strip = o => { const x = Object.assign({}, o); delete x.id; delete x.log; return x; };
  const clean = o => JSON.parse(JSON.stringify(o, (k, v) => v === undefined ? undefined : v));
  function bump() { ver++; schedule(); if (typeof scheduleApply === 'function') scheduleApply(); }
  function saveLocal() { ls.set('mmi.local.v1', S); }
  async function put(coll, id, data, action) {
    if (readOnlyDs() && coll !== 'prices') { toast(t('archivedRO')); throw new Error(t('archivedRO')); }
    data = clean(Object.assign({}, data, { id }));
    const existed = !!S[coll][id];
    if (mode === 'db') await db.doc(dpath(coll) + '/' + id).set(data);
    else { S[coll][id] = data; saveLocal(); bump(); }
    if (coll !== 'auditLog') await logAudit(coll, id, action || (existed ? 'update' : 'create'), data.createdBy === 'muse' || data.source === 'muse' ? 'muse' : 'app', data);
  }
  async function logAudit(coll, id, action, by, data) {
    const at = nowIso(); const lid = 'log-' + at.replace(/[^0-9]/g, '') + '-' + Math.random().toString(36).slice(2, 7);
    const e = clean({ at, coll, docId: id, action, by, fp: E.fnv(JSON.stringify(strip(data || {}))), type: data && data.type, asset: data && data.asset });
    try { if (mode === 'db') await db.doc(dpath('auditLog') + '/' + lid).set(Object.assign({ id: lid }, e)); else { S.auditLog[lid] = Object.assign({ id: lid }, e); saveLocal(); bump(); } } catch (err) { /* el registro principal ya se guardó */ }
  }
  async function existsDoc(coll, id) {
    if (mode === 'db') { const s = await db.doc(dpath(coll) + '/' + id).get(); return s.exists; }
    return !!S[coll][id];
  }
  async function patch(coll, id, fields, action) {
    const cur = S[coll][id]; if (!cur) throw new Error('missing');
    const log = (cur.log || []).concat([{ at: nowIso(), by: 'app', action, prev: strip(cur) }]).slice(-15);
    await put(coll, id, Object.assign(strip(cur), fields, { log, updatedAt: nowIso() }), action);
  }
  async function revertLast(coll, id) {
    const cur = S[coll][id]; const last = (cur.log || []).slice(-1)[0]; if (!last || !last.prev) return;
    const log = (cur.log || []).slice(0, -1).concat([{ at: nowIso(), by: 'app', action: 'revert' }]);
    await put(coll, id, Object.assign({}, last.prev, { log, updatedAt: nowIso() }), 'revert');
  }
  const museEnabled = () => !(S.config.muse && S.config.muse.enabled === false);
  const tabId = 'tab-' + Math.random().toString(36).slice(2, 10);
  let applying = false;
  async function applyInbox(manual) {
    if (applying || isRealDs()) return 0; const items = vals('museInbox').filter(x => !x.processed); if (!items.length) return 0;
    const enabled = museEnabled(); if (!enabled) { if (manual) toast(t('heldNote')); return 0; }
    applying = true; let n = 0;
    try {
      if (mode === 'db') { const l = await db.doc('config/muse-applier').acquire({ holder: tabId, ttlMs: 20000 }); if (!l || !l.acquired) return 0; }
      const res = E.processInbox(items, state(), { enabled }); const confirmed = new Set();
      for (const r of res) {
        if (r.action === 'held') continue;
        if (r.action === 'create') await put('txns', r.key, Object.assign({}, r.txn, { createdAt: nowIso() }), 'muse-create');
        else if (r.action === 'confirm' && !r.merged && !confirmed.has(r.key) && S.txns[r.key]) { confirmed.add(r.key); await patch('txns', r.key, { status: 'confirmed', confirmedAt: nowIso(), confirmEvidence: r.evidence }, 'muse-confirm'); }
        const it = S.museInbox[r.inboxId]; if (!it) continue;
        await put('museInbox', r.inboxId, Object.assign(strip(it), { processed: true, processedAt: nowIso(), result: clean({ action: r.action, key: r.key, reasons: r.reasons }) }), 'muse-' + r.action); n++;
      }
    } catch (e) { if (manual) toast(String(e && e.code || e)); } finally { applying = false; }
    if (manual) toast(t('processed') + ': ' + n); return n;
  }
  let applyT = 0; function scheduleApply() { if (mode !== 'db' || isRealDs() || !synced || applyT) return; if (!vals('museInbox').some(x => !x.processed) || !museEnabled()) return; applyT = setTimeout(() => { applyT = 0; applyInbox(false); }, 1500); }
  const newId = p => p + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  async function initStore() {
    if (self.MMStore) { /* GitHub Pages + Supabase: la pantalla «Conectar / Entrar» de store.js va primero */
      let ns = null; try { ns = await self.MMStore.ready(); } catch (e) { dbErr = (e && e.code) || 'unavailable'; render(); return; }
      db = ns; mode = 'db'; const timer = setTimeout(() => { if (!synced) { slow = true; render(); } }, 10000);
      try { const cs = await db.doc('config/app').get(); const cd = cs.exists ? cs.data() : null; dataset = cd && DATASETS.includes(cd.dataset) ? cd.dataset : 'base2027'; } catch (e) { dataset = 'base2027'; }
      subscribeAll(timer); render(); return;
    }
    const timer = setTimeout(() => { if (!synced) { slow = true; render(); } }, 10000);
    let ns = null;
    try { ns = self.claude && self.claude.use ? await self.claude.use('db') : null; } catch (e) { ns = null; }
    try { dl = self.claude && self.claude.use ? await self.claude.use('downloads') : null; } catch (e) { dl = null; }
    if (mode === 'local') { clearTimeout(timer); return; }
    if (!ns) { clearTimeout(timer); startLocal(); return; }
    db = ns; mode = 'db';
    try { const cs = await db.doc('config/app').get(); const cd = cs.exists ? cs.data() : null; dataset = cd && DATASETS.includes(cd.dataset) ? cd.dataset : 'demo'; } catch (e) { dataset = 'demo'; }
    subscribeAll(timer);
    render();
  }
  function subscribeAll(timer) {
    unsubs.forEach(u => { try { u(); } catch (e) { } }); unsubs = []; COLLS.forEach(c => S[c] = {}); waiting.clear(); synced = false; memo = { v: -1 };
    for (const c of COLLS) {
      if (isRealDs() && c === 'museInbox') continue; waiting.add(c);
      unsubs.push(db.collection(dpath(c)).onSnapshot(snap => {
        const o = {}; for (const d of snap.docs) { const x = d.data(); if (x) o[d.id] = Object.assign({}, x, { id: d.id }); }
        S[c] = o; if (!snap.metadata.fromCache) waiting.delete(c);
        if (!waiting.size && !synced) { synced = true; slow = false; if (timer) clearTimeout(timer); }
        lastSync = new Date(); bump();
      }, err => { dbErr = err && err.code || 'unavailable'; if (timer) clearTimeout(timer); render(); }));
    }
  }
  async function switchDataset(ds) {
    if (mode !== 'db' || !DATASETS.includes(ds) || ds === dataset) return;
    await db.doc('config/app').set({ dataset: ds, changedAt: nowIso(), changedBy: 'app' }); dataset = ds; subscribeAll(null); toast(t('dsT')[ds]); render();
  }
  function startLocal() {
    mode = 'local'; synced = true; const saved = ls.get('mmi.local.v1', null);
    if (saved) COLLS.forEach(c => S[c] = saved[c] || {});
    bump();
  }
  function loadDemoLocal() {
    const d = DEMO.build(); const map = { assets: 'symbol' };
    for (const c of COLLS) { S[c] = {}; const src = d[c]; if (!src) continue;
      if (Array.isArray(src)) src.forEach(x => S[c][x[map[c] || 'id']] = x); else for (const k in src) S[c][k] = Object.assign({ id: k }, src[k]); }
    S.assets = {}; d.assets.forEach(a => S.assets[a.symbol] = Object.assign({ id: a.symbol }, a)); S.prices = {}; for (const k in d.prices) S.prices[k] = Object.assign({ id: k }, d.prices[k]);
    saveLocal(); bump();
  }

  /* ---------- enrutado ---------- */
  const route = () => { const full = decodeURIComponent(location.hash.slice(1)) || 'inicio'; const [h, sub] = full.split('--'); const [r, ...rest] = h.split('-'); return { r, arg: rest.join('-'), sub: sub || '', main: h }; };
  const TAB_OF = { inicio: 'inicio', portafolio: 'portafolio', coin: 'portafolio', estrategias: 'estrategias', estrategia: 'estrategias', plan: 'estrategias', movimientos: 'movimientos', mas: 'mas', informes: 'mas', auditoria: 'mas', muse: 'mas', activos: 'mas', datos: 'mas', ajustes: 'mas', conciliacion: 'mas' };
  const PARENT = { coin: 'portafolio', estrategia: 'estrategias', plan: 'estrategias', informes: 'mas', auditoria: 'mas', muse: 'mas', activos: 'mas', datos: 'mas', ajustes: 'mas', conciliacion: 'mas' };
  const go = h => { location.hash = h; };

  let rq = 0; function schedule() { if (rq) return; rq = requestAnimationFrame(() => { rq = 0; render(); }); }
  let deferred = false;
  function render() {
    const ae = document.activeElement;
    if (ae && ae.closest && ae.closest('#view') && /INPUT|SELECT|TEXTAREA/.test(ae.tagName)) { deferred = true; renderChrome(); return; }
    deferred = false; renderChrome();
    const { r, arg } = route(); const v = $('#view');
    let html;
    try {
      if (mode === 'connecting' && !synced) html = '<div class="empty">' + esc(t('connecting')) + (slow ? '<p>' + esc(t('slowConn')) + '</p>' + (self.MMStore ? '' : '<button class="btn ghost" data-act="useLocal">' + esc(t('useLocal')) + '</button>') : '') + '</div>';
      else { const { sub } = route(); html = (VIEWS[r] || VIEWS.inicio)(arg, sub); }
    } catch (e) { html = '<div class="msg err">Error: ' + esc(e.message) + '</div>'; console.error(e); }
    if (mode === 'local') html = '<div class="msg warn" style="margin-bottom:10px">' + esc(t('localWarn')) + '</div>' + html;
    v.innerHTML = html + '<p class="mute foot">' + esc(dataset === 'base2027' ? t('testNoteBase') : dataset === 'real' ? t('testNoteArch') : t('testNote')) + ' · v' + VERSION + '</p>';
    afterRender();
  }
  function renderChrome() {
    const { r } = route(); const tab = TAB_OF[r] || 'inicio';
    const tabs = [['inicio', 'home', 'home'], ['portafolio', 'pie', 'portfolio'], ['estrategias', 'target', 'strategies'], ['movimientos', 'swap', 'moves'], ['mas', 'dots', 'more']];
    $('#tabs').innerHTML = tabs.map(([h, i, k]) => '<a href="#' + h + '"' + (h === tab ? ' aria-current="page"' : '') + '>' + ic(i) + '<span>' + esc(t(k)) + '</span></a>').join('');
    const { sub: sb, main: mn } = route(); const par = sb ? (sb.includes('-') ? mn + '--' + sb.split('-')[0] : mn) : PARENT[r]; $('#backSlot').innerHTML = par ? '<a class="back" href="#' + par + '" aria-label="' + esc(t('back')) + '">' + ic('back') + '</a>' : '';
    const ec = $('#envChip'); if (ec) { ec.textContent = t('envT')[dataset] || 'TEST'; ec.className = 'chip test' + (isRealDs() ? ' real' : ''); }
    const sc = $('#syncChip'); const ok = mode === 'db' && synced && !dbErr;
    sc.textContent = mode === 'local' ? t('local') : dbErr ? t('offline') : synced ? t('syncOk') : t('syncing'); sc.className = 'chip ' + (ok ? 'ok' : mode === 'local' || dbErr ? 'off' : '');
    $('#langBtn').textContent = prefs.lang === 'es' ? 'EN' : 'ES';
    $('#themeBtn').innerHTML = ic(prefs.theme === 'light' ? 'sun' : prefs.theme === 'dark' ? 'moon' : 'autoT'); $('#themeBtn').setAttribute('aria-label', t('theme') + ': ' + t(prefs.theme));
    document.documentElement.lang = prefs.lang;
  }
  function applyTheme() { const r = document.documentElement; if (prefs.theme === 'auto') { if (r.dataset.mmiTheme) { delete r.dataset.theme; delete r.dataset.mmiTheme; } } else { r.dataset.theme = prefs.theme; r.dataset.mmiTheme = '1'; } }

  /* ---------- componentes ---------- */
  const kpi = (k, v, s, c, icon) => '<div class="card kpi' + (c === 'gold' ? ' gold' : '') + '"><div class="k">' + (icon ? ic(icon) : '') + esc(k) + '</div><div class="v ' + (c && c !== 'gold' ? c : '') + '">' + v + '</div>' + (s ? '<div class="s">' + s + '</div>' : '') + '</div>';
  const bar = (p, gold) => '<div class="bar' + (gold ? ' gold' : '') + '"><span style="width:' + Math.max(0, Math.min(100, p * 100)).toFixed(1) + '%"></span></div>';
  const tag = (txt, c) => '<span class="tag ' + (c || '') + '">' + esc(txt) + '</span>';
  const txRow = tx => {
    const rev = D().c.reversed.has(tx.id); const sym = tx.asset && tx.asset !== 'USD' ? tx.asset : null; const tot = E.txTotal(tx);
    const sign = tx.type === 'deposit' || tx.type === 'sell' ? '+' : tx.type === 'buy' || tx.type === 'withdraw' || tx.type === 'fee' ? '−' : '';
    const st = tx.archived ? tag(t('archivedTag'), 'mute') : tx.type === 'reversal' ? tag(t('types').reversal, 'mute') : rev ? tag(t('reversed'), 'mute') : tx.status === 'pending' ? tag(t('pending'), 'pend') : tx.inOpening ? tag(t('inOpeningShort'), 'mute') : '';
    const sub = [df(tx.date), tx.qty ? qf(tx.qty) + (tx.price ? ' @ ' + pxf(tx.price) : '') : '', tx.source === 'muse' ? 'Muse' : tx.source === 'claude' ? 'Claude' : ''].filter(Boolean).join(' · ');
    return '<button class="item" data-tx="' + esc(tx.id) + '">' + (sym ? coinBadge(sym) : '<span class="coin" style="background:#3a3a3e">' + ic(tx.type === 'reversal' ? 'swap' : 'wallet') + '</span>') +
      '<span><span class="t" style="white-space:normal">' + esc(t('types')[tx.type] || tx.type) + (sym ? ' ' + esc(sym) : '') + '</span><span class="d" style="white-space:normal">' + (st ? st + ' ' : '') + esc(sub) + '</span></span>' +
      '<span class="r"><b' + (rev ? ' style="text-decoration:line-through;opacity:.6"' : '') + '>' + (tx.type === 'reversal' ? '' : esc(sign) + usd(tot || num(tx.fee))) + '</b>' + (tx.fee && tx.type !== 'fee' ? '<span class="mute">' + esc(t('fee')) + ' ' + usd(tx.fee) + '</span>' : '') + '</span></button>';
  };
  /* Fila de navegación hacia una subpantalla: título, resumen corto y flecha. */
  const navRow = (href, icon, title, sumHtml, short) => '<a class="item navrow" href="#' + esc(href) + '"' + (short ? ' aria-label="' + esc(title) + '"' : '') + '><span class="coin nav">' + ic(icon) + '</span><span><span class="t">' + esc(short || title) + '</span>' + (sumHtml ? '<span class="d">' + sumHtml + '</span>' : '') + '</span><span class="r">' + ic('back', ' style="transform:rotate(180deg)"') + '</span></a>';
  const navCard = (rows, grid) => '<div class="card nav' + (grid ? ' navgrid' : '') + '"><div class="list">' + rows.filter(Boolean).join('') + '</div></div>';
  const subHead = (title, sub) => '<div class="head"><div style="flex:1;min-width:0"><h1>' + esc(title) + '</h1>' + (sub ? '<p>' + sub + '</p>' : '') + '</div></div>';
  /* Lo que falta verificar contra la app de Crypto.com: costo de referencia, saldo de USDT y saldos pendientes. */
  function pendingChecks() {
    const { c, st } = D(); const out = [];
    for (const s of (c.costPendingSyms || [])) out.push({ sym: s, kind: 'cost' });
    if (isRealDs()) { const snap = E.latestSnapshot(st); const it = snap && snap.items || {}; if (!it.USDT && !it.USD) out.push({ sym: 'USDT', kind: 'cash' }); }
    for (const a of Object.values(S.assets)) { if (a.pendingBalance && !a.archived) out.push({ sym: a.symbol, kind: 'balance', note: a.pendingNote || '' }); }
    return out;
  }
  const pendNote = () => { const p = (D().c.costPendingSyms || []); const b = Object.values(S.assets).filter(x => x.pendingBalance && !x.archived && !((D().c.positions[x.symbol] || {}).qty > 0)).map(x => x.symbol); return (p.length ? '<div class="s mute">' + esc(t('exclPend')(p.join(', '))) + '</div>' : '') + (b.length ? '<div class="s mute">' + esc(t('exclBal')(b.join(', '))) + '</div>' : ''); };
  /* Precio de mercado: fuente, hora y aviso si es manual o está desactualizado. */
  function priceInfo(sym) {
    const p = S.prices[sym] || {}; if (!(num(p.price) > 0)) return { html: esc(t('fc').missing_price), stale: true };
    const manual = p.feed === 'manual' || p.source === 'manual'; const age = p.updatedAt ? (Date.now() - new Date(p.updatedAt)) / 36e5 : 1e9; const stale = age > 24;
    const src = manual ? t('manualPrice') : (p.source || '—');
    return { manual, stale, html: esc(src) + ' · ' + esc(ago(p.updatedAt)) + (manual ? ' ' + tag(t('manualTag'), 'wait') : '') + (stale ? ' ' + tag(t('staleTag'), 'bear') : '') };
  }
  const charts = {}; let chartN = 0;
  /* Minigráfica de tendencia (precio de la moneda o valor de la cartera). */
  function sparkPts(vals) { return vals.filter(v => isFinite(v)); }
  function sparkSvg(vals, opts) {
    opts = opts || {}; vals = sparkPts(vals); const W = opts.w || 64, H = opts.h || 28; if (vals.length < 2 && opts.cls === 'heroSpark') return ''; if (vals.length < 2) return '<svg class="' + (opts.cls || 'spark') + '" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true"></svg>';
    let lo = Math.min(...vals), hi = Math.max(...vals); if (hi - lo < 1e-12) { hi += 1; lo -= 1; }
    const X = i => (i / (vals.length - 1)) * W, Y = v => H - 2 - (H - 4) * (v - lo) / (hi - lo);
    const d = vals.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1)).join(' '); const up = vals[vals.length - 1] >= vals[0]; const col = opts.color || (up ? 'var(--pos)' : 'var(--neg)');
    const gid = 'sg' + (++chartN);
    return '<svg class="' + (opts.cls || 'spark') + '" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:' + col + ';stop-opacity:.35"/><stop offset="1" style="stop-color:' + col + ';stop-opacity:0"/></linearGradient></defs>' +
      (opts.area !== false ? '<path d="' + d + ' L' + W + ' ' + H + ' L0 ' + H + ' Z" fill="url(#' + gid + ')"/>' : '') + '<path d="' + d + '" fill="none" style="stroke:' + col + '" stroke-width="' + (opts.sw || 1.8) + '" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>';
  }
  /* Tema C (25 dic 2026, elegido por el propietario): dona de distribución y gráfica de área a todo el ancho */
  function donutSvg(items, size, th) { const r = (size - th) / 2, C = 2 * Math.PI * r; let off = 0; let s = '<svg class="donut" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '" role="img"><circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="var(--surf)" stroke-width="' + th + '"/>';
    for (const it of items) { const L = Math.max(0, it.w * C - 2); s += '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="' + it.color + '" stroke-width="' + th + '" stroke-dasharray="' + L.toFixed(2) + ' ' + (C - L).toFixed(2) + '" stroke-dashoffset="' + (-off + C / 4).toFixed(2) + '"/>'; off += it.w * C; } return s + '</svg>'; }
  function areaSvg(vals, opts) { opts = opts || {}; if (vals.length < 2) return ''; const W = opts.w || 390, H = opts.h || 150; const ref = opts.ref > 0 ? opts.ref : null;
    let lo = Math.min(...vals, ref ?? Infinity), hi = Math.max(...vals, ref ?? -Infinity); if (hi - lo < 1e-12) { hi += 1; lo -= 1; } const pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
    const X = i => i / (vals.length - 1) * W, Y = v => H - (v - lo) / (hi - lo) * H; const pts = vals.map((v, i) => X(i).toFixed(1) + ',' + Y(v).toFixed(1)).join(' ');
    return '<svg class="areach" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="agC" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E7C36A" stop-opacity=".45"/><stop offset="1" stop-color="#E7C36A" stop-opacity="0"/></linearGradient></defs><polygon points="0,' + H + ' ' + pts + ' ' + W + ',' + H + '" fill="url(#agC)"/><polyline points="' + pts + '" fill="none" stroke="#E7C36A" stroke-width="2.4" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>' + (ref ? '<line x1="0" x2="' + W + '" y1="' + Y(ref).toFixed(1) + '" y2="' + Y(ref).toFixed(1) + '" stroke="#9A9AA5" stroke-dasharray="6 6" stroke-width="1.4" vector-effect="non-scaling-stroke"/>' : '') + '<circle cx="' + X(vals.length - 1).toFixed(1) + '" cy="' + Y(vals[vals.length - 1]).toFixed(1) + '" r="4" fill="#E7C36A"/></svg>'; }
  function x0val(strat) { try { return E.strategyStats(D().st, strat).value; } catch (e) { return 0; } }
  /* 0.9.2 · Lo que el propietario ha invertido desde siempre = inversión neta reportada por Crypto.com en la apertura
     + aportaciones personales desde el 1-ene − retiros. La base de costo estimada (c.deposits) se nombra como tal. */
  function investedTotal(c) { const b = baseInfo(); if (!b || !(b.ref.netInvested > 0)) return null; return { value: b.ref.netInvested + b.contrib2027 - b.withdrawn2027, provisional: true }; }
  function costBaseLabel(c) { const b = baseInfo(); return b && c.deposits - b.ref.cost > 0.005 ? t('costBasePlus') : t('costBaseEst'); }
  function priceSeries(sym, n) { const h = ((S.prices[sym] || {}).history || []).slice(-(n || 30)).map(x => num(x[1])); const cur = num((S.prices[sym] || {}).price); if (cur > 0 && (!h.length || h[h.length - 1] !== cur)) h.push(cur); return h; }
  function changePct(sym) { const h = priceSeries(sym, 30); return h.length >= 2 && h[0] > 0 ? h[h.length - 1] / h[0] - 1 : null; }
  function coinRow(s, p, a) {
    if (a && a.pendingBalance && !(p.qty > 0)) return '<a class="item coinrow" href="#coin-' + esc(s) + '">' + coinBadge(s) + '<span><span class="t">' + esc(s) + '</span><span class="d">' + esc(t('pendingBal')) + '</span></span><span></span><span class="r"><b>—</b><span class="pill">' + esc(t('pendingBal')) + '</span></span></a>';
    const sub = qf(p.qty) + ' ' + esc(s); const stg = a && a.kind === 'speculative' ? Object.values(S.strategies || {}).find(x => !x.archived && String(x.asset).toUpperCase() === s) : null;
    return '<a class="item coinrow" href="#' + (stg ? 'estrategia-' + esc(stg.id) : 'coin-' + esc(s)) + '">' + coinBadge(s) + '<span><span class="t">' + esc(s) + ' <span class="mute" style="font-weight:500">' + esc((a && a.name && a.name !== s) ? a.name : '') + '</span></span><span class="d">' + sub + '</span></span>' + sparkSvg(priceSeries(s, 30)) +
      '<span class="r"><b>' + usd(p.value) + '</b>' + (p.costPending ? '<span class="pill">' + esc(t('costPend')) + '</span>' : '<span class="pill ' + (p.unreal >= 0 ? 'pos' : 'neg') + '">' + pf(p.unrealPct, true) + '</span>') + '</span></a>';
  }
  function lineChart(series, opts) { const id = 'ch' + (++chartN); charts[id] = { series, opts: opts || {} }; return '<div class="chart" id="' + id + '"><svg role="img" aria-label="' + esc((opts && opts.label) || '') + '"></svg><div class="tip" hidden></div></div><div class="legend">' + series.map(s => '<span><i style="background:' + s.color + '"></i>' + esc(s.name) + '</span>').join('') + '</div>'; }
  function drawChart(id) {
    const el = document.getElementById(id); if (!el) return; const { series } = charts[id]; const svg = el.querySelector('svg'); const tip = el.querySelector('.tip');
    const W = svg.clientWidth || 320, H = 190, pl = 8, pr = 8, pt = 14, pb = 22;
    const pts = series.flatMap(s => s.points); if (pts.length < 2) { svg.innerHTML = '<text x="50%" y="50%" text-anchor="middle" fill="currentColor" opacity=".5" font-size="12">—</text>'; return; }
    const dates = [...new Set(pts.map(p => p.d))].sort(); const x0 = dates[0], span = Math.max(1, E.diffDays(x0, dates[dates.length - 1]));
    let lo = Math.min(...pts.map(p => p.y)), hi = Math.max(...pts.map(p => p.y)); if (hi - lo < 1e-9) { hi += 1; lo -= 1; } const pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
    const X = d => pl + (W - pl - pr) * E.diffDays(x0, d) / span, Y = v => pt + (H - pt - pb) * (1 - (v - lo) / (hi - lo));
    let g = '';
    for (let i = 0; i <= 3; i++) { const y = pt + (H - pt - pb) * i / 3; g += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y + '" y2="' + y + '" stroke="currentColor" opacity=".08"/>'; }
    series.forEach((s, si) => { if (!s.points.length) return; const d = s.points.map((p, i) => (i ? 'L' : 'M') + X(p.d).toFixed(1) + ' ' + Y(p.y).toFixed(1)).join(' ');
      if (si === 0) g += '<defs><linearGradient id="' + id + 'g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:' + s.color + ';stop-opacity:.32"/><stop offset="1" style="stop-color:' + s.color + ';stop-opacity:0"/></linearGradient></defs><path d="' + d + ' L' + X(s.points[s.points.length - 1].d).toFixed(1) + ' ' + (H - pb) + ' L' + X(s.points[0].d).toFixed(1) + ' ' + (H - pb) + ' Z" fill="url(#' + id + 'g)"/>';
      g += '<path d="' + d + '" fill="none" style="stroke:' + s.color + '" stroke-width="2.2" stroke-linejoin="round"' + (s.dash ? ' stroke-dasharray="5 4"' : '') + '/>'; });
    g += '<text x="' + pl + '" y="' + (H - 6) + '" font-size="11" fill="currentColor" opacity=".55">' + esc(df(x0)) + '</text><text x="' + (W - pr) + '" y="' + (H - 6) + '" font-size="11" text-anchor="end" fill="currentColor" opacity=".55">' + esc(df(dates[dates.length - 1])) + '</text>';
    g += '<text x="' + (W - pr) + '" y="11" font-size="11" text-anchor="end" fill="currentColor" opacity=".55">' + esc(usd(hi - pad, 0)) + '</text>';
    g += '<line class="cur" y1="' + pt + '" y2="' + (H - pb) + '" stroke="currentColor" opacity="0" stroke-dasharray="3 3"/>';
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.innerHTML = g; const cur = svg.querySelector('.cur');
    const show = ev => { const r = svg.getBoundingClientRect(); const x = (ev.clientX - r.left) * (W / r.width); let best = dates[0], bd = 1e9; for (const d of dates) { const dd = Math.abs(X(d) - x); if (dd < bd) { bd = dd; best = d; } }
      const xs = X(best); cur.setAttribute('x1', xs); cur.setAttribute('x2', xs); cur.setAttribute('opacity', '.4');
      tip.hidden = false; tip.style.left = Math.min(Math.max(xs / W * r.width, 70), r.width - 70) + 'px';
      tip.innerHTML = esc(df(best)) + series.map(s => { let v = null; for (const p of s.points) if (p.d <= best) v = p.y; return v == null ? '' : '<br>' + esc(s.name) + ': ' + esc(usd(v)); }).join(''); };
    svg.onpointermove = show; svg.onpointerdown = show; svg.onpointerleave = () => { tip.hidden = true; cur.setAttribute('opacity', '0'); };
  }
  const ro = new ResizeObserver(() => Object.keys(charts).forEach(drawChart));
  function donut(parts) {
    const tot = parts.reduce((s, p) => s + p.v, 0) || 1; let a = -Math.PI / 2; const R = 52, r = 34, cx = 60, cy = 60; let g = '';
    for (const p of parts) { const f = p.v / tot; if (f <= 0) continue; const b = a + f * Math.PI * 2 - (f < 1 ? 0.0001 : 0.001); const lg = f > 0.5 ? 1 : 0;
      const P1 = [cx + R * Math.cos(a), cy + R * Math.sin(a)], P2 = [cx + R * Math.cos(b), cy + R * Math.sin(b)], P3 = [cx + r * Math.cos(b), cy + r * Math.sin(b)], P4 = [cx + r * Math.cos(a), cy + r * Math.sin(a)];
      g += '<path d="M' + P1.join(' ') + ' A' + R + ' ' + R + ' 0 ' + lg + ' 1 ' + P2.join(' ') + ' L' + P3.join(' ') + ' A' + r + ' ' + r + ' 0 ' + lg + ' 0 ' + P4.join(' ') + 'Z" fill="' + p.c + '"><title>' + esc(p.k) + ' ' + esc(pf(f)) + '</title></path>'; a = b; }
    return '<svg viewBox="0 0 120 120" width="120" height="120" role="img" aria-label="' + esc(t('distribution')) + '">' + g + '</svg>';
  }

  /* ---------- vistas ---------- */
  const VIEWS = {};
  VIEWS.inicio = (arg, sub) => {
    if (sub) return inicioSub(sub);
    const { c, L, A, st } = D(); const acc = Object.values(c.positions).filter(p => p.value > 0.005).sort((a, b) => b.value - a.value);
    if (!st.txns.length && !st.assets.length) return emptyState();
    const tl = E.timeline(st); const plan = currentPlan(); const pp = plan ? E.planProgress(st, plan) : null;
    const pepe = Object.values(S.strategies).find(s => !s.archived); const ps = pepe ? E.strategyStats(st, pepe) : null;
    const recent = st.txns.slice().sort((a, b) => String(b.date) < String(a.date) ? -1 : String(b.date) > String(a.date) ? 1 : String(b.createdAt) < String(a.createdAt) ? -1 : 1).slice(0, 5);
    const high = A.filter(f => f.level !== 'low').length;
    let h = '<div class="band"><div class="head"><div style="flex:1"><h1>' + esc(t('home')) + '</h1><p>' + esc(t('lastUpdate')) + ': ' + esc(dtf(lastUpdate())) + '</p></div></div>';
    let bandOpen = true;
    { const b0 = baseInfo(); if (b0 && b0.provisional) h += '<a class="banner info" href="#inicio--base">' + ic('info') + '<span style="flex:1">' + esc(t('openProvisional')) + '</span>' + ic('back', ' style="transform:rotate(180deg)"') + '</a>'; }
    if (readOnlyDs()) h += '<div class="banner info">' + ic('info') + '<span style="flex:1">' + esc(t('archivedNote')) + '</span></div>';
    if (c.pending.length) h += '<a class="banner info" href="#movimientos" data-filter="pending">' + ic('info') + '<span style="flex:1">' + esc(t('pendingN')(c.pending.length)) + '</span>' + ic('back', ' style="transform:rotate(180deg)"') + '</a>';
    if (high) h += '<a class="banner" href="#auditoria">' + ic('alert') + '<span style="flex:1">' + esc(t('findingsN')(high)) + '</span>' + ic('back', ' style="transform:rotate(180deg)"') + '</a>';
    h += '<div class="hero card-gold"><div class="lbl">' + ic('chart') + esc(t('totalValue')) + '<span class="sp"></span><span class="pill ' + (c.totalPnlVerified >= 0 ? 'pos' : 'neg') + '">' + pf(c.returnPctVerified, true) + '</span></div><div class="big">' + usd(c.equity) + '</div><div class="sub"><span class="pill ' + (c.totalPnlVerified >= 0 ? 'pos' : 'neg') + '">' + (c.totalPnlVerified >= 0 ? '+' : '') + usd(c.totalPnlVerified) + '</span><span class="mute">' + esc(costBaseLabel(c)) + ' ' + usd(c.deposits) + '</span></div>' + pendNote() + valueChart(tl) + '</div>';
    h += '</div><div class="stack">';
    const pc = pendingChecks(); const cashUnv = pc.some(x => x.kind === 'cash');
    const invT = investedTotal(c); const invV = invT ? invT.value : c.deposits;
    { const top5 = acc.slice(0, 5); const pv = c.posValue || 1; const rest = Math.max(0, 1 - top5.reduce((a, p) => a + p.value / pv, 0));
      const mx = Math.max(invV, c.cost, c.equity, 0.01); const brow = (lbl, v, col) => '<div class="vb"><div class="vbl"><span>' + esc(lbl) + '</span><b>' + usd(v, 0) + '</b></div><div class="vbt"><i class="gr" style="width:' + (Math.max(0, v) / mx * 100).toFixed(1) + '%;background:' + col + '"></i></div></div>';
      h += '<div class="g2 a2"><a class="card tap ringcard" href="#inicio--distribucion" aria-label="' + esc(t('distribution')) + '"><div class="dnw">' + donutSvg(top5.map(p => ({ w: p.value / pv, color: colorOf(p.sym) })).concat(rest > 0.0005 ? [{ w: rest, color: '#CBD0DA' }] : []), 60, 9) + '<div><b>' + acc.length + '</b></div></div><div class="leg1"><b>' + esc(t('distShort')) + '</b>' + top5.slice(0, 3).map(p => '<span><i style="background:' + colorOf(p.sym) + '"></i>' + esc(p.sym) + ' ' + pf(p.value / pv, false, 0) + '</span>').join('') + '</div></a>' +
        '<a class="card tap barscard" href="#inicio--base"><b class="bt">' + esc(t('invVsVal')) + '</b>' + brow(t('investedShort'), invV, 'var(--vbInk)') + brow(t('costShort'), c.cost, '#2563EB') + brow(t('valueToday'), c.equity, '#B8862A') + '</a></div>'; }
    h += '<div class="tiles3"><a class="tile gold" href="#inicio--liquidez"><span class="t">' + esc(cashUnv ? t('cashReg') : t('liquidityShort')) + '</span><b>' + usd(L.cash) + '</b><span class="s">' + (L.kept > 0 ? esc(t('keptShort')) + ' ' + usd(L.kept, 0) : esc(t('reservesShort')) + ' ' + usd(L.reserves, 0)) + '</span></a><a class="tile ' + (c.unrealizedVerified >= 0 ? 'green' : 'red') + '" href="#inicio--rendimiento"><span class="t">' + esc(t('unreal')) + '</span><b>' + (c.unrealizedVerified >= 0 ? '+' : '') + usd(c.unrealizedVerified, 0) + '</b><span class="s">' + pf(c.unrealizedVerifiedPct, true) + '</span></a><a class="tile ink" href="' + (pp ? '#plan-' + esc(plan.year) : '#estrategias') + '"><span class="t">' + esc(t('planShort')) + (plan ? ' ' + esc(plan.year) : '') + '</span><b>' + (pp ? esc(t('weekShort')) + ' ' + (pp.weeks || 0) : '—') + '</b><span class="s">' + (pp ? esc(t('ofN')(pp.totalWeeks || 0)) : '') + '</span></a></div>';
    if (pc.length) h += '<a class="banner info" href="#portafolio--pendientes">' + ic('info') + '<span style="flex:1">' + esc(t('pendChecksN')(pc.length)) + '</span>' + ic('back', ' style="transform:rotate(180deg)"') + '</a>';
    { const top = acc.filter(p => !(S.assets[p.sym] && S.assets[p.sym].kind === 'speculative')).slice(0, 3);
      h += '<div class="card topcoins"><div class="ct">' + ic('coins') + esc(t('topHoldings')) + '<span class="sp"></span><a class="goldt" style="font-size:12px;text-decoration:none" href="#portafolio">' + esc(t('seeAll')) + '</a></div>' + top.map(p => { const ser = priceSeries(p.sym, 30); const up = p.unreal >= 0;
        return '<a class="item sparkrow" href="#coin-' + esc(p.sym) + '">' + coinBadge(p.sym) + '<span><span class="t">' + esc(p.sym) + '</span><span class="d">' + qf(p.qty) + '</span></span>' + (ser.length >= 2 ? sparkSvg(ser, { w: 56, h: 20 }) : '<span class="nohist" title="' + esc(t('noHistShort')) + '">—</span>') + '<span class="r"><b>' + usd(p.value) + '</b><span class="' + (up ? 'pos' : 'neg') + '" style="font-size:10.5px;font-weight:700">' + pf(p.unrealPct, true) + '</span></span></a>'; }).join('') + '</div>'; }
    { const bsI = baseInfo(); const sc = (href, icn, lbl) => '<a class="sc" href="#' + esc(href) + '"><i>' + ic(icn) + '</i><span>' + esc(lbl) + '</span></a>';
      h += '<div class="shortcuts">' + [bsI ? sc('inicio--base', 'target', t('base27')) : '', pepe ? sc('estrategia-' + pepe.id, 'target', pepe.name || 'PEPE') : '', pp ? sc('plan-' + plan.year, 'cal', t('planShort')) : '', sc('movimientos', 'swap', t('navShort').recent), sc('inicio--rendimiento', 'chart', t('navShort').perf), sc('inicio--liquidez', 'wallet', t('navShort').liq)].filter(Boolean).join('') + '</div>'; }
    h += '</div>';
    return h;
  };

  /* 0.9.6 · Diseño A: gráfica de valor con periodos, solo con datos reales de la app (sin historial → aviso). */
  let valPeriod = '1M';
  function valueChart(tl) {
    const days = { '7D': 7, '1M': 30, '3M': 90, 'Y': 366 }[valPeriod] || 30; const from = E.addDays(today(), -days);
    const pts = tl.filter(p => p.date >= from && isFinite(p.value));
    const chips = '<div class="vper" role="group" aria-label="' + esc(t('periodT')) + '">' + [['7D', '7D'], ['1M', '1M'], ['3M', '3M'], ['Y', t('yearShort')]].map(([k, l]) => '<button type="button" data-act="vper" data-v="' + k + '" aria-pressed="' + (valPeriod === k) + '">' + esc(l) + '</button>').join('') + '</div>';
    if (pts.length < 3) return '<div class="vchart empty"><span>' + esc(t('noHist')) + '</span></div>' + chips;
    const W = 320, H = 56, vs = pts.map(p => p.value); let mn = Math.min(...vs), mxv = Math.max(...vs); if (mxv - mn < Math.max(0.01, mxv * 0.002)) { mn -= 1; mxv += 1; } const rg = mxv - mn;
    const xy = pts.map((p, i) => [(i / (pts.length - 1) * W).toFixed(1), (H - 4 - (p.value - mn) / rg * (H - 10)).toFixed(1)]);
    const d = 'M' + xy.map(q => q.join(' ')).join(' L');
    return '<svg class="vchart" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" role="img" aria-label="' + esc(t('valueLine')) + ' ' + esc(df(pts[0].date)) + ' – ' + esc(df(pts[pts.length - 1].date)) + '"><path d="' + d + ' L' + W + ' ' + H + ' L0 ' + H + ' Z" fill="rgba(26,20,6,.08)"></path><path class="draw" d="' + d + '" fill="none" stroke="#1A1406" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"></path></svg><div class="vcap"><span>' + esc(df(pts[0].date)) + '</span><span>' + pts.length + ' ' + esc(t('daysShort')) + '</span></div>' + chips;
  }
  /* Base 2027: capital de referencia frente a lo ocurrido desde el inicio del plan. */
  function baseInfo() { const { st } = D(); const plan = currentPlan(); const start = (plan && plan.start) || '2027-01-01'; const bs = E.baseSummary(st, start); if (!bs.ref.n) return null;
    const snap = E.latestSnapshot(st); const snapValue = snap && snap.items ? Object.values(snap.items).reduce((a, x) => a + num(x.value), 0) : null;
    const goal = num(plan && plan.capitalGoal) || 0; return Object.assign(bs, { goal, G: E.goalIndicators(bs, goal, snapValue), provisional: !(plan && plan.openingStatus === 'closed') }); }
  function goalRows(bs, compact) {
    return bs.G.rows.filter(r => !compact || r.key !== 'valueRef').map(r => '<div class="grow"><div class="row" style="justify-content:space-between;gap:8px;font-size:13px"><span>' + esc(t('gi')[r.key]) + (r.provisional ? ' ' + tag(t('provisionalT'), 'wait') : '') + (r.estimated ? ' ' + tag(t('estimatedT'), 'mute') : '') + '</span><span><b>' + usd(r.value) + '</b> <span class="goldt">' + pf(r.pct) + '</span></span></div>' + bar(Math.max(0, Math.min(1, r.pct)), r.key === 'costBase') + '</div>').join('');
  }
  function baseCard(bs) {
    return '<a class="card tap" href="#inicio--base" style="display:block;text-decoration:none;margin-top:10px"><div class="ct">' + ic('target') + esc(t('base27')) + '<span class="sp"></span>' + (bs.provisional ? tag(t('provisionalT'), 'wait') : '') + '</div>' +
      '<dl class="kv"><dt>' + esc(t('refCapital')) + ' ' + tag(t('estimatedT'), 'mute') + '</dt><dd>' + usd(bs.ref.cost) + '</dd><dt>' + esc(t('contrib27')) + '</dt><dd>' + usd(bs.contrib2027) + '</dd><dt>' + esc(t('planReturn')) + '</dt><dd class="' + cls(bs.planReturn) + '">' + (bs.started ? usd(bs.planReturn) : '—') + '</dd><dt>' + esc(t('realized27')) + '</dt><dd class="' + cls(bs.realized2027) + '">' + usd(bs.realized2027) + '</dd></dl>' +
      '<div class="mute" style="font-size:12px;margin:12px 0 6px">' + esc(t('goalCap')) + ' ' + usd(bs.goal, 0) + ' · ' + esc(t('giSep')) + '</div>' + goalRows(bs, true) + '</a>';
  }
  function baseSub(bs, part) {
    const { c, L } = D(); const B = 'inicio--base';
    if (part === 'cdc') { let h = subHead(t('cdcBlock'), esc(t('base27')));
    h += '<div class="card"><div class="ct">' + ic('shield') + esc(t('cdcBlock')) + '</div><dl class="kv"><dt>' + esc(t('cdcNet')) + '</dt><dd>' + usd(bs.ref.netInvested) + '</dd><dt>' + esc(t('cdcPl')) + '</dt><dd class="' + cls(bs.ref.unrealized) + '">' + usd(bs.ref.unrealized) + '</dd><dt>' + esc(t('cdcValue')) + '</dt><dd>' + usd(bs.ref.value) + '</dd></dl><p class="mute" style="font-size:12px;margin:8px 0 0">' + esc(t('cdcNote')) + '</p></div>';
      return h; }
    if (part === 'plan') { let h = subHead(t('since27'), esc(t('base27')));
    h += '<div class="card"><div class="ct">' + ic('trend') + esc(t('since27')) + '</div><dl class="kv"><dt>' + esc(t('valueNow')) + '</dt><dd>' + usd(c.equity) + '</dd><dt>' + esc(t('contrib27')) + '</dt><dd>' + usd(bs.contrib2027) + '</dd><dt>' + esc(t('withdrawn27')) + '</dt><dd>' + usd(bs.withdrawn2027) + '</dd><dt>' + esc(t('planReturn')) + '</dt><dd class="' + cls(bs.planReturn) + '">' + (bs.started ? usd(bs.planReturn) : '—') + '</dd><dt>' + esc(t('realized27')) + '</dt><dd>' + usd(bs.realized2027) + '</dd><dt>' + esc(t('fees27')) + '</dt><dd>' + usd(bs.fees2027) + '</dd><dt>' + esc(t('sinceRef')) + '</dt><dd class="' + cls(bs.sinceRef) + '">' + usd(bs.sinceRef) + '</dd></dl></div>';
    h += '<div class="card" style="margin-top:10px"><div class="ct">' + ic('wallet') + esc(t('liqSplit')) + '<span class="sp"></span><span class="goldt">' + usd(L.cash) + '</span></div>' + liqBar(L) + '</div>';
      return h; }
    if (part === 'usdt') { let h = subHead(t('usdtValT'), esc(t('base27')));
    h += '<div class="card"><div class="ct">' + ic('info') + esc(t('usdtValT')) + '<span class="sp"></span>' + tag(t('classified'), 'buy') + '</div><dl class="kv"><dt>' + esc(t('usdtValDiff')) + '</dt><dd class="' + cls(bs.cashValDiff) + '">' + usd(bs.cashValDiff) + '</dd></dl><p class="mute" style="font-size:12px;margin:8px 0 0">' + esc(t('usdtValNote')) + '</p></div>';
      return h; }
    let h = subHead(t('base27'), esc(t('base27Sub'))) + (bs.provisional ? '<div class="banner info">' + ic('info') + '<span style="flex:1">' + esc(t('openProvisional')) + '</span></div>' : '');
    h += '<div class="card"><div class="ct">' + ic('layers') + esc(t('refBlock')) + '</div><dl class="kv"><dt>' + esc(t('refCapital')) + ' ' + tag(t('estimatedT'), 'mute') + '</dt><dd>' + usd(bs.ref.cost) + '</dd><dt>' + esc(t('refAt')) + '</dt><dd>' + esc(df(bs.ref.at)) + ' · ' + bs.ref.n + ' ' + esc(t('coinsN')) + '</dd></dl><p class="mute" style="font-size:12px;margin:8px 0 0">' + esc(t('estNote')) + '</p></div>';
    h += '<div class="card" style="margin-top:10px"><div class="ct">' + ic('target') + esc(t('goalCap')) + ' ' + usd(bs.goal, 0) + '</div><div class="mute" style="font-size:12px;margin:0 0 8px">' + esc(t('giSep')) + '</div>' + goalRows(bs, false) + '<p class="mute" style="font-size:12px;margin:10px 0 0">' + esc(t('goalNote')) + '</p></div>';
    h += '<div style="height:10px"></div>' + navCard([navRow(B + '-cdc', 'shield', t('cdcBlock'), esc(t('cdcNet')) + ' ' + usd(bs.ref.netInvested) + ' · ' + esc(t('cdcValue')).toLowerCase() + ' ' + usd(bs.ref.value)),
      navRow(B + '-plan', 'trend', t('since27'), esc(t('contrib27')) + ' ' + usd(bs.contrib2027) + ' · ' + esc(t('realized27')).toLowerCase() + ' ' + usd(bs.realized2027)),
      navRow(B + '-usdt', 'info', t('usdtValT'), usd(bs.cashValDiff) + ' · ' + esc(t('classified')).toLowerCase())]);
    return h;
  }
  function inicioSub(sub) {
    if (sub === 'base' || /^base-(cdc|plan|usdt)$/.test(sub)) { const bs = baseInfo(); return bs ? baseSub(bs, sub.slice(5)) : '<div class="empty">—</div>'; }
    const { c, L, st } = D(); const acc = Object.values(c.positions).filter(p => p.value > 0.005).sort((a, b) => b.value - a.value);
    const pepe = Object.values(S.strategies).find(s => !s.archived); const ps = pepe ? E.strategyStats(st, pepe) : null;
    if (sub === 'rendimiento') { const tl = E.timeline(st);
      return subHead(t('performance'), esc(t('lastUpdate')) + ': ' + esc(dtf(lastUpdate()))) + '<div class="g2">' + kpi(t('investedNow'), usd(c.cost), esc(t('investedNowSub')), '', 'coins') + kpi(t('unreal'), usd(c.unrealized), pf(c.unrealizedPct, true), cls(c.unrealized), 'trend') + kpi(t('real'), usd(c.realized), '', cls(c.realized), 'shield') + kpi(t('ret'), pf(c.returnPct, true), esc(costBaseLabel(c)) + ' ' + usd(c.deposits), cls(c.returnPct), 'chart') + '</div>' +
        '<div class="card" style="margin-top:10px"><div class="ct">' + ic('chart') + esc(t('performance')) + '</div>' + lineChart([{ name: t('valueLine'), color: 'var(--pos)', points: tl.map(p => ({ d: p.date, y: p.value })) }, { name: t('contribLine'), color: 'var(--gold)', dash: true, points: tl.map(p => ({ d: p.date, y: p.invested })) }], { label: t('performance') }) + '</div>'; }
    if (sub === 'liquidez') return subHead(t('liqSplit'), usd(L.cash)) + '<div class="g2">' + kpi(t('cash'), usd(L.cash), '', 'gold', 'wallet') + kpi(t('reserves'), usd(L.reserves), '', '', 'layers') + kpi(t('pepeCap'), ps ? usd(ps.operating) : '—', ps ? esc(t('avail')) + ' ' + usd(ps.available) : '', '', 'target') + kpi(t('expansion'), usd(L.expansion), '', '', 'rocket') + '</div>' +
      '<div class="card" style="margin-top:10px">' + liqBar(L) + '<p class="mute" style="font-size:12px;margin:8px 0 0">' + esc(t('liqNote')) + '</p>' + (L.over ? '<div class="msg warn" style="margin-top:8px">' + esc(t('overAssigned')) + '</div>' : '') + '</div>' + perCoinCard();
    if (sub === 'distribucion') return subHead(t('distribution'), usd(c.posValue)) + '<div class="card">' + (acc.length ? '<div class="donut">' + donut(acc.map(p => ({ k: p.sym, v: p.value, c: colorOf(p.sym) }))) + '<div class="dl">' + acc.map(p => '<div><i style="background:' + colorOf(p.sym) + '"></i><span>' + esc(p.sym) + '</span><b>' + pf(p.value / (c.posValue || 1)) + '</b></div>').join('') + '</div></div>' : '<p class="mute">—</p>') + '</div>';
    return '<div class="empty">—</div>';
  }
  /* 0.9.3 · Cuánto puede invertir en cada moneda: saldo de la reserva de cada moneda del plan, y cómo se reparte el USDT. */
  function perCoinCard() {
    const { st } = D(); const plan = currentPlan(); if (!plan) return ''; const R = E.reserves(st); const mode = E.reserveMode(plan); const kp = R.keptPct || 0;
    const al = E.planAlloc(plan); const tot = Object.values(al).reduce((a, v) => a + v, 0) || 1;
    const rows = Object.keys(al).filter(k => R.byAsset[k]).sort((a, b) => al[b] - al[a] || (a < b ? -1 : 1));
    return '<div class="card" style="margin-top:10px"><div class="ct">' + ic('wallet') + esc(t('perCoinT')) + '</div>' + (mode === 'cash' && kp > 0 ? '<div class="item" style="grid-template-columns:40px minmax(0,1fr) auto"><span class="coin" style="background:#64748b">' + ic('shield') + '</span><span><span class="t">' + esc(t('keptRowT')(kp)) + '</span><span class="d">' + esc(t('keptSub')) + '</span></span><span class="r"><b>' + usd(R.kept) + '</b></span></div>' : '') + '<div class="list">' + rows.map(k => { const r = R.byAsset[k];
      return '<a class="item" style="grid-template-columns:40px minmax(0,1fr) auto;text-decoration:none" href="' + (r.cashReserve ? '#inicio--liquidez' : '#coin-' + esc(k) + '--reserva') + '">' + coinBadge(k) + '<span><span class="t">' + esc(k) + '</span><span class="d">' + pf(al[k] / tot) + ' ' + esc(t('ofPlan')) + ' · ' + usd(al[k]) + esc(t('perWeek')) + '</span></span><span class="r"><b class="goldt">' + usd(r.balance) + '</b></span></a>'; }).join('') + '</div>' +
      '<p class="mute" style="font-size:12px;margin:8px 0 6px">' + esc(mode === 'cash' ? t('modeCash')(kp) : t('modeWeekly')) + '</p>' +
      '<button class="btn sm ghost" data-act="resmode" data-v="' + (mode === 'cash' ? 'weekly' : 'cash') + '">' + esc(mode === 'cash' ? t('useWeekly') : t('useCash')) + '</button></div>';
  }
  function liqBar(L) {
    const parts = [...((L.kept || 0) > 0.004 ? [[t('keptT')(L.keptPct), L.kept, '#64748b']] : []), [t('reserves'), L.reserves, '#3b82f6'], [t('pepeCap'), L.strategies, '#4ade80'], [t('expansion'), L.expansion, '#a78bfa'], [t('unassigned'), Math.max(0, L.unassigned), 'var(--gold)']];
    const tot = Math.max(L.cash, parts.reduce((s, p) => s + Math.max(0, p[1]), 0)) || 1;
    return '<div class="stacked">' + parts.map(p => '<span style="width:' + (Math.max(0, p[1]) / tot * 100).toFixed(2) + '%;background:' + p[2] + '"></span>').join('') + '</div><div class="legend">' + parts.map(p => '<span><i style="background:' + p[2] + '"></i>' + esc(p[0]) + ' ' + usd(p[1]) + '</span>').join('') + '</div>';
  }
  function currentPlan() { const y = today().slice(0, 4); if (S.plans[y]) return S.plans[y]; const ys = Object.keys(S.plans).sort(); const fut = ys.find(k => k > y); return S.plans[fut || ys[ys.length - 1]] || null; }
  function planCard(pp, plan) {
    const started = pp.weeks > 0;
    return '<a class="card tap" href="#plan-' + esc(plan.year) + '" style="text-decoration:none;display:block"><div class="ct">' + ic('target') + esc(t('planProgress')) + ' ' + esc(plan.year) + '<span class="sp"></span><span class="goldt">' + (started ? pf(pp.compliance) : esc(df(pp.start))) + '</span></div>' +
      bar(Math.min(1, pp.compliance), true) + '<div class="row mute" style="font-size:12px;margin-top:6px;justify-content:space-between"><span>' + esc(t('spent')) + ' ' + usd(pp.spent) + ' / ' + usd(pp.expected) + '</span><span>' + esc(t('week')) + ' ' + pp.weeks + '/' + pp.totalWeeks + '</span></div>' +
      '<div class="row mute" style="font-size:12px;margin-top:4px;justify-content:space-between"><span>' + esc(t('thisWeek')) + ': ' + usd(pp.weekSpent) + ' / ' + usd(pp.weekly) + '</span><span>' + esc(t('weekly')) + ' ' + usd(pp.weekly) + '</span></div></a>';
  }
  function emptyState() {
    return '<div class="empty"><h2>' + esc(t('emptyAll')) + '</h2>' + (mode === 'local' ? '<p><button class="btn" data-act="demo">' + esc(t('loadDemo')) + '</button></p>' : '') + (self.MMStore ? '<p><a class="btn" href="#datos">' + esc(t('importFirst')) + '</a></p>' : '') + '</div>';
  }

  VIEWS.portafolio = (arg, sub) => {
    const { c, R, assets } = D();
    if (sub === 'pendientes') { const pc = pendingChecks(); return subHead(t('pendChecks'), esc(t('pendChecksSub'))) + '<div class="card"><div class="list">' + (pc.map(x => '<div class="item" style="grid-template-columns:40px minmax(0,1fr)">' + coinBadge(x.sym) + '<span><span class="t">' + esc(x.sym) + ' ' + tag(t('pk')[x.kind], 'wait') + '</span><span class="d" style="white-space:normal">' + esc(x.kind === 'earn' ? x.note : t('pkq')[x.kind](x.sym)) + '</span></span></div>').join('') || '<p class="mute" style="margin:4px 0">' + esc(t('nothingPending')) + '</p>') + '</div></div>'; }
    const act = assets.filter(a => !a.archived);
    const row = a => { const s = a.symbol; const p = c.positions[s] || { qty: 0, value: 0, unreal: 0, unrealPct: 0 }; return coinRow(s, p, a); };
    const accA = act.filter(a => (a.kind || 'accumulation') === 'accumulation'), spec = act.filter(a => a.kind === 'speculative');
    let h = '<div class="head"><div style="flex:1;min-width:0"><h1>' + esc(t('portfolio')) + '</h1></div><a class="btn sm ghost icon" href="#activos" aria-label="' + esc(t('addAsset')) + '">' + ic('plus') + '</a></div>';
    h += '<div class="g2">' + kpi(t('posValue'), usd(c.posValue), '', '', 'coins') + kpi(t('unrealGain'), (c.unrealizedVerified >= 0 ? '+' : '') + usd(c.unrealizedVerified), pf(c.unrealizedVerifiedPct, true) + ((c.costPendingSyms || []).length ? ' · ' + esc(t('exclShort')(c.costPendingSyms.join(', '))) : ''), cls(c.unrealizedVerified), 'trend') + '</div>';
    const pcs = pendingChecks(); if (pcs.length) h += '<a class="banner info" style="margin-top:10px" href="#portafolio--pendientes">' + ic('info') + '<span style="flex:1">' + esc(t('pendChecksN')(pcs.length)) + '</span>' + ic('back', ' style="transform:rotate(180deg)"') + '</a>';
    h += '<div style="height:12px"></div>';
    h += '<div class="card"><div class="ct">' + ic('layers') + esc(t('accumulation')) + '</div><div class="list">' + (accA.map(row).join('') || '<p class="mute">—</p>') + '</div></div>';
    if (spec.length) h += '<div class="card" style="margin-top:12px"><div class="ct">' + ic('target') + esc(t('speculative')) + '</div><div class="list">' + spec.map(row).join('') + '</div></div>';
    return h;
  };

  /* Pantalla individual de cada moneda */
  const simState = {};
  VIEWS.coin = (sym, sub) => {
    sym = String(sym || '').toUpperCase(); const { c, R, st } = D(); const a = assetOf(sym); const p = c.positions[sym]; if (!p && !S.assets[sym]) return '<div class="empty">—</div>';
    const pos = p || { qty: 0, spotQty: 0, stakeQty: 0, cost: 0, avg: 0, price: 0, value: 0, unreal: 0, unrealPct: 0, realized: 0, goal: 0, goalPct: 0 };
    const r = R.byAsset[sym]; const an = E.latestAnalysis(st, sym); const au = r ? E.authorized(r.balance, an, a) : null;
    const strat = a.kind === 'speculative' ? Object.values(S.strategies).find(s => String(s.asset).toUpperCase() === sym) : null;
    const simAvail = a.kind === 'speculative' ? (strat ? Math.max(0, E.strategyStats(st, strat).available) : 0) : (r ? r.balance : 0);
    const tx = st.txns.filter(x => !x.archived).filter(x => String(x.asset).toUpperCase() === sym || (x.type === 'reversal' && S.txns[x.reversalOf] && String(S.txns[x.reversalOf].asset).toUpperCase() === sym)).sort((x, y) => String(y.date).localeCompare(String(x.date)) || String(y.time || '').localeCompare(String(x.time || '')));
    const nm = esc(a.name && a.name !== sym ? a.name : sym);
    if (sub) {
      const hd = (k) => '<div class="head">' + coinBadge(sym) + '<div style="flex:1;min-width:0"><h1>' + esc(t(k)) + '</h1><p>' + nm + ' · ' + usd(pos.value) + '</p></div></div>';
      if (sub === 'simulador') return hd('simulator') + simCard(sym, pos, simAvail, c.posValue, a).replace('style="margin-top:10px" ', '');
      if (sub === 'reserva') return hd('reserveTitle') + (r ? reserveCard(sym, r, au).replace('style="margin-top:10px"', '') : '<p class="mute">—</p>');
      if (sub === 'analisis') return hd('ta') + taCard(sym, a).replace('style="margin-top:10px"', '');
      if (sub === 'graficas') { const tl = coinTimeline(sym); return hd('charts') + '<div class="card"><div class="ct">' + ic('chart') + esc(t('valLine')) + '</div>' + lineChart([{ name: t('valLine'), color: 'var(--pos)', points: tl.map(x => ({ d: x.d, y: x.v })) }, { name: t('capLine'), color: 'var(--gold)', dash: true, points: tl.map(x => ({ d: x.d, y: x.c })) }], { label: t('charts') }) + '</div><div class="card" style="margin-top:10px"><div class="ct">' + ic('trend') + esc(t('price')) + '</div>' + sparkSvg(priceSeries(sym, 400), { cls: 'heroSpark', w: 300, h: 80, sw: 2 }) + '<p class="mute" style="font-size:12px;margin:6px 0 0">' + priceInfo(sym).html + '</p></div>'; }
      if (sub === 'historial') return hd('history') + '<div class="card"><div class="ct">' + ic('swap') + tx.length + ' ' + esc(t('movesN')) + '<span class="sp"></span><button class="btn sm ghost" data-act="newtx" data-sym="' + esc(sym) + '">' + ic('plus') + esc(t('newTx')) + '</button></div><div class="list">' + (tx.slice(0, txShow).map(txRow).join('') || '<p class="mute">—</p>') + '</div>' + (tx.length > txShow ? '<button class="btn ghost sm" style="margin-top:8px;width:100%" data-act="moretx">' + esc(t('showMore')) + '</button>' : '') + '</div>';
      if (sub === 'journal') return hd('journalT') + journalList(sym);
      if (sub === 'lotes') return hd('lotsTitle') + (lotsCard(pos).replace('style="margin-top:10px"', '') || '<p class="mute">—</p>');
      return '<div class="empty">—</div>';
    }
    const w = c.posValue > 0 ? pos.value / c.posValue : 0; const pi = priceInfo(sym);
    const notes = (a.pendingBalance && !(pos.qty > 0) ? '<div class="msg warn" style="margin-bottom:10px">' + esc(a.pendingNote || t('pendingBal')) + '</div>' : '') ;
    let h = '<div class="band coinband"><div class="head">' + coinBadge(sym, true) + '<div style="flex:1;min-width:0"><h1>' + nm + '</h1><p>' + esc(sym) + ' · ' + esc(a.kind === 'speculative' ? t('speculative') : t('accumulation')) + '</p></div></div>' + notes;
    if (a.pendingBalance && !(pos.qty > 0)) return h + '</div><div class="hero"><div class="lbl">' + ic('coins') + esc(t('posValue')) + '</div><div class="big">' + esc(t('pendingBal')) + '</div><div class="sub mute"><span>' + esc(t('pendingNotZero')) + '</span></div></div>';
    { const ps = priceSeries(sym, 120); h += '<div class="cv"><div class="lbl">' + esc(t('posValue')) + '</div><div class="big">' + usd(pos.value) + '</div><div class="sub"><span class="chg ' + (pos.unreal >= 0 ? 'pos' : 'neg') + '">' + (pos.unreal >= 0 ? '▲ +' : '▼ ') + usd(pos.unreal) + ' · ' + pf(pos.unrealPct, true) + '</span><span>' + esc(t('weight')) + ' ' + pf(w) + '</span>' + (pos.realized ? '<span>' + esc(t('real')) + ' ' + usd(pos.realized) + '</span>' : '') + '</div></div>' + (ps.length >= 3 ? '<div class="chartw">' + areaSvg(ps, { ref: pos.avg }) + '</div><div class="chartcap"><span>' + esc(t('price')) + ' ' + pxf(pos.price) + ' · ' + ps.length + ' ' + esc(t('daysShort')) + '</span>' + (pos.avg > 0 ? '<span>- - ' + esc(t('avg')).toLowerCase() + ' ' + pxf(pos.avg) + '</span>' : '') + '</div>' : '<div class="chartcap"><span>' + esc(t('fewPrices')) + '</span></div>') + '</div>'; }
    if (false) h += '<div class="hero"><div class="lbl">' + ic('coins') + esc(t('posValue')) + '</div><div class="big">' + usd(pos.value) + '</div>' + (pos.costPending ? '<div class="msg warn" style="margin:8px 0">' + esc(t('costPendNote')) + '</div>' : '') + '<div class="sub"><span class="pill ' + (pos.unreal >= 0 ? 'pos' : 'neg') + '">' + (pos.unreal >= 0 ? '+' : '') + usd(pos.unreal) + ' · ' + pf(pos.unrealPct, true) + '</span><span>' + esc(t('weight')) + ' ' + pf(w) + '</span>' + (pos.realized ? '<span>' + esc(t('real')) + ' <span class="' + cls(pos.realized) + '">' + usd(pos.realized) + '</span></span>' : '') + '</div></div>';
    { const T = (href, icn, cl, lbl, sub) => '<a class="act" href="#' + esc(href) + '"><i class="' + cl + '">' + ic(icn) + '</i><span>' + esc(lbl) + '</span>' + (sub ? '<em>' + sub + '</em>' : '') + '</a>';
      h += '<div class="acts">' + (a.kind !== 'speculative' ? T('coin-' + sym + '--reserva', 'wallet', 'y', t('liqShort'), r ? usd(r.balance) : '—') : (strat ? T('estrategia-' + strat.id, 'target', 'y', 'PEPE', usd(x0val(strat))) : '')) + T('coin-' + sym + '--simulador', 'flask', 'b', t('simShort'), usd(simAvail)) + T('coin-' + sym + '--journal', 'layers', 'p', t('journalT'), '') + T('coin-' + sym + '--analisis', 'chart', 'g', t('taShort'), '') + '</div>'; }
    /* 0.9.6 · Diseño A: cifras clave con gráficos (anillo del % del plan con lo que puedes invertir, barra de valor contra costo) */
    { const pl = currentPlan(); const wk = pl ? num(pl.weeklyBudget) : 0; const pctPlan = pl && wk > 0 ? num((pl.alloc || {})[sym]) / wk : 0;
      let v = '<div class="card coinviz"><div class="cvs"><div><span>' + esc(t('qtyShort')) + '</span><b>' + qf(pos.qty) + '</b></div><div><span>' + esc(t('avgShort')) + '</span><b>' + (pos.avg > 0 ? pxf(pos.avg) : '—') + '</b></div><div><span>' + esc(t('weightShort')) + '</span><b>' + pf(w) + '</b></div></div>';
      if (a.kind !== 'speculative' && r) { const R0 = 26, C0 = 2 * Math.PI * R0, L0 = Math.max(0, Math.min(1, pctPlan)) * C0;
        v += '<a class="cvres" href="#coin-' + esc(sym) + '--reserva"><svg width="72" height="72" viewBox="0 0 72 72" role="img" aria-label="' + esc(t('canInvest')) + ' ' + usd(r.balance) + '"><circle cx="36" cy="36" r="' + R0 + '" fill="none" stroke="var(--surf)" stroke-width="9"></circle><circle class="draw" cx="36" cy="36" r="' + R0 + '" fill="none" stroke="#B8862A" stroke-width="9" stroke-linecap="round" stroke-dasharray="' + L0.toFixed(1) + ' ' + C0.toFixed(1) + '" transform="rotate(-90 36 36)"></circle><text x="36" y="40" text-anchor="middle" font-size="11" font-weight="800" fill="currentColor">' + esc(pf(pctPlan).replace(/[.,]0%$/, '%')) + '</text></svg><span class="cvt"><b>' + esc(t('canInvest')) + ' <span class="goldt">' + usd(r.balance) + '</span></b><span class="mute">' + esc(t('ofPlanRing')) + (pl && pl.alloc && pl.alloc[sym] ? ' · ' + usd(num(pl.alloc[sym])) + esc(t('perWeek')) : '') + '</span></span></a>'; }
      if (pos.cost > 0 && !pos.costPending) { const ratio = pos.value / pos.cost;
        v += '<div class="cvbar"><div class="vbl"><span>' + esc(t('costShort')) + ' ' + usd(pos.cost) + '</span><span>' + esc(t('valueShort')) + ' ' + usd(pos.value) + '</span></div><div class="vbt"><i class="gr" style="width:' + (Math.min(1, ratio) * 100).toFixed(1) + '%;background:' + (ratio >= 1 ? 'var(--pos)' : '#3B82F6') + '"></i></div><span class="mute">' + esc(ratio >= 1 ? t('worthMore')(ratio) : t('worthPct')(Math.round(ratio * 100))) + '</span></div>'; }
      h += v + '</div>'; }
    const plan0 = currentPlan(); const cs = E.coinSummary(st, sym, (plan0 && plan0.start) || '2027-01-01'); const gs = E.goalStatus(pos.qty, a, today());
    h += '<div class="card" style="margin-top:10px"><div class="ct">' + ic('layers') + esc(t('coinSummaryT')) + '<span class="sp"></span><button class="btn sm ghost" data-act="price" data-sym="' + esc(sym) + '">' + esc(t('adjust')) + '</button></div><dl class="kv">' +
      '<dt>' + esc(t('qtyAcc')) + '</dt><dd>' + qf(pos.qty) + ' ' + esc(sym) + '</dd>' +
      '<dt>' + esc(t('avg')) + '</dt><dd>' + pxf(pos.avg) + '</dd>' +
      '<dt>' + esc(t('price')) + '</dt><dd>' + pxf(pos.price) + '<span class="mute" style="display:block;font-size:11px;font-weight:500">' + pi.html + '</span></dd>' +
      '<dt>' + esc(t('refCapitalCoin')) + (cs.refEstimated ? ' ' + tag(t('estimatedT'), 'mute') : '') + '</dt><dd>' + usd(cs.refCost) + '</dd>' +
      '<dt>' + esc(t('newInv27')) + '</dt><dd>' + usd(cs.buys) + (cs.buysQty ? '<span class="mute" style="display:block;font-size:11px;font-weight:500">' + qf(cs.buysQty) + ' ' + esc(sym) + '</span>' : '') + '</dd>' +
      '<dt>' + esc(t('invested')) + '</dt><dd>' + usd(pos.cost) + '</dd>' +
      '</dl>' +
      (a.kind !== 'speculative' ? '<div style="margin-top:10px"><div class="row" style="justify-content:space-between;font-size:13px"><span>' + esc(t('goal')) + '</span><span class="goldt">' + (gs.status === 'none' ? esc(t('noGoal')) : pf(pos.goalPct)) + '</span></div>' + (gs.status === 'none' ? '' : bar(Math.min(1, pos.goalPct), true) + goalLine(sym, pos, a)) + '</div>' : '') + '</div>';
    const anSum = an ? tag(t('st')[an.status] || an.status || '—', an.status) + ' ' + esc(df(an.at)) : esc(t('taNone'));
    const open = (pos.lots || []).filter(l => l.remaining > 1e-9).length;
    h += navCard([
      navRow('coin-' + sym + '--graficas', 'trend', t('charts'), esc(t('valLine')) + ' · ' + esc(t('price'))),
      navRow('coin-' + sym + '--historial', 'swap', t('history'), tx.length + ' ' + esc(t('movesN'))),
      (pos.lots || []).length ? navRow('coin-' + sym + '--lotes', 'layers', t('lotsTitle'), open + ' ' + esc(t('openLots'))) : ''
    ]);
    return h;
  };
  function journalList(sym) {
    const { st } = D(); const J = E.journal(st, sym).slice().reverse();
    if (!J.length) return '<p class="mute">' + esc(t('journalNone')) + '</p>';
    return '<div class="card"><div class="list">' + J.map(j => '<div class="item" style="grid-template-columns:minmax(0,1fr) auto"><span><span class="t" style="white-space:normal">' + esc(t('types')[j.type] || j.type) + ' ' + (j.estimated ? tag(t('estimatedT'), 'mute') : '') + (j.status === 'pending' ? tag(t('pending'), 'pend') : tag(t('confirmed'), 'buy')) + '</span>' +
      '<span class="d" style="white-space:normal">' + esc(df(j.date)) + (j.time ? ' ' + esc(j.time.slice(0, 5)) : '') + ' · ' + qf(j.qty) + (j.price ? ' @ ' + pxf(j.price) : '') + (j.fee ? ' · ' + esc(t('fee')) + ' ' + usd(j.fee) : '') + (j.funding ? ' · ' + esc(t('fundingT')[j.funding] || j.funding) : '') + '</span>' +
      '<span class="d" style="white-space:normal">' + esc(t('avg')) + ' ' + pxf(j.avgBefore) + ' → ' + pxf(j.avgAfter) + (j.realized ? ' · ' + esc(t('real')) + ' ' + usd(j.realized) : '') + (j.reserve != null ? ' · ' + esc(t('reserveShort')) + ' ' + (j.reserveBefore != null ? usd(j.reserveBefore) + ' → ' : '') + usd(j.reserve) : '') + '</span>' +
      (j.evidence ? '<span class="d" style="white-space:normal">' + esc(t('evidence')) + ': ' + esc(j.evidence) + '</span>' : '') + '</span><span class="r"><b>' + (j.total ? usd(j.total) : '') + '</b><span class="mute">' + qf(j.qtyAfter) + ' ' + esc(sym) + '</span></span></div>').join('') + '</div></div><p class="mute" style="font-size:12px;margin:8px 0 0">' + esc(t('journalNote')) + '</p>';
  }
  function coinTimeline(sym) {
    const st = D().st; const dates = new Set(E.effective(st.txns).filter(x => String(x.asset).toUpperCase() === sym).map(x => x.date.slice(0, 10)));
    for (const hh of ((S.prices[sym] || {}).history || [])) dates.add(String(hh[0]).slice(0, 10)); dates.add(today());
    const first = [...dates].sort()[0]; return [...dates].filter(d => d >= first).sort().map(d => { const p = E.compute(st, { until: d === today() ? null : d }).positions[sym]; return { d, v: p ? p.value : 0, c: p ? p.cost : 0 }; });
  }
  function reserveCard(sym, r, au) {
    const moves = r.moves.slice().reverse();
    return '<div class="card gold" style="margin-top:10px"><div class="ct">' + ic('wallet') + esc(t('reserveTitle')) + '<span class="sp"></span><button class="btn sm ghost" data-act="resadj" data-sym="' + esc(sym) + '">' + esc(t('addAdjust')) + '</button></div>' +
      '<div class="g2">' + kpi(t('availTotal'), usd(r.balance), esc(t('srcShort')(usd(r.unusedContrib), usd(r.pepeTotal), usd(r.salesTotal || 0))), 'gold') +
      kpi(t('authorized'), usd(au ? au.amount : 0), au ? esc(t('authBasis')[au.basis] || '') + (au.pct ? ' · ' + au.pct.toFixed(0) + '%' : '') : '', au && au.amount > 0 ? 'pos' : 'mute') + '</div>' +
      '<dl class="kv" style="margin-top:10px"><dt>' + esc(t('weeklyAssigned')) + '</dt><dd>' + usd(r.weekly) + esc(t('perWeek')) + '</dd><dt>' + esc(t('allocation')) + '</dt><dd>' + usd(r.allocTotal) + '</dd><dt>' + esc(t('unused')) + '</dt><dd>' + usd(r.unusedContrib) + '</dd><dt>' + esc(t('pepeProfit')) + '</dt><dd>' + usd(r.pepeTotal) + '</dd><dt>' + esc(t('salesOwn')(sym)) + '</dt><dd>' + usd(r.salesTotal || 0) + '</dd><dt>' + esc(t('stratProfit')) + '</dt><dd>' + usd(r.stratTotal) + '</dd>' + (r.adjust ? '<dt>' + esc(t('adjust')) + '</dt><dd>' + usd(r.adjust) + '</dd>' : '') + '<dt>' + esc(t('capUsed')) + '</dt><dd>−' + usd(r.usedBuys) + '</dd><dt>' + esc(t('fees')) + '</dt><dd>−' + usd(r.fees) + '</dd><dt><b>' + esc(t('availTotal')) + '</b></dt><dd class="goldt">' + usd(r.balance) + '</dd></dl>' +
      trancheRow(au) + '<p class="mute" style="font-size:12px;margin:8px 0 0">' + esc(t('liqNote')) + '</p>' +
      '<details style="margin-top:6px"><summary>' + esc(t('reserveMoves')) + ' (' + moves.length + ')</summary><div class="list">' + moves.slice(0, 40).map(m => '<div class="item" style="grid-template-columns:minmax(0,1fr) auto"><span><span class="t" style="font-weight:600">' + esc(t(m.kind)) + '</span><span class="d">' + esc(df(m.date)) + (m.note ? ' · ' + esc(m.note) : '') + '</span></span><span class="r"><b class="' + cls(m.amount) + '">' + (m.amount > 0 ? '+' : '') + usd(m.amount) + '</b></span></div>').join('') + '</div></details></div>';
  }
  function trancheRow(au) { const plan = currentPlan(); const tiers = (plan && plan.tiers) || []; if (!au || !(au.amount > 0) || !tiers.length) return '';
    const tr = E.tranches(au.amount, tiers); return '<div style="margin-top:10px"><div class="mute" style="font-size:12px;margin-bottom:4px">' + esc(t('tranches')) + (plan.pendingApproval && plan.pendingApproval.includes('tiers') ? ' · ' + esc(t('pendingOk')) : '') + '</div><div class="row">' + tr.map((v, i) => tag(t('tranche') + ' ' + (i + 1) + ' · ' + tiers[i] + '% · ' + usd(v), 'mute')).join('') + '</div></div>'; }
  function simCard(sym, pos, available, portValue, a) {
    const s = simState[sym] = simState[sym] || { mode: 'pct', value: 20, price: '', fee: prefs.feeRate };
    const presets = [['usd', 5, '$5'], ['usd', 10, '$10'], ['pct', 5, '5%'], ['pct', 10, '10%'], ['pct', 15, '15%'], ['pct', 20, '20%'], ['pct', 25, '25%'], ['pct', 40, '40%']];
    return '<div class="card sim" style="margin-top:10px" data-sim="' + esc(sym) + '" data-avail="' + available + '"><div class="ct">' + ic('flask') + esc(t('simulator')) + '<span class="sp"></span><span class="goldt">' + usd(available) + '</span></div>' +
      '<div class="chips simchips">' + presets.map(([m, v, l]) => '<button type="button" data-preset="' + m + ':' + v + '" aria-pressed="' + (s.mode === m && num(s.value) === v && !s.custom) + '">' + l + '</button>').join('') + '</div>' +
      '<div class="form" style="margin-top:10px"><label class="f">' + esc(t('custom$')) + ' (USD)<input id="sim-usd-' + esc(sym) + '" inputmode="decimal" data-simf="usd" value="' + esc(simPair(s.mode, num(s.value), available).usd) + '" placeholder="0.00"></label><label class="f">' + esc(t('customPct')) + '<input id="sim-pct-' + esc(sym) + '" inputmode="decimal" data-simf="pct" value="' + esc(simPair(s.mode, num(s.value), available).pct) + '" placeholder="0"></label>' +
      '<label class="f">' + esc(t('hypoPrice')) + '<input id="sim-price-' + esc(sym) + '" inputmode="decimal" data-simf="price" value="' + esc(s.price) + '" placeholder="' + esc(String(pos.price || '')) + '"></label><label class="f">' + esc(t('feeRate')) + '<input id="sim-fee-' + esc(sym) + '" inputmode="decimal" data-simf="fee" value="' + esc(s.fee) + '"></label></div>' +
      '<div class="out" id="simout-' + esc(sym) + '">' + simOut(sym) + '</div><p class="mute" style="font-size:12px;margin:8px 0 0">' + esc(t('simNote')) + '</p></div>';
  }
  /* Los dos campos reflejan la opción elegida: importe y porcentaje equivalentes sobre el capital disponible. */
  function simPair(mode, v, avail) { if (!(v > 0)) return { usd: '', pct: '' }; const r = x => String(Math.round(x * 100) / 100);
    return mode === 'pct' ? { pct: r(v), usd: avail > 0 ? r(avail * v / 100) : '' } : { usd: r(v), pct: avail > 0 ? r(v / avail * 100) : '' }; }
  function simOut(sym) {
    const { c } = D(); const s = simState[sym]; const pos = c.positions[sym] || { qty: 0, spotQty: 0, cost: 0, price: 0, value: 0, goal: 0 }; const card = document.querySelector('[data-sim="' + sym + '"]');
    const available = card ? num(card.dataset.avail) : 0; const price = num(s.price) || pos.price;
    if (available <= 0 && s.mode === 'pct') return '<div style="grid-column:1/-1"><b class="mute" style="font-size:14px">' + esc(t('sNoReserve')) + '</b></div>';
    const r = E.simulate({ available, mode: s.mode, value: s.value, price, feeRate: s.fee, qty: pos.qty, spotQty: pos.spotQty, cost: pos.cost, goal: pos.goal, portfolioValue: c.posValue, marketPrice: pos.price || price, value0: pos.value });
    if (r.error && r.error !== 'insufficient' && r.error !== 'no_price') return '<div style="grid-column:1/-1" class="neg"><b style="font-size:13px">' + esc(t('simErr')[r.error] || r.error) + '</b></div>';
    const cell = (k, v, cl) => '<div><span>' + esc(t(k)) + '</span><b class="' + (cl || '') + '">' + v + '</b></div>';
    return cell('availTotal', usd(available)) + cell('sAmount', usd(r.amount), 'goldt') + cell('sLeft', usd(r.remaining), r.exceeds ? 'neg' : '') + cell('sUsed', pf(r.pctUsed / 100)) + cell('sKept', pf(Math.max(0, r.pctKept) / 100)) + cell('sCoins', qf(r.coins) + ' ' + esc(sym)) + cell('sFee', usd(r.fee)) +
      cell('sAvg', pxf(r.newAvg) + '<span style="display:block;font-weight:500;font-size:11px" class="mute">' + pxf(r.avgBefore) + ' →</span>') + cell('sQty', qf(r.newQty)) + (pos.goal ? cell('sGoal', pf(r.goalBefore) + ' → ' + pf(r.goalAfter)) : '') + cell('sWeight', pf(r.weightBefore) + ' → ' + pf(r.weightAfter)) +
      (r.exceeds ? '<div style="grid-column:1/-1" class="neg"><b style="font-size:13px">' + esc(t('sExceeds')) + '</b></div>' : '') + (r.error === 'no_price' ? '<div style="grid-column:1/-1" class="neg"><b style="font-size:13px">' + esc(t('simErr').no_price) + '</b></div>' : '');
  }
  function taCard(sym, a) {
    const list = E.liveList(S.analysis).filter(x => String(x.asset).toUpperCase() === sym).sort((x, y) => String(y.at).localeCompare(String(x.at)));
    const voided = vals('analysis').filter(x => String(x.asset).toUpperCase() === sym && x.voided).length;
    const an = list[0];
    let h = '<div class="card" style="margin-top:10px"><div class="ct">' + ic('chart') + esc(t('ta')) + '<span class="sp"></span><button class="btn sm ghost" data-act="ta" data-sym="' + esc(sym) + '">' + ic('plus') + esc(t('taAdd')) + '</button></div>';
    if (!an) return h + '<p class="mute">' + esc(t('taNone')) + '</p></div>';
    h += taBody(an);
    if (list.length > 1 || voided) h += '<details style="margin-top:8px"><summary>' + esc(t('taHistory')) + ' (' + (list.length - 1) + ')</summary>' + list.slice(1).map(x => '<div style="border-top:1px solid var(--line);padding-top:8px;margin-top:8px">' + taBody(x, true) + '</div>').join('') + '</details>';
    return h + '</div>';
  }
  function taBody(an, compact) {
    const ev = an.evidence || {}; const url = safeUrl(ev.url);
    let h = '<div class="row" style="margin-bottom:8px">' + tag(t('st')[an.status] || an.status || '—', an.status) + (an.pendingConfirmation ? tag(t('pendConf'), 'pend') : '') + (an.trend ? tag(t('tr')[an.trend] || an.trend, an.trend) : '') + (an.rating ? tag(t('rating') + ' ' + an.rating, 'mute') : '') + '<span class="mute" style="font-size:12px">' + esc(dtf(an.at)) + ' · ' + esc(an.by || '') + '</span>' + (compact ? '' : '<span class="sp"></span><button class="btn sm ghost" data-act="voidta" data-id="' + esc(an.id) + '">' + esc(t('void')) + '</button>') + '</div>';
    const tf = an.tf || {}; const keys = ['1W', '1D', '4H', '1H'].filter(k => tf[k]).concat(Object.keys(tf).filter(k => !['1W', '1D', '4H', '1H'].includes(k)));
    if (keys.length) h += '<div class="tf">' + keys.map(k => { const x = tf[k] || {}; return '<div><b>' + esc(k) + '</b> ' + (x.trend ? tag(t('tr')[x.trend] || x.trend, x.trend) : '') + '<br>RSI ' + esc(x.rsi ?? '—') + ' · ADX ' + esc(x.adx ?? '—') + (x.macd ? '<br>MACD ' + esc(x.macd) : '') + (x.volume ? '<br>Vol ' + esc(x.volume) : '') + '</div>'; }).join('') + '</div>';
    if (compact) return h + (an.rationale ? '<p style="margin:6px 0 0;font-size:13px">' + esc(an.rationale) + '</p>' : '');
    const lv = l => (l || []).map(v => Array.isArray(v) ? v.map(pxf).join(' – ') : pxf(v)).join(' · ') || '—';
    h += '<dl class="kv" style="margin-top:10px">' + (an.structure ? '<dt>' + esc(t('structure')) + '</dt><dd>' + esc(an.structure) + '</dd>' : '') + '<dt>' + esc(t('supports')) + '</dt><dd>' + esc(lv(an.supports)) + '</dd><dt>' + esc(t('resistances')) + '</dt><dd>' + esc(lv(an.resistances)) + '</dd><dt>' + esc(t('zones')) + '</dt><dd class="pos">' + esc(lv(an.buyZones)) + '</dd><dt>' + esc(t('invalidation')) + '</dt><dd class="neg">' + esc(an.invalidation != null ? pxf(an.invalidation) : '—') + '</dd>' +
      '<dt>' + esc(t('recommended')) + '</dt><dd>' + (an.recAmount ? usd(an.recAmount) : '') + (an.recPct ? ' ' + esc(an.recPct) + '%' : '') + (!an.recAmount && !an.recPct ? '—' : '') + '</dd>' + (an.news ? '<dt>' + esc(t('news')) + '</dt><dd>' + esc(an.news) + '</dd>' : '') + '<dt>' + esc(t('evidence')) + '</dt><dd>' + (url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener">TradingView</a>' : esc(ev.note || '—')) + '</dd></dl>';
    if (an.rationale) h += '<p style="margin:8px 0 0;font-size:13px"><b>' + esc(t('rationale')) + ':</b> ' + esc(an.rationale) + '</p>';
    return h;
  }

  /* Estrategias */
  VIEWS.estrategias = () => {
    const { st } = D(); const plan = currentPlan(); const pp = plan ? E.planProgress(st, plan) : null;
    let h = '<div class="head"><div style="flex:1"><h1>' + esc(t('strategies')) + '</h1></div></div>';
    h += '<div class="sec"><h2>' + esc(t('dca')) + '</h2></div>' + (pp ? planCard(pp, plan) : '<a class="btn" href="#plan">' + esc(t('plan')) + '</a>');
    const years = Object.keys(S.plans).sort(); h += '<div class="row" style="margin-top:8px">' + years.map(y => '<a class="btn sm ghost" href="#plan-' + esc(y) + '">' + esc(t('plan')) + ' ' + esc(y) + '</a>').join('') + '<button class="btn sm ghost" data-act="newplan">' + ic('plus') + esc(t('newPlanYear')) + '</button></div>';
    h += '<div class="sec"><h2>' + esc(t('specs')) + '</h2><button class="btn sm ghost" data-act="newstrat">' + ic('plus') + esc(t('newStrategy')) + '</button></div>';
    const strats = Object.values(S.strategies);
    h += strats.length ? '<div class="stack">' + strats.map(s => { const x = E.strategyStats(st, s); return '<a class="card tap" style="display:block;text-decoration:none" href="#estrategia-' + esc(s.id) + '"><div class="ct">' + coinBadge(String(s.asset).toUpperCase()) + '<span style="font-size:16px">' + esc(s.name) + '</span><span class="sp"></span>' + (x.reviewDue ? tag(t('reviewDue'), 'suspend') : tag(s.archived ? t('archived') : t('active'), s.archived ? 'mute' : 'bull')) + '</div>' +
      '<div class="g2">' + kpi(t('operating'), usd(x.operating), esc(t('avail')) + ' ' + usd(x.available), 'gold') + kpi(t('curReturn'), pf(x.unrealPct, true), usd(x.unreal), cls(x.unreal)) + '</div><div class="mute" style="font-size:12px;margin-top:8px">' + esc(t('nextReview')) + ': ' + esc(df(x.nextReview)) + ' · ' + esc(t('duration')) + ' ' + x.days + ' ' + esc(t('days')) + '</div></a>'; }).join('') + '</div>' : '<p class="mute">—</p>';
    return h;
  };
  VIEWS.estrategia = (id, sub) => {
    const s = S.strategies[id]; if (!s) return '<div class="empty">—</div>'; const { st } = D(); const x = E.strategyStats(st, s); const sym = x.sym;
    const base = 'estrategia-' + id; const sh = k => '<div class="head">' + coinBadge(sym) + '<div style="flex:1;min-width:0"><h1>' + esc(t(k)) + '</h1><p>' + esc(s.name) + '</p></div></div>';
    if (sub === 'detalle') { let h = sh('details');
    h += '<div class="g2 wide" style="margin-top:10px">' + kpi(t('entries'), String(x.entries)) + kpi(t('avg'), pxf(x.avg)) + kpi(t('curReturn'), pf(x.unrealPct, true), usd(x.unreal), cls(x.unreal)) + kpi(t('price'), pxf(x.price)) +
      kpi(t('maxGain'), x.maxGain ? usd(x.maxGain.v) : '—', x.maxGain ? esc(df(x.maxGain.date)) : '', 'pos') + kpi(t('maxLoss'), x.maxLoss ? usd(x.maxLoss.v) : '—', x.maxLoss ? esc(df(x.maxLoss.date)) : '', 'neg') + kpi(t('duration'), x.days + ' ' + esc(t('days')), esc(df(x.startD))) + kpi(t('nextReview'), esc(df(x.nextReview)), x.reviewDays + ' ' + esc(t('days'))) +
      kpi(t('gains'), usd(x.gains), '', 'pos') + kpi(t('losses'), usd(x.losses), '', x.losses < 0 ? 'neg' : 'mute') + kpi(t('undistributed'), usd(Math.max(0, x.undistributed)), '', 'gold') + kpi(t('expansion'), usd(E.expansionFund(st))) + '</div>';
      return h; }
    if (sub === 'spot') { let h = sh('spotBook');
    h += '<div class="card"><div class="ct">' + ic('trend') + esc(t('spotBook')) + '</div><dl class="kv"><dt>' + esc(t('qty')) + '</dt><dd>' + qf(x.qty) + '</dd><dt>' + esc(t('avg')) + '</dt><dd>' + pxf(x.avg) + '</dd><dt>' + esc(t('unreal')) + '</dt><dd class="' + cls(x.unreal) + '">' + usd(x.unreal) + ' (' + pf(x.unrealPct, true) + ')</dd><dt>' + esc(t('real')) + '</dt><dd class="' + cls(x.realized) + '">' + usd(x.realized) + '</dd></dl><p class="mute" style="font-size:12px;margin:6px 0 0">' + esc(t('spotOnly')) + '</p></div>';
      return h; }
    if (sub === 'distribuciones') { let h = sh('dists');
    const d = s.distribution || {};
    h += '<div class="card"><div class="ct">' + ic('layers') + esc(t('dists')) + '<span class="sp"></span><button class="btn sm" data-act="distribute" data-id="' + esc(id) + '"' + (x.undistributed > 0.009 ? '' : ' disabled') + '>' + esc(t('distribute')) + '</button></div><div class="mute" style="font-size:12px">' + esc(t('distRule')) + ': ' + esc(t('reinvest')) + ' ' + esc(d.reinvest ?? 0) + '% · ' + esc(t('expansion')) + ' ' + esc(d.expansion ?? 0) + '% · ' + esc(t('reserveParts')) + ' ' + esc(d.reserves ?? 0) + '%</div><div class="list">' +
      (vals('distributions').filter(z => String(z.strategy).toLowerCase() === String(id).toLowerCase()).sort((a, b) => String(b.date).localeCompare(String(a.date))).map(z => '<div class="item" style="grid-template-columns:minmax(0,1fr) auto"><span><span class="t">' + usd(z.amount) + ' ' + (z.status === 'reversed' ? tag(t('reversed'), 'mute') : '') + '</span><span class="d">' + esc(df(z.date)) + ' · ' + esc(Object.entries(z.parts || {}).map(([k, v]) => k + ' ' + usd(v)).join(', ')) + '</span></span><span class="r">' + (z.status !== 'reversed' ? '<button class="btn sm ghost" data-act="revdist" data-id="' + esc(z.id) + '">' + esc(t('reverse')) + '</button>' : '') + '</span></div>').join('') || '<p class="mute">—</p>') + '</div></div>';
      return h; }
    if (sub === 'analisis') { let h = sh('ta');
    h += taCard(sym, assetOf(sym));
      return h; }
    if (sub === 'operaciones') { let h = sh('trades');
    h += '<div class="card"><div class="ct">' + ic('swap') + esc(t('trades')) + '<span class="sp"></span><button class="btn sm ghost" data-act="newtx" data-sym="' + esc(sym) + '">' + ic('plus') + esc(t('newTx')) + '</button></div><div class="list">' + (x.trades.map(txRow).join('') || '<p class="mute">—</p>') + '</div></div>';
      return h; }
    let h = '<div class="head">' + coinBadge(sym, true) + '<div style="flex:1"><h1>' + esc(s.name) + '</h1><p>' + esc(sym) + ' · ' + esc((s.timeframes || []).join(' / ')) + '</p></div><button class="btn sm ghost" data-act="editstrat" data-id="' + esc(id) + '">' + ic('gear') + '</button></div>';
    if (x.reviewDue) h += '<div class="banner">' + ic('alert') + '<span style="flex:1"><b>' + esc(t('reviewDue')) + '</b><br><span style="font-size:12px">' + esc(t('reviewNote')) + '</span></span><button class="btn sm ghost" data-act="reviewed" data-id="' + esc(id) + '">' + esc(t('markReviewed')) + '</button></div>';
    if (s.pendingApproval && s.pendingApproval.length) h += '<div class="banner info">' + ic('info') + '<span style="flex:1">' + esc(t('stratPending')) + (s.capitalNote ? '<br><span style="font-size:12px">' + esc(s.capitalNote) + '</span>' : '') + '</span></div>';
    h += '<div class="hero"><div class="lbl">' + ic('target') + esc(t('operating')) + (s.capitalEstimated ? ' ' + tag(t('estimatedT'), 'mute') : '') + '</div><div class="big">' + usd(x.operating) + '</div><div class="sub"><span>' + esc(t('committed')) + ' ' + usd(x.committed) + '</span><span class="goldt">' + esc(t('avail')) + ' ' + usd(x.available) + '</span></div></div>';
    h += '<div class="g2" style="margin-top:10px">' + kpi(t('curReturn'), pf(x.unrealPct, true), usd(x.unreal), cls(x.unreal)) + kpi(t('nextReview'), esc(df(x.nextReview)), x.reviewDays + ' ' + esc(t('days'))) + '</div>';
    const an = E.latestAnalysis(st, sym); const nd = vals('distributions').filter(z => String(z.strategy).toLowerCase() === String(id).toLowerCase()).length;
    h += navCard([navRow(base + '--detalle', 'chart', t('details'), esc(t('entries')) + ' ' + x.entries + ' · ' + esc(t('avg')) + ' ' + pxf(x.avg)),
      navRow(base + '--spot', 'trend', t('spotBook'), qf(x.qty) + ' ' + esc(sym)),
      navRow(base + '--distribuciones', 'layers', t('dists'), nd + ' · ' + esc(t('undistributed')).toLowerCase() + ' ' + usd(Math.max(0, x.undistributed))),
      navRow(base + '--analisis', 'chart', t('ta'), an ? tag(t('st')[an.status] || an.status || '—', an.status) + ' ' + esc(df(an.at)) : esc(t('taNone'))),
      navRow(base + '--operaciones', 'swap', t('trades'), x.trades.length + ' ' + esc(t('movesN'))),
      navRow('coin-' + sym + '--simulador', 'flask', t('simulator'), esc(t('avail')) + ' ' + usd(x.available))]);
    return h;
  };
  /* Plan Maestro */
  VIEWS.plan = (year, sub) => {
    year = year || (currentPlan() || { year: today().slice(0, 4) }).year; const plan = S.plans[year]; const { st, assets } = D();
    if (!plan) return '<div class="empty"><p>' + esc(t('plan')) + ' ' + esc(year) + ' —</p><button class="btn" data-act="newplan" data-year="' + esc(year) + '">' + esc(t('newPlanYear')) + ' ' + esc(year) + '</button></div>';
    const pp = E.planProgress(st, plan); const al = E.planAlloc(plan); const accA = assets.filter(a => !a.archived && (a.kind || 'accumulation') === 'accumulation');
    const sum = accA.reduce((s, a) => s + (al[a.symbol] || 0), 0) + (al.USDT || 0) + (al.USD || 0);
    let h = '<div class="head"><div style="flex:1"><h1>' + esc(t('plan')) + ' ' + esc(year) + '</h1><p>' + esc(df(pp.start)) + ' → ' + esc(df(pp.end)) + '</p></div></div>';
    if (sub !== 'editar') { h += planCard(pp, plan);
      h += navCard([navRow('plan-' + year + '--editar', 'gear', t('planParams'), (plan.pendingApproval && plan.pendingApproval.length ? tag(t('pendingOk'), 'wait') + ' ' : '') + usd(plan.weeklyBudget) + esc(t('perWeek')))]); }
    if (sub !== 'editar') h += '<div class="card" style="margin-top:10px"><div class="ct">' + ic('chart') + esc(t('compliance')) + '</div><div class="scroll"><table><thead><tr><th>' + esc(t('asset')) + '</th><th>' + esc(t('weekly')) + '</th><th>' + esc(t('budget')) + '</th><th>' + esc(t('spent')) + '</th><th>%</th></tr></thead><tbody>' +
      pp.rows.map(r => '<tr><td>' + esc(r.sym) + (r.reserve ? ' ' + tag(t('reserveTag'), 'wait') : '') + '</td><td>' + usd(r.weekTarget) + '</td><td>' + usd(r.target) + '</td><td>' + usd(r.actual) + '</td><td class="' + (r.compliance >= 0.95 ? 'pos' : r.compliance >= 0.6 ? 'warn' : 'neg') + '">' + pf(r.compliance) + '</td></tr>').join('') + '</tbody></table></div>' +
      '<div class="row mute" style="font-size:12px;margin-top:8px;justify-content:space-between"><span>' + esc(t('reserveTarget')) + ': ' + usd(pp.reserveTarget) + '</span><span class="' + (pp.reserveOk ? 'pos' : 'neg') + '">' + esc(t('cash')) + ' ' + usd(pp.cash) + '</span></div></div>';
    if (sub !== 'editar') return h;
    h = subHead(t('planParams'), esc(t('plan')) + ' ' + esc(year));
    h += '<form class="card" id="planForm" data-year="' + esc(year) + '"><div class="ct">' + ic('gear') + esc(t('plan')) + '</div>' + (plan.pendingApproval && plan.pendingApproval.length ? '<div class="msg warn" style="margin-bottom:10px">' + esc(t('pendingApproval')) + '</div>' : '') +
      '<div class="form"><label class="f">' + esc(t('weekly')) + '<input id="pl-weekly" inputmode="decimal" value="' + esc(plan.weeklyBudget) + '"></label><label class="f">' + esc(t('start')) + '<input id="pl-start" type="date" value="' + esc(pp.start) + '"></label><label class="f">' + esc(t('end')) + '<input id="pl-end" type="date" value="' + esc(pp.end) + '"></label><label class="f">' + esc(t('reserveTarget')) + '<input id="pl-reserve" inputmode="decimal" value="' + esc(plan.reserve || 0) + '"></label>' +
      '<label class="f">' + esc(t('dcaMode')) + '<select id="pl-dca"><option value="conditional"' + (plan.dca !== 'fixed' ? ' selected' : '') + '>' + esc(t('conditional')) + '</option><option value="fixed"' + (plan.dca === 'fixed' ? ' selected' : '') + '>' + esc(t('fixed')) + '</option></select></label><label class="f">' + esc(t('tiers')) + '<input id="pl-tiers" value="' + esc((plan.tiers || []).join(', ')) + '"></label></div>' +
      '<h3 style="margin-top:14px">' + esc(t('approvals')) + '</h3><div class="row">' + ['weekly', 'alloc', 'tiers', 'distribution', 'reserve'].map(k => '<label class="c"><input type="checkbox" data-appr="' + k + '"' + ((plan.pendingApproval || []).includes(k) ? '' : ' checked') + '> ' + esc(t('pa')[k]) + '</label>').join('') + '</div><p class="mute" style="font-size:12px;margin:2px 0 0">' + esc(t('approved')) + ' = ✓ · ' + esc(t('pendingOk')) + ' = □</p>' +
      '<h3 style="margin-top:14px">' + esc(t('allocs')) + '</h3><div class="form">' + accA.map(a => '<label class="f">' + esc(a.symbol) + '<input id="pl-a-' + esc(a.symbol) + '" data-alloc="' + esc(a.symbol) + '" inputmode="decimal" value="' + esc(al[a.symbol] || 0) + '"></label>').join('') + '<label class="f">' + esc(t('cashReserveRow')) + '<input id="pl-a-USDT" data-alloc="USDT" inputmode="decimal" value="' + esc(al.USDT || 0) + '"></label></div>' +
      (Math.abs(sum - num(plan.weeklyBudget)) > 0.005 ? '<div class="msg warn" style="margin-top:8px">' + esc(t('allocMismatch')) + ' (' + usd(sum) + ' / ' + usd(plan.weeklyBudget) + ')</div>' : '') +
      '<div class="row" style="margin-top:12px"><button class="btn" type="submit">' + esc(t('save')) + '</button>' + ((plan.log || []).length ? '<button class="btn ghost" type="button" data-act="revert" data-coll="plans" data-id="' + esc(year) + '">' + esc(t('revertLast')) + '</button>' : '') + '</div>' + changesList(plan) + '</form>';
    return h;
  };
  function goalLine(sym, pos, a) {
    const g = E.goalStatus(pos.qty, a, today()); if (g.status === 'none') return '';
    return '<div class="row mute" style="font-size:12px;margin-top:6px;justify-content:space-between;flex-wrap:wrap;gap:4px"><span>' + qf(pos.qty) + ' / ' + qf(g.goal) + ' ' + esc(sym) + ' · ' + tag(t('gst')[g.status], g.status === 'pending' ? 'wait' : 'bull') + (g.late ? ' ' + tag(t('lateGoal'), 'bear') : '') + '</span><span>' +
      (g.remaining > 0 ? esc(t('remainingQty')) + ' ' + qf(g.remaining) : '') + (g.year ? ' · ' + esc(t('horizon')) + ' ' + esc(g.year) + (g.perWeek ? ' · ' + qf(g.perWeek) + ' ' + esc(t('perWeekNeed')) : '') : '') + '</span></div>';
  }
  function lotsCard(pos) {
    const all = pos.lots || []; if (!all.length) return '';
    const open = all.filter(l => l.remaining > 1e-9);
    return '<div class="card" style="margin-top:10px"><div class="ct">' + ic('layers') + esc(t('lotsTitle')) + '<span class="sp"></span><span class="mute" style="font-size:12px">' + open.length + ' ' + esc(t('openLots')) + '</span></div>' +
      '<dl class="kv"><dt>' + esc(t('avg')) + '</dt><dd>' + pxf(pos.avg) + '</dd><dt>' + esc(t('fifoOpen')) + '</dt><dd>' + usd(pos.fifoBasisOpen || 0) + '</dd><dt>' + esc(t('fifoReal')) + '</dt><dd class="' + cls(pos.fifoRealized || 0) + '">' + usd(pos.fifoRealized || 0) + '</dd></dl>' +
      '<details style="margin-top:8px"><summary>' + esc(t('lotsTitle')) + ' (' + all.length + ')</summary><div class="scroll"><table><thead><tr><th>' + esc(t('lotDate')) + '</th><th>' + esc(t('lotKind')) + '</th><th>' + esc(t('lotQty')) + '</th><th>' + esc(t('lotLeft')) + '</th><th>' + esc(t('lotUnit')) + '</th></tr></thead><tbody>' +
      all.slice().reverse().slice(0, 200).map(l => '<tr><td>' + esc(df(l.date)) + '</td><td>' + esc(l.kind === 'reward' ? t('lotReward') : t('lotBuy')) + '</td><td>' + qf(l.qty) + '</td><td>' + qf(l.remaining) + '</td><td>' + pxf(l.unit) + '</td></tr>').join('') + '</tbody></table></div></details>' +
      '<p class="mute" style="font-size:12px;margin:8px 0 0">' + esc(t('lotsNote')) + '</p></div>';
  }
  const changesList = doc => (doc.log || []).length ? '<details style="margin-top:10px"><summary>' + esc(t('changes')) + ' (' + doc.log.length + ')</summary><div class="list">' + doc.log.slice().reverse().map(l => '<div class="item" style="grid-template-columns:minmax(0,1fr)"><span><span class="t" style="font-weight:600">' + esc(l.action) + '</span><span class="d">' + esc(dtf(l.at)) + ' · ' + esc(l.by) + '</span></span></div>').join('') + '</div></details>' : '';

  /* Movimientos */
  let txFilter = 'all', txSearch = '', txShow = 10;
  VIEWS.movimientos = (arg, sub) => {
    if (sub === 'claude') return claudeView();
    const { st, c } = D(); const rev = c.reversed;
    let list = st.txns.slice().sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    const F = { all: () => true, buy: x => x.type === 'buy', sell: x => x.type === 'sell', cash: x => ['deposit', 'withdraw', 'transfer', 'fee'].includes(x.type), pending: x => x.status === 'pending', reversed: x => rev.has(x.id) || x.type === 'reversal', muse: x => x.source === 'muse', claude: x => x.source === 'claude' };
    list = txFilter === 'archived' ? list.filter(x => x.archived) : list.filter(x => !x.archived).filter(F[txFilter] || F.all); const q = txSearch.trim().toLowerCase(); if (q) list = list.filter(x => [x.asset, x.ref, x.note, x.id, x.type].join(' ').toLowerCase().includes(q));
    const chips = [['all', t('all')], ['buy', t('types').buy], ['sell', t('types').sell], ['cash', t('cashF')], ['pending', t('pending') + ' (' + c.pending.length + ')'], ['reversed', t('reversed')], ['muse', 'Muse']].concat(st.txns.some(x => x.source === 'claude') ? [['claude', 'Claude']] : []).concat(st.txns.some(x => x.archived) ? [['archived', t('archivedF') + ' (' + st.txns.filter(x => x.archived).length + ')']] : []);
    let h = '<div class="head"><div style="flex:1"><h1>' + esc(t('moves')) + '</h1><p>' + st.txns.length + ' · ' + esc(t('pending')) + ' ' + c.pending.length + '</p></div><a class="btn sm ghost" href="#movimientos--claude">' + ic('robot') + esc(t('claudeBtn')) + '</a></div>';
    h += '<div class="chips">' + chips.map(([k, l]) => '<button type="button" data-txf="' + k + '" aria-pressed="' + (txFilter === k) + '">' + esc(l) + '</button>').join('') + '</div>';
    h += '<label class="f" style="margin:10px 0"><span class="mute" style="position:absolute;left:-9999px">Buscar</span><input id="txSearch" type="search" placeholder="' + (prefs.lang === 'en' ? 'Search coin, reference, note' : 'Buscar moneda, referencia, nota') + '" value="' + esc(txSearch) + '"></label>';
    h += '<div class="card"><div class="list">' + (list.slice(0, txShow).map(txRow).join('') || '<p class="mute">—</p>') + '</div>' + (list.length > txShow ? '<button class="btn ghost sm" style="margin-top:8px;width:100%" data-act="moretx">' + esc(t('showMore')) + ' (' + (list.length - txShow) + ')</button>' : '') + '</div>';
    return h + '<button class="fab" data-act="newtx" aria-label="' + esc(t('newTx')) + '">' + ic('plus') + '</button>';
  };


  /* 0.9.5 · Pendientes de Claude: Claude prepara un bloque MMI1 desde los correos de Crypto.com; aquí se pega, se revisa y se registra con la sesión del dueño. */
  let mmiParsed = null, mmiLast = '';
  function claudeView() {
    let h = subHead(t('claudeT'), esc(t('claudeSub')));
    if (readOnlyDs()) return h + '<div class="banner info">' + ic('info') + '<span style="flex:1">' + esc(t('archivedNote')) + '</span></div>';
    h += '<div class="card"><div class="ct">' + ic('robot') + esc(t('claudePaste')) + '</div><label class="f"><span class="mute" style="position:absolute;left:-9999px">MMI1</span><textarea id="mmiText" rows="4" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="MMI1|semana=…"></textarea></label>' +
      '<div class="row" style="margin-top:8px"><button class="btn sm" data-act="mmipaste">' + esc(t('claudePasteBtn')) + '</button><button class="btn sm ghost" data-act="mmian">' + esc(t('claudeCheck')) + '</button></div><div id="mmiOut">' + mmiLast + '</div></div>';
    h += '<p class="mute" style="font-size:11.5px;margin:8px 2px 0">' + esc(t('claudeHow')) + '</p>';
    return h;
  }
  function mmiAnalyze() {
    const out = document.getElementById('mmiOut'); if (!out) return; const r = E.mmi1Parse(fv('mmiText'));
    if (!r.ok) { mmiParsed = null; mmiLast = '<div class="msg" style="margin-top:8px">' + esc(t('mmiErr')[r.error] || r.error) + '</div>'; out.innerHTML = mmiLast; return; }
    const fps = new Set(vals('txns').filter(x => !D().c.reversed.has(x.id) && !x.archived).map(E.fingerprint)); const known = new Set(Object.keys(S.assets || {}).map(k => k.toUpperCase()));
    const rows = r.items.map(it => { if (!it.txn) return { it, st: 'bad' }; const x = it.txn; const dup = S.txns[x.id] || fps.has(E.fingerprint(x)); return { it, x, st: dup ? 'dup' : 'new', unknown: !E.isUSD(x.asset) && !known.has(x.asset) }; });
    mmiParsed = rows.filter(z => z.st === 'new').map(z => z.x);
    const line = z => { if (z.st === 'bad') return '<div class="item" style="grid-template-columns:minmax(0,1fr) auto"><span><span class="t">' + esc((prefs.lang === 'en' ? 'Line ' : 'Línea ') + z.it.line) + '</span><span class="d" style="white-space:normal">' + esc(z.it.errors.join(', ')) + '</span></span><span class="r">' + tag(t('mmiBad'), 'bear') + '</span></div>';
      const x = z.x; return '<div class="item">' + (E.isUSD(x.asset) ? '<span class="coin" style="background:#3a3a3e">' + ic('wallet') + '</span>' : coinBadge(x.asset)) + '<span><span class="t">' + esc(t('types')[x.type] || x.type) + ' ' + esc(x.asset) + (x.funding === 'external' ? ' <span class="mute" style="font-weight:500">' + esc(t('mmiCard')) + '</span>' : '') + '</span><span class="d" style="white-space:normal">' + esc([df(x.date), x.qty ? qf(x.qty) : '', x.fee ? t('fee') + ' ' + usd(x.fee) : '', '#' + x.ref].filter(Boolean).join(' · ')) + (z.unknown ? ' ' + tag(t('mmiNewCoin'), 'wait') : '') + '</span></span><span class="r"><b>' + usd(E.txTotal(x)) + '</b>' + tag(z.st === 'dup' ? t('mmiDup') : t('mmiNew'), z.st === 'dup' ? 'mute' : 'buy') + '</span></div>'; };
    const nNew = mmiParsed.length, nDup = rows.filter(z => z.st === 'dup').length, nBad = rows.filter(z => z.st === 'bad').length;
    mmiLast = '<div class="msg" style="margin-top:8px">' + esc(t('mmiSum')(r.week, nNew, nDup, nBad)) + '</div><div class="list" style="margin-top:4px">' + rows.map(line).join('') + '</div>' + (nNew ? '<button class="btn" style="margin-top:8px;width:100%" data-act="mmireg">' + esc(t('mmiReg')(nNew)) + '</button>' : '');
    out.innerHTML = mmiLast;
  }
  async function mmiRegister() {
    if (!mmiParsed || !mmiParsed.length || readOnlyDs()) return; let n = 0, skip = 0;
    for (const x of mmiParsed) { if (S.txns[x.id] || await existsDoc('txns', x.id)) { skip++; continue; } if (E.validate(x).length) { skip++; continue; } await put('txns', x.id, Object.assign({}, x, { createdAt: nowIso() }), 'claude-paste'); n++; }
    mmiParsed = null; mmiLast = '<div class="msg ok" style="margin-top:8px">' + esc(t('mmiDone')(n, skip)) + '</div>'; const out = document.getElementById('mmiOut'); if (out) out.innerHTML = mmiLast; const ta = document.getElementById('mmiText'); if (ta) ta.value = ''; toast(t('saved'));
  }
  async function mmiPaste() {
    const ta = document.getElementById('mmiText'); if (!ta) return;
    try { const s = await navigator.clipboard.readText(); if (s) { ta.value = s; mmiAnalyze(); return; } } catch (e) { /* sin permiso: pegar a mano */ }
    ta.focus(); toast(t('mmiManual'));
  }
  /* Más */
  VIEWS.mas = () => {
    const { A } = D(); const items = [['informes', 'file', 'reports', ''], ['auditoria', 'shield', 'audit', A.length ? String(A.length) : ''], ['conciliacion', 'layers', 'recon', ''], ['muse', 'robot', 'muse', ''], ['activos', 'coins', 'assets', ''], ['datos', 'db', 'data', ''], ['ajustes', 'gear', 'settings', '']];
    return '<div class="head"><h1>' + esc(t('more')) + '</h1></div><div class="menu">' + items.map(([h, i, k, b]) => '<a class="card tap row" style="text-decoration:none" href="#' + h + '"><span class="goldt">' + ic(i) + '</span><span style="flex:1;font-weight:700">' + esc(t(k)) + '</span>' + (b ? tag(b, 'wait') : '') + ic('back', ' style="transform:rotate(180deg)"') + '</a>').join('') + '</div>' +
      '<div class="card" style="margin-top:12px"><div class="ct">' + ic('info') + esc(t('install')) + '</div><p class="mute" style="margin:0;font-size:13px">' + esc(t('installNote')) + '</p></div>';
  };
  VIEWS.informes = () => {
    const accSyms = D().assets.filter(a => !a.archived).map(a => a.symbol);
    let h = '<div class="head"><h1>' + esc(t('reports')) + '</h1></div>';
    h += '<div class="card"><div class="ct">' + ic('cal') + esc(t('schedule')) + '</div><div class="list">' + t('sched').map(s => '<div class="item" style="grid-template-columns:24px minmax(0,1fr)"><span class="goldt">' + ic('clock') + '</span><span style="font-size:13px">' + esc(s) + '</span></div>').join('') + '</div></div>';
    h += '<div class="stack" style="margin-top:12px">' + RP.KINDS.map(k => '<div class="card row"><span class="goldt">' + ic('file') + '</span><span style="flex:1;font-weight:700">' + esc(t('rk')[k]) + '</span>' + (k === 'technical' ? '<select id="rep-asset" aria-label="' + esc(t('asset')) + '" style="min-height:36px;border-radius:10px;border:1px solid var(--line);background:var(--card2);padding:4px 8px">' + accSyms.map(s => '<option>' + esc(s) + '</option>').join('') + '</select>' : '') + '<button class="btn sm" data-act="report" data-kind="' + k + '">' + esc(t('generate')) + '</button></div>').join('') + '</div>';
    const stored = vals('reports').sort((a, b) => String(b.at).localeCompare(String(a.at)));
    h += '<div class="sec"><h2>' + esc(t('storedReports')) + '</h2></div><div class="card"><div class="list">' + (stored.map(r => '<button class="item" style="grid-template-columns:24px minmax(0,1fr) auto" data-act="showrep" data-id="' + esc(r.id) + '"><span class="goldt">' + ic('file') + '</span><span><span class="t">' + esc(r.title || r.kind) + '</span><span class="d">' + esc(dtf(r.at)) + ' · ' + esc(r.by || '') + '</span></span><span></span></button>').join('') || '<p class="mute">' + esc(t('noReports')) + '</p>') + '</div></div>';
    return h;
  };
  VIEWS.conciliacion = id => {
    const snaps = vals('snapshots').filter(x => !x.archived).sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.id).localeCompare(String(a.id)));
    let h = '<div class="head"><div style="flex:1"><h1>' + esc(t('recon')) + '</h1></div><button class="btn sm" data-act="newsnap">' + ic('plus') + esc(t('newSnap')) + '</button></div><div class="msg">' + esc(t('reconNote')) + '</div>';
    const snap = (id && S.snapshots[id]) || snaps[0];
    if (!snap) return h + '<div class="empty" style="margin-top:12px">' + esc(t('noSnaps')) + '</div>';
    const r = E.reconcileSnapshot(state(), snap); const stl = x => x === 'ok' ? tag(t('stOk'), 'bull') : x === 'diff' ? tag(t('stDiff'), 'bear') : tag(t('stMissing'), 'mute');
    h += '<div class="g2 wide" style="margin-top:10px">' + kpi(t('snapDate'), esc(df(r.date)), esc(snap.source || ''), '', 'cal') + kpi(t('stOk'), String(r.ok), '', 'pos') + kpi(t('stDiff'), String(r.diffs), '', r.diffs ? 'neg' : '') + kpi(t('stMissing'), String(r.missing), '', '') + '</div>';
    h += '<div class="card" style="margin-top:10px"><div class="scroll"><table><thead><tr><th>' + esc(t('asset')) + '</th><th>' + esc(t('calcQty')) + '</th><th>' + esc(t('refQty')) + '</th><th>' + esc(t('diffQty')) + '</th><th>' + esc(t('status')) + '</th></tr></thead><tbody>' +
      r.rows.map(x => '<tr><td>' + esc(x.sym) + '</td><td>' + qf(x.calc) + '</td><td>' + (x.ref == null ? '—' : qf(x.ref)) + '</td><td class="' + (x.status === 'diff' ? 'neg' : '') + '">' + (x.diff == null ? '—' : (x.diff > 0 ? '+' : '') + qf(x.diff)) + '</td><td>' + stl(x.status) + '</td></tr>').join('') +
      (r.cash ? '<tr><td>' + esc(t('liquidityRow')) + '</td><td>' + usd(r.cash.calc) + '</td><td>' + usd(r.cash.ref) + '</td><td class="' + (r.cash.status === 'diff' ? 'neg' : '') + '">' + usd(r.cash.diff) + '</td><td>' + stl(r.cash.status) + '</td></tr>' : '') + '</tbody></table></div>';
    const extra = r.rows.filter(x => x.valueDiff != null || x.avgDiff != null);
    if (extra.length) h += '<details style="margin-top:8px"><summary>' + esc(t('valueDiff')) + ' · ' + esc(t('avgVsApp')) + '</summary><div class="scroll"><table><thead><tr><th>' + esc(t('asset')) + '</th><th>' + esc(t('valueDiff')) + '</th><th>' + esc(t('avgVsApp')) + '</th></tr></thead><tbody>' + extra.map(x => '<tr><td>' + esc(x.sym) + '</td><td>' + (x.valueDiff == null ? '—' : usd(x.valueDiff)) + '</td><td>' + (x.avgDiff == null ? '—' : pxf(x.avgApp) + ' − ' + pxf(x.avgCalc)) + '</td></tr>').join('') + '</tbody></table></div></details>';
    h += (snap.note ? '<p class="mute" style="font-size:12px;margin:8px 0 0">' + esc(snap.note) + '</p>' : '') + '</div>';
    if (snaps.length > 1) h += '<div class="sec"><h2>' + esc(t('earlier')) + '</h2></div><div class="card"><div class="list">' + snaps.map(x => '<a class="item" style="grid-template-columns:minmax(0,1fr) auto" href="#conciliacion-' + esc(x.id) + '"><span><span class="t">' + esc(df(x.date)) + '</span><span class="d">' + esc(x.source || '') + '</span></span><span class="r">' + (x.id === snap.id ? tag('✓', 'bull') : '') + '</span></a>').join('') + '</div></div>';
    return h;
  };
  function snapSheet() {
    const syms = D().assets.filter(a => !a.archived).map(a => a.symbol);
    sheet(t('newSnap'), '<form id="snapForm" class="form"><label class="f">' + esc(t('snapDate')) + '<input id="sn-date" type="date" value="' + esc(today()) + '"></label><label class="f">' + esc(t('snapSource')) + '<input id="sn-src" placeholder="Capturas de la app"></label>' +
      syms.concat(['USDT']).map(s => '<fieldset class="full" style="border:1px solid var(--line);border-radius:12px;padding:8px 10px;margin:0"><legend style="font-weight:700;font-size:13px">' + esc(s) + '</legend><div class="form"><label class="f">' + esc(t('qty')) + '<input data-snq="' + esc(s) + '" inputmode="decimal"></label>' + (s === 'USDT' ? '' : '<label class="f">' + esc(t('price')) + '<input data-snp="' + esc(s) + '" inputmode="decimal"></label><label class="f">' + esc(t('posValue')) + '<input data-snv="' + esc(s) + '" inputmode="decimal"></label><label class="f">' + esc(t('avg')) + ' (app)<input data-sna="' + esc(s) + '" inputmode="decimal"></label>') + '</div></fieldset>').join('') +
      '<label class="f full">' + esc(t('note')) + '<input id="sn-note"></label><div class="full" id="snErr"></div><div class="row full"><button class="btn" type="submit">' + esc(t('save')) + '</button><button class="btn ghost" type="button" data-close="1">' + esc(t('cancel')) + '</button></div></form>');
  }
  VIEWS.auditoria = () => {
    const { A, c, L } = D();
    let h = '<div class="head"><div style="flex:1"><h1>' + esc(t('audit')) + '</h1><p>' + esc(t('lastUpdate')) + ': ' + esc(dtf(lastUpdate())) + '</p></div><button class="btn sm" data-act="saveaudit">' + esc(t('saveAudit')) + '</button></div>';
    h += '<div class="g2 wide">' + kpi('Δ conciliación', usd(c.reconcileDiff), '', Math.abs(c.reconcileDiff) < 0.01 ? 'pos' : 'neg', 'shield') + kpi(t('cash'), usd(L.cash), '', 'gold') + kpi(t('reserves') + ' + PEPE + ' + t('expansion'), usd(L.assigned), '', L.over ? 'neg' : '') + kpi(t('unassigned'), usd(L.unassigned), '', L.unassigned < 0 ? 'neg' : '') + '</div>';
    h += '<div class="card" style="margin-top:10px"><div class="list">' + (A.length ? A.map(f => '<div class="item" style="grid-template-columns:24px minmax(0,1fr) auto"><span class="lvl-' + f.level + '">' + ic('alert') + '</span><span><span class="t">' + esc(t('fc')[f.code] || f.code) + '</span><span class="d">' + esc([f.asset, f.id, f.days != null ? f.days + ' ' + t('days') : '', f.amount != null ? usd(f.amount) : '', f.units != null ? (f.units > 0 ? '+' : '') + qf(f.units) : ''].filter(Boolean).join(' · ')) + '</span></span>' + (f.id && S.txns[f.id] ? '<button class="btn sm ghost" data-tx="' + esc(f.id) + '">›</button>' : '<span></span>') + '</div>').join('') : '<p class="pos" style="margin:6px 0">' + esc(t('noFindings')) + '</p>') + '</div></div>';
    const past = vals('audits').sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 10);
    h += '<div class="sec"><h2>' + esc(t('pastAudits')) + '</h2></div><div class="card"><div class="list">' + (past.map(a => '<div class="item" style="grid-template-columns:24px minmax(0,1fr) auto"><span class="goldt">' + ic('shield') + '</span><span><span class="t">' + esc(dtf(a.at)) + '</span><span class="d">' + esc(a.by || '') + ' · ' + esc((a.codes || []).join(', ') || t('noFindings')) + '</span></span><span class="r"><b>' + esc(a.count ?? 0) + '</b></span></div>').join('') || '<p class="mute">—</p>') + '</div></div>';
    return h;
  };
  VIEWS.muse = () => {
    const tx = vals('txns').filter(x => x.source === 'muse'); const an = vals('analysis').filter(x => x.source === 'muse' || String(x.by || '').startsWith('muse')); const rp = vals('reports').filter(x => String(x.by || '').startsWith('muse'));
    const recent = tx.concat(an.map(a => ({ _a: a }))).sort((a, b) => String((b._a ? b._a.at : b.createdAt) || '').localeCompare(String((a._a ? a._a.at : a.createdAt) || ''))).slice(0, 12);
    let h = '<div class="head"><h1>' + esc(t('muse')) + '</h1></div><div class="msg">' + esc(t('museIntro')) + '</div>';
    h += '<div class="g2 wide" style="margin-top:10px">' + kpi(t('moves'), String(tx.length), esc(t('pending')) + ' ' + tx.filter(x => x.status === 'pending').length, '', 'swap') + kpi(t('ta'), String(an.length), '', '', 'chart') + kpi(t('reports'), String(rp.length), '', '', 'file') + kpi(t('fc').no_evidence, String(tx.filter(x => !(x.evidence && (x.evidence.hash || x.evidence.subject))).length), '', '', 'shield') + '</div>';
    h += '<div class="card" style="margin-top:10px"><div class="ct">' + ic('robot') + esc(t('museCan')) + '</div><ul style="margin:0;padding-inline-start:18px;font-size:13px;display:grid;gap:4px">' + t('museRules').map(r => '<li>' + esc(r) + '</li>').join('') + '</ul></div>';
    if (isRealDs()) return h + '<div class="card gold" style="margin-top:10px"><div class="ct">' + ic('shield') + esc(t('museAccess')) + '</div><p style="margin:0;font-size:13px">' + esc(t('museRealOff')) + '</p></div>';
    const on = museEnabled(); const inbox = vals('museInbox').sort((a, b) => String(b.submittedAt || '').localeCompare(String(a.submittedAt || ''))); const unp = inbox.filter(x => !x.processed);
    h += '<div class="card gold" style="margin-top:10px"><div class="ct">' + ic('shield') + esc(t('museAccess')) + '<span class="sp"></span>' + tag(on ? t('museOn') : t('museOff'), on ? 'bull' : 'bear') + '</div><p class="mute" style="margin:0;font-size:13px">' + esc(t('museAccessNote')) + '</p>' +
      '<div class="row" style="margin-top:10px"><button class="btn sm' + (on ? ' ghost' : '') + '" data-act="museToggle">' + esc(on ? t('revoke') : t('enable')) + '</button><button class="btn sm ghost" data-act="museApply"' + (unp.length ? '' : ' disabled') + '>' + esc(t('processNow')) + ' (' + unp.length + ')</button></div>' +
      '<p class="mute" style="font-size:12px;margin:8px 0 0">' + esc(on ? t('autoApply') : t('heldNote')) + '</p></div>';
    h += '<div class="sec"><h2>' + esc(t('inbox')) + '</h2></div><div class="msg">' + esc(t('inboxNote')) + '</div><div class="card" style="margin-top:8px"><div class="list">' + (inbox.slice(0, 60).map(x => { const r = x.result || {}; const a = r.action || ''; const tone = a === 'create' || a === 'confirm' ? 'bull' : a === 'duplicate' ? 'mute' : a ? 'bear' : 'wait';
      return '<div class="item" style="grid-template-columns:minmax(0,1fr) auto"><span><span class="t">' + esc(t('types')[x.type] || x.type) + ' · ' + esc(x.asset || 'USD') + ' · ' + esc(x.ref || '—') + '</span><span class="d">' + esc(df(x.date)) + ' · ' + esc(x.qty != null ? qf(num(x.qty)) : '') + (x.total ? ' · ' + usd(num(x.total)) : '') + (r.reasons && r.reasons.length ? ' · ' + esc(r.reasons.join(', ')) : '') + '</span></span><span class="r">' + tag(x.processed ? (t('act')[a] || t('processed')) : t('unprocessed'), tone) + '</span></div>'; }).join('') || '<p class="mute">—</p>') + '</div></div>';
    const logs = vals('auditLog').sort((a, b) => String(b.at || '').localeCompare(String(a.at || ''))).slice(0, 60);
    h += '<div class="sec"><h2>' + esc(t('auditLog')) + '</h2></div><p class="mute" style="font-size:12px;margin:0 0 6px">' + esc(t('auditLogNote')) + '</p><div class="card"><div class="list">' + (logs.map(l => '<div class="item" style="grid-template-columns:minmax(0,1fr) auto"><span><span class="t">' + esc(l.action) + ' · ' + esc(l.coll) + '/' + esc(l.docId) + '</span><span class="d">' + esc(dtf(l.at)) + ' · ' + esc(t('who')) + ': ' + esc(l.by) + (l.asset ? ' · ' + esc(l.asset) : '') + '</span></span><span class="r mute" style="font-size:11px">' + esc(String(l.fp || '').slice(0, 8)) + '</span></div>').join('') || '<p class="mute">—</p>') + '</div></div>';
    h += '<div class="sec"><h2>' + esc(t('museRecent')) + '</h2></div><div class="card"><div class="list">' + (recent.map(x => x._a ? '<a class="item" href="#coin-' + esc(String(x._a.asset).toUpperCase()) + '">' + coinBadge(String(x._a.asset).toUpperCase()) + '<span><span class="t">' + esc(t('ta')) + ' ' + esc(x._a.asset) + ' ' + tag(t('st')[x._a.status] || x._a.status, x._a.status) + '</span><span class="d">' + esc(dtf(x._a.at)) + '</span></span><span></span></a>' : txRow(x)).join('') || '<p class="mute">—</p>') + '</div></div>';
    return h;
  };
  VIEWS.activos = () => {
    const { assets, c } = D();
    let h = '<div class="head"><div style="flex:1"><h1>' + esc(t('assets')) + '</h1></div><button class="btn sm" data-act="asset">' + ic('plus') + esc(t('addAsset')) + '</button></div>';
    h += '<div class="card"><div class="list">' + assets.map(a => '<button class="item" data-act="asset" data-sym="' + esc(a.symbol) + '">' + coinBadge(a.symbol) + '<span><span class="t">' + esc(a.symbol) + ' ' + tag(a.archived ? t('archived') : a.kind === 'speculative' ? t('speculative') : t('accumulation'), a.archived ? 'mute' : a.kind === 'speculative' ? 'wait' : 'bull') + '</span><span class="d">' + esc(a.name || '') + ' · ' + esc((a.indicators || []).join(' / ')) + '</span></span><span class="r"><b>' + usd((c.positions[a.symbol] || {}).value || 0) + '</b></span></button>').join('') + '</div></div>';
    return h;
  };
  VIEWS.datos = () => {
    let h = '<div class="head"><h1>' + esc(t('data')) + '</h1></div><div class="stack">';
    if (self.MMStore && self.MMStore.panelHtml) h += self.MMStore.panelHtml();
    h += '<div class="card"><div class="ct">' + ic('db') + esc(t('exportJson')) + '</div><div class="row"><button class="btn sm" data-act="exp" data-fmt="json">' + esc(t('copy')) + '</button>' + ((dl || self.MMStore) ? '<button class="btn sm ghost" data-act="dl" data-fmt="json">' + esc(t('download')) + '</button>' : '') + '</div></div>';
    h += '<div class="card"><div class="ct">' + ic('file') + esc(t('exportCsv')) + '</div><div class="row"><button class="btn sm" data-act="exp" data-fmt="csv">' + esc(t('copy')) + '</button>' + ((dl || self.MMStore) ? '<button class="btn sm ghost" data-act="dl" data-fmt="csv">' + esc(t('download')) + '</button>' : '') + '</div></div>';
    h += '<div class="card"><div class="ct">' + ic('swap') + esc(t('importCsv')) + '</div><p class="mute" style="font-size:12px;margin:0 0 6px">' + esc(t('xlsxNote')) + '</p><input type="file" id="csvFile" accept=".csv,text/csv,.xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"><div id="sheetPick"></div><label class="f" style="margin-top:8px">CSV<textarea id="csvText" placeholder="fecha,tipo,moneda,cantidad,precio_usd,total_usd,comision_usd,estado,referencia,nota"></textarea></label><div class="row" style="margin-top:8px"><button class="btn sm" data-act="csvan">' + esc(t('analyze')) + '</button></div><div id="csvOut"></div></div>';
    h += '<div class="card"><div class="ct">' + ic('info') + esc(t('csvTemplate')) + '</div><pre>' + esc(E.CSV_HEAD.join(',') + '\n2027-01-04,compra,ADA,25.5,0.58,14.79,0.04,confirmado,REF123,\n2027-01-04,deposito,USD,,,50,,confirmado,,Aporte semanal\n2027-01-11,staking,CRO,3.2,0.11,,,confirmado,,') + '</pre><p class="mute" style="font-size:12px;margin:6px 0 0">' + (prefs.lang === 'en' ? 'Types: compra, venta, deposito, retiro, transferencia, comision, staking. Dates YYYY-MM-DD or MM/DD/YYYY. Comma or semicolon.' : 'Tipos: compra, venta, deposito, retiro, transferencia, comision, staking. Fechas AAAA-MM-DD o MM/DD/AAAA. Separador coma o punto y coma.') + '</p></div>';
    return h + '</div>';
  };
  VIEWS.ajustes = () => {
    const seg = (id, opts, cur) => '<div class="seg" id="' + id + '">' + opts.map(([v, l]) => '<button type="button" data-v="' + v + '" aria-pressed="' + (cur === v) + '">' + esc(l) + '</button>').join('') + '</div>';
    return '<div class="head"><h1>' + esc(t('settings')) + '</h1></div><div class="stack"><div class="card stack"><div><div class="ct">' + esc(t('lang')) + '</div>' + seg('segLang', [['es', 'Español'], ['en', 'English']], prefs.lang) + '</div><div><div class="ct">' + esc(t('theme')) + '</div>' + seg('segTheme', [['auto', t('auto')], ['light', t('light')], ['dark', t('dark')]], prefs.theme) + '</div>' +
      '<label class="f">' + esc(t('feeRate')) + '<input id="setFee" inputmode="decimal" value="' + esc(prefs.feeRate) + '"></label></div>' +
      (mode === 'db' ? '<div class="card"><div class="ct">' + ic('db') + esc(t('dataset')) + '</div>' + seg('segDs', [['base2027', t('dsBaseShort')], ['real', t('dsArchShort')], ['demo', t('dsDemoShort')]], dataset) + '<p class="mute" style="font-size:12px;margin:8px 0 0">' + esc(t('datasetNote')) + '</p></div>' : '') + '<div class="card"><dl class="kv"><dt>' + esc(t('storage')) + '</dt><dd>' + esc(mode === 'db' ? t('modeDb') : t('modeLocal')) + '</dd><dt>' + esc(t('lastUpdate')) + '</dt><dd>' + esc(dtf(lastUpdate())) + '</dd><dt>' + esc(t('version')) + '</dt><dd>' + VERSION + '</dd></dl>' + (mode === 'local' ? '<div class="row" style="margin-top:10px"><button class="btn sm ghost" data-act="demo">' + esc(t('loadDemo')) + '</button></div>' : '') + '</div></div>';
  };

  /* ---------- hojas (formularios) ---------- */
  function sheet(title, body, onMount) {
    const L = $('#layer'); L.innerHTML = '<div class="overlay" data-close="1"><div class="sheet" role="dialog" aria-modal="true" aria-label="' + esc(title) + '"><header><h2>' + esc(title) + '</h2><button class="x" data-close="1" aria-label="' + esc(t('cancel')) + '">' + ic('x') + '</button></header>' + body + '</div></div>';
    document.body.style.overflow = 'hidden'; if (onMount) onMount(L.querySelector('.sheet'));
  }
  function closeSheet() { $('#layer').innerHTML = ''; document.body.style.overflow = ''; if (deferred) render(); }
  let toastT = 0; function toast(m) { let el = $('.toast'); if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.appendChild(el); } el.textContent = m; clearTimeout(toastT); toastT = setTimeout(() => el.remove(), 2600); }
  const fv = id => { const el = document.getElementById(id); return el ? el.value.trim() : ''; };
  const errMsg = e => '<div class="msg err">' + esc(e && e.message ? e.message : String(e)) + '</div>';

  function txSheet(id) {
    const x = S.txns[id]; if (!x) return; const rev = D().c.reversed.has(id); const ev = x.evidence || {};
    const rows = [[t('type'), t('types')[x.type] || x.type], [t('asset'), x.asset || 'USD'], [t('date'), df(x.date)], [t('status'), x.status === 'pending' ? t('pending') : rev ? t('reversed') : t('confirmed')], [t('amountQty'), x.qty != null && x.qty !== '' ? qf(x.qty) : ''], [t('priceUsd'), x.price ? pxf(x.price) : ''], [t('totalUsd'), E.txTotal(x) ? usd(E.txTotal(x)) : ''], [t('feeUsd'), x.fee ? usd(x.fee) : ''],
      [t('funding'), x.type === 'buy' ? (x.funding === 'external' ? t('external') : t('fromReserve')) : ''], [t('strategy'), x.strategy || ''], [t('ref'), x.ref || ''], [t('source'), x.source || ''], [t('reversalOf'), x.reversalOf || ''], [t('correctionOf'), x.correctionOf || ''], [t('note'), x.note || ''], [t('evidence'), [ev.from, ev.subject, ev.date, ev.hash].filter(Boolean).join(' · ')], [t('created'), dtf(x.createdAt) + (x.createdBy ? ' · ' + x.createdBy : '')], ['ID', x.id]].filter(r => r[1]);
    const can = x.type !== 'reversal' && !rev && !x.archived;
    sheet(t('types')[x.type] || x.type, (x.archived ? '<div class="msg" style="margin-bottom:10px">' + esc(t('archivedNote')) + (x.archivedReason ? ' ' + esc(x.archivedReason) : '') + '</div>' : '') + '<dl class="kv">' + rows.map(r => '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>').join('') + '</dl>' + changesList(x) +
      '<div id="txMsg"></div><div class="row" style="margin-top:14px">' + (x.status === 'pending' && can ? '<button class="btn" data-act="confirmtx" data-id="' + esc(id) + '">' + esc(t('confirmTx')) + '</button>' : '') + (can ? '<button class="btn ghost" data-act="correct" data-id="' + esc(id) + '">' + esc(t('correct')) + '</button><button class="btn danger" data-act="reverse" data-id="' + esc(id) + '">' + esc(t('reverse')) + '</button>' : '') + '</div>' + (can ? '<p class="mute" style="font-size:12px">' + esc(t('reverseAsk')) + '</p>' : ''));
  }
  function newTxSheet(pre) {
    pre = pre || {}; const syms = D().assets.filter(a => !a.archived).map(a => a.symbol); const strats = Object.values(S.strategies);
    const opt = (v, l, sel) => '<option value="' + esc(v) + '"' + (sel ? ' selected' : '') + '>' + esc(l) + '</option>';
    sheet(pre.correctionOf ? t('correct') : t('newTx'), '<form id="txForm" class="form">' +
      '<label class="f">' + esc(t('type')) + '<select id="tx-type">' + ['buy', 'sell', 'deposit', 'withdraw', 'transfer', 'fee'].concat(pre && ['staking', 'stake', 'unstake'].includes(pre.type) ? [pre.type] : []).map(k => opt(k, t('types')[k], (pre.type || 'buy') === k)).join('') + '</select></label>' +
      '<label class="f">' + esc(t('asset')) + '<select id="tx-asset">' + opt('USD', 'USD / USDT', pre.asset === 'USD') + syms.map(s => opt(s, s, (pre.asset || syms[0]) === s)).join('') + '</select></label>' +
      '<label class="f">' + esc(t('date')) + '<input id="tx-date" type="date" value="' + esc(pre.date || today()) + '"></label>' +
      '<label class="f">' + esc(t('status')) + '<select id="tx-status">' + opt('confirmed', t('confirmed'), pre.status !== 'pending') + opt('pending', t('pending'), pre.status === 'pending') + '</select></label>' +
      '<label class="f">' + esc(t('amountQty')) + '<input id="tx-qty" inputmode="decimal" value="' + esc(pre.qty ?? '') + '"></label><label class="f">' + esc(t('priceUsd')) + '<input id="tx-price" inputmode="decimal" value="' + esc(pre.price ?? '') + '"></label>' +
      '<label class="f">' + esc(t('totalUsd')) + '<input id="tx-total" inputmode="decimal" value="' + esc(pre.total ?? '') + '" placeholder="= ' + esc(t('amountQty')) + ' × ' + esc(t('priceUsd')) + '"></label><label class="f">' + esc(t('feeUsd')) + '<input id="tx-fee" inputmode="decimal" value="' + esc(pre.fee ?? '') + '"></label>' +
      '<label class="f">' + esc(t('funding')) + '<select id="tx-funding">' + opt('reserve', t('fromReserve'), pre.funding !== 'external') + opt('external', t('external'), pre.funding === 'external') + '</select></label>' +
      '<label class="f">' + esc(t('strategy')) + '<select id="tx-strategy">' + opt('', t('none')) + strats.map(s => opt(s.id, s.name, pre.strategy === s.id)).join('') + '</select></label>' +
      '<label class="f">' + esc(t('ref')) + '<input id="tx-ref" value="' + esc(pre.ref || '') + '"></label><label class="f full">' + esc(t('note')) + '<input id="tx-note" value="' + esc(pre.note || '') + '"></label>' +
      '<div class="full" id="txErr"></div><div class="row full"><button class="btn" type="submit">' + esc(t('save')) + '</button><button class="btn ghost" type="button" data-close="1">' + esc(t('cancel')) + '</button></div></form>', el => {
        const f = el.querySelector('#txForm'); f.dataset.correction = pre.correctionOf || ''; f.dataset.force = '';
        const sy = () => { const ty = fv('tx-type'); if (ty === 'deposit') document.getElementById('tx-asset').value = 'USD'; };
        el.querySelector('#tx-type').addEventListener('change', sy);
      });
  }
  async function submitTx(form) {
    const t0 = { type: fv('tx-type'), asset: fv('tx-asset'), date: fv('tx-date'), status: fv('tx-status'), qty: num(fv('tx-qty')) || undefined, price: num(fv('tx-price')) || undefined, total: num(fv('tx-total')) || undefined, fee: num(fv('tx-fee')) || undefined, ref: fv('tx-ref') || undefined, note: fv('tx-note') || undefined, source: 'manual', createdAt: nowIso(), createdBy: 'app' };
    if (t0.type === 'buy' && fv('tx-funding') === 'external') t0.funding = 'external'; if (fv('tx-strategy')) t0.strategy = fv('tx-strategy'); if (form.dataset.correction) t0.correctionOf = form.dataset.correction;
    if (!t0.total && t0.qty && t0.price) t0.total = Math.round(t0.qty * t0.price * 100) / 100;
    const errs = E.validate(t0); const box = document.getElementById('txErr');
    if (errs.length) { box.innerHTML = '<div class="msg err">' + errs.map(e => esc(t('errs')[e] || e)).join(' · ') + '</div>'; return; }
    const fp = E.fingerprint(t0); const dup = vals('txns').find(x => !D().c.reversed.has(x.id) && x.type !== 'reversal' && E.fingerprint(x) === fp);
    if (dup && form.dataset.force !== '1') { box.innerHTML = '<div class="msg warn">' + esc(t('dupWarn')) + ' (' + esc(dup.id) + ')</div><button class="btn sm" type="button" data-act="force">' + esc(t('saveAnyway')) + '</button>'; return; }
    try { await put('txns', newId('man'), t0); closeSheet(); toast(t('saved')); } catch (e) { box.innerHTML = errMsg(e); }
  }
  function priceSheet(sym) {
    const p = S.prices[sym] || {}; const hasAuto = p.feed === 'manual' && num(p.autoPrice) > 0;
    sheet(t('marketPrice') + ' · ' + sym, '<div class="msg" style="margin-bottom:10px">' + esc(t('currentPrice')) + ': <b>' + pxf(p.price) + '</b><br><span style="font-size:12px">' + priceInfo(sym).html + '</span></div>' + (hasAuto ? '<p class="mute" style="font-size:12px;margin:0 0 10px">' + esc(t('autoWas')) + ' ' + pxf(p.autoPrice) + ' · ' + esc(p.autoSource || '') + ' · ' + esc(ago(p.autoAt)) + '</p>' : '') +
      '<form id="priceForm" class="form" data-sym="' + esc(sym) + '"><label class="f full">' + esc(t('manualPriceUsd')) + '<input id="pr-val" inputmode="decimal" value="' + esc(p.price || '') + '"></label><p class="mute full" style="font-size:12px;margin:0">' + esc(t('priceNote')) + '</p><div class="row full"><button class="btn" type="submit">' + esc(t('saveManual')) + '</button>' + (hasAuto ? '<button class="btn ghost" type="button" data-act="priceauto" data-sym="' + esc(sym) + '">' + esc(t('backAuto')) + '</button>' : '') + '</div><div class="full" id="prErr"></div></form>');
  }
  function resAdjSheet(sym) {
    sheet(t('addRes') + ' · ' + sym, '<form id="resForm" class="form" data-sym="' + esc(sym) + '"><label class="f">' + esc(t('amountSigned')) + '<input id="ra-amt" inputmode="decimal"></label><label class="f">' + esc(t('date')) + '<input id="ra-date" type="date" value="' + today() + '"></label><label class="f full">' + esc(t('note')) + '<input id="ra-note"></label><p class="mute full" style="font-size:12px;margin:0">' + esc(t('liqNote')) + '</p><div class="full" id="raErr"></div><div class="row full"><button class="btn" type="submit">' + esc(t('save')) + '</button></div></form>');
  }
  function taSheet(sym) {
    const a = assetOf(sym); const tfs = (a.indicators && a.indicators.length ? a.indicators : a.kind === 'speculative' ? ['1D', '4H', '1H'] : ['1W', '1D']);
    const trSel = id => '<select id="' + id + '"><option value="">—</option>' + ['bull', 'bear', 'range'].map(k => '<option value="' + k + '">' + esc(t('tr')[k]) + '</option>').join('') + '</select>';
    sheet(t('taAdd') + ' · ' + sym, '<form id="taForm" class="form" data-sym="' + esc(sym) + '" data-tfs="' + esc(tfs.join(',')) + '">' +
      '<label class="f">' + esc(t('status')) + '<select id="ta-status">' + ['wait', 'buy', 'suspend'].map(k => '<option value="' + k + '">' + esc(t('st')[k]) + '</option>').join('') + '</select></label><label class="f">' + esc(t('trend')) + trSel('ta-trend') + '</label>' +
      '<label class="c full"><input type="checkbox" id="ta-pend"> ' + esc(t('pendConf')) + '</label>' +
      tfs.map(k => '<fieldset class="full" style="border:1px solid var(--line);border-radius:12px;padding:8px 10px;margin:0"><legend style="font-weight:700;font-size:13px">' + esc(k) + '</legend><div class="form"><label class="f">' + esc(t('trend')) + trSel('ta-' + k + '-trend') + '</label><label class="f">RSI<input id="ta-' + k + '-rsi" inputmode="decimal"></label><label class="f">MACD<input id="ta-' + k + '-macd"></label><label class="f">Vol<input id="ta-' + k + '-vol"></label><label class="f">ADX<input id="ta-' + k + '-adx" inputmode="decimal"></label></div></fieldset>').join('') +
      '<label class="f full">' + esc(t('structure')) + '<input id="ta-structure"></label><label class="f">' + esc(t('supports')) + '<input id="ta-sup" placeholder="0.55, 0.50"></label><label class="f">' + esc(t('resistances')) + '<input id="ta-res" placeholder="0.70, 0.78"></label><label class="f">' + esc(t('zones')) + '<input id="ta-zones" placeholder="0.54-0.58"></label><label class="f">' + esc(t('invalidation')) + '<input id="ta-inv" inputmode="decimal"></label>' +
      '<label class="f">' + esc(t('rating')) + '<select id="ta-rating"><option></option><option>A</option><option>B</option><option>C</option></select></label><label class="f">' + esc(t('recommended')) + ' USD<input id="ta-recusd" inputmode="decimal"></label><label class="f">' + esc(t('recommended')) + ' %<input id="ta-recpct" inputmode="decimal"></label>' +
      '<label class="f full">' + esc(t('rationale')) + '<textarea id="ta-why"></textarea></label><label class="f full">' + esc(t('news')) + '<input id="ta-news"></label><label class="f full">' + esc(t('evidence')) + ' (https://…)<input id="ta-url" type="url"></label>' +
      '<div class="full" id="taErr"></div><div class="row full"><button class="btn" type="submit">' + esc(t('save')) + '</button></div></form>');
  }
  function assetSheet(sym) {
    const a = sym ? S.assets[sym] : null; const plan = currentPlan(); const al = plan ? E.planAlloc(plan) : {}; const ind = (a && a.indicators) || ['1W', '1D'];
    sheet(a ? t('editAsset') + ' · ' + sym : t('addAsset'), '<form id="assetForm" class="form" data-sym="' + esc(sym || '') + '">' +
      '<label class="f">' + esc(t('symbol')) + '<input id="as-sym" maxlength="10" value="' + esc(a ? a.symbol : '') + '"' + (a ? ' readonly' : '') + ' autocapitalize="characters"></label><label class="f">' + esc(t('name')) + '<input id="as-name" value="' + esc(a ? a.name : '') + '"></label>' +
      '<label class="f">' + esc(t('color')) + '<input id="as-color" type="color" value="' + esc(a && /^#[0-9a-fA-F]{6}$/.test(a.color || '') ? a.color : '#3b82f6') + '"></label><label class="f">' + esc(t('icon')) + '<input id="as-icon" type="file" accept="image/png,image/jpeg,image/webp"></label>' +
      '<label class="f">' + esc(t('kind')) + '<select id="as-kind"><option value="accumulation"' + (!a || a.kind !== 'speculative' ? ' selected' : '') + '>' + esc(t('accumulation')) + '</option><option value="speculative"' + (a && a.kind === 'speculative' ? ' selected' : '') + '>' + esc(t('speculative')) + '</option></select></label>' +
      '<label class="f">' + esc(t('strategy')) + '<input id="as-strategy" value="' + esc(a ? a.strategy || '' : 'dca') + '"></label>' +
      '<label class="f">' + esc(t('goal')) + '<input id="as-goal" inputmode="decimal" value="' + esc(a ? a.goal || '' : '') + '"></label><label class="f">' + esc(t('goalYear')) + '<input id="as-goaly" inputmode="numeric" placeholder="2030" value="' + esc(a ? a.goalYear || '' : '') + '"></label><label class="f">' + esc(t('weeklyBudgetAsset')) + (plan ? ' ' + esc(plan.year) : '') + '<input id="as-weekly" inputmode="decimal" value="' + esc(a ? al[a.symbol] || '' : '') + '"' + (plan ? '' : ' disabled') + '></label>' +
      '<label class="f">' + esc(t('maxEntry')) + '<input id="as-max" inputmode="decimal" value="' + esc(a ? a.maxEntryPct ?? '' : 25) + '"></label>' +
      '<div class="full"><div class="mute" style="font-size:13px">' + esc(t('indicators')) + '</div><div class="row">' + ['1W', '1D', '4H', '1H'].map(k => '<label class="c"><input type="checkbox" data-ind="' + k + '"' + (ind.includes(k) ? ' checked' : '') + '> ' + k + '</label>').join('') + '</div></div>' +
      '<label class="c full"><input type="checkbox" id="as-arch"' + (a && a.archived ? ' checked' : '') + '> ' + esc(t('archived')) + '</label>' +
      '<div class="full" id="asErr"></div><div class="row full"><button class="btn" type="submit">' + esc(t('save')) + '</button>' + (a && (a.log || []).length ? '<button class="btn ghost" type="button" data-act="revert" data-coll="assets" data-id="' + esc(sym) + '">' + esc(t('revertLast')) + '</button>' : '') + '</div>' + (a ? '<div class="full">' + changesList(a) + '</div>' : '') + '</form>');
  }
  function stratSheet(id) {
    const s = id ? S.strategies[id] : null; const d = (s && s.distribution) || { reinvest: 40, expansion: 20, reserves: 40 };
    sheet(s ? s.name : t('newStrategy'), '<form id="stratForm" class="form" data-id="' + esc(id || '') + '"><label class="f">' + esc(t('id')) + '<input id="sg-id" value="' + esc(s ? s.id : '') + '"' + (s ? ' readonly' : '') + ' placeholder="pepe"></label><label class="f">' + esc(t('name')) + '<input id="sg-name" value="' + esc(s ? s.name : '') + '"></label>' +
      '<label class="f">' + esc(t('asset')) + '<input id="sg-asset" value="' + esc(s ? s.asset : '') + '" autocapitalize="characters"></label><label class="f">' + esc(t('capital')) + '<input id="sg-cap" inputmode="decimal" value="' + esc(s ? s.capital : '') + '"></label>' +
      '<label class="f">' + esc(t('start')) + '<input id="sg-start" type="date" value="' + esc(s ? s.cycleStart || '' : today()) + '"></label><label class="f">' + esc(t('reviewDays')) + '<input id="sg-review" inputmode="numeric" value="' + esc(s ? s.reviewDays || 90 : 90) + '"></label>' +
      '<label class="f">' + esc(t('timeframes')) + '<input id="sg-tf" value="' + esc(s ? (s.timeframes || []).join(', ') : '1D, 4H, 1H') + '"></label>' +
      '<label class="f">' + esc(t('distReinvest')) + '<input id="sg-dr" inputmode="decimal" value="' + esc(d.reinvest) + '"></label><label class="f">' + esc(t('distExpansion')) + '<input id="sg-de" inputmode="decimal" value="' + esc(d.expansion) + '"></label><label class="f">' + esc(t('distReserves')) + '<input id="sg-dv" inputmode="decimal" value="' + esc(d.reserves) + '"></label>' +
      '<label class="c full"><input type="checkbox" id="sg-arch"' + (s && s.archived ? ' checked' : '') + '> ' + esc(t('archived')) + '</label><p class="mute full" style="font-size:12px;margin:0">' + esc(t('pendingApproval')) + '</p>' +
      '<div class="full" id="sgErr"></div><div class="row full"><button class="btn" type="submit">' + esc(t('save')) + '</button>' + (s && (s.log || []).length ? '<button class="btn ghost" type="button" data-act="revert" data-coll="strategies" data-id="' + esc(id) + '">' + esc(t('revertLast')) + '</button>' : '') + '</div>' + (s ? '<div class="full">' + changesList(s) + '</div>' : '') + '</form>');
  }
  function distSheet(id) {
    const s = S.strategies[id]; const x = E.strategyStats(D().st, s); const max = Math.floor(Math.max(0, x.undistributed) * 100) / 100;
    sheet(t('distribute') + ' · ' + s.name, '<form id="distForm" class="form" data-id="' + esc(id) + '" data-max="' + max + '"><label class="f">' + esc(t('totalUsd')) + ' (≤ ' + usd(max) + ')<input id="ds-amt" inputmode="decimal" value="' + max + '"></label><label class="f">' + esc(t('date')) + '<input id="ds-date" type="date" value="' + today() + '"></label><div class="full" id="dsPrev"></div><div class="full" id="dsErr"></div><div class="row full"><button class="btn" type="submit">' + esc(t('save')) + '</button></div></form>', () => distPreview());
  }
  function distPreview() { const f = document.getElementById('distForm'); if (!f) return; const s = S.strategies[f.dataset.id]; const amt = Math.min(num(fv('ds-amt')), num(f.dataset.max)); const parts = E.distributeProfit(amt, s, currentPlan(), D().assets);
    document.getElementById('dsPrev').innerHTML = '<dl class="kv">' + Object.entries(parts).map(([k, v]) => '<dt>' + esc(k === String(s.asset).toUpperCase() ? t('reinvest') + ' (' + k + ')' : k === 'EXPANSION' ? t('expansion') : t('reserves') + ' ' + k) + '</dt><dd>' + usd(v) + '</dd>').join('') + '</dl>'; }
  function reportSheet(kind, asset) {
    const r = RP.build(kind, Object.assign(D().st), { lang: prefs.lang, today: today(), asset, now: nowIso() }); lastReport = r;
    sheet(r.title, '<div class="row" style="margin-bottom:10px"><button class="btn sm" data-act="repcopy">' + esc(t('copy')) + '</button>' + (dl ? '<button class="btn sm ghost" data-act="repdl" data-kind="' + esc(kind) + '">' + esc(t('download')) + ' .md</button>' : '') + '</div><pre id="repText">' + esc(r.md) + '</pre>');
  }
  let lastReport = null;

  /* ---------- acciones ---------- */
  async function copyText(s) { try { await navigator.clipboard.writeText(s); toast(t('copied')); } catch (e) { sheet(t('copy'), '<textarea style="width:100%;min-height:50dvh;font-size:12px" readonly>' + esc(s) + '</textarea>'); } }
  async function download(name, text, type) { if (!dl && self.MMStore) { const u = URL.createObjectURL(new Blob([text], { type })); const a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); return; } if (!dl) return copyText(text); try { await dl.save({ filename: name, data: new Blob([text], { type }) }); } catch (e) { try { await dl.save({ filename: name, data: text }); } catch (e2) { toast(String(e2 && e2.message || e2)); } } }
  const exportJson = () => JSON.stringify({ app: 'MM Investment', version: VERSION, exportedAt: nowIso(), data: Object.fromEntries(COLLS.map(c => [c, S[c]])) }, null, 1);

  document.addEventListener('click', async ev => {
    const el = ev.target.closest('[data-act],[data-tx],[data-close],[data-txf],[data-preset],#segLang button,#segTheme button,#segDs button,#langBtn,#themeBtn'); if (!el) return;
    if (self.MMStore && el.dataset.act && el.dataset.act.indexOf('mms-') === 0) { try { await self.MMStore.handle(el.dataset.act, el, { toast, render }); } catch (e) { toast((e && e.message) || String(e)); } return; }
    if (el.dataset.close && ev.target.closest('.sheet') && !ev.target.closest('[data-close]').matches('.x,[data-close].btn')) { if (ev.target.closest('.sheet')) return; }
    if (el.dataset.close) { if (el.classList.contains('overlay') && ev.target !== el) return; closeSheet(); return; }
    if (el.id === 'langBtn') { prefs.lang = prefs.lang === 'es' ? 'en' : 'es'; savePrefs(); memo.v = -1; render(); return; }
    if (el.id === 'themeBtn') { prefs.theme = { auto: 'dark', dark: 'light', light: 'auto' }[prefs.theme] || 'auto'; savePrefs(); applyTheme(); render(); return; }
    if (el.closest('#segDs')) { await switchDataset(el.dataset.v); return; }
    if (el.closest('#segLang')) { prefs.lang = el.dataset.v; savePrefs(); render(); return; }
    if (el.closest('#segTheme')) { prefs.theme = el.dataset.v; savePrefs(); applyTheme(); render(); return; }
    if (el.dataset.txf) { txFilter = el.dataset.txf; txShow = 10; render(); return; }
    if (el.dataset.preset) { const card = el.closest('[data-sim]'); const sym = card.dataset.sim; const [m, v] = el.dataset.preset.split(':'); Object.assign(simState[sym], { mode: m, value: +v, custom: false });
      card.querySelectorAll('[data-preset]').forEach(b => b.setAttribute('aria-pressed', b === el)); const pair = simPair(m, +v, num(card.dataset.avail)); card.querySelector('[data-simf=usd]').value = pair.usd; card.querySelector('[data-simf=pct]').value = pair.pct; document.getElementById('simout-' + sym).innerHTML = simOut(sym); return; }
    if (el.dataset.tx && !el.dataset.act) { txSheet(el.dataset.tx); return; }
    const a = el.dataset.act;
    try {
      if (a === 'useLocal') { startLocal(); toast(t('localWarn')); }
      else if (a === 'demo') { loadDemoLocal(); go('inicio'); }
      else if (a === 'newtx') newTxSheet(el.dataset.sym ? { asset: el.dataset.sym, strategy: Object.values(S.strategies).find(s => String(s.asset).toUpperCase() === el.dataset.sym)?.id } : {});
      else if (a === 'force') { const f = document.getElementById('txForm'); f.dataset.force = '1'; submitTx(f); }
      else if (a === 'museToggle') { const on = museEnabled(); await put('config', 'muse', { enabled: !on, changedAt: nowIso(), changedBy: 'app' }, on ? 'muse-revoke' : 'muse-enable'); toast(on ? t('museOff') : t('museOn')); }
      else if (a === 'museApply') { await applyInbox(true); }
      else if (a === 'newsnap') snapSheet();
      else if (a === 'confirmtx') { await patch('txns', el.dataset.id, { status: 'confirmed', confirmedAt: nowIso() }, 'confirm'); closeSheet(); toast(t('saved')); }
      else if (a === 'reverse') { const id = el.dataset.id; const rid = 'rev-' + id; if (await existsDoc('txns', rid)) { toast(t('reversed')); return; } await put('txns', rid, { type: 'reversal', reversalOf: id, date: today(), status: 'confirmed', source: 'manual', createdAt: nowIso(), createdBy: 'app' }); closeSheet(); toast(t('saved')); }
      else if (a === 'correct') { const x = S.txns[el.dataset.id]; const rid = 'rev-' + x.id; if (!(await existsDoc('txns', rid))) await put('txns', rid, { type: 'reversal', reversalOf: x.id, date: today(), status: 'confirmed', source: 'manual', createdAt: nowIso(), createdBy: 'app', note: 'correction' }); newTxSheet(Object.assign({}, strip(x), { correctionOf: x.id, status: 'confirmed' })); }
      else if (a === 'price') priceSheet(el.dataset.sym);
      else if (a === 'moretx') { txShow += 30; render(); }
      else if (a === 'priceauto') { const sym = el.dataset.sym; const p = S.prices[sym] || {}; if (num(p.autoPrice) > 0) { const o = Object.assign({}, strip(p), { price: num(p.autoPrice), updatedAt: p.autoAt || nowIso(), source: p.autoSource || '', feed: 'auto' }); delete o.autoPrice; delete o.autoAt; delete o.autoSource; await put('prices', sym, o); closeSheet(); toast(t('saved')); } }
      else if (a === 'resadj') resAdjSheet(el.dataset.sym);
      else if (a === 'resmode') { const pl = currentPlan(); if (pl && (el.dataset.v === 'cash' || el.dataset.v === 'weekly')) { await patch('plans', pl.id, { reserveMode: el.dataset.v }, 'reserve-mode'); toast(t('saved')); } }
      else if (a === 'ta') taSheet(el.dataset.sym);
      else if (a === 'voidta') { await patch('analysis', el.dataset.id, { voided: true }, 'void'); toast(t('voided')); }
      else if (a === 'asset') assetSheet(el.dataset.sym);
      else if (a === 'newstrat') stratSheet();
      else if (a === 'editstrat') stratSheet(el.dataset.id);
      else if (a === 'reviewed') { await patch('strategies', el.dataset.id, { lastReview: today() }, 'review'); toast(t('saved')); }
      else if (a === 'distribute') distSheet(el.dataset.id);
      else if (a === 'revdist') { await patch('distributions', el.dataset.id, { status: 'reversed' }, 'reverse'); toast(t('saved')); }
      else if (a === 'revert') { await revertLast(el.dataset.coll, el.dataset.id); closeSheet(); toast(t('saved')); }
      else if (a === 'newplan') { const base = currentPlan(); const y = String(el.dataset.year || (base ? +base.year + 1 : today().slice(0, 4))); if (S.plans[y]) { go('plan-' + y); return; }
        await put('plans', y, Object.assign({}, base ? strip(base) : { weeklyBudget: 0, alloc: {} }, { year: +y, start: y + '-01-01', end: y + '-12-31', pendingApproval: ['alloc', 'tiers', 'distribution', 'reserve'], createdAt: nowIso() })); go('plan-' + y); }
      else if (a === 'report') reportSheet(el.dataset.kind, el.dataset.kind === 'technical' ? fv('rep-asset') : null);
      else if (a === 'showrep') { const r = S.reports[el.dataset.id]; lastReport = { title: r.title || r.kind, md: String(r.markdown || '') }; sheet(lastReport.title, '<div class="row" style="margin-bottom:10px"><button class="btn sm" data-act="repcopy">' + esc(t('copy')) + '</button>' + (dl ? '<button class="btn sm ghost" data-act="repdl" data-kind="' + esc(r.kind || 'report') + '">' + esc(t('download')) + ' .md</button>' : '') + '</div><pre>' + esc(lastReport.md) + '</pre>'); }
      else if (a === 'repcopy') copyText(lastReport.md);
      else if (a === 'repdl') download('mm-investment-' + el.dataset.kind + '-' + today() + '.md', lastReport.md, 'text/markdown');
      else if (a === 'saveaudit') { const f = D().A; await put('audits', 'aud-' + nowIso().replace(/[^0-9]/g, '').slice(0, 14), { at: nowIso(), by: 'app', count: f.length, codes: [...new Set(f.map(x => x.code))], findings: f.slice(0, 50) }); toast(t('saved')); }
      else if (a === 'exp') copyText(el.dataset.fmt === 'csv' ? E.toCSV(vals('txns').filter(x => x.type !== 'reversal' && !D().c.reversed.has(x.id))) : exportJson());
      else if (a === 'dl') el.dataset.fmt === 'csv' ? download('mm-investment-movimientos-' + today() + '.csv', E.toCSV(vals('txns').filter(x => x.type !== 'reversal' && !D().c.reversed.has(x.id))), 'text/csv') : download('mm-investment-respaldo-' + today() + '.json', exportJson(), 'application/json');
      else if (a === 'csvan') csvAnalyze();
      else if (a === 'csvimp') csvImport();
      else if (a === 'vper') { valPeriod = el.dataset.v; render(); }
      else if (a === 'mmipaste') mmiPaste();
      else if (a === 'mmian') mmiAnalyze();
      else if (a === 'mmireg') mmiRegister();
    } catch (e) { toast((e && e.message) || String(e)); console.error(e); }
  });

  let csvParsed = null;
  function csvAnalyze() {
    const res = E.fromCSV(fv('csvText')); const exist = new Set(Object.keys(S.txns)); const fps = new Set(vals('txns').filter(x => !D().c.reversed.has(x.id)).map(E.fingerprint));
    const fresh = res.txns.filter(x => !exist.has(x.id) && !fps.has(E.fingerprint(x))); csvParsed = fresh;
    document.getElementById('csvOut').innerHTML = '<div class="msg" style="margin-top:8px">' + fresh.length + ' ' + esc(t('valid')) + ' · ' + (res.txns.length - fresh.length) + ' ' + esc(t('dups')) + ' · ' + res.errors.length + ' ' + esc(t('invalid')) + ((res.skipped || []).length ? ' · ' + res.skipped.length + ' ' + esc(t('skippedN')) : '') + '</div>' + ((res.skipped || []).length ? '<details><summary>' + esc(t('skippedN')) + '</summary><pre>' + esc(res.skipped.map(e => (prefs.lang === 'en' ? 'Line ' : 'Línea ') + e.line + ': ' + (t('skipC')[e.code] || e.code) + ' ' + (e.fields || []).join(', ')).join('\n')) + '</pre></details>' : '') +
      (res.errors.length ? '<pre>' + esc(res.errors.map(e => (prefs.lang === 'en' ? 'Line ' : 'Línea ') + e.line + ': ' + e.code + ' ' + (e.fields || e.missing || []).join(', ')).join('\n')) + '</pre>' : '') + (fresh.length ? '<button class="btn sm" style="margin-top:8px" data-act="csvimp">' + esc(t('importN')(fresh.length)) + '</button>' : '');
  }
  let xlsxWb = null;
  function loadXlsxLib() { return new Promise((res, rej) => { if (self.XLSX) return res(self.XLSX); const sc = document.createElement('script'); sc.src = 'vendor/xlsx-0.18.5.full.min.js'; sc.onload = () => res(self.XLSX); sc.onerror = rej; document.head.appendChild(sc); }); }
  async function readXlsx(file) {
    const out = document.getElementById('sheetPick'); out.innerHTML = '<div class="msg">' + esc(t('loadingLib')) + '</div>';
    try { const X = await loadXlsxLib(); const buf = await file.arrayBuffer(); xlsxWb = X.read(buf, { type: 'array', cellDates: true });
      out.innerHTML = '<label class="f" style="margin-top:8px">' + esc(t('sheet')) + '<select id="sheetSel">' + xlsxWb.SheetNames.map(n => '<option>' + esc(n) + '</option>').join('') + '</select></label>';
      const pref = xlsxWb.SheetNames.find(n => /^historial$/i.test(n.trim())) || xlsxWb.SheetNames[0]; document.getElementById('sheetSel').value = pref; sheetToCsv(pref); } catch (e) { out.innerHTML = '<div class="msg err">' + esc(t('libFail')) + '</div>'; }
  }
  function sheetToCsv(name) {
    if (!xlsxWb || !self.XLSX) return; const rows = self.XLSX.utils.sheet_to_json(xlsxWb.Sheets[name], { header: 1, raw: true, defval: '' });
    const cell = v => { if (v instanceof Date) v = E.localDay(v); const x = String(v == null ? '' : v); return /[",\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; };
    const firstRow = rows.findIndex(r => r.filter(c => String(c).trim() !== '').length >= 2);
    document.getElementById('csvText').value = rows.slice(Math.max(0, firstRow)).map(r => r.map(cell).join(',')).join('\n'); csvAnalyze();
  }
  async function csvImport() { if (!csvParsed) return; let n = 0; for (const x of csvParsed) { if (await existsDoc('txns', x.id)) continue; await put('txns', x.id, Object.assign({}, x, { createdAt: nowIso(), createdBy: 'import' })); n++; } csvParsed = null; document.getElementById('csvOut').innerHTML = '<div class="msg ok">' + n + ' ✓</div>'; }

  document.addEventListener('submit', async ev => {
    ev.preventDefault(); const f = ev.target;
    try {
      if (f.id === 'txForm') return submitTx(f);
      if (f.id === 'priceForm') { const sym = f.dataset.sym; const v = num(fv('pr-val')); if (!(v > 0)) { document.getElementById('prErr').innerHTML = '<div class="msg err">' + esc(t('errs').total) + '</div>'; return; }
        const p = S.prices[sym] || {}; const hist = (p.history || []).filter(h => h[0] !== today()).concat([[today(), v]]).slice(-400);
        const keep = p.feed !== 'manual' && num(p.price) > 0 ? { autoPrice: num(p.price), autoAt: p.updatedAt || '', autoSource: p.source || '' } : {};
        await put('prices', sym, Object.assign({}, strip(p), keep, { price: v, updatedAt: nowIso(), source: 'manual', feed: 'manual', history: hist })); closeSheet(); toast(t('saved')); return; }
      if (f.id === 'resForm') { const amt = num(fv('ra-amt')); if (!amt) { document.getElementById('raErr').innerHTML = '<div class="msg err">' + esc(t('errs').total) + '</div>'; return; }
        await put('reserveMoves', newId('adj'), { asset: f.dataset.sym, amount: amt, kind: 'adjust', date: fv('ra-date') || today(), status: 'confirmed', note: fv('ra-note') || undefined, source: 'manual', createdAt: nowIso() }); closeSheet(); toast(t('saved')); return; }
      if (f.id === 'taForm') { const sym = f.dataset.sym; const tf = {}; for (const k of f.dataset.tfs.split(',')) { const o = { trend: fv('ta-' + k + '-trend') || undefined, rsi: fv('ta-' + k + '-rsi') ? num(fv('ta-' + k + '-rsi')) : undefined, macd: fv('ta-' + k + '-macd') || undefined, volume: fv('ta-' + k + '-vol') || undefined, adx: fv('ta-' + k + '-adx') ? num(fv('ta-' + k + '-adx')) : undefined }; if (Object.values(o).some(v => v !== undefined)) tf[k] = o; }
        const list = s => s.split(/[,;]+/).map(x => num(x)).filter(x => x > 0); const zones = fv('ta-zones').split(/[,;]+/).map(z => z.split('-').map(num).filter(x => x > 0)).filter(z => z.length === 2);
        const url = safeUrl(fv('ta-url')); const at = nowIso();
        await put('analysis', sym + '-' + at.replace(/[^0-9]/g, '').slice(0, 14), { asset: sym, at, by: 'manual', source: 'manual', status: fv('ta-status'), trend: fv('ta-trend') || undefined, pendingConfirmation: document.getElementById('ta-pend').checked || undefined, tf, structure: fv('ta-structure') || undefined,
          supports: list(fv('ta-sup')), resistances: list(fv('ta-res')), buyZones: zones, invalidation: fv('ta-inv') ? num(fv('ta-inv')) : undefined, rating: fv('ta-rating') || undefined, recAmount: num(fv('ta-recusd')) || undefined, recPct: num(fv('ta-recpct')) || undefined, rationale: fv('ta-why') || undefined, news: fv('ta-news') || undefined, evidence: url ? { url } : undefined });
        closeSheet(); toast(t('saved')); return; }
      if (f.id === 'assetForm') { const sym = (f.dataset.sym || fv('as-sym')).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10); if (!sym || ['USD', 'EXPANSION'].includes(sym)) { document.getElementById('asErr').innerHTML = '<div class="msg err">' + esc(t('symbol')) + '</div>'; return; }
        if (!f.dataset.sym && S.assets[sym]) { document.getElementById('asErr').innerHTML = '<div class="msg err">' + esc(sym) + ' ✗</div>'; return; }
        const file = document.getElementById('as-icon').files[0]; let icon = S.assets[sym] ? S.assets[sym].icon : undefined; if (file) icon = await resizeIcon(file);
        const data = { symbol: sym, name: fv('as-name') || sym, color: fv('as-color'), icon: safeImg(icon) || undefined, kind: fv('as-kind'), strategy: fv('as-strategy') || undefined, goal: num(fv('as-goal')) || 0, goalYear: (num(fv('as-goaly')) >= 2020 && num(fv('as-goaly')) <= 2100) ? Math.round(num(fv('as-goaly'))) : undefined, maxEntryPct: num(fv('as-max')), indicators: [...f.querySelectorAll('[data-ind]:checked')].map(x => x.dataset.ind), archived: document.getElementById('as-arch').checked };
        if (S.assets[sym]) await patch('assets', sym, data, 'edit'); else await put('assets', sym, Object.assign(data, { createdAt: nowIso() }));
        const plan = currentPlan(); const wk = fv('as-weekly'); if (plan && wk !== '' && data.kind === 'accumulation') { const al = E.planAlloc(plan); if (num(wk) !== (al[sym] || 0)) { al[sym] = num(wk); await patch('plans', String(plan.year), { alloc: al }, 'alloc ' + sym); } }
        closeSheet(); toast(t('saved')); return; }
      if (f.id === 'snapForm') { const date = fv('sn-date'); if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { document.getElementById('snErr').innerHTML = '<div class="msg err">' + esc(t('snapDate')) + '</div>'; return; }
        const items = {}; f.querySelectorAll('[data-snq]').forEach(i => { const s = i.dataset.snq; const q = i.value.trim(); if (q === '') return; const o = { qty: num(q) };
          const pr = f.querySelector('[data-snp="' + s + '"]'), vv = f.querySelector('[data-snv="' + s + '"]'), av = f.querySelector('[data-sna="' + s + '"]');
          if (pr && pr.value.trim()) o.price = num(pr.value); if (vv && vv.value.trim()) o.value = num(vv.value); if (av && av.value.trim()) o.avg = num(av.value); items[s] = o; });
        if (!Object.keys(items).length) { document.getElementById('snErr').innerHTML = '<div class="msg err">' + esc(t('qty')) + '</div>'; return; }
        const id = 'snap-' + date + '-' + Math.random().toString(36).slice(2, 6); await put('snapshots', id, { date, source: fv('sn-src') || undefined, note: fv('sn-note') || undefined, items, createdAt: nowIso() });
        closeSheet(); go('conciliacion-' + id); return; }
      if (f.id === 'stratForm') { const id = (f.dataset.id || fv('sg-id')).toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 30); if (!id) { document.getElementById('sgErr').innerHTML = '<div class="msg err">' + esc(t('id')) + '</div>'; return; }
        const data = { id, name: fv('sg-name') || id.toUpperCase(), asset: fv('sg-asset').toUpperCase().replace(/[^A-Z0-9]/g, ''), capital: num(fv('sg-cap')), cycleStart: fv('sg-start') || undefined, reviewDays: num(fv('sg-review')) || 90, timeframes: fv('sg-tf').split(/[,\s]+/).filter(Boolean), distribution: { reinvest: num(fv('sg-dr')), expansion: num(fv('sg-de')), reserves: num(fv('sg-dv')) }, archived: document.getElementById('sg-arch').checked };
        const tot = data.distribution.reinvest + data.distribution.expansion + data.distribution.reserves; if (Math.abs(tot - 100) > 0.01) { document.getElementById('sgErr').innerHTML = '<div class="msg err">' + esc(t('distRule')) + ' = ' + tot + '% ≠ 100%</div>'; return; }
        if (data.asset && !S.assets[data.asset]) await put('assets', data.asset, { symbol: data.asset, name: data.asset, kind: 'speculative', indicators: data.timeframes.length ? data.timeframes : ['1D', '4H', '1H'], createdAt: nowIso() });
        if (S.strategies[id]) await patch('strategies', id, data, 'edit'); else await put('strategies', id, Object.assign(data, { status: 'active', createdAt: nowIso() }));
        closeSheet(); go('estrategia-' + id); return; }
      if (f.id === 'distForm') { const s = S.strategies[f.dataset.id]; const amt = Math.round(num(fv('ds-amt')) * 100) / 100; if (!(amt > 0) || amt > num(f.dataset.max) + 0.001) { document.getElementById('dsErr').innerHTML = '<div class="msg err">≤ ' + usd(num(f.dataset.max)) + '</div>'; return; }
        const parts = E.distributeProfit(amt, s, currentPlan(), D().assets);
        await put('distributions', newId('dist'), { strategy: s.id, date: fv('ds-date') || today(), amount: amt, parts, status: 'confirmed', source: 'manual', createdAt: nowIso() }); closeSheet(); toast(t('saved')); return; }
      if (f.id === 'planForm') { const y = f.dataset.year; const al = {}; f.querySelectorAll('[data-alloc]').forEach(i => al[i.dataset.alloc] = num(i.value));
        await patch('plans', y, { weeklyBudget: num(fv('pl-weekly')), start: fv('pl-start'), end: fv('pl-end'), reserve: num(fv('pl-reserve')), dca: fv('pl-dca'), tiers: fv('pl-tiers').split(/[,;\s]+/).map(num).filter(x => x > 0), alloc: al, pendingApproval: [...f.querySelectorAll('[data-appr]')].filter(i => !i.checked).map(i => i.dataset.appr) }, 'edit');
        document.activeElement && document.activeElement.blur(); toast(t('saved')); render(); return; }
    } catch (e) { toast((e && e.message) || String(e)); console.error(e); }
  });
  document.addEventListener('input', ev => {
    const el = ev.target;
    if (el.id === 'txSearch') { txSearch = el.value; clearTimeout(el._t); el._t = setTimeout(() => { const pos = el.selectionStart; render(); const n = document.getElementById('txSearch'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) { } } }, 250); return; }
    if (el.dataset.simf) { const card = el.closest('[data-sim]'); const sym = card.dataset.sim; const s = simState[sym]; const k = el.dataset.simf;
      if (k === 'usd' || k === 'pct') { if (el.value.trim() === '') return; s.mode = k; s.value = num(el.value); s.custom = true; card.querySelector('[data-simf=' + (k === 'usd' ? 'pct' : 'usd') + ']').value = ''; card.querySelectorAll('[data-preset]').forEach(b => b.setAttribute('aria-pressed', 'false')); }
      if (k === 'price') s.price = el.value; if (k === 'fee') { s.fee = num(el.value); prefs.feeRate = s.fee; savePrefs(); }
      document.getElementById('simout-' + sym).innerHTML = simOut(sym); return; }
    if (el.id === 'ds-amt') distPreview();
    if (el.id === 'setFee') { prefs.feeRate = num(el.value); savePrefs(); }
    if (el.id === 'csvFile' && el.files[0]) { const f0 = el.files[0]; if (el._last === f0) return; el._last = f0; if (/\.xlsx?$/i.test(f0.name)) { readXlsx(f0); return; } const r = new FileReader(); r.onload = () => { document.getElementById('csvText').value = String(r.result || ''); csvAnalyze(); }; r.readAsText(f0); }
    if (el.id === 'sheetSel') { sheetToCsv(el.value); }
  });
  document.addEventListener('change', ev => { if (ev.target.id === 'csvFile' || ev.target.id === 'sheetSel') ev.target.dispatchEvent(new Event('input', { bubbles: true })); });
  document.addEventListener('focusout', () => setTimeout(() => { if (deferred && !(document.activeElement && document.activeElement.closest && document.activeElement.closest('#view') && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName))) render(); }, 50));
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && $('#layer').innerHTML) closeSheet(); });
  function resizeIcon(file) { return new Promise((res, rej) => { const img = new Image(); const url = URL.createObjectURL(file); img.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const s = Math.min(img.width, img.height); x.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 64, 64); URL.revokeObjectURL(url); res(c.toDataURL('image/png')); }; img.onerror = rej; img.src = url; }); }

  function afterRender() { Object.keys(charts).forEach(id => { if (!document.getElementById(id)) delete charts[id]; }); ro.disconnect(); document.querySelectorAll('.chart svg').forEach(s => ro.observe(s)); Object.keys(charts).forEach(drawChart); }
  window.addEventListener('hashchange', () => { closeSheet(); render(); window.scrollTo(0, 0); });
  window.claude && window.claude.hot && window.claude.hot.snapshot && window.claude.hot.snapshot(() => ({ lang: prefs.lang, theme: prefs.theme }));

  applyTheme(); render(); initStore();
}
