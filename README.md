# MM Investment (TEST) · GitHub Pages + Supabase

App privada (PWA) para llevar inversiones. Esta versión 0.9.1 TEST es la misma app de la página TEST 0.8.0 (diseño C, Base 2027, simulador, journal, PEPE), con los datos guardados en **tu propio Supabase**, con entrada obligatoria y Row Level Security.

**Este repositorio es público y no contiene ninguna información financiera, correo, contraseña ni clave.** Los datos se cargan después, desde tu aparato, a tu base privada.

## Qué hay aquí

| Ruta | Qué es |
|---|---|
| `index.html`, `manifest.webmanifest`, `sw.js`, `icons/` | La app instalable (PWA). El service worker solo guarda en caché los archivos de la app, nunca datos. |
| `app/app.js`, `app/engine.js`, `app/reports.js`, `app/demo.js`, `app/styles.css` | La app y el motor de cálculo, sin cambios de lógica respecto a TEST 0.8.0. |
| `app/config.js` | URL del proyecto y clave pública (opcional; nunca la secreta). |
| `app/store.js` | Conexión con Supabase: pantalla Conectar, entrada con contraseña o código al correo, sincronización, comprobación de seguridad e importación. |
| `app/pwa.js` | Registra el service worker. |
| `vendor/` | Copias locales (sin CDN externos) que se sacan de npm al crear el repositorio: `vendor/supabase-2.121.0.js` = `@supabase/supabase-js@2.121.0` → `dist/umd/supabase.js` (SHA-256 `4ec3b7e87b1e41c3b11e62ff3a5a066bb8f35cc18a9f06ea97e03ed58952b782`) y `vendor/xlsx-0.18.5.full.min.js` = `xlsx@0.18.5` → `dist/xlsx.full.min.js` (SHA-256 `c9506197caf809a075b6dee1da0d36fb19da7158ffe8a88e7b0c96c5d8623c99`), cada una con su `LICENSE`. |
| `supabase/schema.sql` | Tablas, RLS, funciones. Se pega en el SQL Editor. |
| `supabase/allow-owner.sql` | Autoriza a tu usuario (escribes tu correo solo en el SQL Editor). |
| `supabase/rls-test.sql` | Prueba de acceso no autorizado dentro de Supabase. |
| `tests/` | 350 pruebas del motor, chequeo del simulador, pruebas de la capa de datos, prueba de RLS en Postgres, revisión de secretos y pruebas en navegador. |

## Seguridad (resumen)

- **Entrada obligatoria**: código de un solo uso enviado al correo. `shouldCreateUser: false`: nadie puede crear cuenta desde la app.
- **Lista de autorizados** (`mmi_allowed`): aunque alguien tenga usuario en tu proyecto, si no está en la lista no ve ni escribe nada.
- **RLS** en `mmi_docs`: cada fila es de `auth.uid()`; solo el dueño autorizado la lee o la cambia. Sin permiso de borrar (la app no borra definitivamente). `anon` no tiene ningún permiso.
- **Sin claves en el código**: la URL del proyecto y la clave **pública** se escriben en la pantalla Conectar y quedan solo en ese aparato. La app **rechaza** claves secretas (`service_role` / `sb_secret_`).
- **CSP estricta** en `index.html`: solo scripts propios y conexiones a `*.supabase.co`.
- **Pruebas antes de cargar datos reales**: `supabase/rls-test.sql` (12 casos) y, en la app, «Comprobar seguridad» (8 casos). La importación queda bloqueada hasta que la comprobación pase.

## Pasos de despliegue

### A. GitHub (lo hace Claude Code)
1. Crear el repositorio `mm-investment-test` en la cuenta personal del propietario y subir este contenido a la raíz.
2. Settings → Pages → Source: *Deploy from a branch* → `main` / `(root)`.
3. Esperar el enlace `https://<usuario>.github.io/mm-investment-test/`.
4. Confirmar que Actions → «Pruebas» sale en verde.

