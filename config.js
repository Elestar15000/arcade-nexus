/* ============================================================
   NEXUS ARCADE · config.js
   Configuración del sitio. Tras desplegar el Worker de /backend
   (ver backend/README.md) pon aquí su URL, sin barra final:
       API_URL: 'https://nexus-arcade-api.TU-CUENTA.workers.dev'
   Con API_URL vacío la web funciona en "modo local": las cuentas y
   el ranking viven sólo en este navegador (útil para desarrollar).
   ============================================================ */
window.NEXUS_CONFIG = {
    API_URL: 'https://nexus-arcade-api.elestar150.workers.dev'

    // Política de privacidad y Términos y condiciones (#/privacy, #/terms): responsable y correo de contacto
    // para ejercer los derechos de protección de datos. Rellénalos antes de publicar.
    , LEGAL: { OWNER: '', EMAIL: '', CITY: '' }

    // Panel de administración en MODO LOCAL (sólo desarrollo, sin API_URL). Con servidor se configura en el Worker
    // (ADMIN_USERS y ADMIN_KEY, ver backend/README.md), nunca aquí.
    // (key = clave de alta para vincular Google Authenticator; luego se entra con los códigos de la app)
    // , LOCAL_ADMIN: { users: ['TuCuenta'] }   // sólo modo local: cuentas que no ven la pantalla de mantenimiento

    // Multijugador (opcional). Por defecto se usan brokers MQTT públicos y STUN de Google/Cloudflare.
    // Si muchos jugadores no logran conexión directa, añade un servidor TURN en ICE_SERVERS.
    // , P2P: {
    //     BROKERS: ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'],
    //     RELAY_URL: 'wss://…/rt',   // por defecto: API_URL + /rt (retransmisor del Worker por el puerto 443); '' = desactivado
    //     ICE_SERVERS: [{ urls: 'stun:stun.l.google.com:19302' },
    //                   { urls: 'turn:TU-SERVIDOR:3478', username: 'usuario', credential: 'clave' }]
    // }
};
