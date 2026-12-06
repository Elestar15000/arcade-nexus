/* ============================================================
   NEXUS ARCADE · ui/pages/cosmetics.js — Cosméticos
   Pestañas:
     · Tienda: Ruleta de títulos (un giro gratis por cuenta) y todo
       el catálogo, siempre (de jugador y de Nexito)
     · Colección: solo los cosméticos que ya tienes, para equipar
   Los Rombos se ganan en Logros (logros, misiones y rachas).
   También el pop-up de novedades (una vez por cuenta) al entrar.
   ============================================================ */
(function () {
    'use strict';

    const { esc, $$, pct, formatNumber } = Nexus.util;
    const C = Nexus.ui.components;
    const RW = () => Nexus.services.rewards;
    const CEL = () => Nexus.ui.celebrate;
    const TABS = [['tienda', 'Tienda', '🛍'], ['coleccion', 'Colección', '🎨']];
    const TONE = { oro: ['#FFE680', '#F2A900'], azul: ['#7FB2FF', '#3460F0'], menta: ['#7CF5C8', '#14B88A'], fuego: ['#FFB36B', '#FF3D5A'], violeta: ['#D7A6FF', '#7B4DFF'] };

    /** Rueda SVG de la Ruleta de títulos: un gajo por título con su color e icono. */
    function wheelSvg(items) {
        const n = items.length, c = 150, r = 142, pt = (a, rr) => [c + rr * Math.sin(a * Math.PI / 180), c - rr * Math.cos(a * Math.PI / 180)].map(v => v.toFixed(1)).join(' ');
        const segs = items.map((it, i) => {
            const a0 = i * 360 / n, a1 = (i + 1) * 360 / n, mid = (a0 + a1) / 2, [ca, cb] = TONE[it.tone] || TONE.oro;
            return `<defs><linearGradient id="rl-g${i}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${ca}"/><stop offset="1" stop-color="${cb}"/></linearGradient></defs>
                <path d="M${c} ${c} L${pt(a0, r)} A${r} ${r} 0 0 1 ${pt(a1, r)} Z" fill="url(#rl-g${i})" stroke="#141640" stroke-width="4"/>
                <g transform="rotate(${mid} ${c} ${c})"><g transform="rotate(${-mid} ${c} ${c - 90})"><circle cx="${c}" cy="${c - 90}" r="24" fill="#141640" opacity=".9"/><svg x="${c - 15}" y="${c - 105}" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="${ca}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${Nexus.ui.icons.GLYPHS[it.icon] || ''}</svg></g>
                <text x="${c}" y="${c - 52}" text-anchor="middle" class="rl-seg-n">${i + 1}</text></g>`;
        }).join('');
        const studs = Array.from({ length: 16 }, (_, i) => `<circle cx="${pt(i * 22.5, r + 1).split(' ')[0]}" cy="${pt(i * 22.5, r + 1).split(' ')[1]}" r="4" fill="#FFD43B"/>`).join('');
        return `<svg class="rl-svg" viewBox="0 0 300 300" aria-hidden="true">${segs}${studs}<circle cx="${c}" cy="${c}" r="30" fill="#141640" stroke="#FFD43B" stroke-width="5"/><svg x="${c - 14}" y="${c - 14}" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#FFD43B" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${Nexus.ui.icons.GLYPHS.sparkles || ''}</svg></svg>`;
    }
    const rombos = (n) => `<span class="rw-amount">${CEL().diamond(16)}${formatNumber(n)}</span>`;
    let family = 'all';

    /** Vista previa de un cosmético. */
    function preview(it) {
        const k = it.kind;
        if (/^pet-/.test(k) && Nexus.ui.nexito) return `<span class="rw-prev pet${k === 'pet-dome' ? ' dome' : ''}">${Nexus.ui.nexito.mini({ outfit: { [k]: it.id }, mood: 'happy', scene: k === 'pet-dome' })}</span>`;
        if (k === 'frame') return `<span class="rw-prev frame">${Nexus.ui.avatar.user(Object.assign({}, Nexus.services.users.current(), { frame: it.id }), 'lg')}</span>`;
        if (k === 'title') return `<span class="rw-prev title">${Nexus.ui.titleChip(it, 'md')}</span>`;
        if (k === 'avatar') return `<span class="rw-prev avatar">${Nexus.ui.avatar.html(it.id.slice(3), { size: 256 })}</span>`;
        if (k === 'banner') return `<span class="rw-prev banner b-${esc(it.id)}"></span>`;
        return '<span class="rw-prev"></span>';
    }
    Nexus.ui.rewardPreview = preview;

    Nexus.ui.pages.cosmetics = {
        title: 'Cosméticos',

        render(root) {
            let tab = TABS.some(t => t[0] === Nexus.ui.cosmeticsTab) ? Nexus.ui.cosmeticsTab : 'tienda';
            const focusRoulette = Nexus.ui.cosmeticsFocus === 'ruleta';
            Nexus.ui.cosmeticsTab = null; Nexus.ui.cosmeticsFocus = null;
            let spinning = false, landed = null;

            const head = () => {
                const owned = RW().data().cosmetics.owned.length, ro = RW().roulette();
                const titles = RW().data().cosmetics.owned.filter(id => (RW().item(id) || {}).kind === 'title').length;
                return `
                    ${Nexus.ui.brand.hero({ kicker: 'Cosméticos', title: 'Tu estilo,', accent: 'tu universo', sub: 'Viste a Nexito, cambia marcos, fondos y títulos, y gira gratis la Ruleta de títulos.',
                        meta: `<b>${owned}</b> cosmético${owned === 1 ? '' : 's'} en tu colección · Ruleta de títulos: <b>${ro.used ? 'ya girada' : '¡un giro gratis!'}</b>`, art: 'palette',
                        side: `<a class="rw-wallet nx-kpi" style="--k:var(--primary)" href="#/achievements" title="Gana Rombos con logros, misiones y rachas">${rombos(RW().balance())}<small>Rombos</small></a>
                            <div class="nx-kpi" style="--k:#A879FF">${Nexus.ui.brand.icon('crown', 26)}<b>${titles}</b><small>Título${titles === 1 ? '' : 's'}</small></div>` })}
                    <nav class="rw-tabs" role="tablist" aria-label="Secciones de cosméticos">
                        ${TABS.map(([id, label, ic]) => `<button type="button" role="tab" class="rw-tab${id === tab ? ' active' : ''}" data-tab="${id}" aria-selected="${id === tab}"><span aria-hidden="true">${ic}</span>${label}</button>`).join('')}
                    </nav>`;
            };

            // ── Ruleta de títulos: un giro gratis por cuenta ──
            const drawRuleta = () => {
                const ro = RW().roulette(), items = ro.items;
                const eq = RW().equipped('title');
                return `
                    <section class="rl card-surface${ro.used ? ' used' : ''}" id="ruleta" aria-labelledby="rl-h">
                        <span class="rl-glow" aria-hidden="true"></span>
                        <div class="rl-wheel-wrap">
                            <span class="rl-pointer" aria-hidden="true"></span>
                            <div class="rl-wheel" style="transform:rotate(${landed !== null ? landed : ro.used ? -(items.findIndex(x => x.id === ro.id) * 90 + 45) : 0}deg)">${wheelSvg(items)}</div>
                        </div>
                        <div class="rl-info">
                            <span class="rl-kicker">✨ Nuevo · Ruleta de títulos</span>
                            <h3 id="rl-h">${ro.used ? 'Ya tienes tu título' : 'Gira gratis y llévate un título'}</h3>
                            <p class="muted">${ro.used ? 'Sólo hay un giro por cuenta. Este es el que te tocó:' : 'Un único giro gratuito por cuenta. Te tocará uno de estos cuatro títulos exclusivos (no se venden):'}</p>
                            <ul class="rl-list">${items.map((it, i) => `<li class="${ro.id === it.id ? 'won' : ''}" data-rl="${esc(it.id)}"><span class="rl-n">${i + 1}</span>${Nexus.ui.titleChip(it, 'md')}${ro.id === it.id ? '<b class="rl-won">¡Tuyo!</b>' : ''}</li>`).join('')}</ul>
                            <div class="rl-acts">${ro.used
                                ? (eq === ro.id ? '<span class="rw-ok">✓ Lo llevas equipado</span>' : `<button type="button" class="btn btn-primary" data-equip="title" data-id="${esc(ro.id)}">Equipar «${esc(ro.item ? ro.item.name : '')}»</button>`)
                                : '<button type="button" class="btn btn-primary rl-spin" data-spin>🎡 Girar gratis</button><small class="muted">Sólo una vez · el título es para siempre</small>'}</div>
                        </div>
                    </section>`;
            };

            /** Gira: el servicio decide el título y la rueda se anima hasta su gajo. */
            const spin = (btn) => {
                if (spinning) return;
                const res = RW().spinRoulette();
                if (!res.ok) { Nexus.ui.toast(res.error, { type: 'warn' }); return draw(); }
                spinning = true; btn.disabled = true; btn.textContent = 'Girando…';
                const wheel = root.querySelector('.rl-wheel');
                const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
                const jitter = Math.random() * 50 - 25;
                const deg = 360 * 6 - (res.index * 90 + 45) + jitter;
                landed = deg;
                Nexus.audio.play('click');
                wheel.style.transition = reduced ? 'none' : 'transform 4.2s cubic-bezier(.12,.75,.12,1)';
                requestAnimationFrame(() => { wheel.style.transform = `rotate(${deg}deg)`; });
                setTimeout(() => {
                    spinning = false;
                    Nexus.audio.play('orbCollect');
                    draw();
                    const sec = root.querySelector('#ruleta');
                    if (sec) { sec.classList.add('rl-win'); CEL().burst(sec); }
                    reveal(res.item);
                }, reduced ? 200 : 4400);
            };

            /** Pop-up del título conseguido, con opción de equiparlo ya. */
            const reveal = (it) => {
                Nexus.ui.modal.open({ className: 'modal-sm rl-reveal', icon: '🎉', title: '¡Título conseguido!',
                    body: `<div class="rl-reveal-chip">${Nexus.ui.titleChip(it, 'lg')}</div><p class="modal-text">Ya es tuyo para siempre. Lúcelo en tu perfil, la barra lateral y las clasificaciones.</p>`,
                    actions: [{ label: 'Más tarde', value: false }, { label: 'Equipar ahora', kind: 'primary', onClick: () => { RW().equip('title', it.id); Nexus.ui.toast('Título equipado', { type: 'success' }); draw(); } }] });
            };

            const familyBar = () => `<div class="segmented rw-family" role="group" aria-label="Tipo de cosmético">
                ${[['all', 'Todo', '✨']].concat(RW().GROUPS.map(g => [g.id, g.name, g.icon])).map(([id, label, ic]) => `<button type="button" data-family="${id}" class="${family === id ? 'active' : ''}">${ic} ${label}</button>`).join('')}</div>`;
            const groups = () => RW().GROUPS.filter(g => family === 'all' || g.id === family);

            // ── Tienda: todo el catálogo, siempre ──
            const drawTienda = () => {
                const bal = RW().balance(), all = RW().shopItems();
                const card = (it) => {
                    const own = RW().owns(it.id);
                    const sale = it.price && it.shop !== false;
                    return `<div class="rw-item${own ? ' owned' : ''}${!own && !sale ? ' earn' : ''}" data-item="${esc(it.id)}">${preview(it)}<b>${esc(it.name)}</b><small>${esc(it.desc)}</small>
                        ${own ? '<span class="rw-ok">✓ Ya es tuyo</span>'
                            : it.shop === false ? '<span class="rw-earn">⏸ Ahora no está a la venta</span>'
                            : !it.price && !it.earn && !it.roulette ? '<span class="rw-earn">🎁 Exclusivo: lo entrega el equipo</span>'
                            : sale ? `<button type="button" class="btn ${bal >= it.price ? 'btn-primary' : 'btn-ghost'} btn-sm" data-buy="${esc(it.id)}">${rombos(it.price)}</button>`
                            : it.roulette ? '<a class="rw-earn rw-earn-rl" href="#ruleta" data-to-roulette>🎡 En la Ruleta de títulos</a>'
                            : '<span class="rw-earn">🏅 Se consigue jugando</span>'}</div>`;
                };
                return `${drawRuleta()}
                    <section class="section">
                        <div class="rw-shop-head"><h3 class="section-title"><span>🛍</span> Tienda <small class="muted">${all.length} cosméticos · siempre disponibles</small></h3>${familyBar()}</div>
                        <p class="muted small">Todo es cosmético. Lo comprado se equipa en Colección. Lo que no tiene precio se gana con logros, rachas de Nexito, rangos, eventos o la Ruleta de títulos. Tienes ${rombos(bal)}.</p>
                        ${groups().map(g => `<h3 class="rw-family-title"><span>${g.icon}</span> ${esc(g.name)}</h3>` + g.kinds.map(k => {
                            const list = all.filter(it => it.kind === k);
                            const own = list.filter(it => RW().owns(it.id)).length;
                            return `<h4 class="rw-kind-title">${esc(RW().KINDS[k])} <small class="muted">${own}/${list.length}</small></h4><div class="rw-shop">${list.map(card).join('')}</div>`;
                        }).join('')).join('')}
                    </section>
                    <section class="section card-surface"><h3 class="section-title"><span>🧾</span> Últimos movimientos</h3>
                        ${(RW().data().log || []).length ? `<ul class="rw-log">${RW().data().log.slice(0, 10).map(l => `<li><span>${esc(l.why)}</span><b class="${l.n < 0 ? 'neg' : ''}">${l.n > 0 ? '+' : ''}${formatNumber(l.n)}</b></li>`).join('')}</ul>` : '<p class="muted">Todavía no has ganado Rombos. Juega, completa misiones y desbloquea logros.</p>'}</section>`;
            };

            // ── Colección: solo lo que ya tienes ──
            const drawColeccion = () => {
                const owned = RW().data().cosmetics.owned.map(id => RW().item(id)).filter(it => it && RW().KINDS[it.kind]);
                const body = groups().map(g => `<h3 class="rw-family-title"><span>${g.icon}</span> ${esc(g.name)}</h3>` + g.kinds.map(k => {
                    const list = owned.filter(it => it.kind === k);
                    const eq = RW().equipped(k), canEquip = k !== 'avatar';
                    if (!list.length) return `<h4 class="rw-kind-title">${esc(RW().KINDS[k])}</h4><p class="muted small rw-empty">Aún no tienes ninguno. <a href="#/cosmetics" data-goto-shop>Ver en la tienda</a></p>`;
                    return `<h4 class="rw-kind-title">${esc(RW().KINDS[k])} <small class="muted">${list.length}</small></h4>
                        <div class="rw-shop">${canEquip ? `<div class="rw-item${!eq ? ' equipped' : ''}"><span class="rw-prev none">—</span><b>Ninguno</b><small>Por defecto</small>${eq ? `<button type="button" class="btn btn-ghost btn-sm" data-equip="${k}" data-id="">Usar</button>` : '<span class="rw-ok">En uso</span>'}</div>` : ''}
                            ${list.map(it => {
                                const on = eq === it.id;
                                return `<div class="rw-item${on ? ' equipped' : ''}" data-item="${esc(it.id)}">${preview(it)}<b>${esc(it.name)}</b><small>${esc(it.desc)}</small>
                                    ${!canEquip ? '<button type="button" class="btn btn-ghost btn-sm" data-avatar-pick>Elegir icono</button>'
                                        : on ? '<span class="rw-ok">En uso</span>' : `<button type="button" class="btn btn-primary btn-sm" data-equip="${k}" data-id="${esc(it.id)}">Usar</button>`}</div>`;
                            }).join('')}</div>`;
                }).join('')).join('');
                return `<section class="section"><div class="rw-shop-head"><h3 class="section-title"><span>🎨</span> Tu colección <small class="muted">${owned.length} cosmético${owned.length === 1 ? '' : 's'}</small></h3>${familyBar()}</div>${body}</section>`;
            };

            const draw = () => {
                const body = { tienda: drawTienda, coleccion: drawColeccion }[tab]();
                root.innerHTML = `<div class="page-body ach-page cos-page">${head()}<div class="rw-panel" role="tabpanel">${body}</div></div>`;
                bind();
            };

            const bind = () => {
                $$('[data-tab]', root).forEach(b => b.addEventListener('click', () => { tab = b.dataset.tab; Nexus.audio.play('click'); draw(); }));
                $$('[data-buy]', root).forEach(b => b.addEventListener('click', () => {
                    const r = RW().buy(b.dataset.buy);
                    if (r.ok) { Nexus.audio.play('orbCollect'); Nexus.ui.toast(`¡${r.item.name} es tuyo! Equípalo en Colección`, { type: 'success' }); }
                    else Nexus.ui.toast(r.error, { type: 'warn' });
                    draw();
                }));
                $$('[data-equip]', root).forEach(b => b.addEventListener('click', () => {
                    if (RW().equip(b.dataset.equip, b.dataset.id)) { Nexus.ui.toast('Equipado', { type: 'success' }); draw(); }
                }));
                $$('[data-family]', root).forEach(b => b.addEventListener('click', () => { family = b.dataset.family; Nexus.audio.play('click'); draw(); }));
                $$('[data-goto-shop]', root).forEach(b => b.addEventListener('click', (e) => { e.preventDefault(); tab = 'tienda'; draw(); }));
                $$('[data-avatar-pick]', root).forEach(b => b.addEventListener('click', () => Nexus.ui.avatarPicker.open()));
                $$('[data-spin]', root).forEach(b => b.addEventListener('click', () => spin(b)));
                $$('[data-to-roulette]', root).forEach(a => a.addEventListener('click', (e) => { e.preventDefault(); const s = root.querySelector('#ruleta'); if (s) s.scrollIntoView({ behavior: 'smooth', block: 'center' }); }));
            };

            const onChange = () => { if (root.isConnected && !spinning) draw(); };
            Nexus.bus.on('rewards:change', onChange);
            draw();
            RW().loadCatalog(true);       // al abrir la tienda: ¿hay novedades en la base de datos?
            if (focusRoulette) setTimeout(() => { const s = root.querySelector('#ruleta'); if (s) s.scrollIntoView({ block: 'center' }); }, 60);
            return () => { Nexus.bus.off && Nexus.bus.off('rewards:change', onChange); };
        }
    };

    // ── Novedades: pop-up una vez por cuenta al entrar ─────
    /** Abre a la Tienda con la Ruleta de títulos a la vista. */
    Nexus.ui.openRoulette = () => { Nexus.ui.cosmeticsTab = 'tienda'; Nexus.ui.cosmeticsFocus = 'ruleta'; if (location.hash === '#/cosmetics') Nexus.ui.router.render(); else location.hash = '#/cosmetics'; };

    function newsPopup(n) {
        const ro = RW().roulette();
        const m = Nexus.ui.modal.open({ className: 'modal-sm nx-news', title: n.title, titleClass: 'nx-news-title',
            body: `<div class="nx-news-art" aria-hidden="true"><span>🎡</span></div>
                <p class="modal-text">${esc(n.text)}</p>
                <div class="nx-news-titles">${n.items.map(id => Nexus.ui.titleChip(id, 'md')).join('')}</div>
                <p class="muted small nx-news-note">${ro.used ? 'Ya giraste tu ruleta: ¡luce tu título!' : 'Gratis y una sola vez por cuenta. Además, se retiran los títulos anteriores y el pase de temporada (lo comprado con Rombos se ha reembolsado).'}</p>`,
            actions: [{ label: 'Ahora no', value: false }, { label: ro.used ? 'Ver mis títulos' : '🎡 Girar la ruleta', kind: 'primary', value: true }] });
        RW().markNews(n.id);
        m.closed.then(go => {
            if (!go) return;
            if (ro.used) { Nexus.ui.cosmeticsTab = 'coleccion'; location.hash = '#/cosmetics'; } else Nexus.ui.openRoulette();
        });
    }
    let newsTimer = 0;
    function checkNews(tries = 0) {
        clearTimeout(newsTimer);
        const U = Nexus.services.users;
        if (!U.current() || !RW().data()) return;
        const busy = document.querySelector('.modal-overlay, .avp, .legal-accept, #auth-screen:not([hidden])') || /^#\/game\//.test(location.hash);
        if (busy) { if (tries < 60) newsTimer = setTimeout(() => checkNews(tries + 1), 2000); return; }
        const n = RW().unseenNews()[0];
        if (n) newsPopup(n);
    }
    Nexus.bus.on('user:login', () => { newsTimer = setTimeout(() => checkNews(), 1800); });
    Nexus.bus.on('user:logout', () => clearTimeout(newsTimer));
    Nexus.ui.checkNews = checkNews;
})();
