# Nexus Arcade

Colección de minijuegos en JavaScript puro (módulos ES, sin dependencias). En local se abre con el servidor de
desarrollo (`node tools/dev/server.mjs` → http://127.0.0.1:8787/), que además hace de backend; el sitio publicado se
empaqueta con `node tools/build/site.mjs` (esbuild). Desde la fase 5b ya no se puede abrir `index.html` con `file://`:
los módulos ES necesitan un servidor.

## Qué incluye

- **Cuentas con contraseña obligatoria**: registro e inicio de sesión (sin modo invitado) y avatar de imagen. Usuario
  `A-Z a-z 0-9 _ -` (3–16, único sin distinguir mayúsculas) y contraseña de 6–64 caracteres.
- **Datos en el servidor de GitHub**: con el backend de `backend/` (Cloudflare Worker + repo privado de GitHub) las cuentas
  y el progreso viven en GitHub, **una carpeta por usuario** (`players/<id>/` con `account`, `progress`, `stats`, `achievements`,
  `history`, `settings` y `saves`), y los **rankings son globales**. Sólo se puede iniciar sesión con cuentas existentes en ese
  repositorio. Para desarrollar en local se arranca el Worker de verdad con `node tools/dev/server.mjs` (ver «Desarrollo en local»).
- **Sesión local y partidas persistentes**: al recargar sigues dentro de tu cuenta y las partidas de Tetris, Pacman y Snake
  (y las de Wordle y Pasapalabra) se restauran en pausa con «Continuar». El progreso se guarda al instante en local y se sincroniza en
  segundo plano (se reintenta solo si no hay conexión; indicador de estado junto al avatar).
- **Progreso por usuario**: XP, niveles y rangos, estadísticas por juego y modo, historial y la racha diaria de **Nexito**, la mascota. No hay exportación de datos.
- **Logros 2.0**: 219 logros con escaleras Bronce → Nexus, secretos, de evento y Maestría por juego; rareza real (% de jugadores),
  «Casi lo tienes», misiones diarias y semanales, **Rombos**, ruletas configurables, tienda y cosméticos
  de jugador (marcos, títulos, fondos de perfil e iconos) y de Nexito (sombreros, accesorios, ropa y cúpulas). Ver [Logros y recompensas](#logros-y-recompensas).
- **Rankings globales** (general, puntos de logro y por juego/modo/métrica) y comparación de logros con cualquier jugador.
- **Estilo único**: el mismo aspecto para todos los usuarios (sin temas ni opciones de apariencia); sólo se respeta
  «reducir movimiento» del sistema operativo, por accesibilidad.
- **Ajustes** por usuario: sólo sonido y volumen y [modos BETA](#modos-beta). Las opciones de cada juego están en su ⚙️ y
  las de Nexito en su propia página.
- **Barra lateral desplegable**: Inicio, Biblioteca, Logros, Nexito, Cosméticos y Rankings (las estadísticas propias están en el
  menú del icono de usuario). Se pliega a iconos con tooltips, cajón en móvil, atajo `Ctrl/Cmd + B`, se pliega sola al jugar y
  recuerda su estado.
- **Política de privacidad y Términos y condiciones** (`src/ui/legal.js`, `#/privacy` y `#/terms`): enlazados desde el acceso
  y Ajustes, casilla obligatoria al crear la cuenta y aviso único para aceptar la versión vigente (se guarda en la cuenta).
  El responsable y el correo de contacto se configuran en `config.js` (`LEGAL`).
- **Juegos**: Buscaminas, **Wordle**, **Pasapalabra**, **Tetris**, **Pacman**, **Snake**, los puzles **Sudoku**, **Acróstico**,
  **Sopa de letras**, **Conexiones** y **2048**, el **Solitario**, el **Ping Pong** en 3D, el **Vóley Playa** con tu Nexito, el **Fútbol chapas**, los **Bolos**, y los multijugador online sin servidor propio: **Pong**, **Ajedrez**, **Damas**, **Hundir la flota**, **Billar**, **Futbolín**, **Parchís** y los de cartas **Brisca**,
  **Guiñote**, **Chinchón**, **Póker** y **Mentiroso**.

## Iconos

La interfaz no usa emojis: `src/ui/icons.js` tiene una librería de ~370 iconos de línea SVG (24×24, trazo 2, color del texto)
y un mapa emoji → icono. El código puede seguir escribiendo emojis como identificadores (avatares guardados, pistas de las
salas, logros…): un observador del DOM los cambia al vuelo por `<nx-ic>`, que guarda el emoji original oculto para que
`textContent` no cambie. Los títulos, `aria-label`, `<option>` y `document.title` se limpian de emojis, los juegos de
`<canvas>` dibujan los iconos con `Nexus.ui.icons.draw()` / `fillRich()`, y cada juego tiene su logotipo propio
(`LOGOS`). Los textos para compartir (p. ej. la cuadrícula de Wordle) conservan sus emojis porque se pegan fuera de la web.
Para un icono nuevo: dibújalo en `GLYPHS` y apúntalo en `EMOJI`.

**Secciones, categorías y juegos** usan una sola familia de siluetas sólidas: `src/ui/nav-icons.js`. De ahí salen la barra lateral
(`navIcon`) y, por `icons.logo(juego)` / `icons.nav(sección)` o sus emojis (🏠 🗂️ 🏅 💛 💎 👤 ⚙️ 🎮), las fichas, los menús, los rankings y los
logros. Un juego nuevo sólo tiene que añadir ahí su dibujo con su id.

**Los juegos no tienen cabecera propia.** `Kit.header({ pills })` deja un bloque oculto con las cifras y `src/ui/game-bar.js` las refleja en la
barra superior común, con el nombre y el ⚙️ del juego.

## Avatares

Cada cuenta lleva un avatar PNG de un catálogo de 50 en 8 colecciones (la octava, «Recompensas», sólo se gana jugando) (`assets/avatars/`, ver su
[README](assets/avatars/README.md)). Se eligen en un selector a pantalla completa con una fila por colección, al estilo
Netflix (`src/ui/avatar-picker.js`): desde «Cambiar avatar» en el perfil o en el menú de la cuenta, y una vez al
crear la cuenta. Al elegir uno se confirma con el actual y el nuevo lado a lado. La cuenta guarda el id (`fa-fox`) y el
color de la cuenta es el del avatar. Las cuentas antiguas con emoji se traducen solas a su avatar equivalente, en la
web y en el Worker. Si una imagen todavía no existe se ve el rombo de Nexus sobre el color de su colección.

## Logros y recompensas

`src/services/achievements.js` (logros) y `src/services/rewards.js` (todo lo demás). La interfaz son dos páginas, cada una
con su acceso en el menú: **Logros** (`src/ui/pages/achievements.js`, estilos en `assets/css/achievements.css`: vista de
logros en `#/achievements` y de misiones en `#/achievements/misiones`) y **Cosméticos**
(`src/ui/pages/cosmetics.js`: Tienda —con las ruletas activas y los paquetes— y Colección; también desde el saldo de Rombos de la barra superior).
**Paquetes** (`shop/packs.json`, se configuran en el panel): de 2 a 10 cosméticos a la venta, en el orden que elige el panel,
con nombre y fondo degradado de dos colores **o una foto** (`shop/img/<id>.webp`, servida en `/app/packimg/<id>.webp?v=<sha>`);
el precio sale solo, la suma con un **5 % de descuento por cosmético** (4 → 20 %), y quien ya tiene alguno paga sólo lo que le
falta (regla en `packages/domain/economy.mjs` → `packQuote`, la misma en la web, el panel y el control del servidor). Cada
paquete puede tener un **tiempo en la tienda** (`startsAt` / `endsAt`): la tarjeta enseña la cuenta atrás hasta que se agota
(en rojo y con segundos el último día) y al agotarse sale de la tienda; el servidor ya no lo cobra (`packOpen`, con 30 min de
margen). Los paquetes nuevos salen **tapados** («¡Paquete sorpresa!», con aviso en el menú y en la pestaña Tienda): al
revelarlos se ve lo que traen y dan **25 Rombos**, una vez por paquete y cuenta y fuera del tope diario (`rewards.packsSeen`;
lo controla `controlRewards`). La tarjeta (`src/ui/pack-card.js`, estilos `.rw-pack*` en `assets/css/rewards.css`) es la misma
que pinta el panel: los cosméticos grandes con su tipo (sin el nombre) y los fondos de perfil enteros, a lo ancho.
Las celebraciones están en `src/ui/celebrate.js` y las ilustraciones de cabecera (trofeo, diana y cofre) en `src/ui/art.js`.
Las dos vistas llevan el banner de la marca (`Nexus.ui.brand.hero`, como Cosméticos y Rankings) y las pestañas Logros ·
Misiones (con el número de recompensas por reclamar, también en el menú lateral). **Logros**: progreso total en un anillo,
resumen por rareza (pulsar una filtra), «Casi lo tienes» y el escaparate, buscador, vistas Todos · Por juego · Por rareza ·
Secretos y filtro de estado. Cada tarjeta enseña lo que da (XP, Rombos y cosméticos) y al pulsarla se abre su **ficha** con la
vista previa de los cosméticos de premio. **Misiones**: las 3 diarias (con los cambios que quedan), la semanal, las de días
anteriores sin reclamar, la meta de comunidad por etapas, la racha de Nexito, el fin de semana doble y los logros del evento
activo. El % real de cada logro sólo se muestra con 20 jugadores o más.

**Logros editables (panel → Logros)**: `achievements/catalog.json` en la base de datos guarda, para cada logro del código, sus
cambios (nombre, descripción, icono, juego, rareza, secreto con pista, evento con fechas, desactivado, orden y **recompensa**:
Rombos a medida y cualquier cosmético, también ocultos y exclusivos) y los **logros nuevos**, que llevan una **regla**
(`packages/domain/achrules.mjs`): «en una partida» (juego, colección o cualquiera; modo; victoria o derrota; condiciones sobre la
puntuación, la duración, la hora, el día, si bate un récord o los datos propios del juego; y cuántas partidas así hacen falta,
que se cuentan en `rewards.achCount`) o «acumulado» (partidas, victorias, mejor marca, nivel, XP, días, racha de Nexito, logros,
misiones, Rombos, cosméticos…). Llegan a la web con el catálogo (`bundle.achievements` → `achievements.applyDb`). Los ids no
cambian nunca: quien ya tenía un logro lo conserva y no le vuelve a salir; los de la web no se borran (se desactivan: nadie más
lo consigue). El servidor usa el mismo catálogo combinado (`mergeCatalog`) para la XP y los puntos, rechaza los desactivados,
admite los Rombos de los logros fuera del tope diario (`achPaid`) y deja coger **gratis los cosméticos de premio sólo a quien
tiene el logro** (`achItems` en `controlRewards`, aunque sean de ruleta o exclusivos).

- **Rareza y recompensa**: común / raro / épico / legendario dan 25 / 60 / 120 / 300 XP, 10 / 25 / 60 / 150 Rombos y
  10 / 25 / 50 / 100 puntos de logro (los Rombos y los cosméticos de cada logro se pueden cambiar en el panel). Con 20 jugadores o más la rareza se calcula con el % real que lo tiene (≥ 50 % común,
  ≥ 20 % raro, ≥ 5 % épico, menos legendario) y se muestra en cada tarjeta.
- **Escaleras**: los logros encadenados (partidas, victorias, nivel, días, rachas y marcas de cada juego) se ven como una sola
  tarjeta con grados Bronce, Plata, Oro, Platino y Nexus.
- **Casi lo tienes**: los logros más cercanos (en Inicio, en la ficha del juego y al terminar cada partida). Con 📌 se fija uno
  para seguirlo. Los logros de marca enseñan tu mejor intento.
- **Secretos** (12): se ven como «???» con una pista hasta conseguirlos. **De evento**: sólo en sus fechas (Halloween
  25 oct – 2 nov, Navidad 20 dic – 6 ene) con premios exclusivos.
- **Maestría**: todos los logros de un juego dan una corona en la biblioteca, 500 Rombos y el
  marco de maestría.
- **Misiones**: 3 diarias (fácil, media, difícil; 20 / 40 / 70 Rombos) y 1 semanal (250), iguales para todos el mismo día. Se
  pueden **cambiar 3 al día**. Al completarse **no se cobran solas**: avisan («Misión completada · reclámala») y se reclaman
  en Misiones con «Reclamar» (o «Reclamar todo»), que abre el aviso de lo conseguido (`rewards.claim` → `celebrate.claimed`).
  Las que no se reclaman antes de cambiar el día o la semana pasan a «Sin reclamar» y no caducan.
- **Meta de comunidad** por etapas (`COMMUNITY_GOALS` en `packages/domain/missions.mjs`: 2.000, 5.000, 10.000… partidas de
  la temporada entre todos): al alcanzar una aparece la siguiente con un premio mayor. Quien haya jugado esa temporada reclama
  cada etapa una vez (la primera da además el fondo «Comunidad»; se apunta `temporada:etapa` en `rewards.community`).
- **Rombos**: la moneda, sólo cosmética. Se ganan con logros, misiones y rachas (×2 el fin de semana en logros y
  misiones; tope de 3.000 al día). El saldo está en la barra superior.
- **Ruletas** (`shop/roulettes.json`, se configuran en el panel): premios de cualquier tipo con su peso, coste por giro (o
  gratis), giros por cuenta y fechas de inicio y fin. **Gira el servidor** (`rewards.spinRoulette(id)` → `POST /api/roulette/spin`):
  cobra, elige entre lo que el jugador aún no tiene y se lo da; la web anima la rueda hasta el premio. Estado en
  `rewards.roulettes[id] = { n, got, at }`. La **Ruleta de títulos** (un giro gratis por cuenta) es la primera.
- **Exclusivos y ocultos**: lo marcado como exclusivo (`exclusive`) u oculto (`shop:false`) no sale en la tienda
  (`rewards.shopItems()`); lo exclusivo lleva sello «Exclusivo» y brillo en la colección y su título brilla.
- **Títulos**: **Estratega** (250 Rombos en la tienda) y cuatro exclusivos de la Ruleta de títulos: «Soy muy
  bueno», «Está to domao'», «Es criminal» y «Lo que juega este tío». Cada título tiene icono y color propios (`Nexus.ui.titleChip(id, 'sm'|'md'|'lg')`, estilos
  `.nx-title` en `assets/css/rewards.css`), iguales en barra lateral, perfil, clasificaciones, tienda y colección. Los títulos
  anteriores se retiraron (dic. 2026): los que se vendían se reembolsan (250 Rombos) y los ganados desaparecen.
- **Novedades**: el anuncio sale en el carrusel de Inicio y, una vez por cuenta, en un pop-up al entrar (`rewards.NEWS`,
  vistas en `rewards.news`).
- **Banners de Inicio en la base de datos** (`banners/<id>.html|.css|.svg`, se editan en el panel): llegan con el catálogo
  (`rewards.banners()`); sin servidor, `assets/home/banners.js`. `src/ui/banners.js` rellena los marcadores `{{…}}` (reto de hoy,
  último juego, ruleta…), oculta el banner si faltan sus datos y limita su CSS a `.nh-bn-<id>`.
- **Cosméticos en la base de datos**: todos los cosméticos están en el repo de datos (un archivo por tipo en `cosmetics/`
  —`frames.json`, `titles.json`, `pet-hats.json`…— `cosmetics/img/<id>.webp` con las imágenes de Nexito (y `cosmetics/svg/` con los SVG antiguos); `cosmetics/bundle.json` los junta); el Worker los sirve en
  `/api/cosmetics` y la web los guarda con su versión y sólo vuelve a preguntar una vez por sesión (o al abrir la tienda); los aplica
  (`rewards.applyBundle`; CSS de marcos y fondos, avatares y dibujos de Nexito en `celebrate.js`, `avatars.add`,
  `art.nexito.register`). Sin servidor usa la copia de respaldo `assets/cosmetics/catalog.js`. Lo que tiene y lleva puesto cada
  jugador: `players/<id>/cosmetics.json`. Se gestionan desde el panel de escritorio (`nexus-admin`).
- **Copia del catálogo en la web** (`assets/cosmetics/bundle.json`, la sube el panel de escritorio cada vez que se guarda):
  si el servidor no responde en 8 s o da error (cortes de Cloudflare durante el fútbol, redes que bloquean algo), la web lee
  esta copia del propio sitio y la aplica si es más nueva que la que tiene. Así la tienda, las
  ruletas y los banners de Inicio se ven al día aunque el servidor esté bloqueado (comprar o guardar sigue necesitándolo).
- **Sin pase de temporada**: se retiró. Sólo queda la **meta de comunidad** por periodos de 6 semanas: si entre todos se
  juegan 2.000 partidas, quien haya jugado en ese periodo recibe un fondo y 300 Rombos.
- **Medidas de los marcos**: se diseñan sobre el icono grande (92 px) y, al inyectarlos, `scaleFrame` (`celebrate.js`) pasa sus px a proporción del
  icono (cqw), así que el grosor encoge y crece con él. El panel hace lo mismo en sus vistas previas.
- **Cosméticos**: solo dos familias. **Jugador**: marco, título, fondo de perfil e icono de perfil. **Nexito**: sombreros,
  accesorios, ropa y cúpulas (cada cúpula incluye su pedestal; p. ej. la de Navidad con nieve, abeto, muñeco de nieve y pedestal-regalo).
  No hay temas de página ni aspectos de juegos: los antiguos se cambian por su cúpula equivalente o se reembolsan en Rombos al iniciar sesión.
- **Tienda**: muestra siempre todo el catálogo (filtro Todo / Jugador / Nexito); lo que no tiene precio indica cómo se gana.
  **Colección**: solo lo que ya tienes, para equiparlo. Los rangos (niveles 5, 10, 15, 20, 25 y 30) también dan cosméticos.
- **Perfil**: escaparate de hasta 3 logros (★ en cada tarjeta), título y fondo. Las legendarias se celebran a pantalla
  completa con confeti y se pueden **compartir** como imagen PNG.
- **Curva de XP**: crece un 12 % por nivel hasta un tope de 1.500 XP por nivel (nivel 20 ≈ 6.300 XP, 30 ≈ 19.300 XP).
- **Servidor**: el Worker guarda los Rombos en `players/<id>/wallet.json`, los cosméticos (propios, equipados, origen) en
  `cosmetics.json`, Nexito y su racha en `streak.json` y el resto en `rewards.json`. Al guardar **controla** que los Rombos, las
  compras, lo equipado y la racha sean posibles frente a lo guardado y corrige lo que no (ver `backend/README.md`); el panel de
  administración permite ajustar Rombos, cosméticos y racha de cada cuenta. Además pone topes (escaparate ≤ 3, giros de las ruletas) y
  publica en el ranking sólo lo necesario: ids de logros (rareza real), puntos, escaparate, título, marco y partidas de la
  temporada.

## Nexito, la mascota de racha

`src/services/pet.js` (reglas), `src/ui/pages/pet.js` (página `#/pet`, con su entrada en el menú), `src/ui/nexito.js`
(tarjeta de Inicio y avisos), el dibujo en `src/ui/art.js` y los estilos en `assets/css/pet.css`.
Es la única racha diaria: sustituye a «Días seguidos» y a la racha de misiones, y las cuentas antiguas se migran solas
quedándose con la mejor de las dos.

- **Un día cuenta con sólo entrar** en la web con tu cuenta (al iniciar sesión, al volver a la pestaña o al cambiar de día
  con la pestaña abierta). Si pasa un día entero sin entrar, la racha vuelve a empezar en 1, sin perder la mejor racha ni lo
  ganado. No hay escudos, rescate ni vacaciones.
- **Siempre el mismo Nexito**: sin estados de ánimo, necesidades ni comida (las misiones sólo dan Rombos). Al cargar una
  cuenta antigua se borran esos datos.
- **Hitos de racha**: 60 Rombos (3 días), 200 + bufanda (7), 400 Rombos (14), 1.000 + cúpula (30), marco (100), avatar
  exclusivo y Cúpula Leyenda (365). Cada hito se cobra una sola vez.
- **Vestir**: sombrero, accesorio, ropa y cúpula. En «Vestir» solo aparece lo que ya tienes; el resto está en la Tienda.
- **Dibujo**: todo son **imágenes** del mismo lienzo cuadrado que Nexito (`assets/nexito/nexito-default.webp`, con su
  parpadeo dibujado encima). La **ropa** es Nexito entero vestido y **sustituye** a la imagen base; el **sombrero** y el
  **accesorio** son capas transparentes que van **encima**; la **cúpula** es la cúpula entera (detrás de Nexito) más sus
  reflejos (`-front`, delante). Las de la Tienda se suben como PNG desde el panel, que las convierte a WebP; se guardan en
  `cosmetics/img/` de la base de datos y la web las pide a `/app/nximg/<id>.webp?v=<sha>`. Por defecto, la cúpula de
  `assets/nexito/cupula-default.webp` (+ `-front`). Las que aún son SVG se siguen dibujando como antes.
- **Logros**: escalera «Inseparables» (3, 7, 30, 100 y 365 días) y 3 secretos: «De punta en blanco» (las 4 prendas),
  «Visita de medianoche» (entrar entre las 0:00 y las 5:00) y «Mimos» (tocar a Nexito 25 veces).
- **Rankings**: pestaña «Rachas de Nexito» (con su ropa); al comparar con otro jugador se ve su Nexito. El perfil muestra el tuyo.
- **Ajustes de Nexito** (en su página): ocultarlo (la racha sigue contando), avisos de racha y nombre propio.
- **Servidor**: el Worker acota `pet` (días con Nexito ≤ días desde que nació, racha ≤ días, sin fechas futuras; descarta lo antiguo)
  y expone la cabecera `Date`: con servidor, Nexito usa su hora y adelantar el reloj del dispositivo no sirve.

## Activar cuentas y rankings globales

Sigue [`backend/README.md`](backend/README.md): repo privado de datos + token + secrets en GitHub. La Action publica la web
y su puerta de comandos (`/app/*`) en Cloudflare Pages y el backend como Worker sin dirección pública. No hay ninguna URL que
poner en `config.js`: la web habla siempre con su propio sitio.

**El servidor calcula el progreso** (fase 4): cada partida se abre con un billete firmado (`game.start`, al entrar en el
juego) y se cierra con su resultado (`game.finish`). El servidor lo valida, calcula estadísticas, récords, historial, XP y
logros y actualiza el ranking; cambiar los datos desde la consola del navegador no altera nada de lo guardado. La web
enseña el resultado al momento con las mismas reglas y después adopta lo que responde el servidor; sin conexión, las
partidas esperan en una cola y se envían al volver.

## Buscaminas

- 4 poderes **limitados**, sin recarga durante la partida (los orbes del tablero sólo dan puntos): 🛡️ Escudo (×1: se activa y
  destapa la casilla que elijas sin riesgo; si es mina, no explota), 🔍 Scanner (×2, área 3×3), 🎯 Francotirador (×3, casilla
  segura) y ⚡ EMP (×1, marca minas).
- **Aspecto**: hierba en damero verde claro/oscuro (clase `alt`) sobre suelo índigo; todo en `assets/css/games/minesweeper.css`. Las casillas
  miden `--cell-size`, que calcula `fitBoard()` para que el tablero quepa siempre entero.
- **Móvil, tableta y ventanas de menos de 1180 px**: pantalla completa sin desplazar nada (`FULL` en `game.js`, la misma condición que en la hoja).
  Los tableros apaisados se giran si así salen casillas más grandes. Con tableros cuadrados sobra alto (`.roomy`): se ven las dificultades y el
  nombre de los poderes. ☰ abre la navegación y el botón verde, el menú del juego.
- **Tocar una casilla tapada** no la destapa: abre un menú (`openPick`) con pala (descubrir), bandera (marcar/quitar) y ✕. Con un poder armado,
  el modo bandera o la pulsación larga se actúa directamente. Con ratón en escritorio, clic destapa y clic derecho marca.

## Ajustes de cada juego

La página **Ajustes** sólo tiene el sonido y los modos BETA. Las opciones de cada juego (pieza fantasma,
modo difícil y alto contraste de Wordle, cuadrícula de Snake, jugadas legales del ajedrez, salas públicas…) están dentro del
propio juego, en su botón ⚙️ de la barra superior (`src/ui/game-settings.js`). Los juegos ya no tienen un «modo inicial» configurable:
siempre abren en su modo por defecto.

### Modos BETA

Funciones experimentales que no vienen de serie. Se desbloquean en **Ajustes → Modos BETA** con un código de letras y números
(se guardan por cuenta; «Restablecer ajustes» no los vuelve a bloquear) y luego se activan o desactivan cuando se quiera: en Ajustes,
en el ⚙️ del juego o en la tarjeta «🧪 Modos BETA» del propio tablero, también a mitad de partida. Funcionan contra la CPU y online.

- **Ajedrez · Casillas peligrosas**: al elegir una pieza, el punto de destino sale en rojo si el rival tiene una jugada legal que
  la captura ahí (incluida la captura al paso). Se puede mover igualmente.

### Ajedrez · Entrenamiento

Modo del menú del ajedrez (para todos, sin código; sustituye al antiguo BETA «Jugada recomendada»). Mueves tú las blancas y las
negras, y un motor aparte recomienda la jugada de quien tenga el turno con una flecha, sus casillas y su notación con la evaluación.
La recomendación se elige en la tarjeta «🎓 Entrenamiento» o en el ⚙️ del juego: **Apagada**, o comprobando **3**, **5** u **8**
jugadas futuras (medias jugadas); sólo puede haber una activa. Se deshace de una en una, se puede reiniciar el tablero y no cuenta
para estadísticas ni logros.

## Wordle

- Palabras de 5 letras en español; la **Ñ** es una letra propia y las tildes se ignoran al escribir.
- Se puede **escribir o corregir en cualquier casilla** de la fila: tócala (o usa ← → / Inicio / Fin) y escribe encima;
  `⌫` borra la casilla seleccionada (o la de su izquierda si está vacía) y `Supr` la borra sin moverse. Sólo se envía con las 5 letras.
- Cada intento se valida contra un diccionario de ~10.800 palabras (`assets/data/words-es.js`).
- ~700 soluciones curadas de uso común. Modo **Aleatoria** (sin repetir las últimas 40), **Diaria**
  (misma palabra para todos cada día) y **🧩 Frase del día**.
- **Frase del día**: el tablero normal de **6 intentos** y, debajo, una frase entera oculta (lugares, obras, comidas, refranes y
  expresiones), la misma para todos cada día. Cada palabra de 5 letras que pruebas descubre en la frase **todas** las apariciones de
  sus letras: 🟩 letra nueva de la frase, verde apagado = de la frase pero ya descubierta, gris = no está. Se gana al descubrir todas
  las letras. Banco de 104 frases en `src/games/wordle/phrases.js`; `node tests/wordle_phrases_test.mjs` comprueba que ninguna tiene
  más de 14 letras distintas y que todas se pueden completar con 4 palabras del diccionario. Acceso directo desde Inicio
  (`#/game/wordle/frase`).
- Modo difícil, alto contraste para daltonismo, teclado físico y en pantalla, compartir resultado,
  partida en curso guardada en el perfil.

## Pasapalabra

- Rosco de **25 letras** (A–Z con Ñ, sin K ni W) **sin cuenta atrás**: acierta, falla o di «pasapalabra» (botón o escribiéndolo) para dejar la
  letra para la siguiente vuelta. «Empieza por…», salvo Ñ y X que son «Contiene la…». Tildes ignoradas; la Ñ se acepta también con N.
- **Rosco diario**: el mismo para todos los jugadores cada día (se genera de forma determinista a partir de la fecha) y un solo intento.
- **Roscos aleatorios** ilimitados con 4 dificultades, cada una con su propio banco de definiciones (300 por nivel, 12 por letra: 1.200 en total):

  | Dificultad | Pistas | Tiempo de referencia | Otros |
  |---|---|---|---|
  | 🌱 Básico | 3 | 6:00 | tolera una errata en palabras de 6+ letras |
  | ⚔️ Medio | 1 | 5:00 | tolera una errata |
  | 🔥 Difícil | 0 | 4:30 | ortografía exacta |
  | 💀 Profesional | 0 | 4:00 | no muestra la longitud; cada fallo **suma 10 s** a tu marca |

- Se gana con **18 aciertos**; las 25 dan un rosco perfecto (+500). La puntuación se multiplica por la dificultad (×1 a ×2).
- No hay reloj durante la partida: al terminar se muestra **tu marca** (tiempo tardado) y si es tu mejor marca en ese modo (sólo
  cuentan los roscos superados). Terminar por debajo del tiempo de referencia da puntos extra. El ranking tiene la métrica «Mejor marca».
- La marca se calcula desde una hora de inicio absoluta guardada en la cuenta: recargar o salir de la página **no la detiene**.
  Las partidas guardadas con la versión anterior (cuenta atrás) se convierten solas.
- Banco: `src/games/pasapalabra/bank.js` (formato `LETRA|definición|respuesta|alternativas`). `node tests/pasapalabra_bank_test.mjs` valida que cada respuesta empiece/contenga su letra, que no se repitan y que haya 12 por letra y nivel. Un rosco aleatorio evita repetir las definiciones de tus 10 últimos roscos de esa dificultad.
- Rosco superado con 20 aciertos en Básico, 18 en Medio y en la Diaria, 16 en Difícil y 14 en Profesional. Modo **Concurso** (⚙️):
  180 s de reloj que se para 3 s mientras se lee cada definición.

## Tetris

- Tetris moderno (SRS con kicks, reserva, pieza fantasma, T-Spin, combos y back-to-back).
- **Móvil**: botones ⟲/⟳ y gestos sobre el tablero (arrastrar = mover/bajar, toque = girar —en el tercio izquierdo, al revés—,
  deslizar rápido abajo = caída directa, arriba = reserva). Tocar la tarjeta de reserva también guarda la pieza.
- **Distribución** (`assets/css/games/tetris.css`): `--u`, el lado de la casilla, es el mayor con el que cabe el tablero. En ordenador, las
  siguientes van pegadas al tablero y las cifras van en la columna izquierda para ganar altura. Si la ventana es casi cuadrada, los datos van en
  una sola columna (`.tt-two`, lo decide `layout()`). Por debajo de 1180 px, pantalla completa sin
  desplazar nada: en vertical, tira con reserva, siguientes y datos junto al tablero; en horizontal, un mando a cada lado. ☰ abre la navegación.
- **Bloques de poder** en las piezas: 💥 Bomba (5×5), ⚡ Rayo (columna), ❄️ Hielo (congela la caída) y ⭐ Estrella (×2); se activan
  al limpiar su línea y pueden encadenarse.
- **Energía** que se carga limpiando líneas: ⏪ Rebobinar (deshace la última pieza) y 🧹 Purga (borra las 3 filas de abajo).
- Modo **Normal**: el Tetris de siempre, sin bloques de poder ni energía.
- Velocidad progresiva rápida en todos los modos: se sube de nivel cada **5 líneas** y la caída pasa de 0,75 s (nivel 1) a ~0,26 s
  (nivel 5) y ~0,05 s (nivel 10).
- Modos con poderes: **Fusión**, **Cascada** (los bloques caen solos tras limpiar y las reacciones en cadena multiplican), **Caos**
  (evento aleatorio cada 18 piezas: marea, espejo, prisa, calma, lluvia de poderes) y **Sprint** de 40 líneas.
- **Reglas de la guía**: nivel cada 10 líneas con la curva oficial (0,8 − (N−1)·0,007)^(N−1) s por fila; **Sprint** puro de 40
  líneas sin poderes (y **Sprint Fusión** aparte, con su propio récord); T-Spin **Mini** por la regla de las esquinas frontales
  (100/200/400) frente al completo (400/800/1.200/1.600); tabla de Perfect Clear 800/1.200/1.800/2.000 (3.200 Tetris B2B).

## Pacman

- **8 enemigos** con IA propia: Cazador, Emboscador, Flanqueador y Errático (los clásicos) más Espectro (casi invisible),
  Saltarín (se teletransporta), Sombra (sigue tu rastro) y Blindado (inmune a las píldoras de poder).
- **7 poderes** que se recogen en el mapa y se guardan en 2 ranuras: ⚡ Turbo, 🧲 Imán, 👻 Fase, ❄️ Hielo, 🛡️ Escudo, 💥 Onda y 🌀 Salto.
- Modos: **Clásico** (4 fantasmas, sin poderes), **Nexus** (poderes y enemigos nuevos nivel a nivel) y **Horda** (los 8 desde el inicio).
- **Móvil** (también Snake): por defecto se juega deslizando; ⚙️ «Cruceta en pantalla» la muestra debajo (o al lado) del tablero.
  Se desliza en cualquier parte de la pantalla. En Clásico no se muestran ranuras de poder.
- **Aspecto** (también Snake): `shared/arcade-frame.js` + `arcade-full.css` (clase `.af`). Prueba tres repartos (columna a cada lado, una sola
  columna o datos debajo) y se queda con el que da el tablero más grande; si a las tarjetas les falta sitio, aplica `steps` (primero se va lo
  decorativo). Nada se desplaza. Las frutas, los poderes y los fantasmas son SVG propios (`shared/arcade-art.js`), los mismos en tarjetas y lienzo.
- **Clásico** fiel al original: laberinto de 28×31 (244 pastillas), fruta a las 70 y 170 pastillas (cereza 100 … llave 5.000, las
  últimas comidas en el panel), tablas de velocidad por nivel (Pacman acelera con los fantasmas asustados y se frena al comer),
  duración del susto por nivel (0 desde el 19), salida de la casa por contador de pastillas (4 s de respaldo), sin bonus por limpiar
  y pantalla de «Nivel N» con su fruta. Nexus y Horda alternan tres laberintos distintos.

## Snake

- **Energía**: mantén `Espacio` para el ⚡ Turbo (el doble de rápido y puntos ×1,5) y usa 🦘 **Salto** (`Z`) para saltar 3 casillas
  por encima de tu cuerpo, rocas o rivales (el aterrizaje debe estar libre).
- **Frutas y poderes**: 🌟 dorada, 🍄 seta (+puntos pero invierte los controles), 👻 Fantasma, 🧲 Imán, 🐢 Lento, 💰 Doble,
  ✂️ Tijeras (la cola cortada se convierte en fragmentos) y 💣 Bomba (destruye rocas y corta rivales).
- **Racha**: comer seguido sube el multiplicador hasta ×3. **Portales** 🌀 (el cuerpo también los atraviesa) y rocas que aparecen con el tiempo.
- Modos: **Clásico**, **Evolución**, **Rival** (serpientes enemigas con IA por BFS que compiten por la comida, te cierran el paso y,
  si chocan con tu cuerpo, mueren y sueltan fragmentos; cara a cara gana la más larga) y **Zona** (la lava avanza desde los bordes y
  quema la cola; se avisa antes).
- Controles: flechas/WASD, deslizar en móvil, botones táctiles.
- **En vertical** el tablero se ve girado (19 × 25): `view()` / `viewDir()` cambian sólo el dibujo y la entrada; casillas, reglas y partidas
  guardadas son las mismas. Al girar el móvil con la partida en marcha queda en pausa.

## Pong

- Modo único **Turbo**: la bola acelera un 5 % con cada golpe; el punto de contacto decide el ángulo y mover la pala al golpear le da
  efecto. Cada devolución carga un 25 % el **⚡ Turbo**; lleno, `Espacio` lo arma y el siguiente golpe es un remate ×1,55. Gana quien llegue a 7.
- **Contra la máquina**, 4 niveles (la puntuación se multiplica por la dificultad):

  | Nivel | Velocidad de la IA | Reflejos | Predice rebotes | Busca ángulos / usa Turbo | Multiplicador |
  |---|---|---|---|---|---|
  | 🌱 Fácil | lenta | 0,30 s | no | no | ×1 |
  | ⚔️ Normal | media | 0,20 s | sí | poco | ×1,5 |
  | 🔥 Difícil | rápida | 0,13 s | sí | a menudo | ×2,2 |
  | 💀 Maestro | muy rápida | 0,075 s | sí | casi siempre | ×3 |

  La IA falla más cuanto más rápida va la bola, así que los peloteos largos siempre acaban decidiéndose.
- **Online 1 contra 1** (modo `online` en estadísticas y rankings): un jugador **crea una sala** y su navegador hace de servidor
  (simula la partida); el otro entra con el **código de 5 caracteres**, con el **enlace** `#/game/pong/CÓDIGO` o desde el
  **buscador de salas** públicas. Cada jugador ve su pala a la izquierda. Se empieza cuando los dos pulsan «Listo» y hay revancha.
  Abandonar (o cerrar la pestaña) cuenta como derrota y da la victoria al rival.
- Controles: flechas/`W` `S`, ratón o dedo sobre la pista, botones táctiles. Mientras estás en los menús, dos IA juegan de fondo.

### Multijugador sin servidor (GitHub Pages)

`src/core/net.js` es genérico, para que futuros juegos multijugador lo reutilicen (`RoomHost`, `RoomGuest`, `RoomBrowser`):

- **Señalización y salas**: el **retransmisor propio del Worker** (`wss://<worker>/rt`, puerto **443**) y brokers **MQTT
  públicos** por WebSocket seguro (EMQX y HiveMQ, puertos 8084/8884), todos a la vez; basta con que responda uno. Cada sala
  pública es un mensaje *retenido*; el «último deseo» (LWT) del anfitrión la borra si cierra la pestaña.
- **Redes que bloquean puertos** (wifi de universidades, eduroam, empresas): sólo dejan salir el 443 y cortan el UDP, así que los
  brokers públicos y el P2P fallan. El retransmisor del Worker (`NexusRelay`, un Durable Object con SQLite y API de hibernación,
  apto para el plan gratuito) va por el 443 y hace de broker y de plan B: con él se juega igual. Está en el propio
  sitio (`/app/rt`); `P2P.RELAY_URL` la cambia y `RELAY_URL: ''` lo desactiva.
- **Partida**: **WebRTC** (DataChannel P2P) entre los dos navegadores, con un canal fiable para eventos y otro sin reenvíos para
  el estado (30 Hz). El anfitrión es autoritativo; el invitado mueve su pala en local y extrapola la bola para no notar la latencia.
- **Plan B**: si en 9 s no hay conexión directa (NAT estricta, redes corporativas…), los mensajes se **retransmiten** (por el Worker o el broker)
  (15 Hz, algo más de latencia). Para mejorar la conexión directa se puede añadir un servidor TURN en `config.js` (`P2P.ICE_SERVERS`).
- Privacidad: los brokers públicos son abiertos; por ellos sólo pasan el código de sala, nombre, avatar y nivel del anfitrión y
  los datos de la partida. Ni contraseñas ni progreso. Las partidas online, como el resto, las cuenta el servidor con `game.finish`.
- **2 jugadores** en el mismo dispositivo: W/S contra ↑/↓ o una mitad de la pantalla cada uno (el Turbo se arma solo; no cuenta
  para estadísticas). En móvil vertical la pista se gira (tu pala abajo) y la pala se arrastra con el dedo. La exhibición del menú
  queda quieta con «reducir movimiento» y en pantallas táctiles.
- Se gana a **7, 11 o 21** (⚙️; por defecto 11) siempre con **2 de ventaja**. El remate turbo ya no pasa de la velocidad máxima.

## Ajedrez

- Reglas completas (enroques, captura al paso, promoción con selector, jaque mate, ahogado, 50 jugadas, triple repetición y material
  insuficiente) con motor propio en `src/games/chess/engine.js`, validado con **perft** en 5 posiciones de referencia.
- Notación algebraica con letras españolas (R, D, T, A, C), arrastrar o tocar-y-tocar, jugadas legales marcadas, piezas animadas,
  última jugada y jaque resaltados, material capturado y ventaja, tablero girado si llevas negras.
- **Contra la máquina** (4 niveles; la IA piensa en un Web Worker para no congelar la interfaz):

  | Nivel | Cálculo | Multiplicador |
  |---|---|---|
  | 🌱 Fácil | 1 jugada con mucho ruido | ×1 |
  | ⚔️ Normal | 2 jugadas con algo de ruido | ×1,6 |
  | 🔥 Difícil | 4 jugadas (alfa-beta + quiescencia) | ×2,5 |
  | 💀 Maestro | profundización iterativa hasta 2,5 s | ×4 |

  Eliges color, puedes deshacer y ofrecer tablas (la CPU acepta si no va ganando). La partida se guarda y se recupera.
- **Online**: jugadas con número de orden por canal fiable; un latido cada 4 s detecta jugadas perdidas y resincroniza. Rendirse,
  ofrecer tablas, revancha alternando colores. Salir a mitad cuenta como derrota.
- **Reloj online**: el anfitrión elige el control de tiempo en la sala (3+2, 5+0, 10+5, 15+10 o sin reloj; se recuerda). Incremento
  Fischer por jugada; cada jugada viaja con los dos relojes. Quien llega a 0 pierde, salvo que el rival no tenga material para dar
  mate (tablas). Si el rival no avisa de su caída, se reclama con 2 s de margen.
- Tablas por 50 jugadas y triple repetición: se **reclaman** con un botón (FIDE); son automáticas a las 75 jugadas y a la quinta repetición.

## Hundir la flota

- 10×10 con **dos variantes** (contra la máquina y online; en online la elige el anfitrión):
  - **Clásica**: Portaaviones (5), Acorazado (4), Crucero (3), Submarino (3) y Destructor (2).
  - **Libre (18 casillas)**: cada jugador reparte 18 casillas en los barcos que quiera, de 1 a 10 de largo; cada uno puede tener
    un número y tamaño de barcos distinto. El rival solo ve cuántas casillas te quedan a flote.
- Los barcos **pueden ir pegados** (solo no se pueden solapar); por eso al hundir un barco **no se revela el agua de alrededor**.
  Si aciertas **repites turno**.
- Al terminar, el resultado muestra **los dos tableros finales**: dónde estaba cada barco y todos los disparos (agua, tocado, hundido).
  En online el del rival sale de su flota revelada y verificada.
- Colocación tocando el tablero (vista previa verde/roja), `R`/clic derecho/botón para girar, «Aleatorio» y «Vaciar».
- **Contra la máquina** (disparos medios para hundir una flota, medidos con `node tests/battleship_ai_test.mjs`):

  | Nivel | Estrategia | Disparos medios | Multiplicador |
  |---|---|---|---|
  | 🌱 Fácil | al azar, remata a veces | ~66 | ×1 |
  | ⚔️ Normal | busca al azar, remata siempre | ~60 | ×1,5 |
  | 🔥 Difícil | damero según el barco más pequeño | ~49 | ×2,2 |
  | 💀 Maestro | mapa de probabilidad de todas las flotas posibles | ~45 | ×3 |

- **Online con verificación anti-trampas**: cada jugador guarda su propio tablero. Al pulsar «Listo» envía un **compromiso SHA-256**
  de su flota con una sal secreta; al acabar la partida ambos revelan flota y sal, y cada navegador comprueba que coincide con el
  compromiso y con todas las respuestas («agua», «tocado», «hundido») que dio el rival. Si no, el resultado lo avisa.

### Vestíbulo online compartido

`src/games/shared/online.js` (`Nexus.games.OnlineLobby`) da a cualquier juego por turnos el vestíbulo completo: crear sala pública o
privada, unirse con código, enlace (`#/game/<juego>/<CÓDIGO>`) o buscador, sala con «¡Listo!» y revancha, y aviso si el rival se
va. Lo usan Ajedrez y Hundir la flota sobre la misma red de `src/core/net.js` que Pong.
- **Fichas de jugador** (`src/games/shared/players.js`, `Nexus.games.players`): en las salas de espera de todos los juegos online
  (1 contra 1, mesas de cartas y parchís, Pong) y durante la partida cada jugador se ve con su **fondo de perfil**, su icono con
  **marco**, su **título** y su **puesto en el ranking de ese juego** (🥇🥈🥉 / #N). El puesto lo calcula cada navegador con el
  ranking descargado y el id de la cuenta (no se puede falsear); si aún no ha llegado se usa el que envía el jugador.
  `P.paint()` repinta las tarjetas del juego sin reiniciar las animaciones del fondo.
- **Tiempo por disparo online**: 35 s por disparo (se reinicia con cada disparo); al agotarse se dispara al azar a una casilla sin tocar.

## Billar

Billar americano a la **bola 8** (`src/games/billiards/logic.js` + `game.js`), en la colección «Deportes».

- **Modos**: contra la máquina (4 niveles), **online 1 contra 1** (vestíbulo compartido, 60 s por tiro) y **práctica** (mete las 15
  bolas en el menor número de tiros). Las partidas contra la CPU y de práctica se guardan y se recuperan al volver.
- **Física propia** con paso fijo de 1/480 s (determinista): rozamiento de rodadura, choques elásticos entre bolas, bandas como
  segmentos con los labios de las troneras y **efecto** en la blanca: alto (sigue), bajo (retrocede) y lateral (cambia la salida
  de la banda). Mesa de 1000 × 500 (proporción 2:1), bolas de radio 11 y 6 troneras.
- **Reglas** (simplificadas de la WPA): saque desde detrás de la línea con bola en mano (el saque sale ×1,4 más fuerte con la
  misma barra); mesa abierta tras el saque; la primera bola metida sin falta decide lisas o rayadas; sigues mientras metas de las
  tuyas; con tu grupo limpio juega la 8 y hay que **cantar la tronera** (tocándola en la mesa; si no, cuenta la que marca la guía).
  **Faltas** (bola en mano para el rival en cualquier sitio; si la blanca entra en el saque, detrás de la línea de saque): blanca
  dentro, no tocar nada, tocar primero una que no es tuya o que ninguna bola toque banda tras el golpe. Pierdes si metes la 8 antes
  de tiempo, con falta o en otra tronera; si entra en el saque, vuelve a su sitio. Mientras ruedan, mantener pulsado acelera ×3.
- **Controles**: ratón para apuntar, arrastrar hacia atrás y soltar para tirar (o barra de fuerza y botón «Tirar»), botones ◀ ▶
  para afinar, bola de efecto en el panel y teclado (← → apuntar, Mayús fino, ↑ ↓ fuerza, espacio tirar). En móvil se apunta
  arrastrando el dedo, la mesa se gira en vertical y la fuerza y «Tirar» flotan sobre la mesa. Guía con bola fantasma y salida de
  la bola objetivo; en ⚙️ se elige guía larga (también la salida de la blanca y el rebote) o corta.
- **CPU**: busca tiros directos (bola → tronera) con camino libre, calcula la fuerza y, desde Normal, **simula** los mejores
  candidatos con la propia física y descarta los que fallan o hacen falta. Con bola en mano coloca la blanca detrás de la bola
  fantasma. Si no hay tiro, juega una seguridad que no sea falta. Medido con `node tests/billiards_test.mjs` (CPU contra CPU):

  | Nivel | Juego | Bolas por tiro | Multiplicador |
  |---|---|---|---|
  | 🌱 Fácil | apunta a ojo, error grande | ~0,25 | ×1 |
  | 🎯 Normal | simula 8 tiros, error medio | ~0,45 | ×1,6 |
  | 🔥 Difícil | simula 18 tiros con fuerza y efecto | ~0,6 | ×2,5 |
  | 💀 Maestro | simula 28 y juega la posición para la siguiente | ~0,75 | ×4 |

- **Online**: el anfitrión elige la semilla del rack (el mismo en los dos navegadores) y quién rompe (se alterna en la revancha).
  Quien tira manda el golpe y los dos lo ven rodar a la vez; al pararse, quien tiró manda posiciones y estado, que el otro adopta.
  Se ve cómo apunta y coloca la blanca el rival. Si se agota el tiempo: bola en mano para el rival.
- **Logros** (14): ganar en cada nivel, saque con 2 bolas, 3 bolas de un tiro, meter por banda, racha de 5, **tacada limpia**
  (7 bolas y la 8 en un turno), ganar sin faltas, mesa limpia en ≤ 30 tiros de práctica y los de online.

## Futbolín

Futbolín español **modelo Tsunami** (`src/games/foosball/logic.js` + `game.js`), en la colección «Deportes».

- **Alineación** por equipo, como en la Tsunami: **portero, 2 defensas, 5 medios y 3 delanteros** en 8 barras
  (portero · defensa · delantera rival · medios · medios rivales · delantera · defensa rival · portero rival). Campo de 1000 × 560,
  portería de 150, bola de radio 9, esquinas achaflanadas y rampas junto a las bandas, a los lados del portero y detrás de él.
- **Modos**: contra la máquina (4 niveles), **2 jugadores** en el mismo dispositivo y **online 1 contra 1 en tiempo real**.
  Partido a 3, 5 o 7 goles (⚙️ del juego; online lo elige el anfitrión en la sala). Los partidos contra la CPU y a dos se pausan
  (P o Esc) y se guardan al salir.
- **Física propia** con paso fijo de 1/600 s (determinista): rozamiento, rebotes en bandas, hoyos suaves delante de cada barra
  (la bola lenta se queda a tiro), pies como cajas que giran con la barra y transmiten su velocidad. **Chut**: mantener carga
  (las figuras van hacia atrás), soltar golpea con la fuerza cargada; mover la barra al golpear cruza el tiro. Al chutar, las barras
  propias de delante se apartan solas. **Levantar** las figuras deja pasar la bola. La bola parada donde nadie llega vuelve al
  centro (saque neutral); tras un gol saca quien lo recibe.
- **Controles**: se maneja **una barra cada vez**, la que está bajo el ratón o el dedo (con teclado, la que tiene la bola delante, o
  la elegida con 1-4: portero, defensas, medios, delanteros); las demás se quedan donde se dejaron. Clic mantenido = cargar y
  chutar (sólo esa barra); clic derecho, Mayús, A o «⤴» = **levantar o bajar** esa barra, que se queda levantada aunque se pase a
  otra (chutar con ella la baja; cambiar de barra mientras se carga la suelta sin chutar). La barra activa brilla y su empuñadura
  lleva un marco amarillo; las levantadas, «⤴». A dos: **amarillo** W/S + D chuta + A levanta + 1-4; **azul** ↑/↓ + ← chuta + →
  levanta + 7-0 (en pantalla táctil, cada uno sobre la barra que quiere en su mitad). La CPU sigue moviendo todas sus barras a la
  vez. En móvil el campo se gira en vertical (tu portería abajo) y «Chutar» y «⤴» flotan.
- **Aspecto Tsunami**: mueble negro con esquinas cromadas y marcadores de bolas, campo blanco brillante con tiras LED azules,
  porterías iluminadas, varillas cromadas con topes negros y figuras de plástico **amarillo flúor** y **azul**, bola roja.
- **CPU**: anticipa dónde llegará la bola a la siguiente barra propia (con rebotes), con retraso de reacción y error según el
  nivel; tapa los tiros que vienen hacia su portería, aparta las figuras si la bola queda detrás, apunta lejos del portero y cruza
  el tiro en Difícil y Maestro. Medido con CPU contra CPU (`node tests/foosball_test.mjs`): Maestro gana a Fácil casi siempre.

  | Nivel | Juego | Multiplicador |
  |---|---|---|
  | 🌱 Fácil | barras lentas, reacciona tarde y chuta flojo | ×1 |
  | 🎯 Normal | anticipa la bola y chuta hacia la portería | ×1,6 |
  | 🔥 Difícil | rápido, preciso, tiros cruzados | ×2,5 |
  | 💀 Maestro | casi sin retraso, tira a la escuadra contraria al portero | ×4 |

- **Online**: el anfitrión (equipo 0) simula el partido y manda una foto del estado 30 veces por segundo (bola, barras, giro,
  marcador y sonidos); el invitado (equipo 1) manda su mando con la misma frecuencia (y al momento al chutar o levantar), mueve sus
  barras en local sin esperar y ve el campo **reflejado**, atacando también hacia la derecha. Goles y final van por el canal fiable.
- **Puntuación**: ganar = (600 + 150 × goles a favor + 100 × goles que le faltaron al rival) × nivel (online ×2); perder = 60 × goles.
- **Logros** (13): ganar en cada nivel, **portería a cero**, **goleada** (4 de diferencia), **remontada** (tras ir 2 abajo),
  **golazo** (chut fortísimo), **portero goleador**, partido a dos y los de online (jugar, ganar y 10 victorias).

## Vóley Playa

Vóley playa **1 contra 1 visto de lado** (`src/games/volleyball/`), en la colección «Deportes». Juega **el Nexito de cada uno con lo
que lleva puesto** (sombrero, accesorio y ropa).

- **Archivos**: `logic.js` (física, reglas y CPU, sin pantalla), `scene.js` (la playa y el balón), `nexito.js` (los Nexitos: ropa y
  animación) y `game.js` (menús, mandos, online). Tres capas: fondo en canvas, Nexitos en SVG (`Nexus.ui.nexito`, así cualquier
  prenda del catálogo o del panel vale sin tocar el juego) y balón con efectos en canvas.
- **Modos**: contra la máquina (4 niveles, ×1 / ×1,6 / ×2,5 / ×4), **2 jugadores** en el mismo dispositivo y **online**. A 7, 11 o 15
  puntos con 2 de ventaja. Los partidos contra la CPU y a dos se pausan (P o Esc) y se guardan al salir.
- **Reglas**: hasta 3 toques por campo; saca quien gana el punto (saltar la lanza al aire; si no, sale sola a los 10 s). Las mallas de
  los lados devuelven el balón. A partir de 6 toques, el peloteo se acelera poco a poco.
- **Golpes**: el balón sale en la dirección del cuerpo al balón y correr lo empuja. **Remate**: en el aire, empujando hacia la red y con el
  balón por encima de la cinta; siempre pasa la red y sale más picado cuanto más adelantado esté. Un remate recibido empuja hacia atrás.
- **Controles**: ← → / A D y ↑ / W / espacio; táctil, ◀ ▶ y ▲. A dos: izquierda A D W, derecha ← → ↑.
- **Móvil**: se juega en **horizontal**, con la pista a pantalla completa. En vertical, al empezar se pide girarlo (donde el navegador deja,
  un botón lo gira solo) y el partido espera; al girarlo, cuenta atrás. Online, el saque espera hasta 25 s por partido a quien lo tenga en vertical.
- **Online**: el anfitrión simula y manda una foto 30 veces por segundo con el último mando del invitado que tenía. El invitado vuelve a
  aplicar encima sus mandos posteriores (la lógica es determinista), así su Nexito responde al momento; las correcciones se reparten en
  unos fotogramas. El conjunto de cada Nexito se manda al empezar (`{t:'L'}`), limpio de todo lo que no sea un id de cosmético.
- **Ajustes** (⚙️): puntos, playa (automática según la hora, día, atardecer o noche) y marca de caída. **Logros**: 14.
- `arcade.pet()` (games/sdk.js) da a los juegos el Nexito del jugador: `{ name, outfit }`.

## Ping Pong

Tenis de mesa en **3D contra la máquina** (`src/games/pingpong/logic.js` + `game.js`), en la colección **«Deportes»** (🏅, junto
al futbolín y el billar).

- **Física** en metros con mesa reglamentaria (2,74 × 1,525 m, red de 15,25 cm): gravedad, efecto (liftado y cortado) que curva
  la bola y cambia el bote, red, toque de red en el saque (se repite) y doble bote. Paso fijo de 1/240 s.
- **Control**: la pala sigue al **ratón o al dedo** (en táctil, un poco por encima para verla) a la profundidad a la que llegará
  la bola; la dirección sale de dónde la toca la pala y la **fuerza y el efecto, del barrido** al golpear (arriba = liftado,
  abajo = cortado; bola alta + barrido fuerte = **remate**). Teclado: flechas/WASD, espacio o clic para sacar, P/Esc pausa.
- **Reglas**: juegos a 11 (o 21) con 2 de diferencia, **dos saques cada uno** y uno cada uno desde 10 iguales; al mejor de 1, 3 o 5
  juegos (en el engranaje del juego). El saque debe botar en tu campo y luego en el del rival.
- **CPU** en 4 niveles (Fácil, Normal, Difícil, Maestro): reacción, velocidad, precisión, potencia, ángulo y fallos no forzados.
  Medido con CPU contra CPU (`node tests/pingpong_test.mjs`): Maestro gana a Fácil siempre y Difícil a Normal.
- **Cámara** detrás del jugador, mesa en vertical en el móvil; grada, marcador LED, red, sombras, estela y chispas. Guía de
  destino sólo en Fácil y Normal. El marcador se guarda al salir y se recupera al volver.
- **Puntuación**: ganar = (400 + 25 × puntos + 150 × juegos) × nivel (×1 / ×1,6 / ×2,5 / ×4); perder = 15 × puntos × nivel.
- **Logros** (10): primera victoria, ganar en Normal, Difícil y Maestro, **ace**, **peloteo de 15**, **5 remates**, juego
  **en blanco**, **remontada** (desde 5 abajo) y 10 victorias.

## Damas

Damas españolas (`src/games/checkers/engine.js` + `game.js`) en la colección «Tablero y estrategia», junto al ajedrez.

- **Reglas**: tablero 8×8 con 12 fichas por bando; empiezan las blancas. Las fichas avanzan en diagonal y sólo capturan hacia
  delante; al llegar al fondo **coronan**. Las **damas vuelan** (varias casillas, también al capturar). **Captura obligatoria**
  con la **ley de cantidad** (la jugada que más piezas come) y la **de calidad** (a igualdad, con dama y comiendo más damas). Las
  piezas comidas se retiran al acabar la jugada y no se pueden saltar dos veces.
- **Fin**: gana quien deja al rival sin piezas o sin jugadas. Tablas por acuerdo, por triple repetición o tras 50 jugadas sólo
  de damas sin capturas.
- **Modos**: contra la máquina (Fácil, Normal, Difícil y Maestro; eliges blancas, negras o al azar), **online 1 contra 1** con
  el mismo vestíbulo que el ajedrez y **2 jugadores** en el mismo dispositivo (no cuenta para estadísticas).
- **IA** en un Web Worker: búsqueda alfa-beta con profundización iterativa, extensión de capturas, ordenación por historia y
  límite de tiempo (250 ms a 2 s). Medido con `node tests/checkers_test.mjs`: cada nivel gana al anterior.
- **Interfaz**: toca la pieza y el destino (en capturas múltiples, el destino final o cada salto). Se marcan las piezas obligadas
  a capturar, los destinos, los saltos y las piezas que se van a comer; animación salto a salto; deshacer, girar el tablero,
  ofrecer tablas y rendirse; anotación de jugadas («22-18», «22x15x8»). Ajustes: mostrar jugadas legales y numerar las casillas.
  La partida contra la CPU o a dos se guarda al salir.
- **Puntuación**: ganar = (1000 + 12 × jugadas por debajo de 50 + 40 × piezas propias) × nivel (×1 / ×1,6 / ×2,5 / ×4, online ×2);
  tablas = 300; perder = 40 + 10 × piezas comidas.
- **Logros** (11): primera victoria, ganar en Normal, Difícil y Maestro, **coronar**, **captura triple**, **3 damas a la vez**,
  **ganar sin perder ni una pieza**, jugar y ganar online y 10 victorias.

## Fútbol chapas

Fútbol de chapas por turnos (`src/games/chapas/logic.js` + `game.js`), en la colección **«Deportes»**. Diseño propio: seis
equipos inventados (Rayo Neón, Fénix Rojo, Marea Azul, Robles CF, Luna Negra y Sol Naciente) con su escudo dibujado en la chapa.

- **Reglas**: cada equipo tiene 5 chapas (portero, dos defensas, medio y delantero). En tu turno lanzas **una**; cuando todo se
  para, juega el rival (marcar no da otro tiro), salvo que haya **pase**. Es gol cuando el balón cruza entero la línea; tras el gol
  se recoloca todo y saca quien lo ha recibido. Las chapas no pueden entrar en las porterías. Gana quien llega antes a 2, 3 o 5 goles.
- **Pases**: si el balón, golpeado por una chapa tuya en ese tiro, llega a **otra** chapa tuya, se le queda pegado como a un imán
  (`magnet` en `logic.js`) y vuelves a lanzar. La chapa que lo tiene lo lleva por delante de donde apunta (`heldBall`; si ahí no cabe,
  se queda donde estaba). Hay **3 pases por jugada** (`MAX_PASSES`): al hacer el tercero juega el rival y el contador (`st.passes`)
  vuelve a cero, igual que con un tiro sin pase, un gol o al acabarse el tiempo. En las chapas rivales el balón rebota.
- **Balón muerto**: si se queda parado sobre la línea de gol o encajado en un córner (las chapas no llegan), `freeBall` lo saca al campo.
- **Física** en un campo de 1000 × 600 con paso fijo de 1/300 s (determinista): choques elásticos con masas (el balón pesa menos
  y sale más rápido), rozamiento distinto para chapas y balón, vallas y postes como segmentos y una red que amortigua.
- **Control**: arrastra una de tus chapas hacia atrás, como un tirachinas, y suelta (la flecha cambia de verde a rojo con la
  fuerza). Guía hasta el primer choque y salida del balón (ajuste). Teclado: 1–5 o Tab eligen chapa, ← → apuntan (Mayús: fino),
  ↑ ↓ fuerza, espacio lanza. Mientras ruedan, mantener pulsado acelera. La guía marca la chapa tuya a la que llegaría el pase.
- **Pantalla**: `scene.js` pinta el estadio (gradas, vallas luminosas, césped, porterías) una vez por tamaño, y las chapas y el balón;
  el lienzo crece con más grada para llenar su hueco. En el móvil (`.fc-full`) el juego **ocupa toda la pantalla sin desplazarse**:
  marcador arriba, campo (en vertical, girado) y barra con el turno, rendirse, ajustes y menú. Junto al borde de la pantalla hace
  falta menos arrastre para la fuerza máxima.
- **Modos**: contra la máquina (Fácil, Normal, Difícil y Maestro), **online 1 contra 1** (20 s por tiro; quien lanza manda el tiro,
  los dos lo simulan y luego se fijan las posiciones redondeadas) y **2 jugadores** en el mismo dispositivo. La partida contra la CPU
  o a dos se guarda al salir.
- **CPU**: prueba tiros a puerta, pases, despejes, empujones y coberturas simulando cada uno; Difícil descarta los que fallan con un
  poco de error y mira qué tiro deja cada pase, y Maestro mira además la mejor respuesta del rival. Medido con `node tests/chapas_test.mjs`: cada nivel gana al anterior.
- **Puntuación**: ganar = (800 + 200 × goles + 150 × goles que le faltaron al rival + 10 × tiros por debajo de 40) × nivel
  (×1 / ×1,6 / ×2,5 / ×4, online ×2); perder = (40 + 120 × goles) × nivel.
- **Logros** (13): ganar en cada nivel, **portería a cero**, **gol desde tu campo**, **gol al rebote**, **asistencia**, **tiqui-taca** (gol tras dos pases), **remontada** (tras ir 2
  abajo), jugar y ganar online y 10 victorias.

## Bolos

Bolos de 10 cuadros en 3D (`src/games/bowling/logic.js` + `game.js`), en la colección **«Deportes»**.

- **Física** en metros con la pista reglamentaria (1,054 m de ancho, 18,29 m hasta el bolo 1, canales, tablas laterales y foso),
  bola de 6,5 kg y bolos en triángulo, con paso fijo de 1/400 s (determinista). La bola derrapa en el aceite y **engancha** en los
  últimos metros según su efecto; los bolos que salen despedidos caen y tumban a otros, rebotan en las tablas y se van al foso.
  Una bola en el canal ya no toca nada.
- **Puntuación oficial**: pleno (X), semipleno (/), cuadros abiertos y décimo cuadro con tercera bola; hoja de puntuación con el
  acumulado de cada cuadro y detección de **splits** (bolo 1 caído y bolos separados).
- **Control**: arrastra la bola a los lados para elegir el sitio, toca la pista para apuntar y elige el **efecto** con la barra;
  lanza **deslizando la bola hacia arriba** (la velocidad del gesto es la fuerza) o manteniendo **«Lanzar»** (o la barra
  espaciadora) y soltando con la fuerza de la barra. Teclado: ← → sitio, ↑ ↓ puntería, Q E efecto. La cámara sigue a la bola
  hasta los bolos; mantener pulsado acelera. Guía del recorrido (ajuste: hasta el aceite, hasta los bolos o sin guía).
- **Modos**: **solo** (cuenta como victoria a partir de 120), contra la máquina (Fácil, Normal, Difícil y Maestro: la CPU prueba
  tiradas a la bolsa o a los bolos que quedan y tira con más o menos error), **de 2 a 4 jugadores** en el mismo dispositivo y
  **online 1 contra 1** (40 s por tirada; quien tira manda el lanzamiento, los dos lo simulan y luego se fija el resultado).
  La partida (menos la online) se guarda al salir.
- **Puntuación del juego**: los puntos de la partida (0–300). Medido con `node tests/bowling_test.mjs`: Fácil hace unos 130 de
  media y Maestro más de 200.
- **Logros** (13): pleno, turkey (3 seguidos), 150, 200, partida perfecta (300), sin cuadros abiertos, split convertido, ganar a
  la máquina, en Difícil y en Maestro, jugar y ganar online y 10 victorias.

## Parchís

Parchís de reglamento clásico español (`src/games/parchis/logic.js` + `game.js`), en la colección «Tablero y estrategia».

- **Tableros**: de **4 colores** (68 casillas) o de **6 colores** (102 casillas), dibujados en SVG con la misma geometría:
  17 casillas por brazo, 3 carriles por brazo, pasillo de 7 casillas y meta central. Colores: amarillo, azul, rojo, verde y, en el
  de 6, morado y naranja. Salida del color *c* en 17*c* + 5, entrada al pasillo en 17*c* y seguros en 17*k*, 17*k* + 5 y 17*k* + 12.
- **Reglas**: con un **5** se saca ficha (obligatorio si se puede; si la salida tiene dos fichas y alguna es rival, se come la
  última que llegó). El **6** repite y, sin fichas en casa, vale **7**; con un 6 hay que abrir barrera; **tres 6** seguidos devuelven
  a casa la última ficha movida. **Comer** premia con 20 casillas y llegar a la **meta** (cuenta exacta) con 10, para la ficha que se
  quiera. **Barreras** de dos fichas del mismo color que nadie cruza; máximo dos fichas por casilla; en los **seguros** no se come.
  Gana quien mete antes sus cuatro fichas.
- **Dos dados** (opción contra la máquina y del anfitrión online): cada dado se juega por separado y en el orden que se quiera
  (una ficha puede usar los dos, en dos tramos). Se sale con un **5** o con dos dados que **suman 5** (1+4, 2+3; gasta los dos;
  obligatorio); con dobles 5 salen dos. Los **dobles** repiten y, si tienes barrera, el primer movimiento debe abrirla (sin volver
  a formarla con las mismas fichas); **tres dobles** seguidos devuelven a casa la última ficha movida. Hay que usar **los dos
  dados** si se puede; si sólo cabe uno, **el mayor**. El 6 no vale 7. Los premios (+20, +10) se cuentan al acabar los dos dados.
  La tirada inicial suma los dos dados. En pantalla: los dos dados en la barra (el usado se apaga; tocar uno elige con cuál
  mover), destinos marcados con el dado (+3, +5, 1+4) y teclas A / B. Online, 35 s por turno.
- **Contra la máquina**: eliges tablero, **tu color**, de 1 a 5 rivales (bots con los colores que quedan, al azar) y nivel. Se
  guarda y se recupera al volver.

  | Nivel | Juego | Multiplicador |
  |---|---|---|
  | 🌱 Fácil | mueve casi al azar | ×1 |
  | 🎯 Normal | come, se protege en seguros y busca la meta (con algo de error) | ×1,5 |
  | 🔥 Difícil | evalúa la posición tras cada jugada: avance propio, riesgo de cada ficha (probabilidad de que la coman en la siguiente vuelta) y avance del rival que va primero | ×2,2 |

- **Online** (2 a 6 jugadores, vestíbulo de las mesas de cartas): el anfitrión elige tablero de 4 o de 6 y **activa o desactiva
  los bots**. En la sala cada jugador **elige su color** y se lo queda **el primero que lo elige** (el anfitrión decide el orden en
  que llegan las peticiones; tocar tu color lo suelta). Al empezar, quien no eligió recibe uno al azar y los **bots se reparten al
  azar los colores restantes**. El anfitrión lleva la partida (`TableSession`) y manda el estado a todos; 25 s por turno (al
  agotarse juega el bot) y quien se va o no responde tres veces es sustituido por un bot.
- **Controles**: «Tirar» (o espacio/Intro) y tocar la ficha o su destino (o teclas 1-4, o Intro sobre la ficha enfocada). Las
  fichas que pueden mover se iluminan y sus destinos se marcan siempre (en rojo si comen); en pantallas pequeñas basta tocar cerca; si sólo hay un movimiento posible se hace solo (⚙️ del juego). Las fichas avanzan casilla
  a casilla y la comida vuelve a casa por el aire. En ⚙️ también hay **bots rápidos**.
- **Logros** (12): ganar en cada nivel, ganar a 6, comer una y cinco fichas en una partida, ganar sin que te coman, ganar antes de
  que ningún rival meta ficha, tres 6 seguidos, jugar y ganar online y 10 victorias.

## Arquitectura y pruebas (migración por capas)

La web está migrando a la arquitectura por capas de la auditoría (cliente MVC, Edge, Core sin URL pública, dominio
puro y repositorios NoSQL sobre el repositorio privado). Se hace por fases; cada una deja la web funcionando.

| Fase | Estado | Qué deja |
| --- | --- | --- |
| 0 · Preparación | Hecha | Reloj y azar inyectables, contrato de la API, prueba de capas, CI |
| 1 · Dominio compartido | Hecha | Reglas en `packages/domain` (Worker y web), servidor de desarrollo; sin backend «Local» en el navegador |
| 2 · Repositorios | Hecha | `DocumentStore` + unidad de trabajo (un commit por operación), ranking por juego, iconos sólo en la base de datos |
| 3 · Edge | Hecha | Web y `/app` en Cloudflare Pages (mismo origen), Core sin ruta pública, cookie `HttpOnly`, anti-CSRF, Turnstile, errores opacos, CSP, sitio minificado |
| 4 · Servidor autoritativo | Hecha | `game.start` / `game.finish` validados (modo «sólo registrar»), logros contra el catálogo, se retira `PUT /api/data` |
| 5a · Datos | Hecha | `players/<id>/` con documentos versionados (`_v`), índice de nombres y migración (sola o desde el panel) |
| 5b · Cliente MVC | Hecha | Módulos ES con una entrada (`src/main.js`) y sin global, modelo (almacenes) y controladores, juegos como *plugins* con su contexto y su código bajo demanda |
| 5c · Panel MVC | Hecha | Interfaz del panel (`nexus-admin/public/js`) en módulos ES por capas: modelo con almacenes, controladores (navegación, pendientes, acciones de administración) y una vista por página; pruebas de capas y de la interfaz en el navegador |

**Reloj y azar.** La lógica de negocio pide la hora y los números aleatorios a `Nexus.clock` (web, `src/core/clock.js`)
y a `clockNow()` / `SYS.random()` (Worker). Las pruebas los fijan: en la web con
`window.NEXUS_TEST_CLOCK = { at: '2026-12-02T10:00:00', seed: 7 }` (en Python, `fixed_clock(page)` de `tests/helpers.py`)
y en el Worker con `setSystem({ now, random })`.

**Contrato de la API.** `packages/contracts/api.mjs` describe cada ruta pública (petición y respuesta) con el validador
sin dependencias de `packages/contracts/schema.mjs`. `node tests/contract_test.mjs` recorre todas las rutas contra el
Worker y falla si alguna no cumple o si aparece una ruta nueva sin contrato.

**Capas.** `node tests/architecture_test.mjs` comprueba las reglas de dependencia (core no usa servicios ni interfaz,
servicios no usan la interfaz, un juego no usa otro ni ve los servicios, las fichas de juego son sólo datos, nadie
escribe `window.Nexus`…). Las violaciones antiguas están en `tests/architecture-baseline.json`:
la prueba falla si aparece una nueva; cuando se arregla una, `--update` la quita de la lista.

**Dominio.** `packages/domain/` tiene las reglas de negocio puras (cuentas, XP y niveles, misiones, Rombos, ruletas, control
de lo que manda el cliente, logros y resumen del ranking), sin dependencias: la hora, el azar y el catálogo llegan por
parámetro. El Worker las importa; la web las carga desde `src/core/domain.js`, que se genera con
`node tools/build/domain-bundle.mjs` (sin lo que sólo usa el servidor; CI comprueba que está al día). Pruebas unitarias:
`node tests/domain_test.mjs`.

**Cliente MVC (fase 5b).** La web son módulos ES con un único punto de entrada, `src/main.js`, que es la raíz de
composición: importa las capas en orden y arranca la interfaz (`app.js → boot`). No hay ningún objeto global: el registro
`Nexus` (`src/core/namespace.js`) se importa donde hace falta (con `window.NEXUS_DEBUG = true`, que ponen las pruebas, se
expone como `window.Nexus` y se trae el código de todos los juegos antes de arrancar; `window.NEXUS_LAZY = true` deja
la carga bajo demanda, como en uso normal).
- **Modelo** (`src/model/`): almacenes observables (`createStore`: `get()`, `subscribe()` y `apply(evento)`, de sólo lectura
  por fuera). `Nexus.model.session` (cuenta y estado del guardado), `progress` (nivel y XP) y `wallet` (Rombos). Los
  rellenan los controladores; las vistas los leen y se suscriben (la tarjeta de la cuenta y la barra superior ya lo hacen).
- **Controladores** (`src/controllers/`): `session` (entrar, registrarse, recuperar, cerrar sesión; pasa al modelo lo que
  cambia en los servicios) y `game` (abre y cierra una partida: trae el código del juego, abre el billete en el servidor,
  monta el juego con su contexto y al salir suelta sus suscripciones).
- **Juegos como *plugins*** (`src/games/sdk.js`): cada juego tiene una **ficha** (`games/<juego>/meta.js`: datos del
  catálogo y sus logros; siempre cargada) y su **código** (`game.js`, que exporta `definePlugin({ id: (raíz, ctx) => … })`
  y se descarga al abrirlo con `import()`: cada juego es un trozo aparte del sitio y la portada no descarga ninguno).
  El juego no ve servicios, almacenes, la red ni la API: sólo su contexto `arcade` (`finish`, `stats`, `settings`,
  `player`, `audio`, `on`, `local`…). La prueba de capas lo exige (R10–R12).
- Pendiente para más adelante: que las páginas (`src/ui/pages/`) lean del modelo en vez de los servicios, igual que ya
  hace la tarjeta de la cuenta.

**Almacén de documentos.** `packages/storage/` es el puerto `DocumentStore` (base de datos NoSQL de documentos JSON
versionada como Git: `head`, `list`, `read`, `commit`) con sus adaptadores: `GitHubDocumentStore` (Worker, Git Data API) y
`MemoryDocumentStore` (pruebas); el panel tiene el suyo sobre la copia local. Encima, `UnitOfWork`: una operación lee en una
versión, acumula lo que escribe y lo guarda en **un commit**; si alguien se adelantó, se rehace encima o se repite la
operación. El ranking está repartido en `leaderboard/profiles/<trozo>.json` y `leaderboard/games/<juego>.json`. La suite de
contrato (`packages/storage/contract.mjs`) la pasan los tres almacenes: `node tests/storage_test.mjs` (memoria y GitHub
emulado) y las pruebas del panel (archivos). La lista de iconos de perfil sólo está en la base de datos (`avatars/catalog.json`).

**Servidor autoritativo.** `packages/domain/progress.mjs` (`finishGame`) es la regla de «terminar partida» que aplican el
servidor (la verdad) y la web (respuesta inmediata). `packages/domain/results.mjs` valida cada resultado (una política por
juego): reglas duras siempre (forma, rangos, tope de XP, billete de su cuenta y de un solo uso) y avisos de plausibilidad
(duración frente al tiempo real, puntos por segundo) que de momento sólo se anotan y se ven en la ficha del panel; con la
variable `RESULTS = "enforce"` del Core también recortan. `packages/domain/catalog.mjs` (juegos y logros, con su rareza) lo
genera `node tools/build/web-catalog.mjs` desde la web: el servidor sólo acepta logros que existen.

**Puerta pública (Edge).** La web y sus comandos comparten origen en Cloudflare Pages: `/app/*` lo atiende
`packages/edge` (Pages Functions), que comprueba origen, token anti-CSRF, sesión (cookie `HttpOnly`), límites, Turnstile y el
esquema de cada comando (`packages/contracts/app.mjs`) y lo pasa al Core por Service Binding. El Core (`backend/worker.js`)
no tiene dirección pública. El sitio se publica empaquetado y minificado (`tools/build/site.mjs`) con las cabeceras de `_headers`.

**CI.** `.github/workflows/ci.yml` pasa las pruebas en cada push (`tools/ci/node-tests.sh` y `tools/ci/e2e-tests.sh`).
`deploy.yml` repite las de Node antes de desplegar: si fallan, no se publica ni la web ni el Worker.

### Estilos con Bootstrap

La web y el panel usan **Bootstrap 5.3 (sólo el CSS**, sin su JavaScript: ventanas, avisos y menús siguen siendo
código propio). Está copiado en `assets/css/vendor/bootstrap.min.css` con su licencia MIT al lado, así que no hace
falta CDN ni `npm install`. `assets/css/bootstrap-theme.css` le pone los colores y medidas de Nexus a través de sus
variables `--bs-*` (`data-bs-theme="dark"` en `<html>`) y neutraliza el *reboot* de Bootstrap para que el aspecto sea
el de siempre. El marcado usa sus componentes y utilidades: `btn`, `modal`/`modal-dialog`/`modal-content`, `toast`,
`form-control`, `form-label`, `form-switch`, `btn-group`, `nav-pills`, `badge`, `alert`, `table`, `d-flex`, `gap-*`,
`text-body-secondary`… Algunas clases propias se mantienen como gancho para el código y las pruebas (`tab`, `switch`,
`chip`, `field-error`, `form-error`, `empty-state`). Lo que Bootstrap no cubre (tableros y lienzos de los juegos,
animaciones, la portada, la barra lateral, Nexito…) sigue en las hojas propias. En las páginas, la maquetación
(flex, rejilla, alineación, márgenes y rellenos de 4/8/16/24/48 px, pesos de letra, posiciones…) va en utilidades de Bootstrap
en el propio marcado, y cada clase propia guarda en su hoja sólo lo que Bootstrap no tiene (medidas propias, degradados,
sombras, animaciones). Los paneles son `card card-body` (como un bloque normal: `.card:where(.card-body)`), las barras de
progreso `progress` + `progress-bar` y el texto para lectores de pantalla `visually-hidden`. Si cambias una utilidad por
CSS propio, recuerda que las utilidades llevan `!important`. Los juegos siguen la misma regla: sus menús, barras y
paneles usan utilidades y componentes de Bootstrap (los selectores de modo son `btn-group segmented` con botones `btn`),
y en sus hojas (`assets/css/games/`) queda lo que es solo del juego: tableros, lienzos, cartas, fichas y animaciones. Las
propiedades que el JavaScript de un juego cambia en `el.style` no se pasan a utilidades, para no pelearse con su
`!important`.

## Administración: sólo en el panel de escritorio

La web **no tiene panel de administración** (ni rutas `/api/admin/*` en el Worker). Todo se gestiona con el **panel de
escritorio** `nexus-admin`, que va aparte de la web: se ejecuta en el ordenador del administrador sobre una copia local
(git clone) del repo de datos, usa el mismo `backend/worker.js` (export `localAdmin`) y sube cada cambio con `git push`.
Ver el README de `nexus-admin`. Desde ahí se puede:

- **Resumen**: cuentas, suspendidas, partidas, % de victorias, XP, nivel medio, logros, pop-ups sin leer, juegos más jugados y
  top de XP.
- **Jugadores**: tabla con búsqueda, filtros y orden, y la **ficha** de cada cuenta (alta, último acceso, progreso, estadísticas
  por juego, últimas partidas, Rombos, cosméticos, racha de Nexito, pop-ups y sus archivos JSON).
- **Suspender / reactivar** (1, 3, 7 o 30 días o indefinida, con motivo: se cierran sus sesiones) y **eliminar** cuentas.
- **Pop-ups** a una cuenta, a varias o a todas (aviso, importante o urgente); se ve si se leyeron y los pendientes se retiran.
- **Mantenimiento**: pantalla fija para todas las cuentas con tu mensaje. Las cuentas de `ADMIN_USERS` ven sólo una franja.
- **Cosméticos** e **iconos de perfil** (base de datos), **registro** de acciones y **sincronización** con GitHub.

Las cuentas administradoras siguen definiéndose con `ADMIN_USERS` en el Worker (no se pueden suspender ni borrar y no ven la
pantalla de mantenimiento). El *secret* `ADMIN_KEY` ya no se usa. Los datos de administración viven en `admin.json` del repo de
datos.

## Launcher

La interfaz funciona como un launcher de juegos:

- **Barra lateral** con «Mi biblioteca» agrupada por colecciones plegables (Clásicos, Cartas, Retos mentales, Tablero y
  estrategia) y tus favoritos arriba. Se pliega a iconos (Ctrl + B) y en móvil es un cajón.
- **Barra superior**: buscador global (atajo `/`), botón de **Retos de hoy** con el número de retos pendientes y su lista,
  y nivel con anillo de XP.
- **Inicio**: carrusel de destacados (seguir jugando, reto pendiente, online, sin estrenar), retos de hoy, filas desplazables
  de portadas (seguir jugando, favoritos, sin estrenar), colecciones, logros y actividad.
- **Ficha de juego** (`#/info/<id>`): portada, jugar, modos con tus récords, tus números, logros del juego, últimas partidas
  y más juegos de su colección.
- Colecciones y retos diarios en `src/games/collections.js`; piezas comunes (portadas, filas, barra superior) en `src/ui/launcher.js`.

## Puzles: Sudoku, Acróstico, Sopa de letras, Conexiones y 2048

Los cinco comparten una base (`src/games/shared/puzzle.js`): menú de modos, reloj, pausa, **partida guardada para continuar**,
**reto diario** generado con una semilla de la fecha (el mismo para todos ese día, con racha) y registro de resultados.

- **Sudoku** — fácil (40 números), medio (32), difícil (27), experto (~24) y sudoku diario. Se generan al momento y siempre
  tienen **solución única** (se comprueba con un resolvedor). Notas, deshacer, pistas, resaltado de fila/columna/caja y de
  números iguales; con 3 errores se pierde. Teclado: 1–9, flechas, N (notas), Retroceso, Ctrl+Z.
- **Acróstico** (antes Crucigrama; el id sigue siendo `crossword`) — **20 líneas paralelas**, cada una con su definición, y una columna que las cruza
  y esconde una **frase de 20 letras**. Cada línea se comprueba al escribir la última letra: bien, queda fija y **regala letras** a otras líneas donde encajan
  (4 en Fácil, 3 en Medio y Diario, 2 en Difícil; quedan fijas y nunca pasan de media palabra); mal, en rojo y cuenta un fallo. La
  frase se puede adivinar en vertical antes de tiempo (puntos extra). Fácil (una letra puesta por línea; al fallar señala cuáles), Medio, Difícil
  (tema oculto hasta la línea 10) y Diario (sólo frases y palabras F y M). `logic.js` reparte y comprueba; `bank.js` guarda 140 frases
  (`tema|frase|pista`, 20 letras justas) y 729 palabras propias (`respuesta|definición`, de 4 a 9 letras), a las que se suman las del Pasapalabra:
  1.567 en juego. En pantalla (`assets/css/games/crossword.css`) sólo se desplazan las líneas.
- **Sopa de letras** — 24 temas. Fácil 10×10 (→ ↓), medio 12×12 (+ diagonales), difícil 14×14 (8 direcciones, también al revés)
  y sopa diaria. Arrastrar o tocar primera y última letra; cada palabra aparece una sola vez.
- **Conexiones** — un solitario de temas: 49 cartas de **7 colecciones secretas de 7**, en 4 montones y un mazo que se repasa sin límite. Una carta en
  un hueco vacío abre colección; encima (o sobre otra carta de un montón) sólo valen las de su tema, y si no lo son cuesta un fallo. Con 7, la
  colección se descarta. Se pierde sin fallos o **sin espacio** (nada encaja y no quedan «Deshacer»). Fácil (4 huecos, 7 fallos, el tema se ve
  con 2 cartas), Medio (3 huecos, 5 fallos, tema con 4), Difícil (3 huecos, 4 fallos, tema al completarla) y Diario (sólo colecciones F y M).
  `logic.js` son las reglas puras con su solucionador (todo reparto se puede ganar; también da las pistas y detecta la falta de espacio) y
  `bank.js`, las 231 colecciones (F/M/D). Para añadir una: `familias|nombre|palabras|vetadas`; dos con familia o palabra en común nunca salen
  juntas, así que cada carta tiene un solo sitio posible.
- **2048** — clásico 4×4, grande 5×5 (meta 4096), contrarreloj de 3 minutos y reto diario (misma secuencia de fichas para todos,
  150 movimientos). Deslizar o flechas/WASD, animaciones y 3 «deshacer» en los modos sin tiempo.
- **2048**: la victoria se registra en cuanto llegas al objetivo; puedes seguir en modo infinito (el final cuenta como puntuación).
- **Sudoku, pantalla** (`assets/css/games/sudoku.css`): el tablero ocupa todo el alto y los números se miden con él (71 % de la casilla);
  las 81 casillas son siempre iguales, lleven número, notas o nada. En el móvil y en ventanas estrechas llena la pantalla sin
  desplazar: barra (navegación, nivel, tiempo, errores, ajustes y pausa), tablero, una fila con los nueve números y herramientas. El botón de notas se rellena en dorado y dice «SÍ» cuando está puesto.
- **Navegación en juegos a pantalla completa** (Sudoku, Chapas y Vóley en el móvil): un botón ☰ con `data-nav-open` abre la barra lateral como cajón
  encima del juego (`Nexus.ui.sidebar.openOver()`), a cualquier ancho.
- **Sudoku**: ⚙️ «Comprobar al terminar» (sin marcar errores al momento ni límite de 3; al llenar el tablero se señalan los fallos).
- **Solitario**: puntuación de Windows (−20 por vuelta desde la cuarta en robar 3, −2 cada 10 s, −15 por deshacer), modos **Vegas**
  (robar 1 y 3), subida automática segura (⚙️), «Terminar» en cuanto todo está boca arriba y aviso cuando no quedan movimientos.

## Juegos de cartas: Brisca, Guiñote y Chinchón

Baraja española de 40 cartas (sin ochos, nueves ni comodines), dibujada en SVG propio. Los tres se juegan **contra la máquina**
(bots en los demás asientos) u **online** en mesas de varios jugadores.

- **Brisca** (sólo 1 contra 1): 3 cartas en mano, triunfo por la muestra, orden As-3-Rey-Caballo-Sota-7…2 y valores 11/10/4/3/2.
  Sin obligación de asistir. Cambio del 7 de triunfo (o del 2 si la muestra es baja) al salir mientras quede mazo. Gana quien pase
  de 60 de 120; a 60, empate.
- **Guiñote** (sólo 4 jugadores, **2 parejas: 2 contra 2**; el compañero se sienta enfrente): 6 cartas, orden As-3-Rey-Sota-Caballo-7…2,
  valores 11/10/4/3/2 y 10 de últimas. Cantes de 20 y las 40 (Rey + Sota) tras ganar una baza (uno por baza, también en el
  arrastre); cambio del 7 de triunfo por la muestra (si vale puntos) tras ganar baza mientras queda mazo; **arrastre** al acabarse
  el mazo (asistir y montar; si no, fallar con un triunfo que gane; si gana el compañero, basta con asistir).
  **Malas y buenas** (a 101): los primeros 50 puntos son malas y, al pasarlas, se cuentan las buenas; gana quien pasa de 50 buenas.
  El marcador se actualiza en vivo con cada baza y cada cante. La primera mano (idas) se juega entera (si las dos parejas pasan,
  gana la que más tiene; a igualdad, la de las últimas); si nadie llega se juegan **vueltas**, en las que gana al instante la
  primera pareja que sobrepasa el límite.
- **Ordenar la mano** (Brisca y Guiñote): arrastra las cartas para colocarlas donde quieras o usa «Por palo» / «Por valor».
- **Chinchón** (2 a 4 jugadores): 7 cartas, robar del mazo o del descarte y descartar. Grupos de 3–4 iguales y escaleras de 3+ del
  mismo palo (el 7 enlaza con la sota). Se cierra con 5 o menos sin combinar; −10 si se cierra con todo combinado; 7 seguidas del
  mismo palo = **chinchón** y gana la partida. Quien pasa de 100 queda eliminado. La mesa ordena sola tus combinaciones.
  Si en 40 turnos por jugador nadie cierra, la ronda es nula y se reparte de nuevo.

- **Parejas en el Guiñote online**: el anfitrión las elige en la sala tocando ⇄ en un jugador y luego en otro para
  intercambiarlos (también con los bots), o con «🔀 Parejas al azar». Los invitados ven las parejas en vivo; juegan alternos
  (Pareja A, B, A, B), así que cada uno queda enfrente de su compañero.

**Online**: `src/games/cardgames/table.js` monta una mesa **multiasiento** sobre la misma red de `src/core/net.js` (la sala ahora
admite hasta 8 invitados; `RoomHost({ maxPlayers })`). El anfitrión crea la mesa (pública o privada, con código, enlace o buscador
que muestra la ocupación «2/4»), ve los asientos, y al pulsar **Empezar** los huecos libres los ocupa un bot y la sala se cierra
a nuevos jugadores. El navegador del anfitrión es la autoridad: baraja, valida cada jugada y manda a cada jugador **sólo su vista**
(nunca las cartas de los demás). Si un invitado se va, un bot ocupa su sitio y la partida sigue; si se va el anfitrión, la mesa
se cierra. Al acabar, todos vuelven a la mesa para jugar otra.

Las reglas son módulos puros (`rules-tricks.js` para Brisca y Guiñote, `rules-chinchon.js`) con la misma interfaz
(`setup / validate / apply / step / view / bot / turn`) y se prueban con `node tests/cardgames_rules_test.mjs`, que juega cientos de
partidas completas entre bots.
- **Tiempo de turno online** (todas las mesas, también Póker y Mentiroso): 30 s por decisión (25 s en Póker), con barra en el asiento
  que juega. Al agotarse se juega solo (en Póker pasa o se retira; en el resto, la jugada del bot). Tres turnos seguidos sin jugar:
  le sustituye un bot y la mesa sigue. Contra la CPU no hay límite.
- **Brisca**: mano a mano o **2 contra 2** (mesa de 4), partido **al mejor de 3 manos** y puntos ocultos durante la mano (⚙️
  «Marcador visible» para aprender).
- **Guiñote**: para salir hacen falta **30 de cartas** (sin cantes; si las dos parejas los tienen, deciden las últimas); en las
  vueltas se declara **«¡Fuera!»** (mal declarado, se pierde; los bots lo hacen solos); se juega a **cotos** (3 partidas) y, con ⚙️
  «Canta la pareja», también canta el compañero de quien gana la baza.
- **Chinchón, aspecto** (`assets/css/games/card-table.css`): baraja ilustrada propia (`cardgames/spanish.js`: pintas, figuras y comodín en SVG; la usan
  los juegos con `rich: true`), mano en abanico, rivales arriba con sus cartas asomando y tapete con mazo, montón y hueco de cerrar (igual que el botón
  «Cerrar»). Las tarjetas llevan icono con marco, fondo, título y puntos con barra hasta el límite. El marcador es una suma: un sumando por ronda, la
  raya y el total. Por debajo de 1180 px (o ventana más alta que ancha) va a pantalla completa sin desplazar nada; 🏆 abre el marcador y ☰, la navegación.
- **Brisca, Guiñote y Mentiroso, aspecto**: comparten la mesa del Chinchón (`SKIN[id].full` en `table.js` → clase `cg-full`): misma baraja ilustrada,
  tarjetas y pantalla completa, con tapete propio (azul, granate y violeta: `--f1/--f2/--f3`). Mazo con la muestra debajo y baza en abanico; por parejas,
  cada tarjeta dice «Compañero» o «Rival». En Mentiroso la mano va agrupada por números y `fitGroups()` busca el mayor tamaño de carta con el que cabe entera.
- **Chinchón**: dos barajas + 2 comodines (82 cartas; cada carta exactamente 2 veces, la segunda copia con sufijo «z»). Mano en el
  orden que quiera el jugador (arrastrar u «Ordenar» puntual, sin agrupar solo); la carta robada sale resaltada, se ven las 3 últimas del
  montón y si cada rival robó del mazo o del montón. Cierres: normal (una carta suelta ≤ 5), −10 (7 combinadas), −25 (8 combinadas,
  sin descartar) y ¡chinchón! (gana la partida). Tras un cierre normal los demás ligan (eligiendo carta y combinación, o «Ligar todo»);
  en −10, −25 y chinchón no. Marcador como suma por rondas. Se juega a **100 o 50** (opción de mesa en local y online; quien llega al
  límite queda eliminado). Sin mazo, el montón se da la vuelta empezando por la primera carta que se tiró.
- Opciones de mesa genéricas: `rules.options` (las elige el anfitrión en la sala o el jugador en «Contra la máquina»; llegan a
  `rules.setup(n, names, kinds, opts)`).
- **Póker**: de 2 a 6 asientos, apuesta libre con barra, orden de muestra en el showdown (se puede tirar sin enseñar), ciegas de torneo
  rápido, lento o fijas (⚙️), fichas delante de cada asiento y resumen de la calle.
- **Mentiroso**: ventana de acusación para todos tras cada jugada, no se abre con números muertos, variantes «mismo o siguiente» y
  «ascendente» (⚙️), cartas que dicen la verdad resaltadas y aviso de «vas a mentir».

## Póker, Mentiroso y Solitario

- **Póker** (Texas Hold'em sin límite, **baraja francesa**, 2 a 4 jugadores, contra bots u online): 1000 fichas para cada uno,
  ciegas 10/20 que suben cada 6 manos, botón rotatorio (en mano a mano el botón pone la ciega pequeña y habla primero antes del flop).
  Pasar, igualar, subir (mínimo la última subida; botones de mínimo, ½ bote, bote y all-in) o retirarse. **Botes secundarios** con
  all-in, reparto en empates y showdown con las cartas a la vista en cada asiento. Quien se queda sin fichas queda eliminado; contra la
  máquina, si te quedas sin fichas la partida acaba. Los bots calculan su probabilidad de ganar (Monte Carlo) contra las pot odds y
  farolean de vez en cuando. Reglas en `src/games/cardgames/rules-poker.js`.
- **Mentiroso** (baraja española, 2 a 4 jugadores, contra bots u online): se reparte todo; quien junta los cuatro de un número los
  descarta. Quien abre pone de 1 a 4 cartas boca abajo y dice un número; los demás tienen que poner cartas «de ese número», sea verdad
  o no. En tu turno puedes acusar («**¡Mentiroso!**»: se levantan las últimas cartas; si mentía se lleva el montón, si no, te lo
  llevas tú y abre él), jugar o pasar (si todos pasan, el montón se retira). Gana el primero sin cartas si el siguiente no le pilla.
  Tocas las cartas para elegirlas. Los bots cuentan lo que tienen y lo que ya ha salido para saber cuándo una jugada es imposible.
  Reglas en `src/games/cardgames/rules-mentiroso.js`.
- **Solitario** (Klondike, baraja francesa, un jugador): **robar 1**, **robar 3** y **solitario diario** (el mismo reparto para todos).
  Toca una carta para mandarla sola a su mejor sitio o **arrástrala** (también pilas). Deshacer (`Ctrl+Z`), pista (`H`), robar
  (`Espacio`) y «⚡ Terminar» cuando todo está a la vista. Puntuación clásica (+5/+10/−15/−100) con bonus de tiempo; partida guardada
  para continuar. En `src/games/solitaire/game.js`.
- Baraja francesa en `src/games/cardgames/french.js` (cartas `S/H/D/C` + número; la mesa común las dibuja junto a las españolas).

## Estructura

```
index.html    carga config.js y src/main.js (un módulo ES)
package.json  sólo { "type": "module" } (sin dependencias)
assets/
  css/        vendor/bootstrap.min.css (Bootstrap 5.3, sólo CSS, licencia MIT al lado) · bootstrap-theme.css (Bootstrap con el aspecto de Nexus)
              base · layout · components · pages · games/{minesweeper,wordle,pasapalabra,arcade,tetris,pacman,snake,pong,
              online,chess,battleship,cards,puzzles,solitaire} · icons · avatars · library · rewards · achievements · pet
  data/       words-es.js (diccionario)
  avatars/    manifest.js (catálogo) · una carpeta de PNG por colección
src/
  main.js     entrada única (raíz de composición) · app.js arranque de la interfaz
  core/       namespace (registro), utils, events, storage, hash, schema, audio, backend (servidor), net (multijugador P2P)
  services/   settings, users, avatars, progress, achievements, rewards (Rombos, misiones, temporada, tienda), pet (Nexito), leaderboard, notices
  model/      store.js (almacén observable) · stores.js (session, progress, wallet)
  controllers/ session.js · game-session.js
  ui/         icons, avatar, avatar-picker, toast, celebrate, art, nexito, modal, fx, particles, components, sidebar, nav-icons (iconos de la barra: uno por sección, categoría y juego), router, auth, pages/*
  games/      sdk.js (contrato y contexto) · registry.js · catalog.js (fichas + import() de cada juego) · collections.js
              <juego>/meta.js (ficha y logros) + <juego>/game.js (código, bajo demanda)
              minesweeper/ · wordle/{dictionary,phrases,game}.js
              pasapalabra/{bank,game}.js
              shared/kit.js (canvas, bucle, táctil) · shared/{arcade-frame,arcade-art}.js (Pacman y Snake) · shared/online.js (vestíbulo online) · shared/players.js (fichas de jugador)
              tetris/ · pacman/ · snake/ · pong/ · chess/{engine,game}.js · battleship/
              cardgames/{core,rules-tricks,rules-chinchon,table,games}.js
              shared/puzzle.js · sudoku/ · crossword/ · wordsearch/ · connections/{bank,game}.js · g2048/
backend/      el Core: Cloudflare Worker sin ruta pública (API sobre el repo privado de GitHub) + README de despliegue
functions/    Cloudflare Pages Functions: /app/* → el Edge (packages/edge)
packages/     domain (reglas) · contracts (API interna y pública) · storage (DocumentStore) · edge (puerta pública)
_headers      cabeceras de seguridad del sitio (CSP…)
config.js     ajustes del sitio (Turnstile, textos legales, multijugador)
tests/        pruebas E2E (Playwright) y prueba del Worker (Node)
tools/        avatars/export.mjs (prepara los PNG de avatar y sincroniza la lista con el Worker) · avatars/prompts-recompensas.md
```

## Añadir un juego

1. Crea la **ficha** `src/games/<id>/meta.js` (sólo datos, sin imports):
   `export const meta = { id, name, emoji, accent, tagline, description, tags, modes, metrics }` y
   `export function achievements(A) { return [ … ]; }` con sus logros (`A.counter(…)` para los de contador).
2. Crea el **código** `src/games/<id>/game.js`: importa `{ arcade, definePlugin }` de `../sdk.js` (y lo que use de
   `../shared/`) y termina con `export default definePlugin({ <id>: (raíz, ctx) => new MiJuego(raíz) })`. La instancia
   tiene `destroy()`.
3. Al terminar una partida llama a `arcade.finish({ game, mode, won, score, time })` y muestra
   `Nexus.ui.modal.resultModal(...)`. Ajustes, sonidos, eventos y partidas guardadas también van por `arcade`.
4. Añade la pareja a `src/games/catalog.js` (`[ficha, () => import('./<id>/game.js')]`) y ejecuta
   `node tools/build/web-catalog.mjs` (el servidor necesita saber que existe y qué logros tiene). Aparece solo en
   biblioteca, menú lateral, estadísticas, logros y rankings.

## Datos y privacidad

- Con backend: cuentas y progreso en un repo **privado** de GitHub (contraseñas con PBKDF2-SHA256, 100.000 iteraciones y sal; el token de
  GitHub sólo existe como *secret* del Worker). Sesión de 30 días firmada con HMAC.
- En el navegador se guarda la sesión, una caché de tus datos y la partida en curso (`localStorage`, prefijo `nexus:v2:`).
- Cerrar sesión borra la sesión y la caché; la cuenta sólo se elimina desde Perfil → «Eliminar cuenta».

## Pruebas

```
pip install playwright && playwright install chromium
python3 tests/e2e_smoke.py        # flujo completo + capturas (y un juego que se descarga al abrirlo)
python3 tests/e2e_plugins.py      # fase 5b: cada juego se descarga al abrirlo y se monta, sin precarga
node tests/model_test.mjs         # fase 5b: almacenes del modelo y contrato de los juegos (sdk)
python3 tests/e2e_accounts.py     # registro/login, sesión, partidas persistentes, ranking, borrar cuenta
python3 tests/e2e_legal.py        # privacidad y términos (registro, páginas, aviso único), Ajustes y menús
python3 tests/e2e_packs.py        # paquetes: tapados hasta revelarlos (+25), foto o degradado, orden, cuenta atrás, compra, pagar sólo lo que falta, móvil y servidor
python3 tests/e2e_rankings.py     # rankings: podio (avatar grande, título, rango, marca), tabla, top de cada juego, barra de categorías y móvil
python3 tests/e2e_rewards.py      # Rombos, misiones (reclamar, 3 cambios, comunidad por etapas), tienda, cosméticos, escaleras, secretos, celebraciones
python3 tests/e2e_logros_db.py    # logros del panel: cambios sobre los del código, desactivados, reglas nuevas y recompensa a medida
python3 tests/e2e_pet.py          # Nexito: la racha cuenta al entrar, rotura, hitos, logros secretos, limpieza de datos antiguos, migración, interfaz
python3 tests/e2e_minesweeper.py
python3 tests/e2e_pasapalabra.py  # rosco diario, dificultades, marca de tiempo, persistencia y migración
python3 tests/e2e_wordle_phrase.py  # Frase del día: frase oculta, letras reveladas, 6 intentos, logros
node tests/wordle_phrases_test.mjs  # valida que todas las frases se pueden resolver
node tests/pasapalabra_bank_test.mjs  # valida el banco de definiciones
python3 tests/e2e_arcade.py       # Tetris, Pacman y Snake
python3 tests/e2e_pong.py         # Pong: CPU y online entre navegadores (P2P, retransmisión, sala llena, abandono…)
python3 tests/e2e_turnbased.py    # Ajedrez y Hundir la flota: CPU y online (sincronía, tablas, revancha, anti-trampas, abandono)
python3 tests/e2e_chess_beta.py   # Modos BETA del ajedrez: códigos, casillas peligrosas y jugada recomendada (CPU y online)
python3 tests/e2e_cards.py        # Brisca, Guiñote y Chinchón: CPU y online con 2 y 3 navegadores + bot, sustitución, vuelta a la mesa
python3 tests/e2e_cards_more.py   # Póker y Mentiroso (CPU y online) y Solitario (tocar, arrastrar, deshacer, pista, terminar, diario)
python3 tests/e2e_mobile.py       # interfaz móvil: Buscaminas girado, Tetris, Pacman, Pasapalabra, mini-mapa de la flota, puzles
python3 tests/e2e_rules.py        # reglas reales: Tetris (guía, Sprint puro, T-Spin Mini, Perfect Clear), Pong, 2048, Pacman clásico
python3 tests/e2e_timers.py       # tiempo de turno online: cartas (jugada automática, bot tras 3), reloj de ajedrez, disparo automático
python3 tests/e2e_audit.py        # correcciones de la auditoría de juegos (fases 1 y 2)
                                  # (las tres anteriores arrancan brokers MQTT locales: tests/mqtt_test_broker.mjs; sin Internet)
python3 tests/e2e_relay.py        # online sólo por el retransmisor del Worker (brokers cortados y sin P2P): salas, parchís, futbolín
                                  # (arranca tests/relay_test_server.mjs, que ejecuta la clase NexusRelay real en Node)
node tests/chess_engine_test.mjs  # perft, reglas especiales, SAN, FEN y búsqueda del motor de ajedrez
node tests/battleship_ai_test.mjs # flotas válidas y fuerza de los 4 niveles de IA
node tests/billiards_test.mjs     # billar: rack, física determinista, faltas, la 8 y CPU contra CPU
python3 tests/e2e_billiards.py    # billar: CPU, bola en mano, ratón, guardado, victoria, práctica, online y móvil
node tests/foosball_test.mjs      # futbolín: alineación Tsunami, barras, chut, goles, saques, bandas y CPU contra CPU
python3 tests/e2e_foosball.py     # futbolín: CPU, ratón, pausa y guardado, victoria, 2 jugadores, online en tiempo real y móvil
node tests/pingpong_test.mjs      # ping pong: saque, red, fuera, turnos de saque, juegos y CPU contra CPU por niveles
python3 tests/e2e_pingpong.py     # ping pong: colección Deportes, menú, peloteo con el ratón, pausa y guardado, victoria, rendirse y móvil
node tests/volleyball_test.mjs    # vóley playa: saque, golpes, remate, red, tres toques, tanteo, determinismo y CPU contra CPU por niveles
python3 tests/e2e_volleyball.py   # vóley playa: Nexito con su ropa, CPU, guardado, victoria, 2 jugadores, online y móvil (girar, mandos)
node tests/checkers_test.mjs      # damas: movimientos, captura obligatoria, leyes de cantidad y calidad, damas voladoras, tablas e IA
python3 tests/e2e_checkers.py     # damas: CPU, captura obligatoria, coronar, victoria, rendirse, 2 jugadores, online y móvil
node tests/chapas_test.mjs        # chapas: alineación, goles, postes, paredes, saque, fin, determinismo y CPU contra CPU por niveles
python3 tests/e2e_chapas.py       # chapas: equipos, CPU arrastrando con el ratón, gol, victoria y logros, teclado, 2 jugadores, online y móvil
node tests/bowling_test.mjs       # bolos: puntuación, décimo cuadro, turnos, splits, física (canal, bolsa, determinismo) y CPU por niveles
python3 tests/e2e_bowling.py      # bolos: lanzar (botón, deslizar, teclado), hoja, final con récord y logros, CPU, 3 jugadores, online y móvil
node tests/parchis_test.mjs       # parchís: casillas, salida con 5, comer, seguros, barreras, 6 que vale 7, tres 6, meta y bots
python3 tests/e2e_parchis.py      # parchís: CPU en tablero de 6, guardado, victoria, sala online con colores y bots (3 navegadores) y móvil
python3 tests/e2e_puzzles.py      # Sudoku, Acróstico, Sopa, Conexiones y 2048: partidas con la interfaz, diarios, continuar, móvil
node tests/puzzles_logic_test.mjs # generadores: sudoku único, acrósticos válidos, sopas, conexiones sin ambigüedad, lógica de 2048
node tests/cardgames_rules_test.mjs # reglas de Brisca, Guiñote y Chinchón con cientos de partidas entre bots
node tests/cards_more_test.mjs     # Póker (manos, botes secundarios, partidas de bots), Mentiroso y lógica del Solitario
node tests/worker_test.mjs        # API del Worker contra un GitHub falso en memoria (incluye el control de Rombos, cosméticos y racha)
node tests/edge_test.mjs          # el Edge (/app/*) con el Core detrás: origen, anti-CSRF, cookies, esquemas, Turnstile, errores opacos
python3 tests/e2e_authority.py    # el servidor manda: trampas desde la consola sin efecto, partidas sin conexión, reinicio
node tools/build/web-catalog.mjs  # tras añadir juegos o logros: catálogo para el servidor (CI lo comprueba con --check)
node tools/cosmetics/db.mjs pull ../arcade-nexus-data   # copia de respaldo de los cosméticos desde la base de datos (+ bloque del Worker)
node tools/cosmetics/sync.mjs     # bloque de respaldo del Worker desde assets/cosmetics/catalog.js (--check sólo comprueba)
node tests/avatars_test.mjs       # catálogo de avatares, equivalencias, lista del Worker e imágenes (--strict: exige todas)
```

Las pruebas usan siempre el servidor de desarrollo (`tests/helpers.py` lo arranca y sirve desde él cada página, aunque la
prueba abra `file://…/index.html`): cada contexto del navegador tiene su propia base de datos en memoria. Con
`NEXUS_SITE=_site` prueban el sitio de producción ya construido (`node tools/build/site.mjs`), como hace la CI.

### Desarrollo en local

```
node tools/dev/server.mjs            # http://127.0.0.1:8787 (otro puerto: --port 9000)
```

Como Cloudflare Pages: sirve la web con las cabeceras de `_headers` y atiende `/app/*` con el Edge de verdad, que pasa los
comandos a `backend/worker.js` (el mismo que se despliega) con una base de datos en memoria que empieza con el catálogo de
respaldo de la web. `--site _site` sirve el sitio construido (`node tools/build/site.mjs`: un script minificado). No hay ninguna copia de las reglas del servidor en el navegador. Cuentas administradoras:
`Jefe` y `Admin`. Se pierde todo al cerrarlo.

Las fuentes (Bricolage Grotesque, Manrope) se cargan de Google Fonts; sin conexión se usan fuentes del sistema.
