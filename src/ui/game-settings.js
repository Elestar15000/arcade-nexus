/* ============================================================
   NEXUS ARCADE · ui/game-settings.js
   Ajustes propios de cada juego, dentro del juego: botón ⚙️ en
   su cabecera que abre un panel con sus opciones. (La página de
   Ajustes sólo tiene los ajustes generales.)
   ============================================================ */
import { Nexus } from '../core/namespace.js';
(function () {
    'use strict';

    const C = Nexus.ui.components;
    const S = () => Nexus.services.settings;
    const sw = (key, title, desc) => ({ type: 'switch', key, title, desc });
    const PUBLIC_ROOMS = sw('online.publicRooms', 'Salas públicas por defecto', 'Las salas que crees aparecerán en el buscador de partidas');

    const DEFS = {
        minesweeper: [sw('minesweeper.longPressFlag', 'Pulsación larga para poner bandera', 'En pantallas táctiles')],
        wordle: [
            sw('wordle.hardMode', 'Modo difícil', 'Debes usar todas las pistas reveladas en los siguientes intentos'),
            sw('wordle.colorblind', 'Alto contraste (daltonismo)', 'Naranja y azul en lugar de verde y amarillo')
        ],
        tetris: [sw('tetris.ghost', 'Pieza fantasma', 'Muestra dónde caerá la pieza')],
        snake: [sw('snake.grid', 'Mostrar cuadrícula', 'Ayuda a calcular distancias'), sw('snake.dpad', 'Cruceta en pantalla', 'En móvil, además de deslizar sobre el tablero')],
        pacman: [sw('pacman.dpad', 'Cruceta en pantalla', 'En móvil, además de deslizar sobre el tablero')],
        pong: [
            { type: 'choice', key: 'pong.target', title: 'Puntos para ganar', desc: 'Siempre con 2 de ventaja', options: [{ value: '7', label: '7' }, { value: '11', label: '11' }, { value: '21', label: '21' }] },
            sw('pong.shake', 'Sacudida de pantalla', 'En golpes fuertes, remates y puntos'),
            sw('pong.publicRooms', 'Salas públicas por defecto', 'Las salas que crees aparecerán en el buscador de partidas')
        ],
        pasapalabra: [sw('pasapalabra.contest', 'Modo Concurso', '180 s de reloj que se para mientras lees cada definición')],
        sudoku: [sw('sudoku.checkAtEnd', 'Comprobar al terminar', 'Sin marcar errores al momento ni límite de 3: se comprueba al llenar el tablero')],
        solitaire: [sw('solitaire.autoFound', 'Subida automática segura', 'Ases, doses y cartas que ya no hacen falta suben solas a la fundación')],
        mentiroso: [{ type: 'choice', key: 'mentiroso.variant', title: 'Variante', desc: 'Lo elige quien crea la mesa', options: [{ value: 'same', label: 'Mismo número' }, { value: 'next', label: 'Mismo o siguiente' }, { value: 'up', label: 'Ascendente' }] }],
        poker: [
            { type: 'choice', key: 'poker.blinds', title: 'Ciegas', desc: 'Lo elige quien crea la mesa', options: [{ value: 'fast', label: 'Torneo rápido' }, { value: 'slow', label: 'Torneo lento' }, { value: 'fixed', label: 'Fijas' }] },
            sw('poker.autoMuck', 'Tirar la mano perdedora', 'En el showdown, si no puedes ganar a lo enseñado, tiras sin mostrar')
        ],
        brisca: [sw('brisca.showScore', 'Marcador visible', 'Ver los puntos durante la mano (en la mesa real se cuentan de memoria)')],
        guinote: [sw('guinote.partnerCante', 'Canta la pareja', 'También puede cantar el compañero de quien gana la baza')],
        chess: [sw('chess.showLegal', 'Marcar jugadas legales', 'Al elegir una pieza se señalan sus casillas de destino'),
            { type: 'choice', key: 'chess.trainHint', title: 'Recomendación en Entrenamiento', desc: 'Jugadas futuras que comprueba la CPU antes de recomendarte una (sólo una opción activa)',
                options: [{ value: 'off', label: 'Apagada' }, { value: '3', label: '3' }, { value: '5', label: '5' }, { value: '8', label: '8' }] },
            Object.assign(sw('chess.betaDanger', '🧪 BETA · Casillas peligrosas', 'Punto rojo donde el rival podría capturar la pieza'), { beta: 'chess-danger' }),
            PUBLIC_ROOMS],
        battleship: [PUBLIC_ROOMS],
        parchis: [sw('parchis.autoMove', 'Mover solo si no hay elección', 'Si sólo una ficha puede mover, se mueve sola'), sw('parchis.fast', 'Partida rápida (×2)', 'Bots, pausas y movimientos más deprisa (también con el botón ⏩ de la partida)'), PUBLIC_ROOMS],
        foosball: [{ type: 'choice', key: 'foosball.goals', title: 'Goles para ganar', desc: 'Contra la máquina y a dos jugadores (online lo elige el anfitrión)', options: [{ value: '3', label: '3' }, { value: '5', label: '5' }, { value: '7', label: '7' }] }, PUBLIC_ROOMS],
        volleyball: [{ type: 'choice', key: 'volleyball.points', title: 'Puntos para ganar', desc: 'Contra la máquina y a dos jugadores, con 2 de ventaja (online lo elige el anfitrión)', options: [{ value: '7', label: '7' }, { value: '11', label: '11' }, { value: '15', label: '15' }] },
            { type: 'choice', key: 'volleyball.scene', title: 'Playa', desc: 'Automática: de día, al atardecer o de noche según la hora', options: [{ value: 'auto', label: 'Automática' }, { value: 'day', label: 'Día' }, { value: 'sunset', label: 'Atardecer' }, { value: 'night', label: 'Noche' }] },
            sw('volleyball.guide', 'Marca de caída', 'Un aro en la arena señala dónde va a caer la bola'), PUBLIC_ROOMS],
        checkers: [sw('checkers.showLegal', 'Marcar jugadas legales', 'Al elegir una pieza se señalan sus destinos (y cada salto de las capturas)'),
            sw('checkers.numbers', 'Números de casilla', 'Muestra la numeración 1–32 de la notación de las jugadas')],
        pingpong: [
            { type: 'choice', key: 'pingpong.games', title: 'Partido', desc: 'Un juego o al mejor de 3 o 5', options: [{ value: '1', label: '1 juego' }, { value: '3', label: 'Al mejor de 3' }, { value: '5', label: 'Al mejor de 5' }] },
            { type: 'choice', key: 'pingpong.points', title: 'Puntos por juego', desc: 'Siempre con 2 de ventaja', options: [{ value: '11', label: '11' }, { value: '21', label: '21' }] }
        ],
        bowling: [{ type: 'choice', key: 'bowling.guide', title: 'Guía de la bola', desc: 'El recorrido que hará tu bola (sin contar los bolos)', options: [{ value: 'short', label: 'Hasta el aceite' }, { value: 'full', label: 'Hasta los bolos' }, { value: 'off', label: 'Sin guía' }] }, PUBLIC_ROOMS],
        chapas: [
            { type: 'choice', key: 'chapas.goals', title: 'Goles para ganar', desc: 'Contra la máquina y a dos jugadores (online lo elige el anfitrión)', options: [{ value: '2', label: '2' }, { value: '3', label: '3' }, { value: '5', label: '5' }] },
            { type: 'choice', key: 'chapas.team', title: 'Tu equipo', desc: 'Colores y escudo de tus chapas', options: [{ value: 'rayo', label: 'Rayo Neón' }, { value: 'fenix', label: 'Fénix Rojo' }, { value: 'marea', label: 'Marea Azul' }, { value: 'robles', label: 'Robles CF' }, { value: 'luna', label: 'Luna Negra' }, { value: 'sol', label: 'Sol Naciente' }] },
            sw('chapas.guide', 'Guía de tiro', 'Línea hasta el primer choque y hacia dónde saldrá el balón'), PUBLIC_ROOMS],
        billiards: [sw('billiards.guide', 'Guía larga', 'Muestra hacia dónde saldrán la bola objetivo y la blanca, y el rebote en la banda'), PUBLIC_ROOMS]
    };

    function open(gameId) {
        const defs = (DEFS[gameId] || []).filter(d => !d.beta || S().betaUnlocked(d.beta)); if (!defs.length) return;
        const game = Nexus.games.registry.get(gameId);
        const body = document.createElement('div');
        body.className = 'game-settings';
        body.innerHTML = defs.map(d => d.type === 'switch' ? C.switchRow(d.key, d.title, d.desc) : C.choiceRow(d.key, d.title, d.desc, d.options)).join('')
            + `<p class="text-body-tertiary small">Sonido, tema y animaciones están en <a href="#/settings">Ajustes</a>.</p>`;
        const sync = () => {
            body.querySelectorAll('[data-setting]').forEach(i => { i.checked = !!S().get(i.dataset.setting); });
            body.querySelectorAll('[data-choice]').forEach(g => g.querySelectorAll('[data-value]').forEach(b => {
                const on = b.dataset.value === S().get(g.dataset.choice);
                b.classList.toggle('active', on); b.setAttribute('aria-checked', String(on));
            }));
        };
        body.addEventListener('change', (e) => { const t = e.target; if (t.dataset.setting) { S().set(t.dataset.setting, t.checked); Nexus.audio.play('click'); } });
        body.addEventListener('click', (e) => {
            const b = e.target.closest('[data-choice] [data-value]');
            if (b) { S().set(b.closest('[data-choice]').dataset.choice, b.dataset.value); sync(); Nexus.audio.play('click'); }
            if (e.target.closest('a[href="#/settings"]')) m.close();
        });
        sync();
        const m = Nexus.ui.modal.open({ title: `Ajustes · ${game ? game.name : ''}`, icon: '⚙️', className: 'modal-sm', body, actions: [{ label: 'Listo', kind: 'primary' }] });
        return m;
    }

    /** Añade el botón ⚙️ a los datos del juego (si tiene ajustes propios); ui/game-bar.js lo enseña en la barra superior. */
    function attach(root, gameId) {
        if (!DEFS[gameId]) return;
        const header = root.querySelector('.game-header');
        if (!header || header.querySelector('.game-settings-btn')) return;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'game-settings-btn';
        btn.title = 'Ajustes del juego';
        btn.setAttribute('aria-label', 'Ajustes del juego');
        btn.textContent = '⚙️';
        btn.addEventListener('click', (e) => { e.currentTarget.blur(); open(gameId); });
        const stats = header.querySelector('.game-header-stats');
        if (stats) stats.appendChild(btn); else header.appendChild(btn);
    }

    Nexus.ui.gameSettings = { open, attach, DEFS };
})();
