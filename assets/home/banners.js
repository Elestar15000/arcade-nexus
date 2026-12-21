/* ============================================================
   NEXUS ARCADE · assets/home/banners.js — BANNERS DE RESPALDO
   La fuente de los banners del carrusel de Inicio es la BASE DE
   DATOS (repo de datos: banners/index.json + banners/<id>.html|
   .css|.svg), que se edita en el panel de escritorio y llega con
   el catálogo. La web sólo usa estos sin servidor o hasta que
   llegan los de la base de datos; el panel los vuelca la primera
   vez. Marcadores {{…}}: ver src/ui/banners.js.
   ============================================================ */
window.NEXUS_BANNERS = [
    {
        id: 'news', on: true, svg: '',
        css: `.nh-title { font-size: clamp(1.7rem, 3vw, 2.3rem); }
.nh-news-chips { margin-bottom: 4px; }`,
        html: `{{decoracion}}
<div class="nh-slide-body">
    <span class="nh-badge">🎡 {{ruleta.nombre}}{{#ruleta.gratis}} · gratis{{/ruleta.gratis}}</span>
    <h2 class="nh-title">{{#ruleta.completada}}¡Ya es tuyo!{{/ruleta.completada}}{{^ruleta.completada}}¡Prueba suerte!{{/ruleta.completada}}</h2>
    <p class="nh-text">{{ruleta.texto}}</p>
    <div class="nh-news-chips">{{ruleta.premios}}</div>
    <div class="nh-acts"><a class="nh-cta" href="#/cosmetics" data-roulette>{{ruleta.boton}}</a></div>
</div>
<div class="nh-slide-art"><span class="nh-wheel" aria-hidden="true"><b></b><span>🎡</span><i></i></span></div>`
    },
    {
        id: 'brand', on: true, css: '', svg: '',
        html: `{{decoracion}}
<div class="nh-slide-body">
    <h2 class="nh-word"><span>Nexus</span><span class="y">Arcade</span></h2>
    <p class="nh-slogan">Muchos juegos. Un solo universo.</p>
    <a class="nh-cta" href="#/library">{{icono.play}} Explorar juegos</a>
</div>
<div class="nh-slide-art">{{logo3d}}</div>`
    },
    {
        id: 'reto', on: true, css: '', svg: '',
        html: `{{decoracion}}
<div class="nh-slide-body">
    <span class="nh-badge">📅 Reto de hoy</span>
    <h2 class="nh-title">{{reto.titulo}}</h2>
    <p class="nh-text">{{reto.texto}}</p>
    <div class="nh-acts"><a class="nh-cta" href="{{reto.enlace}}">{{icono.play}} Jugar el reto</a>
        <a class="nh-ghost" href="{{reto.ficha}}">Ficha del juego</a></div>
</div>
<div class="nh-slide-art"><span class="nh-gamegem" aria-hidden="true"><span>{{reto.emoji}}</span></span></div>`
    },
    {
        id: 'juego', on: true, css: '', svg: '',
        html: `{{decoracion}}
<div class="nh-slide-body">
    <span class="nh-badge">{{juego.etiqueta}}</span>
    <h2 class="nh-title">{{juego.nombre}}</h2>
    <p class="nh-text">{{juego.texto}}</p>
    <div class="nh-acts"><a class="nh-cta" href="{{juego.enlace}}">{{icono.play}} {{juego.boton}}</a>
        <a class="nh-ghost" href="{{juego.ficha}}">Ficha del juego</a></div>
</div>
<div class="nh-slide-art"><span class="nh-gamegem" aria-hidden="true"><span>{{juego.emoji}}</span></span></div>`
    }
];
