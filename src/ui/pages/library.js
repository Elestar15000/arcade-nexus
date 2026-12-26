import { Nexus } from '../../core/namespace.js';
/* ============================================================
   NEXUS ARCADE · ui/pages/library.js — Biblioteca de juegos
   Misma identidad que el acceso y el Inicio (índigo + Arcade
   Yellow, barras diagonales, fichas en degradado):
     · banner «Elige tu próxima partida» con buscador y contadores
     · pestañas por colección (Todos, Clásicos, Cartas…)
     · «Seguir jugando» con fichas de color y botón Jugar
     · «Todos los juegos»: filtros rápidos, orden (más populares,
       A–Z, por colección) y vista en cuadrícula o en lista
     · favoritos (estrella) y ficha de cada juego
   ============================================================ */
(function () {
    'use strict';

    const { esc, $, $$, formatNumber, formatDuration, timeAgo } = Nexus.util;
    const CO = () => Nexus.games.collections;
    const B = () => Nexus.ui.brand;
    /** Icono de línea: los de la librería general y, si no está, los de la marca (grid, arrow, chevronDown…). */
    const I = (name, size, cls = '', color = '') => Nexus.ui.icons.GLYPHS[name]
        ? Nexus.ui.icons.svg(name, { size, cls, color })
        : B().icon(name, size || 20, cls);

    const FILTERS = [
        { id: 'online', label: 'Online', icon: 'globe' },
        { id: 'daily', label: 'Reto diario', icon: 'calendar' },
        { id: 'new', label: 'Sin estrenar', icon: 'sparkles' },
        { id: 'fav', label: 'Favoritos', icon: 'starFill' }
    ];
    const SORTS = [{ id: 'played', label: 'Más populares' }, { id: 'az', label: 'A–Z' }, { id: 'col', label: 'Por colección' }];

    const isOnline = (g) => CO().isOnline(g);
    const isDaily = (g) => CO().isDaily(g);
    const collectionOf = (id) => CO().of(id);
    const prefs = () => CO().prefs();
    const savePrefs = () => { if (Nexus.services.users.data()) Nexus.services.users.saveData(); };
    const tileStyle = (g) => { const [a, b] = CO().tileColors(g); return `--ta:${a};--tb:${b}`; };

    /** Rombo de la marca en oscuro (para la etiqueta amarilla del banner). */
    const diamond = () => `<svg class="lb-diamond" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><g transform="rotate(45 50 50)"><rect x="17" y="17" width="66" height="66" rx="15" fill="currentColor"/><rect x="37" y="37" width="26" height="26" rx="6" fill="var(--primary)"/></g></svg>`;

    const favBtn = (g, on) => `<button type="button" class="lb-fav ${on ? 'on' : ''}" data-fav="${esc(g.id)}" aria-pressed="${on}"
        aria-label="${on ? 'Quitar de' : 'Añadir a'} favoritos" title="${on ? 'Quitar de favoritos' : 'Añadir a favoritos'}">${I(on ? 'starFill' : 'star', 20)}</button>`;

    /** Tarjeta de «Todos los juegos» (cuadrícula o lista según la clase del contenedor). */
    function card(g, favs) {
        const gs = Nexus.services.progress.stats(g.id);
        const col = collectionOf(g.id);
        const fav = favs.includes(g.id);
        const pct = gs.played ? Math.round(gs.wins / gs.played * 100) : 0;
        const feats = [
            isOnline(g) ? `<span class="lb-feat d-inline-flex align-items-center fw-bold">${I('globe', 14)}Online</span>` : '',
            isDaily(g) ? `<span class="lb-feat d-inline-flex align-items-center fw-bold">${I('calendar', 14)}Diario</span>` : ''
        ].join('');
        return `
            <a class="game-card position-relative overflow-hidden available lb-card" href="#/game/${esc(g.id)}" data-game="${esc(g.id)}" style="${tileStyle(g)};--col:${esc(col.color)}">
                <div class="lb-cover position-relative d-block overflow-hidden">
                    <span class="lb-cover-ic position-absolute lh-1" aria-hidden="true">${esc(g.emoji)}</span>
                    ${gs.played ? '' : '<span class="lb-new position-absolute text-uppercase">Nuevo</span>'}
                    ${Nexus.services.achievements.mastery(g.id).done ? `<span class="lb-crown position-absolute d-inline-flex align-items-center z-2" title="Maestría: todos los logros conseguidos">${I('crown', 18)}Maestría</span>` : ''}
                    <button type="button" class="lb-info position-absolute rounded-circle z-2" data-info="${esc(g.id)}" aria-label="Ficha de ${esc(g.name)}" title="Ver ficha">${I('info', 18)}</button>
                </div>
                <div class="lb-body flex-column">
                    <div class="lb-name d-flex flex-column"><h3>${esc(g.name)}</h3><span class="lb-col d-inline-flex align-items-center fw-semibold text-body-secondary"><i aria-hidden="true"></i>${esc(col.name)}</span></div>
                    <p class="lb-tag text-body-secondary overflow-hidden">${esc(g.tagline || '')}</p>
                    ${feats ? `<div class="lb-feats flex-wrap">${feats}</div>` : ''}
                    <div class="lb-stats align-items-center text-body-tertiary justify-content-between">
                        <span title="Partidas jugadas">${I('gamepad', 15)}<b>${formatNumber(gs.played)}</b></span>
                        ${gs.played ? `<span class="lb-wr text-body-secondary" style="--p:${pct}%" title="Victorias: ${pct}%"><i></i>${pct}%</span>` : '<span class="lb-try fw-bold">¡Pruébalo!</span>'}
                        <span title="Mejor marca">${I('trophy', 15)}<b>${gs.bestScore > 0 ? formatNumber(gs.bestScore) : '—'}</b></span>
                    </div>
                    <div class="lb-actions d-flex align-items-center justify-content-center"><span class="lb-play d-inline-flex align-items-center justify-content-center rounded-pill">${I('play', 16)}Jugar</span>${favBtn(g, fav)}</div>
                </div>
            </a>`;
    }

    /** Ficha de «Seguir jugando»: portada de color con el nombre encima, Jugar y favorito. */
    function recentCard(g, favs, last) {
        const col = collectionOf(g.id);
        return `
            <a class="lb-rc d-flex flex-column overflow-hidden text-decoration-none" href="#/game/${esc(g.id)}" style="${tileStyle(g)};--col:${esc(col.color)}">
                <span class="lb-rc-cover position-relative d-grid overflow-hidden">
                    <span class="lb-cover-ic position-absolute lh-1" aria-hidden="true">${esc(g.emoji)}</span>
                    <span class="lb-rc-txt position-absolute d-flex flex-column"><b>${esc(g.name)}</b><small>${esc(col.name)}${last ? ` · ${esc(timeAgo(last.at))}` : ''}</small></span>
                </span>
                <span class="lb-actions d-flex align-items-center justify-content-center"><span class="lb-play d-inline-flex align-items-center justify-content-center rounded-pill">${I('play', 16)}Jugar</span>${favBtn(g, favs.includes(g.id))}</span>
            </a>`;
    }

    Nexus.ui.pages.library = {
        title: 'Biblioteca',

        render(root) {
            const all = Nexus.games.registry.available();
            const soon = Nexus.games.registry.comingSoon();
            const byId = new Map(all.map(g => [g.id, g]));
            const cols = CO().withGames();
            const P = prefs();
            let query = Nexus.ui.searchQuery || '', filter = '';
            let cat = cols.some(c => c.id === Nexus.ui.gotoCollection) ? Nexus.ui.gotoCollection : '';
            Nexus.ui.gotoCollection = null;
            let sort = SORTS.some(s => s.id === P.sort) ? P.sort : 'played';
            let view = P.view === 'list' ? 'list' : 'grid';
            const totals = Nexus.services.progress.totals();
            const nOnline = all.filter(isOnline).length, nDaily = all.filter(isDaily).length;
            const playTime = (Nexus.services.users.data() || { meta: {} }).meta.playTime || 0;

            root.innerHTML = `
                <div class="page-body lb">
                    <h1 class="visually-hidden">Biblioteca de juegos</h1>
                    <section class="lb-hero position-relative overflow-hidden d-grid align-items-center gap-4">
                        ${B().decor('hero')}
                        <div class="lb-hero-body position-relative z-1 d-flex flex-column align-items-start">
                            <span class="lb-kicker d-inline-flex align-items-center gap-2 rounded-pill text-uppercase">${diamond()}Biblioteca</span>
                            <h2 class="lb-title lh-1">Elige tu próxima <span class="y">partida</span></h2>
                            <p class="lb-sub">Descubre, juega y compite en nuestros minijuegos.</p>
                            <p class="lb-meta"><b>${all.length}</b> juegos · <b>${cols.length}</b> colecciones · <b>${nOnline}</b> con modo online · <b>${nDaily}</b> con reto diario</p>
                            <label class="lb-search d-flex align-items-center">${I('search', 20)}
                                <input type="search" id="lib-search" placeholder="Buscar por nombre, tipo o colección…" aria-label="Buscar juego" autocomplete="off" value="${esc(query)}" /></label>
                        </div>
                        <div class="lb-hero-art position-absolute z-0 pe-none" aria-hidden="true">${I('gamepad', null, 'lb-pad')}</div>
                        <div class="lb-stats-hero position-relative z-1 d-grid">
                            <div class="lb-kpi d-flex flex-column align-items-center gap-1 text-center" style="--k:#A879FF">${I('play', 26)}<b>${formatNumber(totals.played)}</b><small>Partidas</small></div>
                            <div class="lb-kpi d-flex flex-column align-items-center gap-1 text-center" style="--k:var(--primary)">${I('trophy', 26)}<b>${formatNumber(totals.wins)}</b><small>Victorias</small></div>
                            <div class="lb-kpi d-flex flex-column align-items-center gap-1 text-center" style="--k:#4B8DFF">${I('clock', 26)}<b>${esc(formatDuration(playTime))}</b><small>Jugado</small></div>
                        </div>
                    </section>

                    <nav class="lb-tabs overflow-x-auto" aria-label="Colecciones">
                        <button type="button" class="lb-tab fw-semibold d-inline-flex align-items-center" data-cat="" aria-pressed="false"><span class="lb-tab-ic d-grid">${I('grid', 22)}</span>Todos<small>${all.length}</small></button>
                        ${cols.map(c => `<button type="button" class="lb-tab fw-semibold d-inline-flex align-items-center" data-cat="${esc(c.id)}" aria-pressed="false" style="--col:${esc(c.color)}">
                            <span class="lb-tab-ic d-grid" style="color:${esc(c.color)}" aria-hidden="true">${esc(c.emoji)}</span>${esc(c.name)}<small>${c.list.length}</small></button>`).join('')}
                    </nav>

                    <section class="lb-panel flex-column gap-3" id="lib-recent" hidden></section>

                    <section class="lb-all">
                        <header class="lb-head d-flex align-items-center justify-content-between flex-wrap">
                            <h2><span class="lb-head-ic d-grid" aria-hidden="true">${I('starFill', 26)}</span><span id="lib-title">Todos los juegos</span><small id="lib-count"></small></h2>
                            <div class="lb-tools d-flex align-items-center">
                                <label class="lb-select position-relative d-inline-flex align-items-center"><span class="visually-hidden">Ordenar</span>
                                    <select id="lib-sort">${SORTS.map(s => `<option value="${s.id}"${s.id === sort ? ' selected' : ''}>${s.label}</option>`).join('')}</select>${I('chevronDown', 16)}</label>
                                <div class="lb-view d-inline-flex gap-1 p-1" role="group" aria-label="Vista">
                                    <button type="button" data-view="grid" aria-label="Cuadrícula" title="Cuadrícula">${I('grid', 18)}</button>
                                    <button type="button" data-view="list" aria-label="Lista" title="Lista">${I('menu', 18)}</button>
                                </div>
                            </div>
                        </header>
                        <div class="lb-filters d-flex gap-2" role="group" aria-label="Filtros">
                            ${FILTERS.map(f => `<button type="button" class="lb-chip d-inline-flex align-items-center rounded-pill fw-bold" data-filter="${f.id}" aria-pressed="false">${I(f.icon, 16)}${f.label}</button>`).join('')}
                        </div>
                        <div id="lib-content"></div>
                        <div class="lb-empty text-body-secondary flex-column align-items-center text-center" id="lib-empty" hidden>${I('search', 44)}<p>Ningún juego coincide con tu búsqueda.</p><button type="button" class="btn btn-ghost" id="lib-reset">Ver todos los juegos</button></div>
                    </section>
                </div>`;

            const content = $('#lib-content', root), empty = $('#lib-empty', root);

            const drawRecent = () => {
                const hist = Nexus.services.progress.history(60), seen = [];
                for (const h of hist) { if (!seen.includes(h.game) && byId.has(h.game)) seen.push(h.game); if (seen.length >= 8) break; }
                const box = $('#lib-recent', root);
                box.hidden = !seen.length || !!query || !!filter || !!cat;
                if (box.hidden) { box.innerHTML = ''; return; }
                box.innerHTML = `
                    <header class="lb-head d-flex align-items-center justify-content-between flex-wrap">
                        <h2><span class="lb-head-ic d-grid" aria-hidden="true">${I('playPause', 28)}</span><span>Seguir jugando<small class="lb-head-sub">Continúa donde lo dejaste</small></span></h2>
                        <a class="lb-more d-inline-flex align-items-center gap-2 rounded-pill text-decoration-none fw-bold" href="#/stats">Ver todo ${I('arrow', 16)}</a>
                    </header>
                    <div class="lb-track gap-3 overflow-x-auto">${seen.map(id => recentCard(byId.get(id), prefs().favs, hist.find(h => h.game === id))).join('')}</div>`;
            };

            const match = (g) => {
                const col = collectionOf(g.id);
                if (cat && col.id !== cat) return false;
                if (filter === 'online' && !isOnline(g)) return false;
                if (filter === 'daily' && !isDaily(g)) return false;
                if (filter === 'new' && Nexus.services.progress.stats(g.id).played) return false;
                if (filter === 'fav' && !prefs().favs.includes(g.id)) return false;
                if (!query) return true;
                const up = Nexus.util.fold;
                return up([g.name, g.tagline, g.description, g.tags.join(' '), col.name].join(' ')).includes(up(query));
            };

            const grid = (list) => `<div class="lb-grid${view === 'list' ? ' is-list' : ''}">${list.map(g => card(g, prefs().favs)).join('')}</div>`;
            const section = (c, list) => `
                <section class="lb-sec d-flex flex-column" id="col-${c.id}" style="--col:${c.color}">
                    <div class="lb-sec-head d-flex overflow-hidden align-items-center"><span class="lb-sec-ic d-grid" aria-hidden="true">${c.icon || esc(c.emoji)}</span>
                        <div><h3>${esc(c.name)}</h3><p>${esc(c.desc)}</p></div><span class="lb-sec-n d-grid">${list.length}</span></div>
                    ${grid(list)}
                </section>`;
            const played = (g) => Nexus.services.progress.stats(g.id).played;

            const draw = () => {
                const favs = prefs().favs;
                let html = '', count = 0;
                const list = all.filter(match);
                count = list.length;
                if (sort === 'col' && !cat) {
                    const favList = favs.map(id => byId.get(id)).filter(g => g && match(g));
                    if (favList.length && filter !== 'fav') html += section({ id: 'favoritos', name: 'Tus favoritos', icon: I('starFill', 24), color: '#FFD43B', desc: 'Los que has marcado con la estrella.' }, favList);
                    for (const c of cols) { const l = c.list.filter(match); if (l.length) html += section(c, l); }
                } else if (list.length) {
                    list.sort(sort === 'az'
                        ? (a, b) => a.name.localeCompare(b.name, 'es')
                        : (a, b) => played(b) - played(a) || a.name.localeCompare(b.name, 'es'));
                    html += grid(list);
                }
                const soonList = soon.filter(g => !cat && (!query || (g.name + ' ' + g.tags.join(' ')).toLowerCase().includes(query.toLowerCase())));
                if (soonList.length && !filter) html += `<section class="lb-sec d-flex flex-column soon"><div class="lb-sec-head d-flex overflow-hidden align-items-center"><span class="lb-sec-ic d-grid">${I('lock', 22)}</span><div><h3>Próximamente</h3><p>En camino</p></div></div>
                    <div class="games-grid lb-grid">${soonList.map(Nexus.ui.components.comingSoonCard).join('')}</div></section>`;
                content.innerHTML = html;
                empty.hidden = count + (filter ? 0 : soonList.length) > 0;
                const c = cols.find(x => x.id === cat);
                $('#lib-title', root).textContent = c ? c.name : (filter === 'fav' ? 'Tus favoritos' : 'Todos los juegos');
                $('#lib-count', root).textContent = `${count} juego${count === 1 ? '' : 's'}`;
                $$('[data-cat]', root).forEach(b => { const on = b.dataset.cat === cat; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
                $$('[data-filter]', root).forEach(b => { const on = b.dataset.filter === filter; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
                $$('[data-view]', root).forEach(b => { const on = b.dataset.view === view; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
                drawRecent();
            };

            // ── Eventos ──
            $('#lib-search', root).addEventListener('input', (e) => { query = e.target.value.trim(); draw(); });
            const onSearch = (q) => { if (!root.isConnected) return; query = q || ''; $('#lib-search', root).value = query; draw(); };
            Nexus.bus.on('search:change', onSearch);
            $$('[data-cat]', root).forEach(b => b.addEventListener('click', () => {
                cat = b.dataset.cat; Nexus.audio.play('click'); draw();
                if (cat) $('.lb-all', root).scrollIntoView({ behavior: 'smooth', block: 'start' });
            }));
            $$('[data-filter]', root).forEach(b => b.addEventListener('click', () => {
                filter = filter === b.dataset.filter ? '' : b.dataset.filter;
                Nexus.audio.play('click'); draw();
            }));
            $('#lib-sort', root).addEventListener('change', (e) => { sort = e.target.value; prefs().sort = sort; savePrefs(); draw(); });
            $$('[data-view]', root).forEach(b => b.addEventListener('click', () => {
                view = b.dataset.view; prefs().view = view; savePrefs(); Nexus.audio.play('click'); draw();
            }));
            $('#lib-reset', root).addEventListener('click', () => {
                filter = ''; query = ''; cat = ''; $('#lib-search', root).value = ''; draw();
            });
            // Ficha y favoritos: botones dentro del enlace de la tarjeta
            root.addEventListener('click', (e) => {
                const i = e.target.closest('[data-info]');
                if (i) { e.preventDefault(); e.stopPropagation(); Nexus.ui.router.navigate('info/' + i.dataset.info); return; }
                const f = e.target.closest('[data-fav]'); if (!f) return;
                e.preventDefault(); e.stopPropagation();
                const id = f.dataset.fav, on = CO().toggleFav(id);
                Nexus.audio.play(on ? 'orbCollect' : 'click');
                Nexus.ui.toast(on ? `${byId.get(id).name} añadido a favoritos` : `${byId.get(id).name} quitado de favoritos`, { icon: '★' });
                draw();
            });
            $$('[data-soon]', root).forEach(c => c.addEventListener('click', () => Nexus.ui.toast('Este juego estará disponible próximamente', { icon: '🔒' })));
            draw();
            return () => { Nexus.bus.off && Nexus.bus.off('search:change', onSearch); };
        }
    };
})();
