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
   - Opcional: **variable** `ADMIN_USERS` = tus cuentas administradoras separadas por comas (no se pueden suspender ni borrar y
     no ven la pantalla de mantenimiento). La administración se hace con el panel de escritorio `nexus-admin`, no desde la web.
5. *Settings → Pages → Source*: **GitHub Actions**. Haz un push (o *Actions → Deploy → Run workflow*).

Si falta algún dato, la web se publica igualmente, pero sin cuentas ni ranking (no hay modo sin servidor), y el log lo avisa.

## Puesta en marcha manual

1. **Repo de datos**: crea un repositorio **privado** vacío (p. ej. `nexus-arcade-data`) con un primer commit en `main` (basta un README).
2. **Token**: GitHub → Settings → Developer settings → *Fine-grained tokens* → acceso **sólo a ese repo**, permiso *Contents: Read and write*.
3. **Despliegue** (con [Wrangler](https://developers.cloudflare.com/workers/wrangler/)):
   ```
   cd backend
   # edita wrangler.toml: GITHUB_REPO y ALLOWED_ORIGIN (https://<usuario>.github.io, sin barra final)
   npx wrangler secret put GITHUB_TOKEN
   npx wrangler secret put SESSION_SECRET      # p. ej. openssl rand -hex 32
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
leaderboard/              ranking repartido (así los guardados de distintos jugadores no se pisan):
    profiles/<0-f>.json   perfil público de los jugadores (16 trozos por id): nivel, XP, logros, cosméticos equipados, Nexito…
    games/<juego>.json    marcas de cada jugador en ese juego (por modo)
                          (las bases de datos antiguas con un único leaderboard.json se migran solas: el panel al arrancar,
                          o el primer guardado de cualquier jugador)
cosmetics/                UN ARCHIVO POR TIPO: { v: 3, kind, updatedAt, by, items: [ficha…] }
    frames.json · titles.json · banners.json (fondos de perfil) · avatars.json (iconos de recompensa)
    pet-hats.json · pet-glasses.json · pet-scarves.json · pet-domes.json
                          ficha: tipo, nombre, descripción, precio, shop:false (oculto), exclusive (exclusivo), earn (premio),
                          estilo: icono/color de títulos, CSS de marcos y fondos, colores de cúpulas…
    retired.json          retirados (id → sustituto o Rombos; 0 = eliminado, id reservado)
    svg/<id>.svg          dibujo de cada sombrero, accesorio, ropa y cúpula de Nexito
    bundle.json           todo junto (cosméticos, SVG, iconos, ruletas y banners): lo escribe el panel; es lo que se sirve a la web
shop/
    roulettes.json        ruletas de la Tienda: premios {id, weight}, coste, giros por cuenta, inicio y fin
banners/
    index.json            orden de los banners del carrusel de Inicio
    <id>.html|.css|.svg   contenido de cada banner (marcadores {{…}}; ver src/ui/banners.js)
admin.json                mantenimiento, suspensiones, pop-ups enviados (y si se leyeron) y registro del panel
avatars/
    catalog.json          iconos de perfil de serie: colecciones, iconos (nombre, etiquetas, oculto), icono por defecto y retirados
    img/<id>.png          PNG de un icono subido desde el panel (si no, la web usa el suyo de assets/avatars)
```
En cada guardado sólo se reescriben los archivos cuyo contenido cambió. Las cuentas antiguas con todo en `rewards.json` se
separan solas en el siguiente guardado.

### Cómo escribe el Worker (un commit por operación)
El Worker no habla con GitHub directamente: usa el puerto **DocumentStore** de `packages/storage` (base de datos NoSQL de
documentos JSON versionada como Git). En producción lo implementa `GitHubDocumentStore` con la *Git Data API*: cada operación
(un guardado, un alta, un cambio del panel…) lee en **una** versión (commit), reúne todo lo que escribe en una *unidad de
trabajo* y lo guarda en **un solo commit** (`POST git/trees` → `POST git/commits` → `PATCH refs/heads/main` sin `force`).
Si otra escritura se adelantó, la rama no avanza; si no tocó lo que esta operación leyó, el commit se rehace encima solo; si lo
tocó, la operación se repite entera. El ranking se recalcula siempre sobre la última versión, así que nunca se pierde una marca.
El panel de escritorio usa el mismo código con `lib/file-store.mjs` (la copia local) y las pruebas con `MemoryDocumentStore`.
El token de GitHub necesita el mismo permiso que antes: *Contents: Read and write*.

### Control de Rombos, cosméticos y racha
Al guardar, el Worker compara lo que manda el navegador con lo que hay en el repositorio (`controlRewards`):
- **Rombos**: lo ganado y lo gastado nunca bajan; lo ganado sube como mucho 2× el tope diario por día (UTC), más los reembolsos de
  cosméticos retirados; el saldo siempre es ganado − gastado.
- **Cosméticos**: sólo ids del catálogo de la base de datos (`cosmetics/<tipo>.json`; mientras no exista, el bloque de respaldo
  `@cosmetics`, que `node tools/cosmetics/sync.mjs` saca de `assets/cosmetics/catalog.js`). Un cosmético de pago nuevo tiene que estar pagado (lo gastado sube al menos su precio), salvo que también sea
  premio (`earn` en su ficha: rangos, logros, rachas, eventos). Lo **oculto** (`shop:false`) y lo **exclusivo** (`exclusive`) no se acepta como compra.
  Los **premios de una ruleta** sólo llegan girándola en el servidor (`POST /api/roulette/spin`) o comprándolos si además están en venta; los giros
  (`rewards.roulettes`) sólo los escribe el servidor. Lo que retira un administrador sólo vuelve comprándolo. Nunca se pierden
  cosméticos por mandar datos viejos, y lo equipado tiene que ser propio y del tipo correcto.
- **Racha de Nexito**: la racha y los días cuidados suben como mucho un día por cada día que avanza «último día», que no puede estar
  en el futuro; una racha más antigua (otro dispositivo) no pisa la guardada.

Si corrige algo (o el administrador ajustó la cuenta), la respuesta de `PUT /api/data` trae `rewards` y `control` y el navegador
adopta esas recompensas. Las correcciones y los ajustes quedan en `wallet.json` (`audit`).

**Ruletas** (`POST /api/roulette/spin { id }`, con sesión): el giro lo hace el servidor. Comprueba fechas (`startsAt`/`endsAt`),
giros de la cuenta (`spins`) y saldo; cobra `cost` (gastado + movimiento «Ruleta: …»); elige el premio con su peso **entre los que el
jugador aún no tiene** (lo que ya tiene no cuenta) y se lo da (`acquired.via = 'roulette'`). Responde `{ prize, rewards }` y la web
adopta esas recompensas. Sin `shop/roulettes.json` (catálogo v2) vale la Ruleta de títulos (títulos con `roulette: true`); el giro
antiguo `rewards.roulette = { at, id }` cuenta como su giro.

**Cosméticos en la base de datos** (`cosmetics/`): no están en el código. El Worker mira el listado de `cosmetics/` (caché de 60 s) y
descarga por blob sólo los archivos de tipo que cambiaron (validados por
`sanitizeCatalog`; los SVG por `svgProblem` y el CSS por `cssProblem`: nada de scripts, eventos, enlaces externos ni reglas de
otras clases); también entiende el `cosmetics/catalog.json` de la v2 (todo junto, que el panel divide al arrancar). Lo usa en el control de arriba y lo sirve entero (fichas + SVG, desde `bundle.json`: una sola
lectura a GitHub, porque Cloudflare limita las subpeticiones) en **`GET /api/cosmetics`**, con una `version`. La web lo guarda
con su versión y lo comprueba una vez por sesión, cada 30 min y al abrir la tienda con `?v=<versión>`: si no cambió, la respuesta
es `{ unchanged: true }` (`rewards.loadCatalog`, `rewards.applyBundle`); sin servidor usa su copia de respaldo
`assets/cosmetics/catalog.js`. Lo que tiene cada jugador y lo que lleva puesto sigue en `users/<nombre>/cosmetics.json`
(`owned`, `equipped`). Se edita con el **panel de escritorio** o con `POST /api/admin/catalog` (`{ catalog: { items, retired },
svg: { id: texto | null } }`): no se puede borrar un cosmético que existe, hay que retirarlo (sustituto) o **eliminarlo**
(`/api/admin/catalog/delete`, confirmando con «BORRAR»: se quita de todas las cuentas devolviendo su precio actual, con un pop-up,
y su id queda reservado). Las ruletas se guardan con `/api/admin/roulettes` y los banners con `/api/admin/banners` (sólo HTML, CSS
y SVG; validados por `bannerHtmlProblem` y `bannerCssProblem`).
El primer volcado lo hace el panel («Volcar el catálogo a la base de datos») o `node tools/cosmetics/db.mjs push <repo de datos>`;
`db.mjs pull` actualiza la copia de respaldo de la web desde la base de datos.

**Panel de escritorio** (`nexus-admin`): ejecuta este mismo `worker.js` en tu ordenador sobre una copia local (git clone)
del repo de datos y sube cada cambio con `git push` (exporta `localAdmin` para eso). Ver su README.

**Panel de administración** (`POST /api/admin/rewards`, ficha de la cuenta): sumar o quitar Rombos con motivo, dar o retirar
cosméticos y fijar la racha y los escudos de Nexito. Cada ajuste queda en el registro del panel y en el de la cuenta. Si hubiera cuentas creadas con una versión anterior
(un único `users/<nombre>.json`), no se leen: hay que volver a registrarlas.

**Inicio de sesión:** sólo funciona con cuentas que existan en esa carpeta `users/`. Un usuario inexistente recibe «No existe ninguna
cuenta». Un sitio publicado sin `API_URL` no permite iniciar sesión. Para desarrollar: `node tools/dev/server.mjs` (el Worker con una base de datos en memoria).

## CORS
Sólo se aceptan peticiones de los orígenes de `ALLOWED_ORIGIN` (lista separada por comas; para probar en local añade `http://localhost:8000`). `*` sólo si lo pones explícitamente. Se compara el origen: `https://usuario.github.io/arcade-nexus` vale para `https://usuario.github.io`.

## Retransmisor del multijugador (`/rt`)
WebSocket por el puerto 443 del Worker para jugar online en redes que bloquean los brokers MQTT públicos y el P2P (universidades, eduroam, empresas). Es la clase `NexusRelay` (Durable Object con SQLite, **disponible en el plan gratuito**) declarada en `wrangler.toml` (`[[durable_objects.bindings]]` y `[[migrations]]`): `wrangler deploy` (o la Action) la crea sola. Hace de broker tipo MQTT para los temas `nexusarcade/…` (suscripciones con `+`/`#`, mensajes retenidos con caducidad de 5 min, «último deseo») con límites por conexión (16 KB por mensaje, 64 suscripciones, 120 mensajes/s). La web la usa sola a partir de `API_URL` (`wss://…workers.dev/rt`).
Coste en el plan gratuito: los mensajes entrantes cuentan 1 de cada 20 como petición del Durable Object (100.000/día), con la API de hibernación no consume mientras no hay mensajes y las salas sólo se escriben en disco como mucho una vez por minuto. Una partida de futbolín por el retransmisor son ~60 mensajes/s (~11.000 peticiones por hora); las de turnos, casi nada.

## Límites y avisos reales
- **Los rankings no son a prueba de trampas**: el navegador envía sus propios datos. El servidor valida forma, tamaño y rangos, y controla Rombos, cosméticos y racha frente a lo guardado (ver arriba); las estadísticas de juego no se pueden verificar.
- **Rate limit**: el Worker limita intentos de registro/login por IP en memoria (por instancia, mejorable). Añade una *Rate limiting rule* de Cloudflare sobre `/api/login` y `/api/register` para protegerte de verdad.
- **API de GitHub**: ~5.000 peticiones/hora por token y escrituras serializadas por repo; cada guardado es UN commit (≈ 5–7 peticiones). El cliente debe agrupar guardados (p. ej. al terminar partida). Si hay escrituras simultáneas el Worker rehace el commit encima o repite la operación (hasta 5 veces).
- Las carpetas se listan con `/contents` (máximo 1.000 entradas por carpeta): `users/` admite hasta 1.000 cuentas para el resumen del panel.
- Las contraseñas se guardan con PBKDF2-SHA256 (100.000 iteraciones, sal aleatoria). La recuperación es con el código de recuperación de la cuenta o un código temporal del panel.
- Cuenta máxima de datos: 256 KB por usuario. Coste: el plan gratuito de Workers (100.000 peticiones/día) sobra; GitHub gratis.
- El historial de commits del repo privado conserva versiones antiguas de los datos.

## API (JSON, prefijo `/api`)
`POST register` · `POST login` · `GET session` · `PUT data` · `PATCH profile` · `POST password` · `DELETE account` · `GET leaderboard` · `GET health`
· `GET status` (mantenimiento, público) · `GET notices` y `POST notices/ack` (pop-ups y suspensión del jugador).

`GET cosmetics?v=` (catálogo de cosméticos e iconos, ver arriba) · `GET avatars/<id>.png?v=<sha>` (PNG de un icono subido desde el panel).

**Administración**: no hay rutas HTTP (`/api/admin/*` responde 404). Las acciones (`overview`, `user`, `rewards`, `suspend`,
`unsuspend`, `delete`, `message`, `message/cancel`, `maintenance`, `catalog`, `catalog/rebuild`, `avatars`) están en `adminOps`
y sólo las llama el panel de escritorio con `localAdmin(env, by, ruta, método, cuerpo)` sobre su copia local del repo de datos.
Respuestas de error con código: `403 {code:'suspended', reason, until}` (cuenta suspendida), `503 {code:'maintenance'}` (login/registro en mantenimiento).
Los avisos se leen de `admin.json` con una caché de 15 s por instancia, así que no gastan peticiones a GitHub por jugador.
Autenticación: `Authorization: Bearer <token>` (30 días). Errores: `{ "error": "mensaje" }`.

## Pruebas
`node tests/worker_test.mjs` (Node 18+, usa un GitHub falso en memoria que emula la Git Data API: `tools/dev/memory-github.mjs`).
`node tests/storage_test.mjs`: suite de contrato del puerto DocumentStore con el almacén en memoria y con el de GitHub.
