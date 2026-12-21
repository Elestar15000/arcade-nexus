/* ============================================================
   NEXUS ARCADE · config.js
   Configuración del sitio. La web y su servidor están en el MISMO sitio
   (Cloudflare Pages): los comandos van a /app/* y no hay ninguna URL de
   backend que configurar. APP_URL: '' deja el sitio sin cuentas.
   Para desarrollar: node tools/dev/server.mjs  y abre la dirección que
   indica (el Edge y el backend de verdad con una base de datos en memoria).
   ============================================================ */
window.NEXUS_CONFIG = {
    // Turnstile (anti-bots de Cloudflare) en registro, inicio de sesión y recuperación: clave del sitio
    // (pública). La pone el despliegue si está la variable TURNSTILE_SITE_KEY; vacía = sin verificación.
    TURNSTILE_SITE_KEY: ''

    // Política de privacidad y Términos y condiciones (#/privacy, #/terms): responsable y correo de contacto
    // para ejercer los derechos de protección de datos. Rellénalos antes de publicar.
    , LEGAL: { OWNER: '', EMAIL: '', CITY: '' }

    // Cuentas administradoras: se configuran en el Worker (ADMIN_USERS, ver backend/README.md), nunca aquí.
    // En el servidor de desarrollo (tools/dev/server.mjs) son «Jefe» y «Admin».

    // Multijugador (opcional). Por defecto se usan brokers MQTT públicos y STUN de Google/Cloudflare.
    // Si muchos jugadores no logran conexión directa, añade un servidor TURN en ICE_SERVERS.
    // , P2P: {
    //     BROKERS: ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'],
    //     RELAY_URL: 'wss://…/rt',   // por defecto: el del propio sitio (/app/rt, puerto 443); '' = desactivado
    //     ICE_SERVERS: [{ urls: 'stun:stun.l.google.com:19302' },
    //                   { urls: 'turn:TU-SERVIDOR:3478', username: 'usuario', credential: 'clave' }]
    // }
};
