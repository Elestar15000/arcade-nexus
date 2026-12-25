/* ============================================================
   NEXUS ARCADE · ui/pages/achievements.js — Logros y Misiones
   Dos vistas con el banner de la marca (como Cosméticos, Rankings
   y Biblioteca) y pestañas Logros · Misiones:
     · #/achievements           Logros: progreso total en anillo,
       resumen por rareza (filtra al pulsar), «Casi lo tienes» y
       escaparate, buscador y vistas Todos · Por juego · Por rareza
       · Secretos. Cada tarjeta enseña lo que da (XP, Rombos y los
       cosméticos que se configuran en el panel) y al pulsarla se
       abre su ficha con la vista previa de las recompensas.
     · #/achievements/misiones  Misiones: diarias (3, con 3 cambios
       al día), semanal y meta de comunidad por etapas (al alcanzar
       una aparece la siguiente). Al completar una misión NO se
       cobra: se reclama aquí y se abre el aviso de lo conseguido.
   Los logros y su recompensa se editan en el panel (achievements/
   catalog.json): services/achievements.js aplica los cambios.
   ============================================================ */
import { Nexus } from '../../core/namespace.js';
(function () {
    'use strict';

    const { esc, $, $$, pct, formatNumber } = Nexus.util;
    const A = () => Nexus.services.achievements;
    const RW = () => Nexus.services.rewards;
    const CEL = () => Nexus.ui.celebrate;
    const PAGE = 30;                              // tarjetas por tanda

    const dia = (n = 16) => CEL().diamond(n);
    const rombos = (n, s = 16) => `<span class="rw-amount d-inline-flex align-items-center">${dia(s)}${formatNumber(n)}</span>`;
    const untilMidnight = () => { const d = new Date(), m = new Date(d); m.setHours(24, 0, 0, 0); const h = Math.floor((m - d) / 36e5), mi = Math.floor((m - d) % 36e5 / 6e4); return `${h} h ${mi} min`; };
    const untilMonday = () => { const d = new Date(), m = new Date(d); m.setHours(24, 0, 0, 0); m.setDate(m.getDate() + ((8 - m.getDay()) % 7)); const ms = m - d; return `${Math.floor(ms / 864e5)} d ${Math.floor(ms % 864e5 / 36e5)} h`; };
    const bar = (p, cls = '') => `<span class="ac-bar d-block overflow-hidden${cls ? ' ' + cls : ''}"><i style="width:${Math.max(0, Math.min(100, p))}%"></i></span>`;
    const RC = () => CEL().RCOLOR;
    const KIND_IC = { frame: '🖼', banner: '🏞', title: '👑', avatar: '🙂', 'pet-hat': '🎩', 'pet-glasses': '🕶', 'pet-wear': '🧣', 'pet-dome': '🫧', 'pet-color': '🎨' };

    /** Anillo de progreso (SVG) con la cifra dentro. */
    function ring(p, label) {
        const r = 44, c = 2 * Math.PI * r, off = c * (1 - Math.max(0, Math.min(100, p)) / 100);
        return `<div class="ac-ring position-relative d-grid" role="img" aria-label="${p}% ${esc(label)}">
            <svg viewBox="0 0 100 100" aria-hidden="true"><circle class="t" cx="50" cy="50" r="${r}"/><circle class="v" cx="50" cy="50" r="${r}" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}"/></svg>
            <span class="ac-ring-n d-flex flex-column align-items-center"><b>${p}<em>%</em></b><small>${esc(label)}</small></span></div>`;
    }

    /** Chips de recompensa de un logro: XP, Rombos y cosméticos. */
    function rewardChips(def, { secret = false } = {}) {
        const rw = A().rewardOf(def), wk = RW().isWeekend();
        const bits = [`<span class="ac-rw-chip xp">+${rw.xp} XP</span>`];
        if (rw.rombos) bits.push(`<span class="ac-rw-chip rb" title="${wk ? 'Fin de semana: Rombos ×2' : 'Rombos'}">${dia(13)}+${formatNumber(rw.rombos * (wk ? 2 : 1))}${wk ? '<sup>×2</sup>' : ''}</span>`);
        for (const id of rw.items) {
            const it = RW().item(id); if (!it) continue;
            bits.push(secret ? '<span class="ac-rw-chip gift" title="Recompensa sorpresa">🎁 Sorpresa</span>'
                : `<span class="ac-rw-chip gift${it.exclusive ? ' excl' : ''}" title="${esc(((RW().KIND_ONE || RW().KINDS)[it.kind] || '') + ': ' + it.name)}"><span aria-hidden="true">${KIND_IC[it.kind] || '🎁'}</span>${esc(it.name)}</span>`);
        }
        return `<div class="ac-rw d-flex flex-wrap">${bits.join('')}</div>`;
    }

    // ── Tarjeta de logro ────────────────────────────────────
    function card(def, unlockedAt, i = 0) {
        const shown = A().rarityOf(def), R = A().RARITY[shown];
        const secret = def.hidden && !unlockedAt;
        const prog = unlockedAt || secret ? null : A().progressOf(def);
        const p = unlockedAt ? 100 : prog ? (prog.best ? Math.round(A().ratioOf(def) * 100) : pct(prog.value, prog.target)) : 0;
        const real = A().realPct(def.id);
        const tracked = RW().tracked() === def.id, pinned = RW().showcase().includes(def.id);
        const theme = secret ? 'secret' : shown;
        const act = unlockedAt
            ? `<button type="button" class="ac-act lh-1${pinned ? ' on' : ''}" data-showcase="${esc(def.id)}" title="${pinned ? 'Quitar del escaparate' : 'Poner en el escaparate (máx. 3)'}" aria-pressed="${pinned}">${pinned ? '★' : '☆'}</button>`
            : secret ? '' : `<button type="button" class="ac-act lh-1${tracked ? ' on' : ''}" data-track="${esc(def.id)}" title="${tracked ? 'Dejar de seguir' : 'Seguir este logro'}" aria-pressed="${tracked}">📌</button>`;
        const count = unlockedAt ? `✓ ${esc(Nexus.util.formatDate(unlockedAt))}` : prog ? `${prog.best ? 'Mejor: ' : ''}${formatNumber(prog.value)} / ${formatNumber(prog.target)}` : secret ? 'Descúbrelo jugando' : '0 / 1';
        const g = def.game !== 'general' && Nexus.games.registry.get(def.game);
        return `<article class="ac-card d-grid position-relative r-${theme}${unlockedAt ? ' done' : ' locked'}${tracked ? ' tracked' : ''}" data-ach="${esc(def.id)}" style="--rc:${secret ? '#7c83c9' : RC()[shown]};--d:${Math.min(i, 14) * 25}ms" tabindex="0" role="button" aria-label="${esc(secret ? 'Logro secreto' : def.name)}">
            <div class="ac-medal d-grid">${secret ? '<span class="rw-badge d-grid rarity-secret"><span class="rw-badge-ic position-relative lh-1">❔</span></span>' : CEL().badge(def)}${unlockedAt ? '<span class="ac-ok rounded-circle d-grid" aria-label="Desbloqueado">✓</span>' : ''}</div>
            <div class="ac-main d-flex flex-column">
                <div class="ac-tags d-flex flex-wrap align-items-center"><span class="ac-pill">${secret ? 'Secreto' : esc(R.label)}</span>${real !== null && !secret ? `<span class="ac-real" title="Jugadores que lo tienen">${real < 1 ? '<1' : Math.round(real)} %</span>` : ''}${def.window ? '<span class="ac-ev">Evento</span>' : ''}${g ? `<span class="ac-game">${esc(g.emoji)} ${esc(g.name)}</span>` : ''}</div>
                <h4>${secret ? '???' : esc(def.name)}</h4>
                <p>${secret ? `«${esc(def.hint || 'Descúbrelo jugando')}»` : esc(def.desc)}</p>
                <div class="ac-prog d-flex align-items-center">${bar(p)}<small class="text-nowrap">${count}</small></div>
                ${rewardChips(def, { secret })}
            </div>
            ${act}
        </article>`;
    }

    /** Escalera (Bronce → Nexus) como una sola tarjeta. */
    function ladderCard(l, unlocked, i = 0) {
        const G = A().GRADES;
        const idx = l.grades.findIndex(id => !unlocked[id]);
        const next = idx >= 0 ? A().get(l.grades[idx]) : null;
        const prog = next ? A().progressOf(next) : null;
        const top = idx === -1 ? A().get(l.grades[l.grades.length - 1]) : (idx > 0 ? A().get(l.grades[idx - 1]) : null);
        const grade = idx === -1 ? G[l.grades.length - 1] : idx > 0 ? G[idx - 1] : null;
        const p = idx === -1 ? 100 : prog ? (prog.best ? Math.round(A().ratioOf(next) * 100) : pct(prog.value, prog.target)) : 0;
        const shown = top || next;
        return `<article class="ac-card d-grid position-relative r-ladder${idx === -1 ? ' done' : ''}" data-ach="${esc((next || top).id)}" style="--rc:${grade ? grade.color : '#6c74d8'};--d:${Math.min(i, 14) * 25}ms" tabindex="0" role="button" aria-label="${esc(l.name)}">
            <div class="ac-medal d-grid"><span class="rw-badge d-grid" style="--rc:${grade ? grade.color : '#6c74d8'}"><span class="rw-badge-ic position-relative lh-1">${esc(shown.icon)}</span></span>${idx === -1 ? '<span class="ac-ok rounded-circle d-grid">✓</span>' : ''}</div>
            <div class="ac-main d-flex flex-column">
                <div class="ac-tags d-flex flex-wrap align-items-center"><span class="ac-pill">Escalera · ${grade ? esc(grade.name) : 'Sin grado'}</span></div>
                <h4>${esc(l.name)}</h4>
                <div class="ac-grades d-flex">${l.grades.map((id, k) => { const d = A().get(id); return d ? `<i class="${unlocked[id] ? 'on' : ''}" style="--g:${G[k].color}" title="${esc(G[k].name)} · ${esc(d.name)}: ${esc(d.desc)}"></i>` : ''; }).join('')}</div>
                <p>${next ? `Siguiente: ${esc(next.desc)}` : '¡Todos los grados conseguidos!'}</p>
                <div class="ac-prog d-flex align-items-center">${bar(p)}<small class="text-nowrap">${prog ? `${formatNumber(prog.value)} / ${formatNumber(prog.target)}` : next ? 'Por conseguir' : 'Completa'}</small></div>
                ${next ? rewardChips(next) : ''}
            </div>
        </article>`;
    }

    /** Ficha de un logro: insignia grande, progreso y vista previa de lo que da. */
    function detail(id) {
        const def = A().get(id); if (!def) return;
        const at = A().unlockedMap()[id], secret = def.hidden && !at, R = A().RARITY[A().rarityOf(def)];
        const prog = at || secret ? null : A().progressOf(def), rw = A().rewardOf(def), real = A().realPct(id);
        const p = at ? 100 : prog ? (prog.best ? Math.round(A().ratioOf(def) * 100) : pct(prog.value, prog.target)) : 0;
        const g = def.game !== 'general' && Nexus.games.registry.get(def.game);
        const items = rw.items.map(x => RW().item(x)).filter(Boolean);
        const prev = Nexus.ui.rewardPreview;
        const body = `<div class="ac-detail d-flex flex-column align-items-center text-center" style="--rc:${secret ? '#7c83c9' : RC()[A().rarityOf(def)]}">
            <div class="ac-detail-medal">${secret ? '<span class="rw-badge d-grid xl rarity-secret"><span class="rw-badge-ic position-relative lh-1">❔</span></span>' : CEL().badge(def, 'xl')}</div>
            <span class="ac-pill">${secret ? 'Secreto' : esc(R.label)}${g ? ` · ${esc(g.emoji)} ${esc(g.name)}` : ''}${def.window ? ` · Evento ${esc(def.window.event || '')}` : ''}</span>
            <h3>${secret ? '???' : esc(def.name)}</h3>
            <p>${secret ? `Pista: «${esc(def.hint || 'Descúbrelo jugando')}»` : esc(def.desc)}</p>
            <div class="ac-detail-prog w-100">${bar(p, at ? 'gold' : '')}<small>${at ? `Conseguido el ${esc(Nexus.util.formatDate(at))}` : prog ? `${prog.best ? 'Tu mejor marca: ' : ''}${formatNumber(prog.value)} / ${formatNumber(prog.target)}` : 'Aún no lo tienes'}${real !== null && !secret ? ` · lo tiene el ${real < 1 ? '<1' : Math.round(real)} % de los jugadores` : ''}</small></div>
            <h5 class="ac-detail-h text-uppercase">Recompensa</h5>
            <div class="ac-detail-rw d-flex flex-wrap justify-content-center">
                <span class="ac-detail-k"><b>+${rw.xp}</b><small>XP</small></span>
                <span class="ac-detail-k"><b>+${rw.points}</b><small>Puntos</small></span>
                ${rw.rombos ? `<span class="ac-detail-k rb"><b>${dia(18)}${formatNumber(rw.rombos)}</b><small>Rombos${RW().isWeekend() ? ' · ×2 hoy' : ''}</small></span>` : ''}
            </div>
            ${items.length ? `<div class="ac-detail-items d-flex flex-wrap justify-content-center">${items.map(it => secret
                ? '<figure class="m-0 ac-detail-item mystery d-flex flex-column align-items-center"><span class="rw-prev d-grid">🎁</span><figcaption><small>Sorpresa</small><b>Se revela al conseguirlo</b></figcaption></figure>'
                : `<figure class="m-0 ac-detail-item d-flex flex-column align-items-center">${prev ? prev(it) : ''}<figcaption><small class="text-uppercase">${esc((RW().KIND_ONE || RW().KINDS)[it.kind] || '')}${it.exclusive ? ' · Exclusivo' : ''}</small><b>${esc(it.name)}</b>${RW().owns(it.id) ? '<em>✓ Ya lo tienes</em>' : ''}</figcaption></figure>`).join('')}</div>` : ''}
        </div>`;
        const tracked = RW().tracked() === id, pinned = RW().showcase().includes(id);
        Nexus.ui.modal.open({ className: 'ac-detail-modal', body, actions: [
            at ? { label: pinned ? 'Quitar del escaparate' : 'Poner en el escaparate', onClick: () => { RW().toggleShowcase(id); } }
                : secret ? null : { label: tracked ? 'Dejar de seguir' : '📌 Seguir', onClick: () => { RW().track(id); } },
            { label: 'Cerrar', kind: 'primary' }
        ].filter(Boolean) });
    }

    // ── Página ──────────────────────────────────────────────
    Nexus.ui.pages.achievements = {
        title: 'Logros',

        render(root, params = {}) {
            const legacy = Nexus.ui.achievementsTab; Nexus.ui.achievementsTab = null;
            const view = params.id === 'misiones' || legacy === 'misiones' ? 'misiones' : 'logros';
            let mode = 'todos', state = 'all', game = 'all', rar = 'all', q = '', shown = PAGE;
            let community = null;

            const tabs = () => {
                const n = RW().pendingClaims();
                return `<nav class="ac-switch rw-tabs gap-2" aria-label="Logros y misiones">
                    <a href="#/achievements" class="rw-tab${view === 'logros' ? ' active' : ''}"${view === 'logros' ? ' aria-current="page"' : ''}><span aria-hidden="true">🏆</span>Logros</a>
                    <a href="#/achievements/misiones" class="rw-tab${view === 'misiones' ? ' active' : ''}"${view === 'misiones' ? ' aria-current="page"' : ''}><span aria-hidden="true">🎯</span>Misiones${n ? `<span class="rw-tab-new" title="${n} por reclamar">${n}</span>` : ''}</a></nav>`;
            };

            // ════ Vista LOGROS ════
            const heroLogros = (all, done) => Nexus.ui.brand.hero({
                kicker: 'Logros', title: 'Tu leyenda,', accent: 'logro a logro',
                sub: 'Supera desafíos en todos los juegos, sube de grado en las escaleras y gana XP, Rombos y cosméticos exclusivos.',
                meta: `<b>${formatNumber(done)}</b> de ${formatNumber(all.length)} desbloqueados · <b>${formatNumber(A().points())}</b> puntos de logro`,
                art: 'trophy',
                side: `${ring(pct(done, all.length), 'completado')}
                    <a class="nx-kpi ac-stat" style="--k:#FFD43B" href="#/rankings" title="Puntos de logro: cuentan en el ranking">${Nexus.ui.brand.icon('star', 26)}<b>${formatNumber(A().points())}</b><small>Puntos</small></a>
                    <a class="nx-kpi ac-stat rw-wallet" style="--k:var(--primary)" href="#/cosmetics" title="Gasta tus Rombos en la Tienda">${dia(26)}<b>${formatNumber(RW().balance())}</b><small>Rombos</small></a>`
            });
            const rarities = (all, unlocked) => `<section class="ac-rarities d-grid" aria-label="Por rareza">${Object.entries(A().RARITY).sort((a, b) => a[1].order - b[1].order).map(([id, R]) => {
                const list = all.filter(d => A().rarityOf(d) === id), got = list.filter(d => unlocked[d.id]).length;
                return `<button type="button" class="ac-rar d-grid text-start${rar === id ? ' on' : ''}" data-rar="${id}" style="--rc:${RC()[id]}" aria-pressed="${rar === id}">
                    <span class="ac-rar-gem" aria-hidden="true"></span>
                    <span class="ac-rar-txt d-flex flex-column"><small class="text-uppercase">${esc(R.label)}</small><b>${got}<em>/${list.length}</em></b></span>
                    <span class="ac-rar-rw text-end"><small>+${R.xp} XP</small><small>${dia(11)} ${R.rombos}</small></span>
                    ${bar(pct(got, list.length))}</button>`;
            }).join('')}</section>`;
            const spotlight = (unlocked) => {
                const near = A().near(3), sc = RW().showcase().map(id => A().get(id)).filter(Boolean);
                const nearList = near.length ? near.map(x => {
                    const p = x.prog;
                    return `<li class="ac-near d-grid align-items-center" data-ach="${esc(x.def.id)}" role="button" tabindex="0">${CEL().badge(x.def, 'sm')}
                        <span class="d-flex flex-column"><b>${esc(x.def.name)}</b><small>${esc(x.def.desc)}</small>${bar(x.ratio * 100)}</span>
                        <span class="ac-near-n text-nowrap">${p ? `${formatNumber(p.value)}/${formatNumber(p.target)}` : ''}</span></li>`;
                }).join('') : `<li class="ac-empty-li">${Nexus.ui.components.empty('🎮', '¡Juega para empezar!', 'Aquí verás los logros que tienes más cerca.')}</li>`;
                const slots = [0, 1, 2].map(i => sc[i]
                    ? `<button type="button" class="ac-slot d-flex flex-column align-items-center text-center" data-ach="${esc(sc[i].id)}">${CEL().badge(sc[i])}<b>${esc(sc[i].name)}</b></button>`
                    : '<span class="ac-slot empty d-flex flex-column align-items-center justify-content-center text-center"><i aria-hidden="true">☆</i><small>Pulsa ☆ en un logro conseguido</small></span>').join('');
                return `<div class="ac-spot d-grid">
                    <section class="ac-panel d-flex flex-column"><h3 class="ac-panel-t d-flex align-items-center fw-bold"><span class="ac-panel-ic d-grid">🎯</span>Casi lo tienes<small class="ms-auto">📌 fija uno para seguirlo</small></h3><ul class="ac-near-list m-0 p-0 d-flex flex-column">${nearList}</ul></section>
                    <section class="ac-panel d-flex flex-column ac-showcase"><h3 class="ac-panel-t d-flex align-items-center fw-bold"><span class="ac-panel-ic d-grid">★</span>Tu escaparate<small class="ms-auto">lo ven los demás en tu ficha</small></h3><div class="ac-slots d-grid">${slots}</div></section>
                </div>`;
            };

            const toolbar = (groups) => `
                <div class="ac-tools d-flex flex-wrap align-items-center">
                    <div class="ac-chips d-flex flex-wrap" role="tablist" aria-label="Vista">
                        ${[['todos', 'Todos', '🏆'], ['categoria', 'Por juego', '🎮'], ['rareza', 'Por rareza', '💎'], ['secretos', 'Secretos', '❔']].map(([id, l, ic]) =>
                            `<button type="button" role="tab" class="ac-chip${mode === id ? ' on' : ''}" data-mode="${id}" aria-selected="${mode === id}"><span aria-hidden="true">${ic}</span>${l}</button>`).join('')}
                    </div>
                    <label class="ac-search d-flex align-items-center ms-auto">${Nexus.ui.brand.icon('search', 18)}<span class="visually-hidden">Buscar logros</span><input type="search" data-q placeholder="Buscar logros…" value="${esc(q)}" autocomplete="off"></label>
                    <label class="ac-select"><span class="visually-hidden">Estado</span><select data-state>
                        ${[['all', 'Todos los estados'], ['unlocked', 'Conseguidos'], ['locked', 'Por conseguir']].map(([id, l]) => `<option value="${id}"${state === id ? ' selected' : ''}>${l}</option>`).join('')}
                    </select></label>
                </div>
                ${mode === 'categoria' ? `<div class="ac-games rw-tabs gap-2 overflow-x-auto">
                    <button type="button" class="ac-g${game === 'all' ? ' on' : ''}" data-game="all">Todos</button>
                    ${groups.map(g => `<button type="button" class="ac-g${game === g.id ? ' on' : ''}" data-game="${esc(g.id)}">${esc(g.emoji)} ${esc(g.name)}</button>`).join('')}</div>` : ''}
                ${rar !== 'all' ? `<p class="ac-filter-note d-flex align-items-center gap-2">Sólo logros <b style="color:${RC()[rar]}">${esc(A().RARITY[rar].label.toLowerCase())}s</b><button type="button" class="ac-x" data-rar="all">Quitar filtro ✕</button></p>` : ''}`;

            const drawLogros = () => {
                const all = A().visible(), unlocked = A().unlockedMap();
                const done = all.filter(d => unlocked[d.id]).length;
                const groups = [{ id: 'general', name: 'General', emoji: '🌐' }]
                    .concat(all.some(d => d.window) ? [{ id: 'evento', name: 'Eventos', emoji: '🎉' }] : [])
                    .concat(Nexus.games.registry.available().map(g => ({ id: g.id, name: g.name, emoji: g.emoji })));
                const inGroup = (d, g) => (g.id === 'evento' ? !!d.window : !d.window && d.game === g.id);
                const okState = (d) => state === 'all' || (state === 'unlocked' ? !!unlocked[d.id] : !unlocked[d.id]);
                const okRar = (d) => rar === 'all' || A().rarityOf(d) === rar;
                const ql = q.trim().toLowerCase();
                const okQ = (d) => !ql || (!(d.hidden && !unlocked[d.id]) && (d.name + ' ' + d.desc).toLowerCase().includes(ql));
                const ok = (d) => okState(d) && okRar(d) && okQ(d);
                const ladders = A().LADDERS.filter(l => l.grades.every(id => A().get(id)));
                const inLadder = new Set(ladders.flatMap(l => l.grades));
                const ladderOk = (l) => rar === 'all' && (!ql || l.name.toLowerCase().includes(ql) || l.grades.some(id => okQ(A().get(id)))) && (state === 'all' || (state === 'unlocked' ? l.grades.some(id => unlocked[id]) : l.grades.some(id => !unlocked[id])));
                const order = (a, b) => (!!unlocked[b.id] - !!unlocked[a.id]) || (A().ratioOf(b) - A().ratioOf(a)) || (A().RARITY[a.rarity].order - A().RARITY[b.rarity].order);
                const grid = (items) => `<div class="ac-grid d-grid">${items.join('')}</div>`;
                const empty = (ic, t) => Nexus.ui.components.empty(ic, 'Nada que mostrar', t);
                const secH = (ic, t, small = '', extra = '') => `<h3 class="ac-sec-t fw-bold d-flex flex-wrap align-items-center"><span class="ac-sec-ic d-grid">${ic}</span>${t}${small ? ` <small>${small}</small>` : ''}${extra}</h3>`;
                let body = '';

                if (mode === 'todos') {
                    const cards = ladders.filter(ladderOk).map((l, i) => ladderCard(l, unlocked, i))
                        .concat(all.filter(d => !inLadder.has(d.id) && !(d.hidden && !unlocked[d.id]) && ok(d)).sort(order).map((d, i) => card(d, unlocked[d.id], i)));
                    body = `<section class="ac-sec d-flex flex-column gap-3">${secH('🏆', 'Todos los logros', String(cards.length))}
                        ${cards.length ? grid(cards.slice(0, shown)) : empty('🔍', 'Ningún logro coincide con el filtro.')}
                        ${cards.length > shown ? `<div class="d-flex justify-content-center"><button type="button" class="btn btn-ghost" data-more>Mostrar más <small>(${cards.length - shown})</small></button></div>` : ''}</section>`;
                } else if (mode === 'categoria') {
                    body = groups.filter(g => game === 'all' || g.id === game).map(g => {
                        const total = all.filter(d => inGroup(d, g)), got = total.filter(d => unlocked[d.id]).length;
                        const lad = ladders.filter(l => l.game === g.id && ladderOk(l));
                        const list = total.filter(d => !inLadder.has(d.id) && ok(d)).sort(order);
                        if (!lad.length && !list.length) return '';
                        const ms = g.id !== 'general' && g.id !== 'evento' ? A().mastery(g.id) : null;
                        return `<section class="ac-sec d-flex flex-column gap-3">${secH(esc(g.emoji), esc(g.name), `${got}/${total.length}`,
                            ms ? `<span class="ac-mastery d-inline-flex align-items-center gap-2 ms-auto fw-bold${ms.done ? ' done' : ''}" title="Maestría: consigue todos los logros del juego">👑 Maestría ${ms.got}/${ms.total}${bar(pct(ms.got, ms.total), 'gold')}</span>` : '')}
                            ${grid(lad.map((l, i) => ladderCard(l, unlocked, i)).concat(list.map((d, i) => card(d, unlocked[d.id], i + lad.length))))}</section>`;
                    }).join('') || empty('🔍', 'Ningún logro coincide con el filtro.');
                } else if (mode === 'rareza') {
                    body = Object.entries(A().RARITY).sort((a, b) => b[1].order - a[1].order).filter(([id]) => rar === 'all' || rar === id).map(([id, R]) => {
                        const total = all.filter(d => A().rarityOf(d) === id && !(d.hidden && !unlocked[d.id]));
                        const list = total.filter(ok).sort(order);
                        if (!list.length) return '';
                        return `<section class="ac-sec d-flex flex-column gap-3" style="--rc:${RC()[id]}">${secH('💎', esc(R.label), `${total.filter(d => unlocked[d.id]).length}/${total.length} · +${R.xp} XP y ${R.rombos} Rombos cada uno`)}
                            ${grid(list.map((d, i) => card(d, unlocked[d.id], i)))}</section>`;
                    }).join('') || empty('🔍', 'Ningún logro coincide con el filtro.');
                } else {
                    const sec = all.filter(d => d.hidden).filter(d => okState(d) && okRar(d)).sort(order);
                    body = `<section class="ac-sec d-flex flex-column gap-3">${secH('❔', 'Logros secretos', `${sec.filter(d => unlocked[d.id]).length}/${all.filter(d => d.hidden).length} · sólo se ve una pista hasta conseguirlos`)}
                        ${sec.length ? grid(sec.map((d, i) => card(d, unlocked[d.id], i))) : empty('❔', 'Ningún secreto coincide con el filtro.')}</section>`;
                }
                return `${heroLogros(all, done)}${tabs()}${rarities(all, unlocked)}${spotlight(unlocked)}${toolbar(groups)}<div class="ac-results d-flex flex-column">${body}</div>`;
            };

            // ════ Vista MISIONES ════
            const ICON = (id) => /play/.test(id) ? '▶' : /distinct/.test(id) ? '🧭' : /daily/.test(id) ? '📅' : /record/.test(id) ? '🚀' : /streak/.test(id) ? '🔥' : /col_|colwin/.test(id) ? '🎮' : '🏆';
            const colOf = (m) => (m.id.match(/^(?:e_col|m_colwin)_(.+)$/) || [])[1] || '';
            const mRow = (m, kind, i, M) => {
                const col = colOf(m), ready = m.done && !m.claimed;
                const action = ready ? `<button type="button" class="mx-claim" data-claim="${kind}:${i}">${dia(16)} Reclamar</button>`
                    : m.done ? '<span class="mx-done">✓ Reclamada</span>'
                    : `${kind === 'daily' && M.rerollsLeft ? `<button type="button" class="mx-reroll d-grid" data-reroll="${i}" title="Cambiar misión (te quedan ${M.rerollsLeft} hoy)" aria-label="Cambiar misión">🔄</button>` : ''}<a class="mx-go" href="#/library"${col ? ` data-col="${esc(col)}"` : ''}>Jugar</a>`;
                return `<li class="mx-row d-grid align-items-center t-${esc(m.tier)}${m.done ? ' done' : ''}${ready ? ' ready' : ''}">
                    <span class="mx-ic rounded-circle d-grid">${ICON(m.id)}</span>
                    <div class="mx-main d-flex flex-column"><span class="mx-tier text-uppercase">${esc(RW().TIER_LABEL[m.tier])}</span><b>${esc(m.text)}</b><span class="mx-progress d-flex align-items-center">${bar(pct(m.prog, m.n))}<small class="text-nowrap">${formatNumber(Math.min(m.prog, m.n))} / ${formatNumber(m.n)}</small></span></div>
                    <span class="mx-rw d-inline-flex align-items-center">${rombos(kind === 'old' ? RW().MISSION_ROMBOS[m.tier] : RW().missionRombos(m), 20)}</span>
                    <span class="mx-act d-flex align-items-center gap-2 justify-content-end">${action}</span>
                </li>`;
            };
            const heroMisiones = (M) => {
                const n = RW().pendingClaims();
                return Nexus.ui.brand.hero({
                    kicker: 'Misiones', title: 'Juega, cumple', accent: 'y reclama',
                    sub: 'Tres misiones diarias, una semanal y la meta de toda la comunidad. Al completarlas, reclama aquí tu premio.',
                    meta: M ? `<b>${formatNumber(M.completed || 0)}</b> misiones completadas en total${RW().isWeekend() ? ' · <b>🎉 Fin de semana: Rombos ×2</b>' : ''}` : '',
                    art: 'target',
                    side: `<div class="nx-kpi mx-kpi${n ? ' hot' : ''}" style="--k:#FFD43B">${Nexus.ui.brand.icon('gift', 26)}<b>${n}</b><small>Por reclamar</small>${n > 1 ? '<button type="button" class="mx-claim-all" data-claim-all>Reclamar todo</button>' : ''}</div>
                        <a class="nx-kpi rw-wallet" style="--k:var(--primary)" href="#/cosmetics" title="Gasta tus Rombos en la Tienda">${dia(26)}<b>${formatNumber(RW().balance())}</b><small>Rombos</small></a>`
                });
            };
            const unclaimedPanel = (M) => {
                if (!M.unclaimed.length) return '';
                return `<section class="mx-panel mx-old d-flex flex-column">
                    <header class="mx-panel-h d-flex align-items-center"><span class="mx-panel-ic d-grid">📦</span><span class="mx-panel-tt d-flex flex-column"><small>De días anteriores</small><b>Sin reclamar</b></span><span class="mx-panel-note ms-auto">No caducan: reclámalas cuando quieras</span></header>
                    <ul class="mx-list m-0 p-0 d-flex flex-column">${M.unclaimed.map((m, i) => mRow(m, 'old', i, M)).join('')}</ul></section>`;
            };
            const dailyPanel = (M) => `
                <section class="mx-panel mx-daily d-flex flex-column">
                    <header class="mx-panel-h d-flex flex-wrap align-items-center"><span class="mx-panel-ic d-grid">📅</span><span class="mx-panel-tt d-flex flex-column"><small>Diarias · se renuevan en</small><b>⏱ ${untilMidnight()}</b></span>
                        <span class="mx-rerolls d-inline-flex align-items-center ms-auto" title="Puedes cambiar ${RW().REROLLS_PER_DAY} misiones al día">🔄 Cambios <span class="mx-pips d-inline-flex">${Array.from({ length: RW().REROLLS_PER_DAY }, (_, k) => `<i class="${k < M.rerollsLeft ? 'on' : ''}"></i>`).join('')}</span><b>${M.rerollsLeft}/${RW().REROLLS_PER_DAY}</b></span></header>
                    <ul class="mx-list m-0 p-0 d-flex flex-column">${M.daily.map((m, i) => mRow(m, 'daily', i, M)).join('')}</ul></section>`;
            const weeklyPanel = (M) => `
                <section class="mx-panel mx-weekly d-flex flex-column">
                    <header class="mx-panel-h d-flex align-items-center"><span class="mx-panel-ic d-grid">📆</span><span class="mx-panel-tt d-flex flex-column"><small>Semanal · termina en</small><b>⏱ ${untilMonday()}</b></span><span class="mx-panel-note ms-auto">La gran misión de la semana</span></header>
                    <ul class="mx-list m-0 p-0 d-flex flex-column">${M.weekly ? mRow(M.weekly, 'weekly', 0, M) : ''}</ul></section>`;
            const communityCard = () => {
                const c = community;
                const head = `<h3 class="mx-card-t d-flex align-items-center fw-bold"><span class="mx-card-ic d-grid">🌍</span>Meta de comunidad<span class="mx-timer ms-auto text-nowrap">Temporada ${RW().seasonOf().id}</span></h3>`;
                if (!c || !c.known) return `<section class="mx-card mx-community d-flex flex-column">${head}<p class="mx-sub">Conectando con el ranking…</p></section>`;
                const goals = RW().COMMUNITY_GOALS, stageN = Math.min(c.stage, goals.length), G = goals[stageN - 1];
                const claim = RW().communityClaimable(), r = RW().data();
                const played = r && r.season && r.season.id === RW().seasonOf().id && r.season.played > 0;
                const items = (G.items || []).map(id => RW().item(id)).filter(Boolean);
                return `<section class="mx-card mx-community d-flex flex-column">${head}
                    <div class="mx-stages d-flex align-items-center" aria-label="Etapas">${goals.map((g, k) => `<span class="mx-stage${k + 1 < c.stage || (c.last && k + 1 === c.stage) ? ' on' : ''}${k + 1 === c.stage && !c.last ? ' now' : ''}" title="Etapa ${k + 1}: ${formatNumber(g.goal)} partidas"><b>${k + 1}</b></span>`).join('<i></i>')}</div>
                    <div class="mx-com-n d-flex align-items-baseline gap-2"><b>${formatNumber(c.total)}</b><span>/ ${formatNumber(G.goal)} partidas</span></div>
                    ${bar(c.last ? 100 : pct(c.total - c.from, G.goal - c.from), 'gold')}
                    <div class="mx-com-rw d-flex flex-wrap align-items-center gap-2"><small>${c.last ? 'Última etapa conseguida' : `Premio de la etapa ${stageN}:`}</small>${rombos(G.rombos, 16)}${items.map(it => `<span class="ac-rw-chip gift">${KIND_IC[it.kind] || '🎁'} ${esc(it.name)}</span>`).join('')}</div>
                    ${claim.length ? claim.map(s => `<button type="button" class="mx-claim wide" data-claim="community:${s.stage}">${dia(16)} Reclamar etapa ${s.stage} · ${formatNumber(s.rombos)} Rombos</button>`).join('')
                        : `<small class="mx-sub">${played ? 'Al alcanzar la meta aparece la siguiente, con un premio mayor. Ya participas esta temporada.' : 'Juega una partida esta temporada para participar y poder reclamar cada etapa.'}</small>`}
                </section>`;
            };
            const featured = () => {
                const PT = Nexus.services.pet, st = PT.streak(), next = PT.nextMilestone() || PT.MILESTONES[PT.MILESTONES.length - 1];
                const prize = next.rombos ? rombos(next.rombos, 20) : esc(next.items.map(id => (RW().item(id) || {}).name || id).join(' + '));
                return `<section class="mx-card mx-feat d-flex flex-column">
                    <h3 class="mx-card-t d-flex align-items-center fw-bold"><span class="mx-card-ic d-grid">🔥</span>Racha de ${esc(PT.name())}</h3>
                    <div class="mx-feat-body d-grid align-items-center gap-3"><div class="mx-feat-art">${Nexus.ui.nexito.mini()}</div>
                        <div class="mx-feat-txt d-flex flex-column gap-2"><p><b>${st.count}</b> día${st.count === 1 ? ' seguido' : 's seguidos'} visitándole</p>
                            <span class="mx-feat-next d-flex flex-wrap align-items-center gap-2"><small>Premio a los ${next.days} días</small>${prize}</span>
                            ${bar(pct(Math.min(st.count, next.days), next.days), 'gold')}
                            ${PT.visitedToday() ? '<span class="mx-ok">✓ Hoy ya cuenta</span>' : `<a class="mx-cta" href="#/pet">Ir con ${esc(PT.name())}</a>`}</div></div>
                </section>`;
            };
            const weekendCard = () => `
                <section class="mx-card mx-weekend d-flex align-items-center gap-3${RW().isWeekend() ? ' on' : ''}">
                    <span class="mx-card-ic d-grid big">🎉</span><div class="d-flex flex-column"><b>Fin de semana doble</b><small>Sábados y domingos, misiones y logros dan el doble de Rombos.</small></div>
                    <span class="mx-ok ms-auto${RW().isWeekend() ? '' : ' off'}">${RW().isWeekend() ? '✓ Activo' : 'Sábado'}</span></section>`;
            const eventsPanel = () => {
                const events = A().all().filter(d => d.window && A().isActive(d)), unlocked = A().unlockedMap();
                if (!events.length) return '';
                return `<section class="ac-sec d-flex flex-column gap-3"><h3 class="ac-sec-t fw-bold d-flex flex-wrap align-items-center"><span class="ac-sec-ic d-grid">🎉</span>Evento de temporada <small>sus logros dan cosméticos que sólo se consiguen estos días</small></h3>
                    <div class="ac-grid d-grid">${events.map((d, i) => card(d, unlocked[d.id], i)).join('')}</div></section>`;
            };
            const drawMisiones = () => {
                const M = RW().missions(); if (!M) return heroMisiones(null) + tabs();
                return `${heroMisiones(M)}${tabs()}${unclaimedPanel(M)}
                    <div class="mx-layout d-grid">
                        <div class="mx-col d-flex flex-column">${dailyPanel(M)}${weeklyPanel(M)}</div>
                        <div class="mx-col d-flex flex-column">${communityCard()}${featured()}${weekendCard()}</div>
                    </div>${eventsPanel()}`;
            };

            const draw = () => {
                const focus = document.activeElement && document.activeElement.matches && document.activeElement.matches('[data-q]') ? document.activeElement.selectionStart : null;
                root.innerHTML = `<div class="page-body ac-page ${view === 'logros' ? 'is-logros' : 'is-misiones'}">${view === 'logros' ? drawLogros() : drawMisiones()}</div>`;
                bind();
                if (focus !== null) { const i = $('[data-q]', root); if (i) { i.focus(); try { i.setSelectionRange(focus, focus); } catch (e) { /* noop */ } } }
            };

            const claim = (kind, index) => {
                const r = RW().claim(kind, index);
                if (!r.ok) { Nexus.ui.toast(r.error || 'No se pudo reclamar', { type: 'warn' }); return; }
                CEL().claimed(r);
            };
            let qTimer = 0;
            const bind = () => {
                $$('[data-mode]', root).forEach(b => b.addEventListener('click', () => { mode = b.dataset.mode; shown = PAGE; Nexus.audio.play('click'); draw(); }));
                $$('[data-rar]', root).forEach(b => b.addEventListener('click', () => { rar = rar === b.dataset.rar ? 'all' : b.dataset.rar; shown = PAGE; Nexus.audio.play('click'); draw(); }));
                $$('select[data-state]', root).forEach(s => s.addEventListener('change', () => { state = s.value; shown = PAGE; draw(); }));
                $$('[data-q]', root).forEach(i => i.addEventListener('input', () => { clearTimeout(qTimer); qTimer = setTimeout(() => { q = i.value; shown = PAGE; draw(); }, 180); }));
                $$('[data-game]', root).forEach(b => b.addEventListener('click', () => { game = b.dataset.game; draw(); }));
                $$('[data-more]', root).forEach(b => b.addEventListener('click', () => { shown += PAGE; draw(); }));
                $$('[data-col]', root).forEach(a => a.addEventListener('click', () => { Nexus.ui.gotoCollection = a.dataset.col; }));
                $$('[data-track]', root).forEach(b => b.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const on = RW().track(b.dataset.track) === b.dataset.track;
                    Nexus.ui.toast(on ? 'Logro seguido: lo verás en Inicio y al acabar cada partida' : 'Has dejado de seguir el logro', { icon: '📌' }); draw();
                }));
                $$('[data-showcase]', root).forEach(b => b.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const on = RW().toggleShowcase(b.dataset.showcase);
                    Nexus.ui.toast(on ? 'Añadido a tu escaparate' : 'Quitado del escaparate', { icon: '★' }); draw();
                }));
                $$('[data-ach]', root).forEach(c => {
                    c.addEventListener('click', () => detail(c.dataset.ach));
                    c.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === c) { e.preventDefault(); detail(c.dataset.ach); } });
                });
                $$('[data-reroll]', root).forEach(b => b.addEventListener('click', () => { if (RW().reroll(+b.dataset.reroll)) { Nexus.audio.play('click'); Nexus.ui.toast('Misión cambiada', { icon: '🔄' }); } }));
                $$('[data-claim]', root).forEach(b => b.addEventListener('click', () => { const [k, i] = b.dataset.claim.split(':'); claim(k, +i); }));
                $$('[data-claim-all]', root).forEach(b => b.addEventListener('click', () => {
                    const r = RW().claimAll();
                    if (r.ok) CEL().claimed({ title: '', tier: '', rombos: r.rombos, items: r.items, count: r.count });
                }));
            };

            const onChange = () => { if (root.isConnected) draw(); };
            Nexus.bus.on('rewards:change', onChange);
            Nexus.bus.on('achievements:catalog', onChange);
            draw();
            // Rareza real y meta de comunidad: necesitan el ranking
            const L = Nexus.services.leaderboard;
            if (L) L.load().then(() => { community = RW().community(L.community().total); if (root.isConnected) draw(); }).catch(() => {});
            return () => { if (Nexus.bus.off) { Nexus.bus.off('rewards:change', onChange); Nexus.bus.off('achievements:catalog', onChange); } };
        }
    };
})();
