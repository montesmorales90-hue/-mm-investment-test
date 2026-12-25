/* Registro del service worker (app instalable). Solo guarda en caché los archivos de la app, nunca datos ni respuestas de Supabase. */
if ('serviceWorker' in navigator && self.isSecureContext) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => { /* sin caché: la app sigue funcionando en línea */ }); });
}
