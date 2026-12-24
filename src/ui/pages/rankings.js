/* ============================================================
   NEXUS ARCADE · ui/pages/rankings.js — Rankings
   Clasificaciones globales (descargadas del servidor): podio con los
   tres primeros (avatar grande, título, rango y su marca) y, debajo,
   la tabla con el resto. Las categorías van en una barra que se
   desplaza (flechas, rueda del ratón y barra con los colores de Nexus).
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
                        <button type="button" class="rk-tabs-arrow prev" aria-label="Categorías anteriores" tabindex="-1"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>
                        <div class="nav nav-pills tabs rk-tabs" role="tablist" id="rk-tabs">
                            ${tabs.map(t => `<button class="nav-link tab" role="tab" data-tab="${esc(t.id)}">${esc(t.label)}</button>`).join('')}
                        </div>
                        <button type="button" class="rk-tabs-arrow next" aria-label="Más categorías" tabindex="-1"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>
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
            const who = (u, r) => `<button type="button" class="player rk-player p-0 text-start" data-player="${esc(u.id)}" title="Comparar logros">${C.avatar(u, 'md')}<span class="player-name"><span class="rk-name">${esc(u.name)}${isMe(u) ? ' <em class="rk-you">Tú</em>' : ''}</span>${r && r.title ? `<span class="rk-title d-block">${Nexus.ui.titleChip(r.title, 'md')}</span>` : ''}</span>${r && r.showcase && r.showcase.length ? `<span class="rk-shows d-inline-flex">${showIcons(r.showcase)}</span>` : ''}</button>`;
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
                return `<div class="rk-podium n${top.length}">${order.map(r => { const m = val(r); return `<button type="button" class="rk-pod p${r.pos}${isMe(r.user) ? ' me' : ''}" data-player="${esc(r.user.id)}" title="Comparar logros">
                    <span class="rk-pod-av">${r.pos === 1 ? CROWN : ''}${C.avatar(r.user, r.pos === 1 ? 'xl' : 'lg')}<span class="rk-pod-medal">${r.pos}</span></span>
                    <span class="rk-pod-name">${esc(r.user.name)}${isMe(r.user) ? ' <em class="rk-you">Tú</em>' : ''}</span>
                    ${r.title ? `<span class="rk-pod-title">${Nexus.ui.titleChip(r.title, 'md')}</span>` : ''}
                    ${rankPill(r.rank, r.level)}
                    <span class="rk-pod-val"><strong>${m.v}</strong><small>${esc(m.l)}</small></span>
                    <span class="rk-pod-step" aria-hidden="true"></span>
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
                    + '<p class="text-body-tertiary small text-center mt-3 mb-0">10 / 25 / 50 / 100 puntos por logro común / raro / épico / legendario. Pulsa un jugador para comparar.</p>';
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
                    + '<p class="text-body-tertiary small text-center mt-3 mb-0">Un día cuenta con 1 partida y 1 comida para Nexito. Pulsa un jugador para ver su Nexito y comparar logros.</p>';
            };

            /** Comparar mis logros con los de otro jugador, juego a juego. */
            const compare = (id) => {
                const p = L.player(id); if (!p) return;
                const mine = new Set(Object.keys(A.unlockedMap())), theirs = new Set(p.ach || []);
                const groups = [{ id: 'general', name: 'General', emoji: '🌐' }].concat(games.map(g => ({ id: g.id, name: g.name, emoji: g.emoji })));
                const rowsHtml = groups.map(g => {
                    const list = A.all().filter(d => d.game === g.id && !d.window);
                    if (!list.length) return '';
                    const a = list.filter(d => mine.has(d.id)).length, b = list.filter(d => theirs.has(d.id)).length;
                    return `<tr><td>${esc(g.emoji)} ${esc(g.name)}</td><td class="num${a > b ? ' strong hi' : ''}">${a}</td><td class="num${b > a ? ' strong hi' : ''}">${b}</td><td class="num text-body-tertiary">${list.length}</td></tr>`;
                }).join('');
                const onlyThem = A.all().filter(d => theirs.has(d.id) && !mine.has(d.id) && !d.hidden).slice(0, 6);
                const body = document.createElement('div');
                const pt = p.pet && !p.pet.hidden ? p.pet : null;
                body.innerHTML = `${pt ? `<div class="rk-cmp-pet d-flex align-items-center">${petArt(pt)}<span><b>${esc(pt.name || 'Nexito')} de ${esc(p.name)}</b><small>Racha de ${formatNumber(pt.count)} días · mejor ${formatNumber(pt.best)} · ${formatNumber(pt.days || 0)} días con Nexito</small></span></div>` : ''}<div class="rk-cmp-head d-flex align-items-center">${C.avatar(p, 'lg')}<div><b>${esc(p.name)}</b>${p.title ? Nexus.ui.titleChip(p.title, 'md') : ''}
                        <small class="text-body-tertiary">${formatNumber(p.points || 0)} puntos · ${p.achievements} logros</small><span class="rk-shows d-inline-flex">${showIcons(p.showcase)}</span></div></div>
                    <div class="table-responsive"><table class="table"><thead><tr><th>Juego</th><th class="num">Tú</th><th class="num">${esc(p.name)}</th><th class="num">Total</th></tr></thead><tbody>${rowsHtml}</tbody></table></div>
                    ${onlyThem.length ? `<p class="small"><b>Tiene y tú no:</b> ${onlyThem.map(d => `${esc(d.icon)} ${esc(d.name)}`).join(' · ')}</p>` : ''}`;
                Nexus.ui.modal.open({ title: 'Comparar logros', icon: '🏅', className: 'modal-wide', body, actions: [{ label: 'Cerrar', kind: 'primary' }] });
            };
            root.addEventListener('click', (e) => { const b = e.target.closest('[data-player]'); if (b) compare(b.dataset.player); });

            // Barra de categorías: flechas, rueda del ratón (vertical → horizontal) y bordes que se difuminan
            const strip = $('#rk-tabs', root), wrap = $('#rk-tabs-wrap', root);
            const edges = () => {
                const max = strip.scrollWidth - strip.clientWidth;
                wrap.classList.toggle('can-prev', strip.scrollLeft > 4);
                wrap.classList.toggle('can-next', strip.scrollLeft < max - 4);
                wrap.classList.toggle('scrolls', max > 4);
            };
            const page = (dir) => strip.scrollBy({ left: dir * Math.max(200, strip.clientWidth * .7), behavior: 'smooth' });
            $('.rk-tabs-arrow.prev', root).addEventListener('click', () => page(-1));
            $('.rk-tabs-arrow.next', root).addEventListener('click', () => page(1));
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
