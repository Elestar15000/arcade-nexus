/* ============================================================
   NEXUS ARCADE · ui/pages/home.js — Inicio del launcher
   Diseño corporativo (índigo + Arcade Yellow, Outfit/Inter):
     · banner con carrusel: los banners de la base de datos
       (se editan en el panel de escritorio; ver ui/banners.js):
       ruleta de la Tienda, la marca, el reto de hoy y tu juego
     · «Tu progreso»: nivel con barra de XP y 4 contadores
     · Juegos destacados (fichas de colores), retos de hoy,
       seguir jugando, categorías, logros y actividad
   ============================================================ */
import { Nexus } from '../../core/namespace.js';
(function () {
    'use strict';

    const { esc, $, $$, formatNumber, timeAgo } = Nexus.util;
    const C = Nexus.ui.components;
    const CO = () => Nexus.games.collections;
    const R = () => Nexus.games.registry;
    const B = () => Nexus.ui.brand;

    /** Juegos destacados (el color de cada ficha sale de games/collections.js: tileColors). */
    const FEATURED = ['chess', 'solitaire', 'snake', 'minesweeper', 'g2048', 'tetris', 'poker', 'wordle', 'pacman', 'battleship', 'sudoku', 'pong'];
    /** Color de cada categoría (secundarios de la marca). */
    const CAT = { clasicos: ['#FF914D', '🕹️'], cartas: ['#FF6584', '🃏'], mentales: ['#A879FF', '🧩'], estrategia: ['#4B8DFF', '♟️'], deportes: ['#22c55e', '🏅'] };

    function greeting() {
        const h = new Date().getHours();
        return h < 6 ? 'Buenas noches' : h < 13 ? 'Buenos días' : h < 21 ? 'Buenas tardes' : 'Buenas noches';
    }

    /** Ficha de juego de colores (como en el diseño): icono grande sobre degradado y nombre. */
    function tile(g, i, sub) {
        const [a, b] = CO().tileColors(g);
        return `<a class="nh-tile position-relative overflow-hidden text-decoration-none d-flex flex-column align-items-center justify-content-end gap-1" href="#/game/${esc(g.id)}" style="--ta:${a};--tb:${b}" title="${esc(g.name)} · ${esc(g.tagline || '')}">
            <span class="nh-tile-spot position-absolute" aria-hidden="true"></span>
            <span class="nh-tile-ic position-absolute" aria-hidden="true">${esc(g.emoji)}</span>
            <span class="nh-tile-name fw-bold text-center">${esc(g.name)}</span>
            ${sub ? `<span class="nh-tile-sub">${sub}</span>` : ''}
        </a>`;
    }

    /** Datos para los marcadores {{…}} de los banners (ver src/ui/banners.js). */
    function bannerCtx(data, user) {
        const P = Nexus.services.progress, RW = Nexus.services.rewards, fmt = formatNumber;
        const text = { saludo: greeting(), jugador: user ? user.name : '' }, html = {}, flags = {}, groups = {}, color = {};
        html.decoracion = B().decor('hero'); html.logo3d = B().logo3d('nh-logo3d');
        const pend = CO().dailies().find(d => !d.done);
        if (pend) {
            groups.reto = true; color.reto = pend.game.accent || '#7b4dff';
            Object.assign(text, { 'reto.titulo': pend.label, 'reto.texto': `${pend.name} · ${pend.text}`, 'reto.nombre': pend.name, 'reto.emoji': pend.game.emoji, 'reto.enlace': pend.href, 'reto.ficha': `#/info/${pend.game.id}` });
        }
        const last = data.history[0] && R().get(data.history[0].game);
        let g = null;
        if (last && (!pend || last.id !== pend.game.id)) {
            const gs = P.stats(last.id);
            g = { g: last, label: '⏯️ Sigue jugando', text: `${gs.played} partida${gs.played === 1 ? '' : 's'} · récord ${gs.bestScore ? fmt(gs.bestScore) : '—'}. ${last.tagline || ''}`, cta: 'Continuar' };
        } else {
            const fresh = R().available().filter(x => !P.stats(x.id).played);
            const f = fresh[Math.floor(Math.random() * fresh.length)];
            if (f) g = { g: f, label: '✨ Sin estrenar', text: f.description || f.tagline, cta: 'Probarlo' };
        }
        if (g) {
            groups.juego = true; color.juego = g.g.accent || '#7b4dff';
            Object.assign(text, { 'juego.nombre': g.g.name, 'juego.texto': g.text, 'juego.emoji': g.g.emoji, 'juego.etiqueta': g.label, 'juego.boton': g.cta, 'juego.enlace': `#/game/${g.g.id}`, 'juego.ficha': `#/info/${g.g.id}` });
        }
        const list = RW && RW.data() ? RW.roulettes() : [];
        const ro = list.find(r => !r.done) || list[0];
        if (ro) {
            groups.ruleta = ro.id;
            const free = !ro.cost, left = ro.endsAt ? ro.endsAt - Date.now() : 0;
            const days = Math.floor(left / 864e5), hours = Math.ceil(left / 36e5);
            Object.assign(text, {
                'ruleta.nombre': ro.name, 'ruleta.descripcion': ro.desc, 'ruleta.coste': free ? 'gratis' : `${fmt(ro.cost)} Rombos`, 'ruleta.tiradas': String(ro.left),
                'ruleta.premio': ro.last ? ro.last.name : '', 'ruleta.termina': left > 0 ? `Termina en ${days >= 1 ? `${days} día${days === 1 ? '' : 's'}` : `${hours} h`}` : '',
                'ruleta.boton': ro.done ? '🎖️ Ver mi colección' : free ? '🎡 Girar gratis' : `🎡 Girar · ${fmt(ro.cost)} Rombos`,
                'ruleta.texto': ro.done ? (ro.last ? `Ya tienes «${ro.last.name}». Equípalo y presume en el perfil y las clasificaciones.` : 'Ya tienes todos sus premios.')
                    : `Gira ${free ? 'gratis' : `por ${fmt(ro.cost)} Rombos`} en la Tienda y llévate uno de estos premios${ro.left > 1 ? ` (te quedan ${ro.left} giros)` : ''}.`
            });
            html['ruleta.premios'] = ro.prizes.map(it => it.kind === 'title' ? Nexus.ui.titleChip(it, 'sm') : `<span class="nh-prize d-inline-flex align-items-center rounded-pill fw-bold">${esc(it.name)}</span>`).join('');
            Object.assign(flags, { 'ruleta.girada': !!(ro.st && ro.st.n), 'ruleta.completada': ro.done, 'ruleta.gratis': free });
        }
        return { text, html, flags, groups, color, icon: (n) => B().icon(n, 20) };
    }

    /** Diapositivas: los banners de la base de datos (o los de la web) que tienen sus datos. */
    function slides(data, user) {
        const RW = Nexus.services.rewards, BN = Nexus.ui.banners;
        const list = ((RW && RW.banners && RW.banners()) || window.NEXUS_BANNERS || []).filter(b => b && b.on !== false);
        const ctx = bannerCtx(data, user), out = [];
        for (const b of list) {
            const html = BN.render(b.html, Object.assign({}, ctx, { html: Object.assign({}, ctx.html, { svg: b.svg || '' }) }));
            if (html === null) continue;
            const used = BN.needs(b.html);
            out.push({ id: b.id, html, css: BN.scopeCss(b.css, '.nh-bn-' + b.id), c: used.includes('reto') ? ctx.color.reto : used.includes('juego') ? ctx.color.juego : '', ruleta: used.includes('ruleta') ? ctx.groups.ruleta : '',
                label: ctx.text[used[0] + (used[0] === 'reto' ? '.titulo' : '.nombre')] || (b.id === 'brand' ? 'Nexus Arcade' : b.id) });
        }
        return out;
    }

    function slideHtml(s, i) {
        return `<article class="nh-slide nh-bn nh-bn-${esc(s.id)} nh-slide-${esc(s.id)} ${i === 0 ? 'on' : ''}" data-i="${i}"${s.c ? ` style="--c:${esc(s.c)}"` : ''}${s.ruleta ? ` data-ro="${esc(s.ruleta)}"` : ''}${i === 0 ? '' : ' aria-hidden="true"'}>${s.html}</article>`;
    }

    /** Cabecera de sección: icono amarillo, título y botón «Ver todos». */
    const head = (icon, title, link, linkText, extra = '') => `
        <header class="nh-head d-flex align-items-center justify-content-between"><h2><span class="nh-head-ic d-grid" aria-hidden="true">${icon}</span>${esc(title)}</h2>
            <span class="d-flex align-items-center gap-2">${extra}${link ? `<a class="nh-more" href="${esc(link)}">${esc(linkText || 'Ver todos')} ${B().icon('arrow', 16)}</a>` : ''}</span></header>`;

    /** «Casi lo tienes» + misiones de hoy + Ruleta de títulos (sistema de logros y recompensas). */
    function goals() {
        const A = Nexus.services.achievements, RW = Nexus.services.rewards;
        if (!RW || !RW.data()) return '';
        const near = A.near(3), M = RW.missions(), dia = Nexus.ui.celebrate.diamond;
        const rl = RW.roulettes(), ro = rl.find(r => !r.done), won = rl.find(r => r.last);
        const bar = (p) => `<span class="nh-gbar"><i style="width:${Math.max(0, Math.min(100, p))}%"></i></span>`;
        return `<div class="nh-goals d-grid">
            <section class="nh-panel d-flex flex-column nh-goal">
                ${head('🎯', 'Casi lo tienes', '#/achievements', 'Logros')}
                ${near.length ? `<ul class="nh-near">${near.map(x => {
                    const p = x.prog, tracked = RW.tracked() === x.def.id;
                    return `<li${tracked ? ' class="tracked"' : ''}><span class="nh-near-ic d-grid">${esc(x.def.icon)}</span>
                        <span class="nh-near-txt d-flex flex-column"><b>${tracked ? '📌 ' : ''}${esc(x.def.name)}</b><small>${esc(x.def.desc)}</small>${bar(x.ratio * 100)}</span>
                        <span class="nh-near-n text-nowrap d-inline-flex align-items-center gap-1">${p ? `${formatNumber(p.value)}/${formatNumber(p.target)}` : ''}</span></li>`; }).join('')}</ul>`
                    : C.empty('🏅', '¡Juega para empezar!', 'Aquí verás los logros que tienes más cerca.')}
            </section>
            <section class="nh-panel d-flex flex-column nh-goal">
                ${head('📅', 'Misiones de hoy', '#/achievements/misiones', 'Ver todas')}
                <ul class="nh-missions">${M.daily.map(m => `<li class="${m.done ? (m.claimed ? 'done' : 'ready') : ''}"><span class="nh-m-tier text-uppercase t-${esc(m.tier)}">${esc(RW.TIER_LABEL[m.tier])}</span>
                    <span class="nh-near-txt d-flex flex-column"><b>${esc(m.text)}</b>${bar(m.prog / m.n * 100)}</span><span class="nh-near-n text-nowrap d-inline-flex align-items-center gap-1">${m.done && m.claimed ? '✓' : m.done ? `<a class="nh-claim" href="#/achievements/misiones">Reclamar</a>` : `${dia(13)} ${RW.MISSION_ROMBOS[m.tier]}`}</span></li>`).join('')}</ul>
                <a class="nh-season d-flex flex-column mt-1 text-decoration-none" href="#/cosmetics" data-roulette${ro ? ` data-ro="${esc(ro.id)}"` : ''}>
                    <span>${ro ? `<b>🎡 ${esc(ro.name)}</b> · ${ro.cost ? `gira por ${formatNumber(ro.cost)} Rombos` : '¡tienes un giro gratis!'}` : won && won.last ? `<b>Tu premio</b> · ${won.last.kind === 'title' ? Nexus.ui.titleChip(won.last, 'sm') : esc(won.last.name)}` : '<b>🛍 Tienda</b> · cosméticos para ti y para Nexito'}</span>
                    <small>🔥 Racha de ${esc(Nexus.services.pet.name())}: ${Nexus.services.pet.streak().count} · ${dia(13)} ${formatNumber(RW.balance())} Rombos</small></a>
            </section>
        </div>`;
    }

    Nexus.ui.pages.home = {
        title: 'Inicio',

        render(root) {
            const users = Nexus.services.users, progress = Nexus.services.progress;
            const user = users.current(), data = users.data();
            const games = R().available();
            const totals = progress.totals();
            const lv = progress.level();
            const A = Nexus.services.achievements;
            const dailies = CO().dailies();
            const dailyDone = dailies.filter(d => d.done).length;
            const sl = slides(data, user);
            const featured = FEATURED.map(id => R().get(id)).filter(Boolean).slice(0, 6);
            const recentIds = [];
            for (const h of data.history) { if (!recentIds.includes(h.game) && R().get(h.game)) recentIds.push(h.game); if (recentIds.length >= 6) break; }
            const lastOf = (id) => data.history.find(h => h.game === id);
            const unlockedIds = Object.entries(data.achievements).sort((a, b) => b[1] - a[1]).slice(0, 4);
            const recent = progress.history(5);

            root.innerHTML = `
                <div class="page-body nh">
                    <h1 class="visually-hidden">Inicio · ${esc(greeting())}, ${esc(user.name)}</h1>
                    <div class="nh-top d-grid align-items-stretch">
                        <section class="nh-hero position-relative overflow-hidden" id="hcar" aria-roledescription="carrusel" aria-label="Destacados" tabindex="0">
                            ${sl.some(s => s.css) ? `<style>${sl.map(s => s.css).join('\n')}</style>` : ''}
                            ${sl.map(slideHtml).join('')}
                            ${sl.length > 1 ? `<div class="nh-dots position-absolute d-flex gap-2 z-2" role="tablist" aria-label="Diapositivas">${sl.map((s, i) => `<button type="button" role="tab" aria-selected="${i === 0}" class="${i === 0 ? 'on' : ''}" data-dot="${i}" aria-label="${esc(s.label)}"></button>`).join('')}</div>` : ''}
                        </section>

                        <a class="nh-prog d-flex flex-column gap-3 text-decoration-none" href="#/profile" aria-label="Tu progreso: nivel ${lv.level}">
                            <h2 class="nh-prog-title d-flex align-items-center fw-bold">${B().icon('bars', 22)} Tu progreso</h2>
                            <div class="nh-prog-lv d-grid align-items-center">
                                <span class="nh-star" aria-hidden="true">⭐</span>
                                <span class="nh-prog-lvtxt d-flex align-items-center"><b>Nivel ${lv.level}</b><span class="nh-bar overflow-hidden"><i style="width:${lv.pct}%"></i></span></span>
                                <small>${formatNumber(lv.xp)} / ${formatNumber(lv.next)} XP</small>
                            </div>
                            <div class="nh-stats d-grid">
                                <span class="nh-stat d-grid align-items-center"><i aria-hidden="true">🎮</i><b>${formatNumber(totals.played)}</b><small>Partidas</small></span>
                                <span class="nh-stat d-grid align-items-center"><i aria-hidden="true">🏆</i><b>${formatNumber(totals.wins)}</b><small>Victorias</small></span>
                                <span class="nh-stat d-grid align-items-center"><i aria-hidden="true">🏅</i><b>${A.countUnlocked()}</b><small>Logros</small></span>
                                <span class="nh-stat d-grid align-items-center"><i aria-hidden="true">🔥</i><b>${formatNumber(Nexus.services.pet.streak() ? Nexus.services.pet.streak().count : 0)}</b><small>Días de racha</small></span>
                            </div>
                            <span class="nh-prog-rank text-body-tertiary mt-auto">${esc(lv.rank.icon)} ${esc(lv.rank.name)} · ${esc(greeting())}, <b>${esc(user.name)}</b></span>
                        </a>
                    </div>

                    ${Nexus.ui.nexito.card()}
                    ${goals()}

                    <section class="nh-sec">
                        ${head(B().icon('grid', 24), 'Juegos destacados', '#/library', 'Ver todos')}
                        <div class="nh-tiles d-grid">${featured.map((g, i) => tile(g, i)).join('')}</div>
                    </section>

                    <section class="nh-sec lrow" id="home-dailies">
                        ${head('📅', 'Retos de hoy', null, null, `<span class="nh-count text-body-secondary fw-medium me-1">${dailyDone}/${dailies.length} completados</span>
                            <button type="button" class="lrow-btn nh-arrow" data-scroll="-1" aria-label="Anterior">‹</button><button type="button" class="lrow-btn nh-arrow" data-scroll="1" aria-label="Siguiente">›</button>`)}
                        <div class="lrow-track nh-track">${dailies.map(d => `
                            <a class="quick-card daily-card nh-daily ${d.done ? 'done' : ''}" href="${esc(d.href)}">
                                <span class="nh-daily-ic d-grid" style="--c:${esc(d.accent || '#7b4dff')}">${esc(d.emoji)}</span>
                                <span class="nh-daily-txt d-flex flex-column"><b>${esc(d.label)}</b><small>${esc(d.name)}</small></span>
                                <span class="nh-daily-st rounded-pill fw-bold">${d.done ? '✓' : 'Jugar'}</span>
                            </a>`).join('')}</div>
                    </section>

                    ${recentIds.length ? `<section class="nh-sec lrow" id="home-recent">
                        ${head('⏯️', 'Seguir jugando', '#/stats', 'Estadísticas', `<button type="button" class="lrow-btn nh-arrow" data-scroll="-1" aria-label="Anterior">‹</button><button type="button" class="lrow-btn nh-arrow" data-scroll="1" aria-label="Siguiente">›</button>`)}
                        <div class="lrow-track nh-track nh-track-tiles">${recentIds.map((id, i) => { const h = lastOf(id); return tile(R().get(id), i + 2, h ? `${h.won ? '🏆' : '🕹️'} ${esc(timeAgo(h.at))}` : ''); }).join('')}</div>
                    </section>` : ''}

                    <section class="nh-sec">
                        ${head('🗂️', 'Categorías', '#/library', 'Biblioteca')}
                        <div class="nh-cats d-grid">${CO().withGames().map(c => { const [col, emo] = CAT[c.id] || [c.color, c.emoji]; return `
                            <a class="nh-cat" href="#/library" data-col="${esc(c.id)}" style="--c:${esc(col)}">
                                <span class="nh-cat-ic d-grid" aria-hidden="true">${esc(emo)}</span>
                                <span class="nh-cat-txt d-flex flex-column"><b>${esc(c.name)}</b><small>${c.list.length} juego${c.list.length === 1 ? '' : 's'}</small></span>
                                <span class="nh-cat-peek d-flex" aria-hidden="true">${c.list.slice(0, 3).map(g => `<i>${esc(g.emoji)}</i>`).join('')}</span>
                                ${B().icon('chevronRight', 20, 'nh-cat-go')}
                            </a>`; }).join('')}</div>
                    </section>

                    <div class="nh-bottom d-grid">
                        <section class="nh-panel d-flex flex-column">
                            ${head('🏅', 'Logros recientes', '#/achievements', 'Ver todos')}
                            ${unlockedIds.length
                                ? `<div class="ach-list flex-column">${unlockedIds.map(([id, at]) => A.get(id) ? C.achievementCard(A.get(id), at, true) : '').join('')}</div>`
                                : C.empty('🏅', 'Aún sin logros', 'Juega una partida para desbloquear el primero.')}
                        </section>
                        <section class="nh-panel d-flex flex-column">
                            ${head('🕑', 'Actividad reciente', '#/stats', 'Estadísticas')}
                            ${recent.length
                                ? `<ul class="history-list d-flex flex-column">${recent.map(C.historyRow).join('')}</ul>`
                                : C.empty('🕑', 'Sin partidas todavía', 'Tus últimas partidas aparecerán aquí.')}
                        </section>
                    </div>
                </div>`;

            Nexus.ui.launcher.bindRows(root);
            // Una categoría abre la biblioteca con esa colección seleccionada
            $$('.nh-cat[data-col]', root).forEach(a => a.addEventListener('click', () => { Nexus.ui.gotoCollection = a.dataset.col; }));
            $$('[data-cos-tab]', root).forEach(a => a.addEventListener('click', () => { Nexus.ui.cosmeticsTab = a.dataset.cosTab; }));
            $$('[data-roulette]', root).forEach(a => a.addEventListener('click', (e) => {
                e.preventDefault();
                const id = a.dataset.ro || (a.closest('[data-ro]') || {}).dataset && a.closest('[data-ro]').dataset.ro;
                const ro = Nexus.services.rewards.roulettes().find(r => r.id === id);
                if (ro && ro.done) { Nexus.ui.cosmeticsTab = 'coleccion'; location.hash = '#/cosmetics'; } else Nexus.ui.openRoulette(id);
            }));
            $$('.nh-goal .nh-more', root).forEach((a, i) => a.addEventListener('click', () => { Nexus.ui.achievementsTab = i === 1 ? 'misiones' : 'logros'; }));

            // Carrusel del banner
            const car = $('#hcar', root);
            let cur = 0, timer = 0, alive = true;
            const show = (i) => {
                cur = (i + sl.length) % sl.length;
                $$('.nh-slide', car).forEach((s, k) => { s.classList.toggle('on', k === cur); s.toggleAttribute('aria-hidden', k !== cur); $$('a', s).forEach(a => { a.tabIndex = k === cur ? 0 : -1; }); });
                $$('[data-dot]', car).forEach((d, k) => { d.classList.toggle('on', k === cur); d.setAttribute('aria-selected', String(k === cur)); });
            };
            const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'reduced';
            const auto = () => { clearInterval(timer); if (sl.length > 1 && !reduced) timer = setInterval(() => { if (alive && !document.hidden) show(cur + 1); }, 8000); };
            $$('[data-dot]', car).forEach(d => d.addEventListener('click', () => { show(+d.dataset.dot); auto(); }));
            car.addEventListener('mouseenter', () => clearInterval(timer));
            car.addEventListener('mouseleave', auto);
            car.addEventListener('focusin', () => clearInterval(timer));
            car.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { show(cur + (e.key === 'ArrowLeft' ? -1 : 1)); auto(); } });
            show(0); auto();
            // Si llegan banners nuevos de la base de datos con la página abierta, se vuelve a pintar
            const RWS = Nexus.services.rewards, sig = JSON.stringify(RWS && RWS.banners ? RWS.banners() : null);
            const onCatalog = () => { if (alive && root.isConnected && JSON.stringify(RWS.banners()) !== sig && Nexus.ui.router) Nexus.ui.router.render(); };
            Nexus.bus.on('rewards:catalog', onCatalog);
            return () => { alive = false; clearInterval(timer); if (Nexus.bus.off) Nexus.bus.off('rewards:catalog', onCatalog); };
        }
    };
})();
