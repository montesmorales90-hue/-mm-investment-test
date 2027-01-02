/* Prepara el bloque MMI1 (Pendientes de Claude) con su comprobación, a partir de un JSON de movimientos.
   Uso: node tests/tools/mmi1-build.js movimientos.json
   movimientos.json: { "semana": "2027-01-08", "movimientos": [ { "tipo": "deposito|compra|venta|retiro", "fecha": "AAAA-MM-DD", "moneda": "USDT", "cantidad": 61.07, "total": 65, "comision": 0.93, "pago": "tarjeta|usdt|", "orden": "número de orden de Crypto.com", "nota": "texto corto" } ] }
   Antes de imprimir, lee el bloque con el mismo lector de la app: si alguna línea tiene error, lo dice y termina con código 1. */
const fs = require('fs'); const path = require('path');
const E = require(path.join(__dirname, '..', '..', 'app', 'engine.js'));
const f = process.argv[2]; if (!f) { console.error('Uso: node tests/tools/mmi1-build.js movimientos.json'); process.exit(2); }
const j = JSON.parse(fs.readFileSync(f, 'utf8')); const items = j.movimientos || [];
const blk = E.mmi1Build(items, { week: j.semana || '' }); const r = E.mmi1Parse(blk);
if (!r.ok || r.invalid.length) { console.error('El bloque tiene errores:', JSON.stringify(r.invalid || r.error)); process.exit(1); }
console.log(blk);
