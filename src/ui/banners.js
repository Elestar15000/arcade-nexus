/* ============================================================
   NEXUS ARCADE · ui/banners.js — Banners del carrusel de Inicio
   Los banners están en la BASE DE DATOS (banners/<id>.html|.css|
   .svg; los edita el panel de escritorio) y llegan con el catálogo
   (bundle.json). Sin base de datos se usan los de la web
   (assets/home/banners.js).
   · Marcadores {{…}}: datos que rellena la web al pintarlo.
   · Bloques {{#x}}…{{/x}} (si x) y {{^x}}…{{/x}} (si no x).
   · Un banner que usa datos de reto., juego. o ruleta. no se
     muestra cuando esos datos no existen (p. ej. sin reto pendiente).
   · El CSS se limita solo a su banner (.nh-bn-<id> delante).
   Lo usan home.js y el panel de escritorio (vista previa).
   ============================================================ */
import { Nexus } from '../core/namespace.js';
(function () {
    'use strict';

    /** Marcadores disponibles (los mismos que acepta el servidor: BANNER_KEYS en backend/worker.js). */
    const KEYS = [
        ['General', [
            ['saludo', 'Buenos días / tardes / noches'], ['jugador', 'Nombre del jugador'],
            ['decoracion', 'Fondo decorativo de barras y destellos (HTML)'], ['logo3d', 'Rombo Nexus en 3D (HTML)'],
            ['svg', 'El SVG de este banner (pestaña SVG)'], ['icono.play', 'Un icono de la web: icono.<nombre> (HTML)']]],
        ['Reto de hoy (si no hay reto pendiente, el banner no sale)', [
            ['reto.titulo', 'Título del reto'], ['reto.texto', 'Juego y descripción'], ['reto.nombre', 'Nombre del juego'],
            ['reto.emoji', 'Emoji del juego'], ['reto.enlace', 'Enlace para jugarlo (#/…)'], ['reto.ficha', 'Enlace a la ficha del juego']]],
        ['Último juego (o uno sin estrenar)', [
            ['juego.nombre', 'Nombre del juego'], ['juego.texto', 'Partidas y récord, o su descripción'], ['juego.emoji', 'Emoji'],
            ['juego.etiqueta', '«⏯️ Sigue jugando» o «✨ Sin estrenar»'], ['juego.boton', '«Continuar» o «Probarlo»'],
            ['juego.enlace', 'Enlace para jugarlo'], ['juego.ficha', 'Enlace a la ficha']]],
        ['Ruleta de la Tienda (la primera activa; si no hay, el banner no sale)', [
            ['ruleta.nombre', 'Nombre'], ['ruleta.descripcion', 'Descripción'], ['ruleta.texto', 'Frase lista: cómo girar o qué te tocó'],
            ['ruleta.coste', '«gratis» o «300 Rombos»'], ['ruleta.tiradas', 'Giros que te quedan'], ['ruleta.premios', 'Premios en fichas (HTML)'],
            ['ruleta.premio', 'Último premio que te tocó'], ['ruleta.boton', 'Texto del botón («🎡 Girar gratis»…)'], ['ruleta.termina', '«Termina en 3 días» (o vacío)']]]
    ];
    const FLAGS = [['ruleta.girada', 'ya has girado alguna vez'], ['ruleta.completada', 'no te quedan giros o ya tienes todos los premios'], ['ruleta.gratis', 'girar no cuesta Rombos']];
    const esc = (s) => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    /** Grupos de datos que usa una plantilla (reto, juego, ruleta). */
    const needs = (tpl) => ['reto', 'juego', 'ruleta'].filter((g) => new RegExp('\\{\\{\\s*[#^/]?\\s*' + g + '\\.').test(tpl));

    /**
     * Pinta una plantilla. ctx = { text: {clave: texto}, html: {clave: html}, flags: {clave: bool}, groups: {reto, juego, ruleta},
     * icon(nombre) → html }. Devuelve null si le faltan datos (el banner no se muestra).
     */
    function render(tpl, ctx) {
        tpl = String(tpl || '');
        if (/<script|<iframe|<object|<embed|\son[a-z]+\s*=|javascript:/i.test(tpl)) return null;
        const g = ctx.groups || {};
        if (needs(tpl).some((x) => !g[x])) return null;
        let out = tpl, prev;
        // Bloques: del más interior hacia fuera
        do {
            prev = out;
            out = out.replace(/\{\{\s*([#^])\s*([a-z.]+)\s*\}\}((?:(?!\{\{\s*[#^]\s*\2\s*\}\})[\s\S])*?)\{\{\s*\/\s*\2\s*\}\}/g, (m, op, k, inner) => ((op === '#') === !!(ctx.flags || {})[k] ? inner : ''));
        } while (out !== prev);
        return out.replace(/\{\{\s*([a-zA-Z0-9.:-]+)\s*\}\}/g, (m, k) => {
            if (/^icono\./.test(k)) return ctx.icon ? ctx.icon(k.slice(6)) : '';
            if (ctx.html && Object.prototype.hasOwnProperty.call(ctx.html, k)) return ctx.html[k];
            return esc(ctx.text && ctx.text[k] !== undefined ? ctx.text[k] : '');
        });
    }

    /** Limita el CSS de un banner a su contenedor: antepone el selector a cada regla (:scope = el propio banner). */
    function scopeCss(css, scope) {
        const body = String(css || '').replace(/\/\*[\s\S]*?\*\//g, '');
        if (/[<\\@]|javascript:|expression\(/i.test(body)) return '';
        return body.split('}').map((r) => r.trim()).filter((r) => r.includes('{')).map((r) => {
            const i = r.indexOf('{');
            const sels = r.slice(0, i).split(',').map((s) => s.trim()).filter(Boolean)
                .map((s) => (s.startsWith(':scope') ? scope + s.slice(6) : `${scope} ${s}`));
            return sels.length ? `${sels.join(', ')} {${r.slice(i + 1)}}` : '';
        }).filter(Boolean).join('\n');
    }

    Nexus.ui = Nexus.ui || {};
    Nexus.ui.banners = { KEYS, FLAGS, render, scopeCss, needs, esc };
})();