### B. Supabase (lo haces tú; plan gratis)
1. Entra a supabase.com y crea la cuenta con tu correo (GitHub o correo).
2. **New project**: nombre `mm-investment-test`, una contraseña de base de datos fuerte (guárdala en tu gestor; **no** se usa en la app), región **East US**.
3. **SQL Editor → New query**: pega `supabase/schema.sql` completo → **Run**. Debe salir `rls_activo = true` en dos tablas.
4. **Authentication → Sign In / Providers**: deja activado **Email** y **desactiva «Allow new users to sign up»**.
5. **Authentication → Users → Add user → Create new user**: tu correo, marca *Auto Confirm User*.
6. **SQL Editor**: pega `supabase/allow-owner.sql`, cambia `TU_CORREO_AQUI` por tu correo **solo ahí**, **Run**. Debe salir `autorizados = 1`.
7. **Authentication → Emails → Templates → Magic Link**: añade la línea `Tu código: {{ .Token }}` al mensaje y guarda. (En iPhone, la app instalada guarda su sesión aparte de Safari; por eso se entra con el **código**, no con el enlace.)
8. **Authentication → URL Configuration**: *Site URL* = el enlace de GitHub Pages; añade ese mismo enlace en *Redirect URLs*.
9. **SQL Editor**: pega `supabase/rls-test.sql` → **Run**. Deben salir **12 filas con `ok = true`**. Si alguna sale `false`, para y avisa a Claude.
10. **Project Settings → API Keys**: copia la **URL del proyecto** y la **clave publishable** (o la *anon public* en «Legacy»). **Nunca** copies la `service_role` / secret.

### C. En tu iPhone y computadora
1. Abre el enlace de GitHub Pages en Safari (iPhone) o en el navegador (computadora).
2. Pantalla **Conectar**: pega la URL y la clave pública.
3. Pantalla **Entrar**: tu correo → **Enviar código** → escribe el código del correo.
4. En iPhone: Compartir → **Añadir a pantalla de inicio**. Ábrela desde el icono y vuelve a hacer Conectar/Entrar ahí (la app instalada tiene su propio almacenamiento).

### D. Cargar la Base 2027 (solo cuando todo lo anterior esté bien)
1. En la app nueva: Más → Datos → **Comprobar seguridad**. Deben salir las 8 pruebas en verde.
2. En la página TEST actual: Más → Datos → **Respaldo JSON → Descargar** (archivo `mm-investment-respaldo-AAAA-MM-DD.json`). Guárdalo en tu aparato; **no lo subas a GitHub**.
3. En la app nueva: Más → Datos → Importar respaldo → Destino **Base 2027** → elige el archivo → **Importar**. La app relee todo del servidor y compara una huella por documento; debe decir «Verificación: correcta».
4. Compara Inicio y una moneda con la página TEST (mismos totales). La página TEST sigue igual hasta que valides todo.

Si importas dos veces, no se duplica nada. Si ya hay un documento con otro contenido, la importación se detiene y no sobrescribe.

## Entrar sin volver a escribir la URL y la clave (0.9.1)

En iPhone, el ícono de la pantalla de inicio y Safari no comparten lo que guardan, y el enlace del correo siempre abre Safari. Por eso el ícono volvía a pedir la URL, la clave y la entrada. Desde 0.9.1:

1. **URL y clave pública fijas** en `app/config.js` (`supabaseUrl`, `supabaseKey`). Son públicas por diseño: sin el usuario y la contraseña del propietario no leen nada (RLS y lista de autorizados). La app **rechaza** una clave secreta ahí y vuelve a la pantalla Conectar. Si se dejan vacías, la pantalla Conectar las pide una sola vez en cada aparato.
2. **Entrar con correo y contraseña** dentro del ícono (`signInWithPassword`), sin salir a Safari. La sesión queda guardada y se renueva sola. El código o enlace por correo sigue como opción secundaria. Nadie puede crear cuenta desde la app.
3. **Crear la contraseña desde la app**: entrar una vez en Safari con el enlace del correo y, en Más → Importar y exportar → *Contraseña de la app*, escribirla dos veces (mínimo 10 caracteres). Si llega un enlace de «restablecer contraseña» de Supabase, la app también muestra la pantalla para ponerla.
4. Sin internet, la app muestra «Reintentar» en vez de olvidar el proyecto o cerrar la sesión.

## Probar sin cuenta (desarrollo)

```bash
npm install
npm test                 # motor (350), simulador (14), capa de datos (71), RLS en Postgres (27)
node tests/no-secrets.test.js
npm run test:browser     # recorrido completo en Chromium con Supabase simulado (32 pasos)
node tests/tools/e2e-config.js /tmp/cfg   # app/config.js: fija, vacía y con clave secreta (5)
```

## Pendiente o por decidir

- **Precios automáticos**: en la página TEST los escribe una rutina cada 6 horas. En Supabase todavía no hay nada que escriba precios; por ahora se actualizan a mano en cada moneda («Actualizar precio»). Opciones: leer un precio público al abrir la app, o una función programada de Supabase (requiere decidirlo).
- **SheetJS 0.18.5** (importar Excel/CSV) tiene avisos de seguridad conocidos al abrir archivos maliciosos; solo afecta archivos que tú mismo eliges. Se recomienda cambiar a 0.20.3 desde `cdn.sheetjs.com` y copiarlo a `vendor/`.
- **Muse** no tiene acceso. Darle acceso requiere un diseño aparte y tu autorización.
- No es producción: la etiqueta TEST se mantiene.
