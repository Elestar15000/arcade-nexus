# Backend de Nexus Arcade (Cloudflare Worker + repo privado de GitHub)

GitHub Pages sólo sirve ficheros estáticos, así que las cuentas y los rankings globales necesitan un
pequeño intermediario. Este Worker guarda todo en un **repo privado** de GitHub; el token de GitHub
vive únicamente como *secret* del Worker (nunca en el navegador).

## Activación automática con GitHub Actions (recomendada)

El repositorio incluye `.github/workflows/deploy.yml`: en cada `push` a `main` publica la web en GitHub Pages y despliega el Worker,
y escribe solo la URL del Worker en `config.js`. Configuración única:

1. **Repo de datos** privado y vacío (p. ej. `nexus-arcade-data`) con un primer commit en `main`.
2. **Token de GitHub** (fine-grained, sólo ese repo, *Contents: Read and write*).
3. **Cuenta gratuita de Cloudflare** → *API token* con la plantilla «Edit Cloudflare Workers» y tu *Account ID*.
4. En el repo de la web → *Settings → Secrets and variables → Actions*:
   - **Secrets**: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `DATA_TOKEN` (el token del paso 2) y `SESSION_SECRET` (`openssl rand -hex 32`).
   - **Variable**: `DATA_REPO` = `tu-usuario/nexus-arcade-data`.
   - Panel de administración (opcional): **variable** `ADMIN_USERS` = tus cuentas administradoras separadas por comas y
     **secret** `ADMIN_KEY` = una clave larga (p. ej. `openssl rand -base64 24`). `ADMIN_KEY` es la **clave de alta**: sólo se usa
     para vincular Google Authenticator a una cuenta administradora (desde el panel, «📱 Configurar Google Authenticator»).
     Después se entra con la contraseña y el código de 6 cifras de la app.
5. *Settings → Pages → Source*: **GitHub Actions**. Haz un push (o *Actions → Deploy → Run workflow*).

Si falta algún dato, la web se publica igualmente en modo local (sin ranking global) y el log lo avisa.

## Puesta en marcha manual

