/* ============================================================
   NEXUS ARCADE · ui/pages/rankings.js — Rankings
   Clasificaciones globales (descargadas del servidor): podio con los
   tres primeros (avatar grande, título, rango y su marca) y, debajo,
   la tabla con el resto. Las categorías van en una barra que se
   desplaza (rueda del ratón y barra con los colores de Nexus). Al pulsar
   un jugador se abre su ficha: perfil, marcas por juego, Nexito y vitrina.
   ============================================================ */
import { Nexus } from '../../core/namespace.js';
(function () {
    'use strict';

    const { esc, $, $$, formatNumber, formatTime } = Nexus.util;
    const C = Nexus.ui.components;

    Nexus.ui.pages.rankings = {
        title: 'Rankings',

        render(root) {
            const L = Nexus.services.leaderboard;
            const me = Nexus.services.users.current();
            const games = Nexus.games.registry.available();
            const tabs = [{ id: 'overall', label: '🌐 General' }, { id: 'points', label: '🏅 Puntos de logro' }, { id: 'streaks', label: '🔥 Rachas de Nexito' }]
                .concat(games.map(g => ({ id: g.id, label: `${g.emoji} ${g.name}` })));
            const state = { tab: Nexus.ui.rankingsTab && games.some(g => g.id === Nexus.ui.rankingsTab) ? Nexus.ui.rankingsTab : 'overall', mode: 'all', metric: null };
            Nexus.ui.rankingsTab = null;

            root.innerHTML = `
                <div class="page-body">
                    ${Nexus.ui.brand.hero({ kicker: 'Rankings', title: 'Compite por', accent: 'el número 1', sub: 'Cargando clasificación…', subId: 'rk-sub', art: 'trophy',
                        side: '<button class="btn btn-ghost nx-hero-btn" id="rk-refresh" type="button">↻ Actualizar</button>' })}
                    <div class="rk-tabs-wrap" id="rk-tabs-wrap">
                        <div class="nav nav-pills tabs rk-tabs" role="tablist" id="rk-tabs">
                            ${tabs.map(t => `<button class="nav-link tab" role="tab" data-tab="${esc(t.id)}">${esc(t.label)}</button>`).join('')}
                        </div>
                    </div>
                    <div id="rk-filters"></div>
                    <div id="rk-table" class="card card-body"></div>
                    <p class="text-body-tertiary small text-center" id="rk-note"></p>
                </div>`;

            const RW = Nexus.services.rewards, A = Nexus.services.achievements;
            const showIcons = (ids) => (ids || []).map(id => A.get(id)).filter(Boolean).map(d => `<span class="rk-show d-grid rarity-${esc(d.rarity)}" title="${esc(d.name)}">${esc(d.icon)}</span>`).join('');
            const slug = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
            /** Rango: icono, nombre y nivel en una pastilla con el color de cada rango. */
            const rankPill = (rank, level) => rank ? `<span class="rk-rank r-${esc(slug(rank.name))}"><span class="rk-rank-ic" aria-hidden="true">${esc(rank.icon)}</span><b>${esc(rank.name)}</b><small>Nv. ${formatNumber(level || 1)}</small></span>` : '';
            const isMe = (u) => !!(me && u.id === me.id);
            const who = (u, r) => `<button type="button" class="player rk-player p-0 text-start" data-player="${esc(u.id)}" title="Ver ficha">${C.avatar(u, 'md')}<span class="player-name"><span class="rk-name">${esc(u.name)}${isMe(u) ? ' <em class="rk-you">Tú</em>' : ''}</span>${r && r.title ? `<span class="rk-title d-block">${Nexus.ui.titleChip(r.title, 'md')}</span>` : ''}</span>${r && r.showcase && r.showcase.length ? `<span class="rk-shows d-inline-flex">${showIcons(r.showcase)}</span>` : ''}</button>`;
            const posCell = (pos) => `<td class="col-pos"><span class="rk-pos${pos <= 3 ? ' p' + pos : ''}">${pos}</span></td>`;
            const rowCls = (u) => (isMe(u) ? ' class="me"' : '');
            const CROWN = '<svg class="rk-crown" viewBox="0 0 64 40" aria-hidden="true"><path d="M6 34L2 8l16 12L32 2l14 18L62 8l-4 26z" fill="#FFD43B" stroke="#B98500" stroke-width="3" stroke-linejoin="round"/><circle cx="32" cy="2" r="0"/><circle cx="18" cy="26" r="3" fill="#FF3D5A"/><circle cx="32" cy="24" r="3.4" fill="#3DE0F5"/><circle cx="46" cy="26" r="3" fill="#6EF0B0"/></svg>';
            /**
             * Podio con los tres primeros (en orden 2 · 1 · 3). val(r) → { v: valor grande, l: etiqueta }.
             * Devuelve '' con menos de 1 fila.
             */
            const podium = (rows, val) => {
                const top = rows.slice(0, 3);
                if (!top.length) return '';
                const order = [top[1], top[0], top[2]].filter(Boolean);
                return `<div class="rk-podium n${top.length}">${order.map(r => { const m = val(r); return `<button type="button" class="rk-pod p${r.pos}${isMe(r.user) ? ' me' : ''}" data-player="${esc(r.user.id)}" title="Ver ficha">
                    <span class="rk-pod-av">${r.pos === 1 ? CROWN : ''}${C.avatar(r.user, r.pos === 1 ? 'xl' : 'lg')}</span>
                    <span class="rk-pod-name">${esc(r.user.name)}${isMe(r.user) ? ' <em class="rk-you">Tú</em>' : ''}</span>
                    ${r.title ? `<span class="rk-pod-title">${Nexus.ui.titleChip(r.title, 'md')}</span>` : ''}
                    ${rankPill(r.rank, r.level)}
                    <span class="rk-pod-val"><strong>${m.v}</strong><small>${esc(m.l)}</small></span>
                    <span class="rk-pod-step"><span class="rk-pod-num" aria-label="Puesto ${r.pos}">${r.pos}<small>º</small></span></span>
                </button>`; }).join('')}</div>`;
            };
            /** Tabla con el resto (con 3 o menos, el podio basta). */
            const rest = (rows, head, row) => rows.length > 3 ? `<div class="table-responsive rk-list"><table class="table table-rank">
                <thead><tr>${head}</tr></thead><tbody>${rows.slice(3).map(row).join('')}</tbody></table></div>` : '';

            const drawOverall = () => {
                $('#rk-filters', root).innerHTML = '';
                const rows = L.overall();
                if (!rows.length) return C.empty('🏆', 'Sin jugadores', 'Crea un perfil para aparecer en el ranking.');
                return podium(rows, r => ({ v: formatNumber(r.totalXP), l: 'XP total' })) + rest(rows,
                    '<th>#</th><th>Jugador</th><th>Rango</th><th class="num">XP total</th><th class="num">Victorias</th><th class="num">% vict.</th><th class="num">Logros</th>',
                    r => `<tr${rowCls(r.user)}>${posCell(r.pos)}<td>${who(r.user, r)}</td>
                        <td>${rankPill(r.rank, r.level)}</td>
                        <td class="num strong">${formatNumber(r.totalXP)}</td><td class="num">${r.wins}</td>
                        <td class="num">${r.winRate} %</td><td class="num">${r.achievements}</td></tr>`);
            };

            const drawGame = () => {
                const g = Nexus.games.registry.get(state.tab);
                if (!state.metric || !g.metrics.some(m => m.id === state.metric)) state.metric = g.metrics[0].id;
                const modes = [{ id: 'all', label: 'Todos' }].concat(g.modes);
                $('#rk-filters', root).innerHTML = `
                    <div class="filters d-flex flex-wrap">
                        ${g.modes.length > 1 ? `<div class="d-flex flex-wrap gap-2" role="group" aria-label="Modo">${modes.map(m =>
                            `<button class="chip-btn${m.id === state.mode ? ' active' : ''}" data-mode="${esc(m.id)}">${esc(m.label)}</button>`).join('')}</div>` : ''}
                        ${g.metrics.length > 1 ? `<div class="d-flex flex-wrap gap-2" role="group" aria-label="Ordenar por">${g.metrics.map(m =>
                            `<button class="chip-btn${m.id === state.metric ? ' active' : ''}" data-metric="${esc(m.id)}">${esc(m.label)}</button>`).join('')}</div>` : ''}
                    </div>`;
                $$('[data-mode]', root).forEach(b => b.addEventListener('click', () => { state.mode = b.dataset.mode; draw(); }));
                $$('[data-metric]', root).forEach(b => b.addEventListener('click', () => { state.metric = b.dataset.metric; draw(); }));

                const rows = L.forGame(g.id, g.modes.length > 1 ? state.mode : 'all', state.metric);
                if (!rows.length) return C.empty(g.emoji, 'Aún no hay marcas',
                    'Gana una partida en este modo para entrar en la clasificación.',
                    `<a class="btn btn-primary btn-sm" href="#/game/${esc(g.id)}">Jugar</a>`);
                const hi = (m) => (state.metric === m ? ' strong hi' : '');
                const metricName = (g.metrics.find(m => m.id === state.metric) || {}).label || 'Mejor puntuación';
                const best = (r) => state.metric === 'time' ? { v: formatTime(r.bestTime), l: metricName }
                    : state.metric === 'wins' ? { v: formatNumber(r.wins), l: r.wins === 1 ? 'victoria' : 'victorias' }
                    : { v: r.bestScore ? formatNumber(r.bestScore) : '—', l: metricName };
                return `<div class="rk-game-head"><span class="rk-game-emoji" aria-hidden="true">${esc(g.emoji)}</span><div><b>Top de ${esc(g.name)}</b><small>${esc(metricName)}${g.modes.length > 1 && state.mode !== 'all' ? ' · ' + esc((g.modes.find(m => m.id === state.mode) || {}).label || '') : ''}</small></div></div>`
                    + podium(rows, best) + rest(rows,
                    '<th>#</th><th>Jugador</th><th>Rango</th><th class="num">Mejor punt.</th><th class="num">Mejor tiempo</th><th class="num">Victorias</th><th class="num">% vict.</th><th class="num">Partidas</th>',
                    r => `<tr${rowCls(r.user)}>${posCell(r.pos)}<td>${who(r.user, r)}</td><td>${rankPill(r.rank, r.level)}</td>
                        <td class="num${hi('score')}">${r.bestScore ? formatNumber(r.bestScore) : '—'}</td>
                        <td class="num${hi('time')}">${r.bestTime !== null ? formatTime(r.bestTime) : '—'}</td>
                        <td class="num${hi('wins')}">${r.wins}</td><td class="num">${r.winRate} %</td><td class="num">${r.played}</td></tr>`);
            };

            const drawPoints = () => {
                $('#rk-filters', root).innerHTML = '';
                const rows = L.byPoints();
                if (!rows.length) return C.empty('🏅', 'Sin jugadores', 'Desbloquea logros para sumar puntos.');
                return podium(rows, r => ({ v: formatNumber(r.points), l: `puntos · ${r.achievements} logros` })) + rest(rows,
                    '<th>#</th><th>Jugador</th><th class="num">Puntos</th><th class="num">Logros</th><th>Escaparate</th>',
                    r => `<tr${rowCls(r.user)}>${posCell(r.pos)}<td>${who(r.user, Object.assign({}, r, { showcase: [] }))}</td>
                        <td class="num strong">${formatNumber(r.points)}</td><td class="num">${r.achievements}</td><td><span class="rk-shows d-inline-flex">${showIcons(r.showcase)}</span></td></tr>`)
                    + '<p class="text-body-tertiary small text-center mt-3 mb-0">10 / 25 / 50 / 100 puntos por logro común / raro / épico / legendario. Pulsa un jugador para ver su ficha.</p>';
            };

            const petArt = (pt) => pt && Nexus.ui.nexito ? `<span class="rk-pet d-inline-block align-middle">${Nexus.ui.art.nexito({ outfit: { 'pet-hat': pt.hat || '', 'pet-glasses': pt.glasses || '', 'pet-scarf': pt.wear || '' } })}</span>` : '';
            const drawStreaks = () => {
                $('#rk-filters', root).innerHTML = '';
                const rows = L.byStreak();
                if (!rows.length) return C.empty('🔥', 'Sin rachas todavía', 'Entra en Nexus Arcade cada día para hacer racha con Nexito.');
                return podium(rows, r => ({ v: formatNumber(r.pet.best), l: r.pet.best === 1 ? 'día de racha' : 'días de racha' })) + rest(rows,
                    '<th>#</th><th>Jugador</th><th></th><th class="num">Mejor racha</th><th class="num">Racha actual</th><th class="num">Días con Nexito</th>',
                    r => `<tr${rowCls(r.user)}>${posCell(r.pos)}<td>${who(r.user, r)}</td><td>${petArt(r.pet)}</td>
                        <td class="num strong">${formatNumber(r.pet.best)}</td><td class="num">${formatNumber(r.pet.count)}</td><td class="num">${formatNumber(r.pet.days || 0)}</td></tr>`)
                    + '<p class="text-body-tertiary small text-center mt-3 mb-0">Un día cuenta con 1 partida y 1 comida para Nexito. Pulsa un jugador para ver su ficha y su Nexito.</p>';
            };

            /**
             * Ficha de un jugador (toda la pantalla, sin desplazarse): tarjeta de perfil con su fondo, marco, avatar,
             * nombre, título y rango; sus marcas de cada juego en un carrusel; su Nexito en su cúpula y los tres logros
             * de su vitrina con su descripción.
             */
            const STAT_ICON = { played: '🎮', wins: '🏆', score: '⭐', time: '⏱️' };
            const profileView = (id) => {
                const p = L.player(id); if (!p) return;
                const rank = Nexus.services.progress.rankFor(p.level), mine = isMe(p);
                const u = { id: p.id, name: p.name, avatar: p.avatar, color: p.color, frame: p.frame || '' };
                const mineAch = new Set(Object.keys(A.unlockedMap()));
                const common = mine ? 0 : (p.ach || []).filter(x => mineAch.has(x)).length;
                const stat = (v, l) => `<span class="pv-stat"><b>${v}</b><small>${esc(l)}</small></span>`;
                const hero = `<section class="pv-hero${p.banner ? ' b-' + esc(p.banner) : ''}" style="--user-color:${esc(Nexus.ui.avatar.accent(p.avatar))}">
                    <span class="pv-hero-scrim" aria-hidden="true"></span>
                    <div class="pv-id">${C.avatar(u, 'xl')}<div class="pv-who">
                        <h2 class="pv-name">${esc(p.name)}${mine ? ' <em class="rk-you">Tú</em>' : ''}</h2>
                        ${p.title ? `<span class="pv-title">${Nexus.ui.titleChip(p.title, 'lg')}</span>` : ''}
                        ${rankPill(rank, p.level)}</div></div>
                    <div class="pv-stats">${stat(formatNumber(p.totalXP || 0), 'XP total')}${stat(formatNumber(p.wins || 0), 'victorias')}${stat(formatNumber(p.played || 0), 'partidas')}${stat(formatNumber(p.achievements || 0), mine || !common ? 'logros' : `logros · ${common} en común`)}${stat(formatNumber(p.points || 0), 'puntos')}</div>
                </section>`;
                // Marcas por juego (los que ha jugado, del más jugado al menos)
                const played = games.map(g => ({ g, s: p.stats && p.stats[g.id] })).filter(x => x.s && x.s.played > 0).sort((a, b) => b.s.played - a.s.played);
                const gameCard = ({ g, s }) => {
                    const hasTime = g.metrics.some(m => m.id === 'time'), hasScore = g.metrics.some(m => m.id === 'score');
                    const rows = [[STAT_ICON.wins, 'Victorias', formatNumber(s.wins)], [STAT_ICON.played, 'Partidas', formatNumber(s.played)]];
                    if (hasScore && s.bestScore) rows.unshift([STAT_ICON.score, 'Mejor puntuación', formatNumber(s.bestScore)]);
                    if (hasTime && s.bestTime !== null && s.bestTime !== undefined) rows.unshift([STAT_ICON.time, 'Mejor tiempo', formatTime(s.bestTime)]);
                    const rate = s.played ? Math.round(s.wins / s.played * 100) : 0;
                    return `<article class="pv-game"><header><span class="pv-game-ic" aria-hidden="true">${esc(g.emoji)}</span><b>${esc(g.name)}</b></header>
                        <ul>${rows.slice(0, 3).map(([ic, l, v]) => `<li><span aria-hidden="true">${ic}</span><small>${l}</small><b>${v}</b></li>`).join('')}</ul>
                        <span class="pv-rate" style="--r:${rate}%"><i></i><small>${rate} % de victorias</small></span></article>`;
                };
                const gamesHtml = `<section class="pv-box pv-games"><header class="pv-h"><b>🎮 Marcas por juego</b><small>${played.length} juego${played.length === 1 ? '' : 's'}</small></header>
                    ${played.length ? `<div class="pv-carousel" id="pv-car">${played.map(gameCard).join('')}</div>` : '<p class="pv-empty">Aún no ha jugado ninguna partida.</p>'}</section>`;
                // Nexito en su cúpula
                const pt = p.pet || null;
                const petHtml = `<section class="pv-box pv-pet"><header class="pv-h"><b>🐣 ${esc(pt && !pt.hidden ? pt.name || 'Nexito' : 'Nexito')}</b></header>
                    ${pt && !pt.hidden ? `<div class="pv-pet-art">${Nexus.ui.art.nexito({ outfit: { 'pet-hat': pt.hat || '', 'pet-glasses': pt.glasses || '', 'pet-scarf': pt.wear || '', 'pet-dome': pt.dome || '' }, scene: true })}</div>
                        <div class="pv-pet-stats">${stat(formatNumber(pt.count || 0), 'racha')}${stat(formatNumber(pt.best || 0), 'mejor')}${stat(formatNumber(pt.days || 0), 'días')}</div>`
                        : '<p class="pv-empty">Tiene a su Nexito en privado.</p>'}</section>`;
                // Vitrina: sus tres logros con la descripción
                const shows = (p.showcase || []).map(x => A.get(x)).filter(Boolean);
                const showHtml = `<section class="pv-box pv-show"><header class="pv-h"><b>🏅 Vitrina</b><small>${shows.length ? 'sus logros favoritos' : ''}</small></header>
                    ${shows.length ? `<ul class="pv-ach">${shows.map(d => `<li class="rarity-${esc(d.rarity)}"><span class="pv-ach-ic" aria-hidden="true">${esc(d.icon)}</span><span><b>${esc(d.name)}</b><small>${esc(d.desc || '')}</small></span><em>${esc(({ common: 'Común', rare: 'Raro', epic: 'Épico', legendary: 'Legendario' })[d.rarity] || '')}</em></li>`).join('')}</ul>`
                        : '<p class="pv-empty">No ha puesto logros en su vitrina.</p>'}</section>`;
                const body = document.createElement('div');
                body.className = 'pv';
                body.innerHTML = `${hero}<div class="pv-mid">${petHtml}${showHtml}</div>${gamesHtml}`;
                Nexus.ui.modal.open({ className: 'pv-modal', body });
                // El carrusel también con la rueda del ratón
                const car = body.querySelector('#pv-car');
                if (car) car.addEventListener('wheel', (e) => {
                    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || car.scrollWidth <= car.clientWidth) return;
                    e.preventDefault(); car.scrollBy({ left: e.deltaY });
                }, { passive: false });
            };
            root.addEventListener('click', (e) => { const b = e.target.closest('[data-player]'); if (b) profileView(b.dataset.player); });

            // Barra de categorías: barra de desplazamiento propia, rueda del ratón (vertical → horizontal) y bordes que se difuminan
            const strip = $('#rk-tabs', root), wrap = $('#rk-tabs-wrap', root);
            const edges = () => {
                const max = strip.scrollWidth - strip.clientWidth;
                wrap.classList.toggle('can-prev', strip.scrollLeft > 4);
                wrap.classList.toggle('can-next', strip.scrollLeft < max - 4);
                wrap.classList.toggle('scrolls', max > 4);
            };
            strip.addEventListener('scroll', edges, { passive: true });
            strip.addEventListener('wheel', (e) => {
                if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || strip.scrollWidth <= strip.clientWidth) return;
                e.preventDefault(); strip.scrollBy({ left: e.deltaY, behavior: 'auto' });
            }, { passive: false });
            const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(edges) : null;
            if (ro) ro.observe(strip);

            const draw = () => {
                $$('.tab', root).forEach(t => {
                    const on = t.dataset.tab === state.tab;
                    t.classList.toggle('active', on); t.setAttribute('aria-selected', String(on));
                });
                const act = $('.tab.active', root);
                if (act) {
                    const l = act.offsetLeft - strip.offsetLeft, r = l + act.offsetWidth;
                    if (l < strip.scrollLeft + 60 || r > strip.scrollLeft + strip.clientWidth - 60) strip.scrollTo({ left: l - (strip.clientWidth - act.offsetWidth) / 2, behavior: 'smooth' });
                }
                edges();
                $('#rk-table', root).innerHTML = (state.tab === 'overall' ? drawOverall() : state.tab === 'points' ? drawPoints() : state.tab === 'streaks' ? drawStreaks() : drawGame());
            };

            $$('.tab', root).forEach(t => t.addEventListener('click', () => {
                state.tab = t.dataset.tab; state.mode = 'all'; state.metric = null; draw();
            }));

            let alive = true;
            const sub = $('#rk-sub', root), note = $('#rk-note', root), btn = $('#rk-refresh', root);
            note.textContent = 'Las marcas se envían al terminar cada partida. Ranking global de todos los jugadores registrados.';
            const fetchBoard = async (force) => {
                btn.disabled = true;
                if (!L.players.length) $('#rk-table', root).innerHTML = '<div class="d-flex align-items-center justify-content-center gap-3 py-5 px-3 text-body-secondary"><span class="spinner-border"></span> Cargando clasificación…</div>';
                try {
                    await L.load(force);
                    if (!alive) return;
                    sub.textContent = `${L._all().length} jugador${L._all().length === 1 ? '' : 'es'} · actualizado ${Nexus.util.timeAgo(L.updatedAt)}`;
                    draw();
                } catch (e) {
                    if (!alive) return;
                    sub.textContent = 'No se pudo cargar la clasificación';
                    if (L.players.length) draw();
                    else $('#rk-table', root).innerHTML = C.empty('📡', 'Sin conexión con el servidor', e.message || 'Inténtalo de nuevo en unos segundos.');
                } finally { if (alive) btn.disabled = false; }
            };
            btn.addEventListener('click', () => fetchBoard(true));
            fetchBoard(false);
            return () => { alive = false; if (ro) ro.disconnect(); };
        }
    };
})();
