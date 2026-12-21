/* ============================================================
   NEXUS ARCADE · config.js
   Configuración del sitio. Tras desplegar el Worker de /backend
   (ver backend/README.md) pon aquí su URL, sin barra final:
       API_URL: 'https://nexus-arcade-api.TU-CUENTA.workers.dev'
   Con API_URL vacío no hay cuentas (la web no lleva un backend propio).
   Para desarrollar: node tools/dev/server.mjs  y abre la dirección que
   indica (ejecuta el Worker de verdad con una base de datos en memoria).
   ============================================================ */
window.NEXUS_CONFIG = {
    API_URL: 'https://nexus-arcade-api.elestar150.workers.dev'

    // Política de privacidad y Términos y condiciones (#/privacy, #/terms): responsable y correo de contacto
    // para ejercer los derechos de protección de datos. Rellénalos antes de publicar.
    , LEGAL: { OWNER: '', EMAIL: '', CITY: '' }

    // Cuentas administradoras: se configuran en el Worker (ADMIN_USERS, ver backend/README.md), nunca aquí.
    // En el servidor de desarrollo (tools/dev/server.mjs) son «Jefe» y «Admin».

    // Multijugador (opcional). Por defecto se usan brokers MQTT públicos y STUN de Google/Cloudflare.
    // Si muchos jugadores no logran conexión directa, añade un servidor TURN en ICE_SERVERS.
    // , P2P: {
    //     BROKERS: ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'],
    //     RELAY_URL: 'wss://…/rt',   // por defecto: API_URL + /rt (retransmisor del Worker por el puerto 443); '' = desactivado
    //     ICE_SERVERS: [{ urls: 'stun:stun.l.google.com:19302' },
    //                   { urls: 'turn:TU-SERVIDOR:3478', username: 'usuario', credential: 'clave' }]
    // }
};