1. **Repo de datos**: crea un repositorio **privado** vacío (p. ej. `nexus-arcade-data`) con un primer commit en `main` (basta un README).
2. **Token**: GitHub → Settings → Developer settings → *Fine-grained tokens* → acceso **sólo a ese repo**, permiso *Contents: Read and write*.
3. **Despliegue** (con [Wrangler](https://developers.cloudflare.com/workers/wrangler/)):
   ```
   cd backend
   # edita wrangler.toml: GITHUB_REPO y ALLOWED_ORIGIN (https://<usuario>.github.io, sin barra final)
   npx wrangler secret put GITHUB_TOKEN
   npx wrangler secret put SESSION_SECRET      # p. ej. openssl rand -hex 32
   npx wrangler secret put ADMIN_KEY           # clave de alta para vincular Google Authenticator (y ADMIN_USERS en wrangler.toml)
   npx wrangler deploy
   ```
4. **Sitio**: copia la URL que muestra `deploy` (`https://nexus-arcade-api.<cuenta>.workers.dev`) en `config.js` del sitio (`API_URL`) y publica en GitHub Pages.
5. Comprueba: `curl https://…workers.dev/api/health` → `{"ok":true}`.

## Estructura del repositorio de datos
Cada cuenta tiene su propia carpeta y cada tipo de dato su archivo JSON legible:
```
users/
  ana_01/                 ← una carpeta por usuario (nombre en minúsculas)
    account.json          perfil (nombre, avatar, color) y credenciales (hash PBKDF2 + sal)
    progress.json         XP, nivel, racha de días, tiempo jugado, última modificación
    stats.json            estadísticas por juego y por modo
    achievements.json     logros desbloqueados
    history.json          últimas partidas
    settings.json         ajustes
    saves.json            partidas en curso (Wordle, Pasapalabra…)
    wallet.json           Rombos: saldo, ganado, gastado, tope diario del servidor, movimientos y registro de control
    cosmetics.json        cosméticos en propiedad (con fecha y origen: compra, premio, administrador…), equipados y retirados
    streak.json           Nexito: racha (actual, mejor, último día, escudos, hitos), días cuidados, comida y ajustes
    rewards.json          el resto de recompensas: misiones, temporada, escaparate, rangos, eventos…
leaderboard.json          resumen público de todos los jugadores (ranking)
cosmetics/
    catalog.json          TODOS los cosméticos: ficha de cada uno (tipo, nombre, descripción, precio, venta, premio, ruleta,
                          estilo: icono/color de títulos, CSS de marcos y fondos, colores de cúpulas…) y los retirados
    svg/<id>.svg          dibujo de cada sombrero, accesorio, ropa y cúpula de Nexito
    bundle.json           todo lo anterior junto (lo escribe el panel al guardar; es lo que se sirve a la web)
admin.json                mantenimiento, suspensiones, pop-ups enviados (y si se leyeron) y registro del panel
```
En cada guardado sólo se reescriben los archivos cuyo contenido cambió. Las cuentas antiguas con todo en `rewards.json` se
separan solas en el siguiente guardado.

### Control de Rombos, cosméticos y racha
Al guardar, el Worker compara lo que manda el navegador con lo que hay en el repositorio (`controlRewards`):
- **Rombos**: lo ganado y lo gastado nunca bajan; lo ganado sube como mucho 2× el tope diario por día (UTC), más los reembolsos de
  cosméticos retirados; el saldo siempre es ganado − gastado.
- **Cosméticos**: sólo ids del catálogo de la base de datos (`cosmetics/catalog.json`; mientras no exista, el bloque de respaldo
  `@cosmetics`, que `node tools/cosmetics/sync.mjs` saca de `assets/cosmetics/catalog.js`). Un cosmético de pago nuevo tiene que estar pagado (lo gastado sube al menos su precio), salvo que también sea
  premio (`earn` en su ficha: rangos, logros, rachas, eventos). Los títulos de la Ruleta de títulos (`roulette` en su ficha) sólo valen si coinciden con el
  giro guardado (`rewards.roulette`, uno por cuenta: el primero que se guarda no cambia). Lo que retira un administrador sólo vuelve comprándolo. Nunca se pierden
  cosméticos por mandar datos viejos, y lo equipado tiene que ser propio y del tipo correcto.
- **Racha de Nexito**: la racha y los días cuidados suben como mucho un día por cada día que avanza «último día», que no puede estar
  en el futuro; una racha más antigua (otro dispositivo) no pisa la guardada.

Si corrige algo (o el administrador ajustó la cuenta), la respuesta de `PUT /api/data` trae `rewards` y `control` y el navegador
adopta esas recompensas. Las correcciones y los ajustes quedan en `wallet.json` (`audit`).

**Cosméticos en la base de datos** (`cosmetics/`): no están en el código. El Worker lee `cosmetics/catalog.json` (validado por
`sanitizeCatalog`; los SVG por `svgProblem` y el CSS por `cssProblem`: nada de scripts, eventos, enlaces externos ni reglas de
otras clases), lo relee cada 60 s, lo usa en el control de arriba y lo sirve entero (fichas + SVG, desde `bundle.json`: una sola
lectura a GitHub, porque Cloudflare limita las subpeticiones) en **`GET /api/cosmetics`**, con una `version`. La web lo guarda
con su versión y lo comprueba una vez por sesión, cada 30 min y al abrir la tienda con `?v=<versión>`: si no cambió, la respuesta
es `{ unchanged: true }` (`rewards.loadCatalog`, `rewards.applyBundle`); sin servidor usa su copia de respaldo
`assets/cosmetics/catalog.js`. Lo que tiene cada jugador y lo que lleva puesto sigue en `users/<nombre>/cosmetics.json`
(`owned`, `equipped`). Se edita con el **panel de escritorio** o con `POST /api/admin/catalog` (`{ catalog: { items, retired },
svg: { id: texto | null } }`): no se puede borrar un cosmético que existe, hay que retirarlo (reembolso o sustituto).
El primer volcado lo hace el panel («Volcar el catálogo a la base de datos») o `node tools/cosmetics/db.mjs push <repo de datos>`;
`db.mjs pull` actualiza la copia de respaldo de la web desde la base de datos.

**Panel de escritorio** (`nexus-admin`): ejecuta este mismo `worker.js` en tu ordenador sobre una copia local (git clone)
del repo de datos y sube cada cambio con `git push` (exporta `localAdmin` para eso). Ver su README.

**Panel de administración** (`POST /api/admin/rewards`, ficha de la cuenta): sumar o quitar Rombos con motivo, dar o retirar
cosméticos y fijar la racha y los escudos de Nexito. Cada ajuste queda en el registro del panel y en el de la cuenta. Si hubiera cuentas creadas con una versión anterior
(un único `users/<nombre>.json`), no se leen: hay que volver a registrarlas.

**Inicio de sesión:** sólo funciona con cuentas que existan en esa carpeta `users/`. Un usuario inexistente recibe «No existe ninguna
cuenta». Un sitio publicado sin `API_URL` no permite iniciar sesión (el modo local sólo existe en desarrollo: `file://` o `localhost`).

## CORS
Sólo se aceptan peticiones de los orígenes de `ALLOWED_ORIGIN` (lista separada por comas; para probar en local añade `http://localhost:8000`). `*` sólo si lo pones explícitamente. Se compara el origen: `https://usuario.github.io/arcade-nexus` vale para `https://usuario.github.io`.

## Retransmisor del multijugador (`/rt`)
WebSocket por el puerto 443 del Worker para jugar online en redes que bloquean los brokers MQTT públicos y el P2P (universidades, eduroam, empresas). Es la clase `NexusRelay` (Durable Object con SQLite, **disponible en el plan gratuito**) declarada en `wrangler.toml` (`[[durable_objects.bindings]]` y `[[migrations]]`): `wrangler deploy` (o la Action) la crea sola. Hace de broker tipo MQTT para los temas `nexusarcade/…` (suscripciones con `+`/`#`, mensajes retenidos con caducidad de 5 min, «último deseo») con límites por conexión (16 KB por mensaje, 64 suscripciones, 120 mensajes/s). La web la usa sola a partir de `API_URL` (`wss://…workers.dev/rt`).
Coste en el plan gratuito: los mensajes entrantes cuentan 1 de cada 20 como petición del Durable Object (100.000/día), con la API de hibernación no consume mientras no hay mensajes y las salas sólo se escriben en disco como mucho una vez por minuto. Una partida de futbolín por el retransmisor son ~60 mensajes/s (~11.000 peticiones por hora); las de turnos, casi nada.

## Límites y avisos reales
- **Los rankings no son a prueba de trampas**: el navegador envía sus propios datos. El servidor valida forma, tamaño y rangos, y controla Rombos, cosméticos y racha frente a lo guardado (ver arriba); las estadísticas de juego no se pueden verificar.
- **Rate limit**: el Worker limita intentos de registro/login por IP en memoria (por instancia, mejorable). Añade una *Rate limiting rule* de Cloudflare sobre `/api/login` y `/api/register` para protegerte de verdad.
- **API de GitHub**: ~5.000 peticiones/hora por token y escrituras serializadas por repo; cada guardado hace 1–2 commits. El cliente debe agrupar guardados (p. ej. al terminar partida). Si hay escrituras simultáneas el Worker reintenta (hasta 5 veces); el ranking se corrige solo en el siguiente guardado.
- Las contraseñas se guardan con PBKDF2-SHA256 (100.000 iteraciones, sal aleatoria). No hay recuperación de contraseña.
- Cuenta máxima de datos: 256 KB por usuario. Coste: el plan gratuito de Workers (100.000 peticiones/día) sobra; GitHub gratis.
- El historial de commits del repo privado conserva versiones antiguas de los datos.

## API (JSON, prefijo `/api`)
`POST register` · `POST login` · `GET session` · `PUT data` · `PATCH profile` · `POST password` · `DELETE account` · `GET leaderboard` · `GET health`
· `GET status` (mantenimiento, público) · `GET notices` y `POST notices/ack` (pop-ups y suspensión del jugador).

**Administración** (token de administrador de 30 min obtenido con `POST admin/login` {name, password, code} — `code` = 6 cifras de
Google Authenticator; el móvil se vincula con `POST admin/totp/setup` {name, password, key: ADMIN_KEY} → {secret, uri, setupToken} y
`POST admin/totp/enable` {setupToken, code}):
`GET admin/overview` · `GET admin/user?name=` · `POST admin/suspend` {name, reason, days} · `POST admin/unsuspend` · `POST admin/delete` {name, confirm}
· `POST admin/message` {to[], title, body, kind} · `POST admin/message/cancel` · `POST admin/maintenance` {on, message}.
Respuestas de error con código: `403 {code:'suspended', reason, until}` (cuenta suspendida), `503 {code:'maintenance'}` (login/registro en mantenimiento).
Los avisos se leen de `admin.json` con una caché de 15 s por instancia, así que no gastan peticiones a GitHub por jugador.
Autenticación: `Authorization: Bearer <token>` (30 días). Errores: `{ "error": "mensaje" }`.

## Pruebas
`node tests/worker_test.mjs` (Node 18+, usa un GitHub falso en memoria).
