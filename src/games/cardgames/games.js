/* ============================================================
   NEXUS ARCADE · games/cardgames/games.js
   Brisca (1 contra 1), Guiñote (2 parejas, 4 jugadores) y
   Chinchón (2 a 4 jugadores) sobre la mesa común de table.js.
   ============================================================ */
import { Nexus } from '../../core/namespace.js';
import { arcade, definePlugin } from '../sdk.js';
import { cardCore } from './core.js';
import { cardRules } from './rules.js';
import { cards } from './table.js';
export default (function () {
    'use strict';

    const { esc } = Nexus.util;
    const K = cardCore;
    const R = cardRules;
    const { cardHtml, suitSvg, CardTableGame } = cards;
    const SUITW = K.SUIT_NAME;
    const act = (a) => `data-act='${esc(JSON.stringify(a))}'`;
    const iWon = (v) => !!v.over && v.over.winners.includes(v.me);

    // ── Común a los juegos de bazas ─────────────────────────
    function trickCenter(v, g) {
        const trick = v.trick.map(t => cardHtml(t.c, { rich: true, cls: 'cg-tc at-' + g.posOf(t.s) + (v.trickWinner === t.s ? ' win' : ''), attrs: `data-trick-seat="${t.s}"` })).join('');
        const stock = (v.deck > 0)
            ? `<div class="cg-stock">${v.muestra ? cardHtml(v.muestra, { rich: true, cls: 'cg-muestra' }) : ''}${v.deck > 1 ? `<span class="pc back cg-deck"><i></i><b>${v.deck - (v.muestra ? 1 : 0)}</b></span>` : ''}</div>`
            : `<div class="cg-stock empty"><span class="cg-trump-chip">${suitSvg(v.trump)} Triunfo: ${SUITW[v.trump]}</span></div>`;
        const chip = v.deck > 0 ? `<span class="cg-trump-chip">${suitSvg(v.trump)} ${SUITW[v.trump]}</span>` : '';
        return `<div class="cg-trickrow"><div class="cg-stockbox">${stock}${chip}</div><div class="cg-trick">${trick}</div></div>${v.arrastre && v.game === 'guinote' ? '<span class="cg-flag">⚠️ Arrastre</span>' : ''}`;
    }
    const trickHelpCommon = [
        'Se juega con la baraja española de 40 cartas. La carta vuelta bajo el mazo (la <b>muestra</b>) marca el palo de <b>triunfo</b>.',
        'Gana la baza la carta más alta del palo de salida, salvo que alguien eche triunfo: entonces gana el triunfo más alto.',
        'Tras cada baza, quien la gana roba primero y sale en la siguiente.'
    ];

    const IDLE = { handEnd: 'Fin de la mano', gameEnd: 'Fin de la partida', over: 'Fin' };
    /** Etiqueta de pareja en la tarjeta de cada jugador. */
    const teamTag = (v, i) => (v.teams ? `<span class="cg-pair p${'AB'[i % 2]}">${i === v.me ? `Pareja ${'AB'[i % 2]}` : i % 2 === v.me % 2 ? 'Compañero' : 'Rival'}</span>` : '');

    // ── Brisca ──────────────────────────────────────────────
    const brisca = {
        id: 'brisca', name: 'Brisca', title: 'BRISCA', emoji: '🂡', accent: '#f59e0b', rules: R.brisca,
        seats: { min: 2, max: 4, default: 2 }, teams: false, rich: true, showTitle: true, avSize: 'md', hero: ['c10', 'b11', 'o3', 'e12', 'o1'], seatTag: teamTag,
        // En la tarjeta, las bazas de la mano y un punto por cada mano ganada (al mejor de 3)
        seatPoints: (v, i) => { const sd = v.players[i].side; return `<span class="ch-pts"><b>${v.tricks[sd]}</b><small>${v.tricks[sd] === 1 ? 'baza' : 'bazas'}</small></span>
            <i class="cg-wins" title="Manos ganadas: ${v.games[sd]} de 2">${[0, 1].map(k => `<i class="${v.games[sd] > k ? 'on' : ''}"></i>`).join('')}</i>`; },
        info: (v) => { const m = v.players[v.me].side; return `Mano ${v.handNo} · vais ${v.games[m]}–${v.games[1 - m]}`.replace('vais', v.teams ? 'vais' : 'vas'); },
        idleText: (v) => IDLE[v.phase] || 'Baza terminada',
        tagline: 'El clásico de baraja española: mano a mano o por parejas, al mejor de 3.',
        cpuText: 'Mano a mano o 2 contra 2 con bots', seatsText: 'Mesa de 2 (mano a mano) o de 4 (por parejas: tu compañero enfrente).',
        help: [...trickHelpCommon,
            'Orden: As, Tres, Rey, Caballo, Sota, 7, 6, 5, 4, 2. Valen: As 11, Tres 10, Rey 4, Caballo 3, Sota 2 (120 en total).',
            'Aquí no hay obligación de asistir: puedes echar la carta que quieras.',
            'Si tienes el 7 de triunfo (o el 2 si la muestra es baja) puedes cambiarlo por la muestra cuando sales, hasta el último robo: mientras la muestra siga en la mesa, aunque ya no quede mazo encima.',
            'Gana la mano quien pase de 60 puntos (a 60 es empate y no cuenta). El partido es <b>al mejor de 3 manos</b>.',
            'Con 4 jugadores se juega <b>por parejas</b>: tu compañero se sienta enfrente y sumáis las bazas de los dos (sin obligación de asistir ni cantes).',
            'Como en la mesa, <b>los puntos no se ven</b> durante la mano: hay que contarlos. Con ⚙️ «Marcador visible» se muestran (para aprender).'],
        center: (v, g) => trickCenter(v, g) + briscaSummary(v, g),
        seatBadge: (v, i) => (v.teams ? `Pareja ${i % 2 === 0 ? 'A' : 'B'}${i !== v.me && i % 2 === v.me % 2 ? ' · compañero' : ''}` : `${v.tricks[v.players[i].side]} bazas`),
        scoreHtml: (v, g) => {
            const mine = v.players[v.me].side, sidesL = v.teams ? [mine, 1 - mine] : [v.me, 1 - v.me];
            const name = (sd) => (v.teams ? `Pareja ${sd === 0 ? 'A' : 'B'}${sd === mine ? ' (tú)' : ''}` : `${Nexus.ui.avatar.html(g.pub[sd].avatar)} ${esc(g.pub[sd].name)}`);
            return `<div class="cg-score2">${sidesL.map(sd => `
            <div class="cg-sc text-center ${sd === mine ? 'mine' : ''}"><span>${name(sd)}</span><b>${v.pts ? v.pts[sd] : '¿?'}</b><small>${v.tricks[sd]} bazas · ${v.games[sd]} ${v.games[sd] === 1 ? 'mano' : 'manos'}</small></div>`).join('')}</div>
            <div class="cg-trump-line">${suitSvg(v.trump)} Triunfo: <b>${SUITW[v.trump]}</b> · mazo ${v.deck} · mano ${v.handNo} (al mejor de 3)</div>
            ${v.pts ? `<div class="cg-bar overflow-hidden"><i style="width:${Math.min(100, v.pts[mine] / 1.2)}%"></i><em style="left:50%"></em></div>` : ''}
            <small class="cg-note">${v.hiddenScore ? 'Los puntos no se ven: cuenta tus bazas. Gana la mano quien pase de 60.' : 'Gana la mano quien pase de 60 de 120.'}</small>`;
        },
        pill: (v) => { const mine = v.players[v.me].side; return `🏆 ${v.games[mine]}–${v.games[1 - mine]}${v.pts ? ` · ${v.pts[mine]}–${v.pts[1 - mine]}` : ''}`; },
        result: (v) => { const mine = v.players[v.me].side; return ({ won: iWon(v), draw: v.over.draw, score: (v.pts ? v.pts[mine] : 0) * 10 + v.games[mine] * 300, extra: { pts: v.pts ? v.pts[mine] : 0, games: v.games[mine] },
            stats: [{ label: 'Manos', value: `${v.games[mine]} – ${v.games[1 - mine]}` }, { label: 'Última mano', value: v.pts ? `${v.pts[mine]} – ${v.pts[1 - mine]}` : '–' }, { label: 'Bazas', value: v.tricks[mine] }] }); }
    };

    function briscaSummary(v, g) {
        if (v.phase !== 'handEnd' || !v.lastHand) return '';
        const h = v.lastHand, mine = v.players[v.me].side;
        const name = (sd) => (v.teams ? `Pareja ${sd === 0 ? 'A' : 'B'}` : esc(g.pub[sd].name));
        return `<div class="cg-summary overflow-y-auto"><h4>Fin de la mano ${v.handNo}</h4>
            <p>${h.win < 0 ? 'Empate a 60: la mano no cuenta.' : `${name(h.win)} gana la mano con <b>${h.pts[h.win]}</b> puntos.`}</p>
            <p>Partido (al mejor de 3): <b>${h.games[mine]} – ${h.games[1 - mine]}</b></p></div>`;
    }

    // ── Guiñote ─────────────────────────────────────────────
    /** Malas y buenas: los 50 primeros puntos son malas; pasadas, se cuentan las buenas (gana quien pasa de 50 buenas). */
    const mb = (t, M = 50) => (t > M ? { k: 'buenas', n: t - M } : { k: 'malas', n: t });
    const mbText = (t) => { const x = mb(t); return `${x.n} ${x.k}`; };
    const mbBar = (t, M = 50) => `<span class="gu-bar" title="${esc(mbText(t))}">
        <i class="gu-m" style="width:${Math.min(t, M) / (2 * M) * 100}%"></i><i class="gu-b" style="width:${Math.max(0, Math.min(t - M, M)) / (2 * M) * 100}%"></i><em></em></span>`;
    function guinoteSummary(v) {
        if (v.phase === 'gameEnd' && v.lastGame) return `<div class="cg-summary overflow-y-auto"><h4>Fin de la partida ${v.gameNo}</h4><p>${esc(v.lastGame.text)}.</p>
            <p>Coto (a ${v.coto} partidas): <b>Pareja A ${v.games[0]} – ${v.games[1]} Pareja B</b></p></div>`;
        if (v.phase !== 'handEnd' || !v.lastHand) return '';
        const h = v.lastHand;
        return `<div class="cg-summary overflow-y-auto"><h4>Fin de la mano ${v.handNo}${v.handNo === 1 ? ' (idas)' : ''}</h4>
            <table><tr><th></th><th>Antes</th><th>Bazas</th><th>Cantes</th><th>Ahora</th></tr>
            ${[0, 1].map(i => `<tr class="${i === v.mySide ? 'mine' : ''}"><td>Pareja ${i === 0 ? 'A' : 'B'}${i === v.mySide ? ' (tú)' : ''}</td><td>${mbText(h.before[i])}</td><td>+${h.pts[i]}</td><td>+${h.cantes[i]}</td><td><b class="gu-${mb(v.score[i]).k}">${mbText(v.score[i])}</b></td></tr>`).join('')}
            </table><p>Cartas (hacen falta ${v.cardsMin} para salir): A ${h.cards[0]} · B ${h.cards[1]}</p>
            <p>Nadie sale: <b>¡de vueltas!</b> Tras ganar una baza, declara <b>«¡Fuera!»</b> si tu pareja pasa de 50 buenas con ${v.cardsMin} de cartas.</p></div>`;
    }
    const guinote = {
        id: 'guinote', name: 'Guiñote', title: 'GUIÑOTE', emoji: '🃏', accent: '#ef4444', rules: R.guinote,
        seats: { min: 4, max: 4, default: 4 }, teams: true, rich: true, showTitle: true, avSize: 'md', hero: ['b7', 'c12', 'e10', 'o3', 'e1'], seatTag: teamTag,
        // En la tarjeta, lo que lleva su pareja en malas o buenas
        seatPoints: (v, i) => { const t = v.score[i % 2], x = mb(t, v.malas); return `<span class="ch-pts"><b class="gu-${x.k}">${x.n}</b><small>${x.k}</small></span>${mbBar(t, v.malas)}`; },
        info: (v) => `${v.vueltas ? 'Vueltas' : 'Idas'} · coto ${v.games[v.mySide]}–${v.games[1 - v.mySide]}`,
        idleText: (v) => IDLE[v.phase] || 'Baza terminada',
        tagline: 'Dos parejas, cantes y arrastre. Pasa las 50 malas y gana la primera pareja que supere las 50 buenas.',
        cpuText: 'Tú y un bot compañero contra dos bots', seatsText: 'Mesa de 4 en dos parejas (2 contra 2).',
        help: [...trickHelpCommon,
            'Cuatro jugadores en dos parejas: tu compañero se sienta enfrente. Se reparten 6 cartas a cada uno.',
            'Orden: As, Tres, Rey, Sota, Caballo, 7, 6, 5, 4, 2. Valen: As 11, Tres 10, Rey 4, Sota 3, Caballo 2. Las últimas (la baza final) dan 10 más.',
            '<b>Cantes</b>: tras ganar una baza, si tienes Rey y Sota del mismo palo cantas 20 (o las 40 si son de triunfo). Uno por baza ganada; también en el arrastre.',
            'Quien gana una baza puede cambiar el 7 de triunfo por la muestra mientras quede mazo, si la muestra vale puntos (As, Tres o figura).',
            '<b>Arrastre</b>: acabado el mazo hay que asistir al palo y montar si se puede; si no tienes, fallar con un triunfo que gane. Si tu compañero va ganando, basta con asistir.',
            '<b>Malas y buenas</b>: se juega a 101. Los primeros 50 puntos son <b>malas</b>; al pasarlas empiezan a contar las <b>buenas</b>. Gana la pareja que pase de 50 buenas. El marcador se actualiza en cada baza y cada cante.',
            'Para salir hacen falta también <b>30 puntos de cartas</b> (sin contar cantes). Si al acabar las idas las dos parejas cumplen, gana la que hizo las últimas.',
            'La primera mano (idas) se juega entera. Si nadie sale, se juegan <b>vueltas</b>: tras ganar una baza hay que declarar <b>«¡Fuera!»</b> (botón). Si la cuenta está mal, perdéis la partida. Los bots declaran solos.',
            'Los cantes suman al momento (variante habitual en las partidas rápidas): en las vueltas un cante puede permitir salir.',
            'Se juega a <b>cotos</b>: la primera pareja que gana 3 partidas se lleva el coto. Con ⚙️ «Canta la pareja», también puede cantar el compañero de quien gana la baza.',
            'Puedes <b>ordenar tu mano</b> arrastrando las cartas o con los botones «Por palo» y «Por valor».'],
        center: (v, g) => trickCenter(v, g) + guinoteSummary(v),
        seatBadge: (v, i) => `Pareja ${i % 2 === 0 ? 'A' : 'B'}${i !== v.me && i % 2 === v.me % 2 ? ' · compañero' : ''}`,
        scoreHtml: (v, g) => `<div class="cg-score2">${[v.mySide, 1 - v.mySide].map(sd => { const x = mb(v.score[sd]); return `
            <div class="cg-sc text-center ${sd === v.mySide ? 'mine' : ''}" data-side="${sd}"><span>Pareja ${sd === 0 ? 'A' : 'B'}${sd === v.mySide ? ' (tú)' : ''}</span>
            <b class="gu-${x.k}">${x.n}</b><em class="gu-tag gu-${x.k}">${x.k === 'malas' ? `malas / ${v.malas}` : `buenas / ${v.malas}`}</em>
            ${mbBar(v.score[sd], v.malas)}
            <small>${[0, 1, 2, 3].filter(i => i % 2 === sd).map(i => esc(g.pub[i].name)).join(' y ')}</small>
            <small>Esta mano: ${v.pts[sd]} + ${v.cantes[sd]} cantes · ${v.tricks[sd]} bazas</small></div>`; }).join('')}</div>
            <div class="cg-trump-line">${suitSvg(v.trump)} Triunfo: <b>${SUITW[v.trump]}</b> · mazo ${v.deck}</div>
            <div class="gu-phase mt-2 ${v.vueltas ? 'vueltas' : ''}">${v.vueltas ? `🔁 <b>Vueltas</b> (mano ${v.handNo}): tras ganar una baza, «¡Fuera!» si pasáis de ${v.malas} buenas con ${v.cardsMin} de cartas.` : `▶️ <b>Idas</b>: se juega la mano entera; sale quien pase de ${v.malas} buenas con ${v.cardsMin} de cartas.`}</div>
            <div class="gu-coto">🏆 Coto (a ${v.coto}): <b>A ${v.games[0]} – ${v.games[1]} B</b> · partida ${v.gameNo} · cartas: A ${v.cards[0]} · B ${v.cards[1]}</div>`,
        pill: (v) => { const a = mb(v.score[v.mySide]), b = mb(v.score[1 - v.mySide]); return `${a.n} ${a.k} – ${b.n} ${b.k}`; },
        result: (v) => ({ won: iWon(v), draw: false, score: v.score[v.mySide] * 5, extra: { team: v.score[v.mySide] },
            updateExtra: (x) => { x.cantes = (x.cantes || 0) + (v.stats.cantes || 0); },
            html: `<p class="gu-final">${[v.mySide, 1 - v.mySide].map(sd => `${sd === v.mySide ? 'Tu pareja' : 'Rivales'}: <b>${mbText(v.score[sd])}</b>`).join(' · ')}</p>`,
            stats: [{ label: 'Tu pareja', value: mbText(v.score[v.mySide]) }, { label: 'Rivales', value: mbText(v.score[1 - v.mySide]) }, { label: 'Tus cantes', value: v.stats.cantes || 0 }] })
    };

    // ── Chinchón ────────────────────────────────────────────
    const CH = R.chinchon;
    const KIND = { normal: 'cierre normal', minus10: 'cierre de −10', minus25: 'cierre de −25', chinchon: '¡CHINCHÓN!' };
    /** Carta de la baraja ilustrada. */
    const chCard = (x, o = {}) => cardHtml(x, Object.assign({ rich: true }, o));
    /** Montón: las 3 últimas cartas tiradas, la de arriba se puede coger. */
    function chPile(v, myTurn) {
        const last = v.discardLast || [];
        const can = myTurn && v.discardTop;
        return `<button type="button" class="cg-pile ch-discard ${can ? 'can' : ''}" ${can ? act({ type: 'draw', from: 'discard' }) : 'disabled'} aria-label="Coger la carta de arriba del montón">
            <span class="ch-fan">${last.length ? last.map((c, i) => chCard(c, { cls: i === last.length - 1 ? 'top' : 'under', attrs: `style="--i:${i - last.length + 1}"` })).join('') : '<span class="pc empty"></span>'}</span>
            <small>Montón</small></button>`;
    }
    /** Hueco para cerrar: se enciende cuando la mano lo permite. */
    function chClose(v, g) {
        const ok = v.turn === v.me && v.phase === 'discard' && v.closeWith.length > 0;
        const kinds = ok ? [...new Set(Object.values(v.closeKinds))] : [], best = ['chinchon', 'minus25', 'minus10', 'normal'].find(k => kinds.includes(k));
        const label = !ok ? 'Cerrar' : g.ui.close ? 'Elige carta' : { chinchon: '¡Chinchón!', minus25: 'Cerrar −25', minus10: 'Cerrar −10', normal: 'Cerrar' }[best];
        return `<button type="button" class="cg-pile ch-close${ok ? ' can' : ''}${g.ui.close ? ' on' : ''}" ${ok ? 'data-ui="close"' : 'disabled'} aria-label="${ok ? 'Cerrar la ronda' : 'Todavía no puedes cerrar'}"><span class="pc empty">${ok ? '🔓' : '🔒'}</span><small>${label}</small></button>`;
    }
    function chLastDraw(v, g) {
        const L = v.lastDraw;
        if (!L || L.seat === null || L.seat === undefined || v.phase === 'roundEnd') return '';
        const who = L.seat === v.me ? 'Tú' : esc(g.pub[L.seat].name);
        return `<div class="ch-lastdraw mt-2 ${L.from}">${L.from === 'discard'
            ? `♻️ <b>${who}</b> ${L.seat === v.me ? 'has cogido' : 'coge'} del <b>montón</b>${L.card ? ` ${chCard(L.card, { cls: 'xs' })}` : ''}`
            : `🂠 <b>${who}</b> ${L.seat === v.me ? 'has robado' : 'roba'} del <b>mazo</b>`}</div>`;
    }
    function chLigar(v, g) {
        const L = v.lig, sel = g.ui.ligSel;
        const byOwner = {};
        L.melds.forEach((m, i) => (byOwner[m.owner] = byOwner[m.owner] || []).push({ m, i }));
        const mine = !L.done;
        return `<div class="cg-summary overflow-y-auto ch-ligar"><h4>${esc(g.pub[L.closer].name)} cierra · ${KIND[L.kind]}</h4>
            <p class="ch-ligar-tip text-body-tertiary">${mine ? (sel ? 'Toca una combinación donde encaje la carta elegida.' : 'Toca una de tus cartas sueltas (resaltadas) y luego la combinación de otro jugador donde quieras ligarla.')
                : L.pending.length ? `Esperando a que ${L.pending.map(s => esc(g.pub[s].name)).join(', ')} liguen…` : ''}</p>
            ${Object.keys(byOwner).map(o => `<div class="ch-lig-row flex-wrap"><span class="ch-lig-name">${Nexus.ui.avatar.html(g.pub[o].avatar)} ${esc(g.pub[o].name)}</span>
                <span class="ch-lig-melds flex-wrap">${byOwner[o].map(({ m, i }) => {
                    const ok = mine && sel && Number(o) !== v.me && CH.fits(m.cards, sel);
                    return `<button type="button" class="cg-meld ch-meld ${ok ? 'can' : ''}" ${ok ? act({ type: 'ligar', card: sel, meld: i }) : 'disabled'}>${m.cards.map(c => chCard(c, { cls: 'sm' })).join('')}</button>`;
                }).join('')}</span></div>`).join('')}</div>`;
    }
    const chPts = (n) => (n > 0 ? '+' + n : n < 0 ? '−' + -n : '0');
    /** Marcador como una suma: una columna por jugador, un sumando por ronda, la raya y el total. */
    function chSum(v, g) {
        const cols = v.players.map((p, i) => i), alive = cols.filter(i => v.players[i].active), low = Math.min(...alive.map(i => v.players[i].score));
        const cls = (i) => `${i === v.me ? 'mine' : ''}${v.players[i].active ? '' : ' out'}`;
        const rows = v.history.map(h => `<tr><th>R${h.round}</th>${cols.map(i => (h.pts[i] === null ? `<td class="${cls(i)}">·</td>`
            : `<td class="${cls(i)}${h.closer === i ? ' closer' : ''}${h.pts[i] < 0 ? ' neg' : h.pts[i] === 0 ? ' zero' : ''}"${h.closer === i ? ' title="Cerró la ronda"' : ''}><span>${chPts(h.pts[i])}</span></td>`)).join('')}</tr>`).join('');
        return `<div class="ch-sum-box"><table class="ch-sum"><thead><tr><th></th>${cols.map(i => `<th class="${cls(i)}" title="${esc(g.pub[i].name)}">${Nexus.ui.avatar.html(g.pub[i].avatar)}<small>${i === v.me ? 'Tú' : esc(g.pub[i].name)}</small></th>`).join('')}</tr></thead>
            <tbody>${rows || `<tr class="none"><td colspan="${cols.length + 1}">Aún no se ha cerrado ninguna ronda</td></tr>`}</tbody>
            <tfoot><tr><th>=</th>${cols.map(i => { const p = v.players[i], k = Math.max(0, Math.min(100, p.score / v.limit * 100));
                return `<td class="${cls(i)}${p.active && p.score === low && v.history.length ? ' lead' : ''}"><b>${p.score < 0 ? '−' + -p.score : p.score}</b><i class="ch-prog${k >= 75 ? ' hot' : ''}"><i style="width:${k}%"></i></i></td>`; }).join('')}</tr></tfoot></table></div>
            <small class="cg-note"><span class="ch-key"></span> cerró la ronda · quien llega a ${v.limit} queda eliminado</small>`;
    }
    function chRound(v, g) {
        const rr = v.roundResult;
        return `<div class="cg-summary overflow-y-auto cg-round"><h4>${rr.nulled ? 'Ronda nula' : rr.chinchon ? `¡CHINCHÓN de ${esc(g.pub[rr.closer].name)}!` : `${esc(g.pub[rr.closer].name)}: ${KIND[rr.kind]}`}</h4>
            ${rr.results.map(r => `<div class="cg-rr ${r.seat === v.me ? 'mine' : ''}"><span class="cg-rr-name">${Nexus.ui.avatar.html(g.pub[r.seat].avatar)} ${esc(g.pub[r.seat].name)}</span>
                <span class="cg-rr-cards flex-wrap">${r.melds.map(m => `<span class="cg-meld">${m.map(c => chCard(c, { cls: 'sm' })).join('')}</span>`).join('')}${(r.tied || []).map(c => chCard(c, { cls: 'sm tied', attrs: 'title="Ligada: no suma"' })).join('')}${(r.loose || []).map(c => chCard(c, { cls: 'sm loose' })).join('')}</span>
                <b class="cg-rr-pts${r.pts < 0 ? ' neg' : ''}">${chPts(r.pts)}</b></div>`).join('')}
            ${v.history.length ? `<div class="ch-round-sum">${chSum(v, g)}</div>` : ''}</div>`;
    }
    const chinchon = {
        id: 'chinchon', name: 'Chinchón', title: 'CHINCHÓN', emoji: '🎴', accent: '#22c55e', rules: CH,
        seats: { min: 2, max: 4, default: 2 }, teams: false, freeOrder: true, rich: true, showTitle: true, avSize: 'md',
        // Puntos de la partida en la tarjeta de cada jugador, con lo que le falta para el límite
        seatPoints: (v, i) => { const p = v.players[i], k = Math.max(0, Math.min(100, p.score / v.limit * 100));
            return `<span class="ch-pts">${p.active ? `<b>${p.score < 0 ? '−' + -p.score : p.score}</b><small>/ ${v.limit}</small>` : '<small>Eliminado</small>'}</span><i class="ch-prog${k >= 75 ? ' hot' : ''}"><i style="width:${k}%"></i></i>`; },
        tagline: 'Roba, combina y cierra antes que nadie. De 2 a 4 jugadores.',
        cpuText: 'De 2 a 4 jugadores con bots', seatsText: 'Mesa de 2 a 4 jugadores.',
        help: [
            'Se juega con <b>dos barajas españolas y 2 comodines</b> (82 cartas): cada carta está dos veces, así que hay 8 de cada número (2 de cada palo). El comodín sustituye a cualquier carta y vale 25 si queda suelto. Cada jugador recibe 7 cartas.',
            'En tu turno <b>robas</b> (del mazo o la carta de arriba del montón) y <b>descartas</b> una. No puedes tirar la carta que acabas de coger del montón. La carta que robas sale resaltada y se ven las 3 últimas del montón.',
            'Combina grupos de 3 o 4 cartas del mismo número (con dos barajas pueden repetir palo) o escaleras de 3 o más del mismo palo (el 7 enlaza con la sota). <b>Ordena tu mano como quieras</b>: arrastra las cartas o usa «Ordenar».',
            'Cierres: <b>normal</b> si te queda una sola carta suelta de 5 o menos (sumas su valor); <b>−10</b> con las 7 cartas combinadas; <b>−25</b> con un chinchón hecho con comodines (7 seguidas del mismo palo con algún comodín); <b>¡Chinchón!</b> 7 cartas seguidas del mismo palo sin comodines: ganas la partida.',
            'Tras un cierre normal, los demás pueden <b>ligar</b> sus cartas sueltas en las combinaciones de los otros jugadores para no contarlas. En los cierres de −10, −25 y chinchón no se liga.',
            'Cada uno suma lo que no combina (figuras 10, el resto lo que marcan, comodín 25). Se juega <b>a 100 o a 50</b> (se elige al empezar): quien <b>llega</b> a ese número queda eliminado. Gana el último que queda.',
            'Si se acaba el mazo, el montón se da la vuelta sin barajar (menos la carta de arriba): se roba primero la primera que se tiró.'],
        center: (v, g) => {
            if (v.phase === 'ligar' && v.lig) return chLigar(v, g);
            if (v.roundResult && (v.phase === 'roundEnd' || v.phase === 'over')) return chRound(v, g);
            const myTurn = v.turn === v.me && v.canDraw;
            const deck = `<button type="button" class="cg-pile ${myTurn ? 'can' : ''}" ${myTurn ? act({ type: 'draw', from: 'deck' }) : 'disabled'} aria-label="Robar del mazo">
                <span class="ch-deck"><span class="pc back"><i></i></span></span><small>Mazo · ${v.deck}</small></button>`;
            return `<div class="cg-piles">${deck}${chPile(v, myTurn)}${chClose(v, g)}</div>${chLastDraw(v, g)}`;
        },
        cardCls: (v, c, g) => {
            const k = [];
            if (v.phase === 'ligar' && v.lig) {
                if (!v.lig.done && v.lig.myLoose.includes(c)) k.push('playable loose'); else k.push('dim');
                if (g.ui.ligSel === c) k.push('sel');
                return k.join(' ');
            }
            if (c === v.drawn) k.push('new');
            if (c === v.took) k.push('took');
            if (g.ui.close) k.push(v.closeWith.includes(c) ? 'playable close' : 'dim');
            else if (v.legal.includes(c)) k.push('playable');
            return k.join(' ');
        },
        onCard: (v, card, g) => {
            if (v.phase === 'ligar' && v.lig) {
                if (v.lig.done || !v.lig.myLoose.includes(card)) return null;
                g.ui.ligSel = g.ui.ligSel === card ? null : card;
                arcade.audio.play('click'); g.render();
                return null;
            }
            if (v.turn !== v.me) return null;
            if (v.phase === 'draw') { g.bubble('Primero roba del mazo o del montón'); return null; }
            if (g.ui.close && v.closeWith.includes(card)) return { type: 'discard', card, close: true };
            if (v.legal.includes(card)) return { type: 'discard', card };
            if (card === v.took) g.bubble('No puedes tirar la carta que acabas de coger del montón');
            return null;
        },
        extraButtons: (v, g) => {
            const out = [];
            if (v.phase === 'ligar' && v.lig) {
                if (!v.lig.done) {
                    out.push(`<button class="btn btn-primary" type="button" ${act({ type: 'ligarAuto' })}>🪄 Ligar todo lo posible</button>`);
                    out.push(`<button class="btn btn-ghost" type="button" ${act({ type: 'ligarDone' })}>✅ Listo</button>`);
                    const pts = v.lig.myLoose.reduce((s, c) => s + CH.value(c), 0);
                    out.push(`<span class="cg-tip">Te quedan sueltas: <b>${pts}</b> puntos</span>`);
                }
                return out;
            }
            if (v.turn === v.me && v.phase === 'discard') {
                if (v.can25) out.push(`<button class="btn btn-primary btn-glow" type="button" ${act({ type: 'close25' })}>🔒 ${v.can25 === 'chinchon' ? '¡Chinchón!' : 'Cerrar con las 8 (−25)'}</button>`);
                if (v.closeWith.length) {
                    const kinds = [...new Set(Object.values(v.closeKinds))];
                    out.push(`<button class="btn ${g.ui.close ? 'btn-primary btn-glow' : 'btn-ghost'}" type="button" data-ui="close">${g.ui.close ? '🔒 Elige la carta que tiras' : `🔒 Cerrar (${kinds.map(k => ({ normal: 'normal', minus10: '−10', minus25: '−25', chinchon: '¡chinchón!' }[k])).join(' / ')})`}</button>`);
                }
                out.push(`<span class="cg-tip"><span>Toca una carta para tirarla · </span>sin combinar: <b>${v.dead}</b></span>`);
            } else if (v.turn === v.me) out.push('<span class="cg-tip">Roba del mazo o del montón</span>');
            return out;
        },
        seatBadge: (v, i) => (v.players[i].active ? `${v.players[i].score} puntos` : 'Eliminado'),
        // Marcador como una gran suma (chSum)
        scoreHtml: (v, g) => chSum(v, g),
        idleText: (v) => (v.phase === 'ligar' ? 'Ligando cartas' : 'Fin de la ronda'),
        info: (v) => `Ronda ${v.round} · a ${v.limit} puntos`,
        pill: (v) => `${v.scores[v.me]} / ${v.limit}`,
        sounds: (p, v, g) => {
            const L = v.lastDraw, P = p.lastDraw;
            if (L && L.seat !== v.me && (!P || P.seat !== L.seat || P.from !== L.from || P.card !== L.card) && v.phase === 'discard')
                g.bubble(L.from === 'discard' ? 'Coge del montón' : 'Roba del mazo', L.seat);
            if (v.phase !== 'ligar') g.ui.ligSel = null;
        },
        result: (v) => {
            const s = v.stats;
            return { won: iWon(v), draw: false, score: (iWon(v) ? 500 : 0) + Math.max(0, v.limit - v.scores[v.me]) * 5 + (s.chinchon ? 1000 : 0),
                extra: { finalScore: v.scores[v.me], players: v.n, limit: v.limit, minus10: s.minus10, minus25: s.minus25, chinchon: s.chinchon },
                updateExtra: (x) => { x.closes = (x.closes || 0) + s.closes; x.minus10 = (x.minus10 || 0) + s.minus10; x.minus25 = (x.minus25 || 0) + s.minus25; },
                stats: [{ label: 'Tus puntos', value: `${v.scores[v.me]} / ${v.limit}` }, { label: 'Cierres', value: s.closes }, { label: 'Rondas', value: v.round }] };
        }
    };

    const plugin = definePlugin(Object.fromEntries([brisca, guinote, chinchon].map((spec) => [spec.id, (root) => new CardTableGame(root, spec)])));
    return plugin;
})();
