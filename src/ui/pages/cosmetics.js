/* ============================================================
   NEXUS ARCADE · ui/pages/cosmetics.js — Cosméticos
   Pestañas:
     · Tienda: las ruletas activas (las configura el panel: premios
       de cualquier tipo, coste, giros y fechas; gira el servidor), los
       paquetes (varios cosméticos con un 5 % menos por cada uno) y
       lo que está a la venta (sin lo oculto ni lo exclusivo)
     · Colección: solo los cosméticos que ya tienes, para equipar
   Los Rombos se ganan en Logros (logros, misiones y rachas).
   También el pop-up de novedades (una vez por cuenta) al entrar.
   ============================================================ */
import { Nexus } from '../../core/namespace.js';
(function () {
    'use strict';

    const { esc, $$, pct, formatNumber } = Nexus.util;
    const C = Nexus.ui.components;
    const RW = () => Nexus.services.rewards;
    const CEL = () => Nexus.ui.celebrate;
    const TABS = [['tienda', 'Tienda', '🛍'], ['coleccion', 'Colección', '🎨']];
    const TONE = { oro: ['#FFE680', '#F2A900'], azul: ['#7FB2FF', '#3460F0'], menta: ['#7CF5C8', '#14B88A'], fuego: ['#FFB36B', '#FF3D5A'], violeta: ['#D7A6FF', '#7B4DFF'] };

    const KIND_GLYPH = { frame: 'frame', title: 'crown', banner: 'palette', avatar: 'user', 'pet-hat': 'star', 'pet-glasses': 'sparkles', 'pet-scarf': 'shirt', 'pet-dome': 'gem' };
    const SEG = [['#FFE680', '#F2A900'], ['#9CF8D6', '#12B386'], ['#FFC27A', '#FF3D5A'], ['#E0B8FF', '#7B4DFF'], ['#9CC3FF', '#3460F0'], ['#FFB3C7', '#E8396A']];
    /** Rueda SVG de una ruleta: un gajo por premio con su color e icono. */
    function wheelSvg(items, key) {
        const n = items.length, c = 150, r = 142, pt = (a, rr) => [c + rr * Math.sin(a * Math.PI / 180), c - rr * Math.cos(a * Math.PI / 180)].map(v => v.toFixed(1)).join(' ');
        const ir = n > 8 ? 102 : 90, cr = n > 8 ? 16 : 24, ic = n > 8 ? 20 : 30;
        const segs = items.map((it, i) => {
            const a0 = i * 360 / n, a1 = (i + 1) * 360 / n, mid = (a0 + a1) / 2;
            const [ca, cb] = it.kind === 'title' && TONE[it.tone] && !(it.colors && it.colors.length >= 2) ? TONE[it.tone] : it.kind === 'title' && it.colors && it.colors.length >= 2 ? it.colors : SEG[i % SEG.length];
            const own = it.kind === 'title' && it.svg && RW().svg(it.id);
            const glyph = own ? '' : Nexus.ui.icons.GLYPHS[it.kind === 'title' ? it.icon : KIND_GLYPH[it.kind]] || '';
            const arc = n === 1 ? `M${c} ${c - r} A${r} ${r} 0 1 1 ${c - .01} ${c - r} Z` : `M${c} ${c} L${pt(a0, r)} A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${pt(a1, r)} Z`;
            return `<defs><linearGradient id="rl-${key}-g${i}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${ca}"/><stop offset="1" stop-color="${cb}"/></linearGradient></defs>
                <path d="${arc}" fill="url(#rl-${key}-g${i})" stroke="#141640" stroke-width="4"/>
                <g transform="rotate(${mid} ${c} ${c})"><g transform="rotate(${-mid} ${c} ${c - ir})"><circle cx="${c}" cy="${c - ir}" r="${cr}" fill="#141640" opacity=".9"/>${own ? Nexus.ui.titleIcon(it, { x: c - ic / 2, y: c - ir - ic / 2, size: ic, color: ca }) : `<svg x="${c - ic / 2}" y="${c - ir - ic / 2}" width="${ic}" height="${ic}" viewBox="0 0 24 24" fill="none" stroke="${ca}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${glyph}</svg>`}</g>
                <text x="${c}" y="${c - ir + cr + 22}" text-anchor="middle" class="rl-seg-n">${i + 1}</text></g>`;
        }).join('');
        const studs = Array.from({ length: 16 }, (_, i) => `<circle cx="${pt(i * 22.5, r + 1).split(' ')[0]}" cy="${pt(i * 22.5, r + 1).split(' ')[1]}" r="4" fill="#FFD43B"/>`).join('');
        return `<svg class="d-block w-100 h-100" viewBox="0 0 300 300" aria-hidden="true">${segs}${studs}<circle cx="${c}" cy="${c}" r="30" fill="#141640" stroke="#FFD43B" stroke-width="5"/><svg x="${c - 14}" y="${c - 14}" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#FFD43B" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${Nexus.ui.icons.GLYPHS.sparkles || ''}</svg></svg>`;
    }
    /** Ángulo que deja el gajo i bajo el puntero. */
    const angleOf = (i, n) => -((i + 0.5) * 360 / n);
    /** «Termina en 3 días» / «en 5 h». */
    function endsIn(t) {
        const ms = t - Date.now(); if (!t || ms <= 0) return '';
        const d = Math.floor(ms / 864e5), h = Math.ceil(ms / 36e5);
        return d >= 1 ? `Termina en ${d} día${d === 1 ? '' : 's'}` : `Termina en ${h} h`;
    }
    /** Nombre del premio para las listas (insignia si es un título). */
    const prizeChip = (it) => it.kind === 'title' ? Nexus.ui.titleChip(it, 'md') : `<span class="rl-prize d-inline-flex align-items-baseline gap-2 fw-bold"><span class="rl-prize-k text-uppercase">${esc(RW().KINDS[it.kind] || '')}</span>${esc(it.name)}</span>`;
    const rombos = (n) => `<span class="rw-amount d-inline-flex align-items-center">${CEL().diamond(16)}${formatNumber(n)}</span>`;
    let family = 'all';

    /** Vista previa de un cosmético. */
    function preview(it) {
        const k = it.kind;
        if (/^pet-/.test(k) && Nexus.ui.nexito) return `<span class="rw-prev pet${k === 'pet-dome' ? ' dome' : ''}">${Nexus.ui.nexito.mini({ outfit: { [k]: it.id }, mood: 'happy', scene: k === 'pet-dome' })}</span>`;
        if (k === 'frame') return `<span class="rw-prev frame">${Nexus.ui.avatar.user(Object.assign({}, Nexus.services.users.current(), { frame: it.id }), 'lg')}</span>`;
        if (k === 'title') return `<span class="rw-prev title">${Nexus.ui.titleChip(it, 'md')}</span>`;
        if (k === 'avatar') return `<span class="rw-prev avatar">${Nexus.ui.avatar.html(it.id.slice(3), { size: 256 })}</span>`;
        if (k === 'banner') {
            // Alargado, como queda en el perfil, con el avatar y el nombre del jugador encima
            const u = Nexus.services.users.current() || {};
            return `<span class="rw-prev banner wide b-${esc(it.id)}"><span class="rw-bn-mock">${Nexus.ui.avatar.user(u, 'md')}<span><b>${esc(u.name || 'Tu perfil')}</b><small>Así se verá tu perfil</small></span></span></span>`;
        }
        return '<span class="rw-prev"></span>';
    }
    Nexus.ui.rewardPreview = preview;

    Nexus.ui.pages.cosmetics = {
        title: 'Cosméticos',

        render(root) {
            let tab = TABS.some(t => t[0] === Nexus.ui.cosmeticsTab) ? Nexus.ui.cosmeticsTab : 'tienda';
            const focusRoulette = Nexus.ui.cosmeticsFocus ? (Nexus.ui.cosmeticsRoulette || true) : false;
            Nexus.ui.cosmeticsTab = null; Nexus.ui.cosmeticsFocus = null; Nexus.ui.cosmeticsRoulette = null;
            let spinning = false;
            const landed = {};
            const revealed = new Set();      // paquetes recién revelados (entran con animación)

            const head = () => {
                const owned = RW().data().cosmetics.owned.length, rl = RW().roulettes();
                const open = rl.filter(r => !r.done).length;
                const titles = RW().data().cosmetics.owned.filter(id => (RW().item(id) || {}).kind === 'title').length;
                const news = RW().packsToReveal();
                return `
                    ${Nexus.ui.brand.hero({ kicker: 'Cosméticos', title: 'Tu estilo,', accent: 'tu universo', sub: 'Viste a Nexito, cambia marcos, fondos y títulos, y prueba suerte en las ruletas de la Tienda.',
                        meta: `<b>${owned}</b> cosmético${owned === 1 ? '' : 's'} en tu colección${rl.length ? ` · Ruletas: <b>${open ? `${open} por girar` : 'todas giradas'}</b>` : ''}`, art: 'palette',
                        side: `<a class="rw-wallet nx-kpi" style="--k:var(--primary)" href="#/achievements" title="Gana Rombos con logros, misiones y rachas">${rombos(RW().balance())}<small>Rombos</small></a>
                            <div class="nx-kpi" style="--k:#A879FF">${Nexus.ui.brand.icon('crown', 26)}<b>${titles}</b><small>Título${titles === 1 ? '' : 's'}</small></div>` })}
                    <nav class="rw-tabs gap-2 overflow-x-auto" role="tablist" aria-label="Secciones de cosméticos">
                        ${TABS.map(([id, label, ic]) => `<button type="button" role="tab" class="rw-tab${id === tab ? ' active' : ''}" data-tab="${id}" aria-selected="${id === tab}"><span aria-hidden="true">${ic}</span>${label}${id === 'tienda' && news ? `<span class="rw-tab-new" title="Paquetes nuevos por descubrir">${news}</span>` : ''}</button>`).join('')}
                    </nav>`;
            };

            // ── Ruletas de la Tienda (las configura el panel; el giro lo hace el servidor) ──
            const drawRuleta = (ro) => {
                const items = ro.prizes, key = ro.id.replace(/[^a-z0-9]/g, '');
                const lastIdx = ro.last ? items.findIndex(x => x.id === ro.last.id) : -1;
                const rot = landed[ro.id] !== undefined ? landed[ro.id] : lastIdx >= 0 ? angleOf(lastIdx, items.length) : 0;
                const ends = endsIn(ro.endsAt), cost = ro.cost ? rombos(ro.cost) : 'gratis';
                const status = ro.done ? (ro.left ? 'Ya tienes todos sus premios' : ro.spins === 1 ? 'Ya la has girado' : 'Has usado todos tus giros')
                    : `${ro.spins === 1 ? 'Un giro por cuenta' : `Te quedan ${ro.left} de ${ro.spins} giros`} · ${ro.cost ? `${formatNumber(ro.cost)} Rombos por giro` : 'gratis'}`;
                return `
                    <section class="rl card card-body${ro.done ? ' used' : ''}" id="ruleta-${esc(ro.id)}" data-roulette-card="${esc(ro.id)}" aria-labelledby="rl-h-${key}">
                        <span class="rl-glow position-absolute rounded-circle" aria-hidden="true"></span>
                        <div class="rl-wheel-wrap position-relative w-100 m-auto">
                            <span class="rl-pointer position-absolute z-2" aria-hidden="true"></span>
                            <div class="rl-wheel" style="transform:rotate(${rot}deg)">${wheelSvg(items, key)}</div>
                        </div>
                        <div class="rl-info">
                            <span class="rl-kicker d-inline-block text-uppercase">🎡 Ruleta${ends ? ` · ${esc(ends)}` : ''}</span>
                            <h3 id="rl-h-${key}">${esc(ro.name)}</h3>
                            <p class="text-body-tertiary">${esc(ro.desc || 'Gira y llévate uno de estos premios. Lo que ya tienes no cuenta: siempre te toca algo nuevo.')}</p>
                            <ul class="rl-list p-0 d-grid gap-2">${items.map((it, i) => { const own = RW().owns(it.id), won = ro.st.got && ro.st.got.includes(it.id);
                                return `<li class="${won ? 'won' : own ? 'owned' : ''}" data-rl="${esc(it.id)}"><span class="rl-n rounded-circle">${i + 1}</span>${prizeChip(it)}${it.exclusive ? '<span class="rw-excl-badge" title="Exclusivo: no se vende">💎</span>' : ''}${won ? '<b class="rl-won ms-auto">¡Tuyo!</b>' : own ? '<b class="rl-won ms-auto rl-own fw-semibold">Ya lo tienes</b>' : ''}</li>`; }).join('')}</ul>
                            <div class="rl-acts d-flex flex-wrap align-items-center">${ro.done
                                ? (ro.last && ro.last.kind !== 'avatar' && RW().equipped(ro.last.kind) !== ro.last.id ? `<button type="button" class="btn btn-primary" data-equip="${esc(ro.last.kind)}" data-id="${esc(ro.last.id)}">Equipar «${esc(ro.last.name)}»</button>` : '<span class="rw-ok">✓ Completada</span>') + `<small class="text-body-tertiary">${esc(status)}</small>`
                                : `<button type="button" class="btn btn-primary rl-spin" data-spin="${esc(ro.id)}">🎡 Girar ${ro.cost ? `· ${cost}` : 'gratis'}</button><small class="text-body-tertiary">${esc(status)}</small>`}</div>
                        </div>
                    </section>`;
            };

            /** Gira: el servidor decide el premio y la rueda se anima hasta su gajo. */
            const spin = async (btn) => {
                if (spinning) return;
                const id = btn.dataset.spin, ro = RW().roulettes().find(r => r.id === id);
                if (!ro) return draw();
                spinning = true; btn.disabled = true; btn.textContent = 'Girando…';
                const wheel = root.querySelector(`[data-roulette-card="${CSS.escape(id)}"] .rl-wheel`);
                const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
                if (wheel && !reduced) { wheel.style.transition = 'transform 1.2s linear'; wheel.style.transform = 'rotate(720deg)'; }
                Nexus.audio.play('click');
                const res = await RW().spinRoulette(id);
                if (!res.ok) { spinning = false; Nexus.ui.toast(res.error, { type: 'warn' }); return draw(); }
                const idx = Math.max(0, ro.prizes.findIndex(x => x.id === res.item.id));
                const deg = 360 * 7 + angleOf(idx, ro.prizes.length) + (Math.random() * 0.6 - 0.3) * (360 / ro.prizes.length);
                landed[id] = deg;
                if (wheel) { wheel.style.transition = reduced ? 'none' : 'transform 4.2s cubic-bezier(.12,.75,.12,1)'; requestAnimationFrame(() => { wheel.style.transform = `rotate(${deg}deg)`; }); }
                setTimeout(() => {
                    spinning = false;
                    Nexus.audio.play('orbCollect');
                    draw();
                    const sec = root.querySelector(`[data-roulette-card="${CSS.escape(id)}"]`);
                    if (sec) { sec.classList.add('rl-win'); CEL().burst(sec); }
                    reveal(res.item, ro);
                }, reduced ? 200 : 4400);
            };

            /** Pop-up del premio, con opción de equiparlo ya. */
            const reveal = (it, ro) => {
                const canEquip = it.kind !== 'avatar';
                Nexus.ui.modal.open({ className: 'modal-sm rl-reveal', icon: '🎉', title: '¡Premio conseguido!',
                    body: `<div class="rl-reveal-chip d-grid">${it.kind === 'title' ? Nexus.ui.titleChip(it, 'lg') : preview(it)}</div><p class="modal-text"><b>${esc(it.name)}</b>${it.exclusive ? ' · 💎 Exclusivo' : ''}. Ya es tuyo para siempre (${esc(ro.name)}).</p>`,
                    actions: canEquip ? [{ label: 'Más tarde', value: false }, { label: 'Equipar ahora', kind: 'primary', onClick: () => { RW().equip(it.kind, it.id); Nexus.ui.toast('Equipado', { type: 'success' }); draw(); } }]
                        : [{ label: 'Más tarde', value: false }, { label: 'Elegir icono', kind: 'primary', onClick: () => Nexus.ui.avatarPicker.open() }] });
            };

            const familyBar = () => `<div class="btn-group segmented rw-family" role="group" aria-label="Tipo de cosmético">
                ${[['all', 'Todo', '✨']].concat(RW().GROUPS.map(g => [g.id, g.name, g.icon])).map(([id, label, ic]) => `<button type="button" data-family="${id}" class="btn ${family === id ? 'active' : ''}">${ic} ${label}</button>`).join('')}</div>`;
            const groups = () => RW().GROUPS.filter(g => family === 'all' || g.id === family);

            // ── Paquetes: varios cosméticos juntos con descuento (los configura el panel: fondo, orden y tiempo en la
            //    tienda). Los nuevos salen tapados: al revelarlos se ve lo que traen y dan 25 Rombos ──
            const PC = () => Nexus.ui.packCard;
            /** Vista previa dentro de un paquete: como en la tienda, con los títulos en grande. */
            const packPreview = (it) => it.kind === 'title' ? `<span class="rw-prev title">${Nexus.ui.titleChip(it, 'lg')}</span>` : preview(it);
            const drawPack = (p, bal) => {
                if (!p.seen) return PC().secret(p, { now: Nexus.clock.now(), reward: `<b>${rombos(Nexus.domain.economy.PACK_REVEAL)}</b>`,
                    button: `<button type="button" class="rw-pack-btn rw-pack-reveal" data-reveal-pack="${esc(p.id)}"><span>Revelar</span><span class="rw-pack-btn-plus">+${Nexus.domain.economy.PACK_REVEAL} ${CEL().diamond(15)}</span></button>` });
                const partial = !p.done && p.missing.length < p.list.length;
                const orig = p.missing.reduce((n, id) => n + ((RW().item(id) || {}).price || 0), 0);
                const foot = p.done ? '<div class="rw-pack-done"><span aria-hidden="true">✓</span> Ya es todo tuyo · equípalo en Colección</div>'
                    : `${PC().price(p, rombos, orig)}<button type="button" class="rw-pack-btn rw-pack-buy${bal >= p.pay ? '' : ' short'}" data-buy-pack="${esc(p.id)}">Comprar</button>
                        ${partial || bal < p.pay ? `<small class="rw-pack-note">${partial ? (p.missing.length === 1 ? 'Sólo pagas el que te falta' : `Sólo pagas los ${p.missing.length} que te faltan`) : ''}${partial && bal < p.pay ? ' · ' : ''}${bal < p.pay ? `Te faltan ${formatNumber(p.pay - bal)} Rombos` : ''}</small>` : ''}`;
                return PC().card(p, { preview: packPreview, owned: (id) => RW().owns(id) && !p.missing.includes(id), foot, now: Nexus.clock.now(), cls: revealed.has(p.id) ? 'just-revealed' : '' });
            };
            const drawPacks = () => {
                const list = RW().packs(); if (!list.length || !PC()) return '';
                const bal = RW().balance(), hidden = list.filter(p => !p.seen).length;
                return `<section class="section rw-packs-sec"><h3 class="section-title"><span>📦</span> Paquetes <small class="text-body-tertiary">un 5 % menos por cada cosmético del paquete</small>${hidden ? `<span class="rw-packs-new">🎁 ${hidden} por descubrir</span>` : ''}</h3>
                    <div class="rw-packs">${list.map(p => drawPack(p, bal)).join('')}</div></section>`;
            };
            /** Revela un paquete nuevo: la tapa salta, se ve lo que trae y suma 25 Rombos. */
            const openPack = (btn) => {
                const id = btn.dataset.revealPack, card = btn.closest('[data-pack-card]');
                if (!card || card.classList.contains('opening')) return;
                card.classList.add('opening'); btn.disabled = true;
                Nexus.audio.play('click');
                const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
                setTimeout(() => {
                    const r = RW().revealPack(id);
                    if (!r.ok) { Nexus.ui.toast(r.error, { type: 'warn' }); return draw(); }
                    revealed.add(id);
                    Nexus.audio.play('orbCollect');
                    draw();
                    const sec = root.querySelector(`[data-pack-card="${CSS.escape(id)}"]`);
                    if (sec) CEL().burst(sec);
                    if (r.n) Nexus.ui.toast(`¡Paquete descubierto! +${r.n} Rombos`, { type: 'success' });
                    setTimeout(() => revealed.delete(id), 1500);
                }, reduced ? 60 : 720);
            };

            // ── Tienda: todo el catálogo, siempre ──
            const drawTienda = () => {
                const bal = RW().balance(), all = RW().shopItems();
                const card = (it) => {
                    const own = RW().owns(it.id), sale = RW().forSale(it), prize = !own && !sale ? RW().prizeOf(it.id) : null;
                    return `<div class="rw-item${own ? ' owned' : ''}${!own && !sale ? ' earn' : ''}" data-item="${esc(it.id)}">${preview(it)}<b>${esc(it.name)}</b><small>${esc(it.desc)}</small>
                        ${own ? '<span class="rw-ok">✓ Ya es tuyo</span>'
                            : sale ? `<button type="button" class="btn ${bal >= it.price ? 'btn-primary' : 'btn-ghost'} btn-sm" data-buy="${esc(it.id)}">${rombos(it.price)}</button>`
                            : prize ? `<a class="rw-earn rounded-pill rw-earn-rl text-decoration-none" href="#ruleta-${esc(prize.id)}" data-to-roulette="${esc(prize.id)}">🎡 En la ruleta «${esc(prize.name)}»</a>`
                            : it.earn ? '<span class="rw-earn rounded-pill">🏅 Se consigue jugando</span>'
                            : '<span class="rw-earn rounded-pill">🎁 Lo entrega el equipo</span>'}</div>`;
                };
                const rl = RW().roulettes();
                return `${rl.map(drawRuleta).join('')}${drawPacks()}
                    <section class="section">
                        <div class="rw-shop-head d-flex flex-wrap align-items-center justify-content-between"><h3 class="section-title"><span>🛍</span> Tienda <small class="text-body-tertiary">${all.length} cosméticos</small></h3>${familyBar()}</div>
                        <p class="text-body-tertiary small">Todo es cosmético. Lo comprado se equipa en Colección. Lo que no tiene precio se gana con logros, rachas de Nexito, rangos, eventos o las ruletas. Tienes ${rombos(bal)}.</p>
                        ${groups().map(g => `<h3 class="rw-family-title d-flex align-items-center gap-2"><span>${g.icon}</span> ${esc(g.name)}</h3>` + g.kinds.map(k => {
                            const list = all.filter(it => it.kind === k);
                            const own = list.filter(it => RW().owns(it.id)).length;
                            return `<h4 class="rw-kind-title fw-bold">${esc(RW().KINDS[k])} <small class="text-body-tertiary">${own}/${list.length}</small></h4><div class="rw-shop${k === 'banner' ? ' wide' : ''}">${list.map(card).join('')}</div>`;
                        }).join('')).join('')}
                    </section>
                    <section class="section card card-body"><h3 class="section-title"><span>🧾</span> Últimos movimientos</h3>
                        ${(RW().data().log || []).length ? `<ul class="rw-log d-flex p-0 flex-column m-0">${RW().data().log.slice(0, 10).map(l => `<li><span>${esc(l.why)}</span><b class="${l.n < 0 ? 'neg' : ''}">${l.n > 0 ? '+' : ''}${formatNumber(l.n)}</b></li>`).join('')}</ul>` : '<p class="text-body-tertiary">Todavía no has ganado Rombos. Juega, completa misiones y desbloquea logros.</p>'}</section>`;
            };

            // ── Colección: solo lo que ya tienes ──
            const drawColeccion = () => {
                const owned = RW().data().cosmetics.owned.map(id => RW().item(id)).filter(it => it && RW().KINDS[it.kind]);
                const body = groups().map(g => `<h3 class="rw-family-title d-flex align-items-center gap-2"><span>${g.icon}</span> ${esc(g.name)}</h3>` + g.kinds.map(k => {
                    const list = owned.filter(it => it.kind === k);
                    const eq = RW().equipped(k), canEquip = k !== 'avatar';
                    if (!list.length) return `<h4 class="rw-kind-title fw-bold">${esc(RW().KINDS[k])}</h4><p class="text-body-tertiary small rw-empty">Aún no tienes ninguno. <a href="#/cosmetics" data-goto-shop>Ver en la tienda</a></p>`;
                    return `<h4 class="rw-kind-title fw-bold">${esc(RW().KINDS[k])} <small class="text-body-tertiary">${list.length}</small></h4>
                        <div class="rw-shop${k === 'banner' ? ' wide' : ''}">${canEquip ? `<div class="rw-item${!eq ? ' equipped' : ''}"><span class="rw-prev none">—</span><b>Ninguno</b><small>Por defecto</small>${eq ? `<button type="button" class="btn btn-ghost btn-sm" data-equip="${k}" data-id="">Usar</button>` : '<span class="rw-ok">En uso</span>'}</div>` : ''}
                            ${list.map(it => {
                                const on = eq === it.id;
                                return `<div class="rw-item${on ? ' equipped' : ''}${it.exclusive ? ' rw-exclusive' : ''}" data-item="${esc(it.id)}">${it.exclusive ? '<span class="rw-excl-tag position-absolute rounded-pill">💎 Exclusivo</span>' : ''}${preview(it)}<b>${esc(it.name)}</b><small>${esc(it.desc)}</small>
                                    ${!canEquip ? '<button type="button" class="btn btn-ghost btn-sm" data-avatar-pick>Elegir icono</button>'
                                        : on ? '<span class="rw-ok">En uso</span>' : `<button type="button" class="btn btn-primary btn-sm" data-equip="${k}" data-id="${esc(it.id)}">Usar</button>`}</div>`;
                            }).join('')}</div>`;
                }).join('')).join('');
                return `<section class="section"><div class="rw-shop-head d-flex flex-wrap align-items-center justify-content-between"><h3 class="section-title"><span>🎨</span> Tu colección <small class="text-body-tertiary">${owned.length} cosmético${owned.length === 1 ? '' : 's'}</small></h3>${familyBar()}</div>${body}</section>`;
            };

            const draw = () => {
                const body = { tienda: drawTienda, coleccion: drawColeccion }[tab]();
                root.innerHTML = `<div class="page-body ach-page cos-page">${head()}<div class="rw-panel d-flex flex-column" role="tabpanel">${body}</div></div>`;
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
                $$('[data-reveal-pack]', root).forEach(b => b.addEventListener('click', () => openPack(b)));
                $$('[data-buy-pack]', root).forEach(b => b.addEventListener('click', () => {
                    const p = RW().packs().find(x => x.id === b.dataset.buyPack); if (!p) return draw();
                    if (RW().balance() < p.pay) { Nexus.ui.toast(`Te faltan ${formatNumber(p.pay - RW().balance())} Rombos.`, { type: 'warn' }); return; }
                    const kinds = p.missing.map(id => RW().KIND_ONE[(RW().item(id) || {}).kind] || '').filter(Boolean);
                    Nexus.ui.modal.confirm({ title: `Comprar «${p.name}»`, icon: '📦', confirmLabel: `Comprar por ${formatNumber(p.pay)} Rombos`,
                        message: `Te llevas ${p.missing.length} cosmético${p.missing.length === 1 ? '' : 's'} con un ${p.off} % de descuento: ${kinds.join(', ').toLowerCase()}.` }).then(ok => {
                        if (!ok || !root.isConnected) return;
                        const r = RW().buyPack(p.id);
                        if (r.ok) {
                            Nexus.audio.play('orbCollect'); Nexus.ui.toast(`¡Paquete «${p.name}» comprado! Equípalo en Colección`, { type: 'success' });
                            draw(); const sec = root.querySelector(`[data-pack-card="${CSS.escape(p.id)}"]`); if (sec) CEL().burst(sec);
                        } else { Nexus.ui.toast(r.error, { type: 'warn' }); draw(); }
                    });
                }));
                $$('[data-equip]', root).forEach(b => b.addEventListener('click', () => {
                    if (RW().equip(b.dataset.equip, b.dataset.id)) { Nexus.ui.toast('Equipado', { type: 'success' }); draw(); }
                }));
                $$('[data-family]', root).forEach(b => b.addEventListener('click', () => { family = b.dataset.family; Nexus.audio.play('click'); draw(); }));
                $$('[data-goto-shop]', root).forEach(b => b.addEventListener('click', (e) => { e.preventDefault(); tab = 'tienda'; draw(); }));
                $$('[data-avatar-pick]', root).forEach(b => b.addEventListener('click', () => Nexus.ui.avatarPicker.open()));
                $$('[data-spin]', root).forEach(b => b.addEventListener('click', () => spin(b)));
                $$('[data-to-roulette]', root).forEach(a => a.addEventListener('click', (e) => { e.preventDefault(); const s = root.querySelector(`[data-roulette-card="${CSS.escape(a.dataset.toRoulette)}"]`); if (s) s.scrollIntoView({ behavior: 'smooth', block: 'center' }); }));
            };

            const onChange = () => { if (root.isConnected && !spinning && !root.querySelector('.rw-pack.opening')) draw(); };
            Nexus.bus.on('rewards:change', onChange);
            // Cuentas atrás de los paquetes: cada segundo (al agotarse uno, sale de la tienda)
            const clock = setInterval(() => {
                if (!root.isConnected) return clearInterval(clock);
                if (tab === 'tienda' && Nexus.ui.packCard && Nexus.ui.packCard.tick(root, Nexus.clock.now()) && !spinning) draw();
            }, 1000);
            draw();
            RW().loadCatalog(true);       // al abrir la tienda: ¿hay novedades en la base de datos?
            if (focusRoulette) setTimeout(() => { const s = root.querySelector(typeof focusRoulette === 'string' ? `[data-roulette-card="${CSS.escape(focusRoulette)}"]` : '[data-roulette-card]'); if (s) s.scrollIntoView({ block: 'center' }); }, 60);
            return () => { clearInterval(clock); Nexus.bus.off && Nexus.bus.off('rewards:change', onChange); };
        }
    };

    // ── Novedades: pop-up una vez por cuenta al entrar ─────
    /** Abre la Tienda con una ruleta (o la primera) a la vista. */
    Nexus.ui.openRoulette = (id) => { Nexus.ui.cosmeticsTab = 'tienda'; Nexus.ui.cosmeticsFocus = 'ruleta'; Nexus.ui.cosmeticsRoulette = id || null; if (location.hash === '#/cosmetics') Nexus.ui.router.render(); else location.hash = '#/cosmetics'; };

    function newsPopup(n) {
        const r = RW().roulettes().find(x => x.id === n.roulette);
        const ro = { used: !r || r.done, items: r ? r.prizes : [] };
        const m = Nexus.ui.modal.open({ className: 'modal-sm nx-news', title: n.title, titleClass: 'nx-news-title',
            body: `<div class="nx-news-art" aria-hidden="true"><span>🎡</span></div>
                <p class="modal-text">${esc(n.text)}</p>
                <div class="nx-news-titles d-flex flex-wrap justify-content-center gap-2">${ro.items.map(it => prizeChip(it)).join('')}</div>
                <p class="text-body-tertiary small text-center">${ro.used ? 'Ya giraste tu ruleta: ¡luce tu título!' : 'Gratis y una sola vez por cuenta. Además, se retiran los títulos anteriores y el pase de temporada (lo comprado con Rombos se ha reembolsado).'}</p>`,
            actions: [{ label: 'Ahora no', value: false }, { label: ro.used ? 'Ver mis títulos' : '🎡 Girar la ruleta', kind: 'primary', value: true }] });
        RW().markNews(n.id);
        m.closed.then(go => {
            if (!go) return;
            if (ro.used) { Nexus.ui.cosmeticsTab = 'coleccion'; location.hash = '#/cosmetics'; } else Nexus.ui.openRoulette(n.roulette);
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
