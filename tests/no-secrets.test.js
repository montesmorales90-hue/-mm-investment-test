/* Revisa que el repositorio no lleve claves, correos personales ni respaldos con datos. Uso: node tests/no-secrets.test.js */
const fs = require('fs'); const path = require('path'); const root = path.join(__dirname, '..');
const skip = new Set(['node_modules', '.git', 'vendor']); const files = [];
(function walk(d) { for (const n of fs.readdirSync(d)) { if (skip.has(n)) continue; const p = path.join(d, n); const s = fs.statSync(p); if (s.isDirectory()) walk(p); else files.push(p); } })(root);
const bad = [];
const rules = [
  [/eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}/, 'parece un token JWT real'],
  [/sb_secret_[A-Za-z0-9_-]{16,}/, 'clave secreta de Supabase'],
  [/sb_publishable_[A-Za-z0-9_-]{24,}/, 'clave pública escrita en el código (debe ir solo en el aparato)'],
  [/https:\/\/[a-z0-9]{20}\.supabase\.co/, 'URL real de un proyecto de Supabase'],
  [/[A-Za-z0-9._%+-]+@(gmail|hotmail|outlook|yahoo|icloud)\.com/i, 'correo personal'],
  [/"app"\s*:\s*"MM Investment"[\s\S]{0,200}"data"\s*:/, 'respaldo exportado de la app'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'clave privada']
];
for (const f of files) {
  const rel = path.relative(root, f); if (/\.(png|ico)$/.test(f) || rel === path.join('tests', 'no-secrets.test.js')) continue;
  /* Valores de ejemplo de las pruebas (no son reales) */
  const t = fs.readFileSync(f, 'utf8').replace(/abcdefghijklmnopqrst/g, 'PROYECTO-EJEMPLO').replace(/sb_secret_abcdefghijklmnop/g, 'SECRETA-EJEMPLO');
  const isCfg = rel === path.join('app', 'config.js');
  if (isCfg) { /* app/config.js puede llevar la URL y la clave PÚBLICA, nunca una secreta */
    if (/sb_secret_[A-Za-z0-9_-]{8,}/.test(t)) bad.push(rel + ': clave secreta de Supabase');
    for (const m of t.match(/eyJ[A-Za-z0-9_-]+\.([A-Za-z0-9_-]+)\.[A-Za-z0-9_-]+/g) || []) { let role = ''; try { role = JSON.parse(Buffer.from(m.split('.')[1], 'base64url').toString()).role; } catch (e) { role = '?'; } if (role !== 'anon') bad.push(rel + ': token con rol ' + role + ' (solo se admite anon)'); }
  }
  for (const [re, why] of rules) { if (why === 'respaldo exportado de la app' && rel.startsWith('tests' + path.sep)) continue; if (isCfg && /token JWT|clave pública|URL real/.test(why)) continue; if (re.test(t)) bad.push(rel + ': ' + why); }
  if (/respaldo.*\.json$|backup.*\.json$/i.test(rel)) bad.push(rel + ': archivo de respaldo');
}
if (bad.length) { console.log('PROBLEMAS:\n' + bad.join('\n')); process.exit(1); }
console.log('Sin claves, correos personales ni respaldos en ' + files.length + ' archivos');
