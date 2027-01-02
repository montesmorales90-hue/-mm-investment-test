/* MM Investment · configuración del proyecto de Supabase.
   Aquí van SOLO la URL del proyecto y su clave PÚBLICA (publishable o anon). No son secretas: sin tu usuario y tu contraseña
   no dan acceso a ningún dato, porque la base solo deja entrar al usuario autorizado (Row Level Security).
   NUNCA pongas aquí la clave secreta (service_role / sb_secret_…): la app la rechaza y mostraría la pantalla Conectar.
   Si se dejan vacías, la app pide la URL y la clave una vez en cada aparato (pantalla Conectar). */
self.MMI_CONFIG = {
  supabaseUrl: 'https://fsalqcubkmphshqpuolt.supabase.co',
  supabaseKey: 'sb_publishable_y8sDx2XlZBRg9anYgPisFQ_H-LOUN9p'
};
