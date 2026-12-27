/* ============================================================
   NEXUS ARCADE · ui/celebrate.js — Celebraciones
   · Común: toast · Raro: toast con brillo y sonido
   · Épico: ventana con la insignia girando y la recompensa
   · Legendario: pantalla completa con confeti de la marca y
     botón «Compartir» (tarjeta PNG generada en un <canvas>)
   También avisa de misiones completadas (se reclaman en Misiones
   y abren el aviso de lo conseguido: claimed),
   cosméticos ganados y Maestrías.
   ============================================================ */
import { Nexus } from '../core/namespace.js';
(function () {
    'use strict';

    const { esc } = Nexus.util;
    const A = () => Nexus.services.achievements;
    const RW = () => Nexus.services.rewards;
    const reduced = () => (Nexus.ui.fx && Nexus.ui.fx.reduced && Nexus.ui.fx.reduced());
    const BRAND = ['#FFD43B', '#F2A900', '#7b4dff', '#4B8DFF', '#FF6584', '#00C9A7', '#ffffff'];
    const RCOLOR = { common: '#94a3b8', rare: '#4B8DFF', epic: '#A879FF', legendary: '#FFD43B' };
    const diamond = (size = 16) => `<svg class="rw-diamond" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true"><g transform="rotate(45 50 50)"><rect x="17" y="17" width="66" height="66" rx="15" fill="#FFD43B"/><rect x="37" y="37" width="26" height="26" rx="6" fill="#141640"/></g></svg>`;

    /** Insignia de un logro (icono dentro de un rombo con el color de su rareza). */
    function badge(def, cls = '') {
        return `<span class="rw-badge d-grid rarity-${esc(def.rarity)} ${cls}" style="--rc:${RCOLOR[def.rarity]}"><span class="rw-badge-ic position-relative lh-1">${esc(def.icon)}</span></span>`;
    }
    const rewardLine = (def) => {
        const rw = A().rewardOf ? A().rewardOf(def) : { xp: def.xp, rombos: def.rombos, items: def.reward ? [def.reward] : [] };
        const bits = [`+${rw.xp} XP`];
        if (rw.rombos) bits.push(`${diamond(13)} +${rw.rombos}`);
        for (const id of rw.items) { const it = RW().item(id); if (it) bits.push(esc(it.name)); }
        return bits.join(' · ');
    };

    // ── Confeti ─────────────────────────────────────────────
    function confetti(host, n = 160) {
        if (reduced()) return () => {};
        const cv = document.createElement('canvas');
        cv.className = 'rw-confetti';
        host.appendChild(cv);
        const ctx = cv.getContext('2d');
        const fit = () => { cv.width = host.clientWidth || innerWidth; cv.height = host.clientHeight || innerHeight; };
        fit();
        const parts = Array.from({ length: n }, () => ({
            x: Math.random() * cv.width, y: -20 - Math.random() * cv.height * 0.6, s: 6 + Math.random() * 8,
            vx: (Math.random() - 0.5) * 2.4, vy: 2 + Math.random() * 3.5, r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.25,
            c: BRAND[Math.floor(Math.random() * BRAND.length)], d: Math.random() < 0.45
        }));
        let alive = true, t0 = performance.now();
        const loop = (t) => {
            if (!alive) return;
            ctx.clearRect(0, 0, cv.width, cv.height);
            for (const p of parts) {
                p.x += p.vx; p.y += p.vy; p.r += p.vr; p.vy += 0.02;
                ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c;
                if (p.d) { ctx.rotate(Math.PI / 4); ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s); }
                else ctx.fillRect(-p.s / 2, -p.s / 5, p.s, p.s / 2.5);
                ctx.restore();
            }
            if (t - t0 < 6000) requestAnimationFrame(loop); else cv.remove();
        };
        requestAnimationFrame(loop);
        return () => { alive = false; cv.remove(); };
    }

    // ── Tarjeta PNG para compartir ──────────────────────────
    async function shareCard(def) {
        const u = Nexus.services.users.current() || { name: 'Jugador' };
        const S = 1080, cv = document.createElement('canvas'); cv.width = cv.height = S;
        const ctx = cv.getContext('2d');
        const g = ctx.createLinearGradient(0, 0, S, S); g.addColorStop(0, '#1d2072'); g.addColorStop(1, '#0b0e1f');
        ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
        const glow = ctx.createRadialGradient(S / 2, 430, 40, S / 2, 430, 420); glow.addColorStop(0, RCOLOR[def.rarity] + '66'); glow.addColorStop(1, 'transparent');
        ctx.fillStyle = glow; ctx.fillRect(0, 0, S, S);
        // Rombo con el icono
        ctx.save(); ctx.translate(S / 2, 430); ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#141640'; ctx.strokeStyle = RCOLOR[def.rarity]; ctx.lineWidth = 14;
        const w = 300; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-w / 2, -w / 2, w, w, 60) : ctx.rect(-w / 2, -w / 2, w, w); ctx.fill(); ctx.stroke(); ctx.restore();
        Nexus.ui.icons.preload([def.icon], '#ffffff');
        await new Promise(r => setTimeout(r, 120));
        Nexus.ui.icons.draw(ctx, def.icon, S / 2, 430, 190, '#ffffff');
        // Textos
        ctx.textAlign = 'center'; ctx.fillStyle = RCOLOR[def.rarity];
        ctx.font = '800 38px Outfit, system-ui, sans-serif'; ctx.fillText(`LOGRO ${A().RARITY[def.rarity].label.toUpperCase()}`, S / 2, 720);
        ctx.fillStyle = '#ffffff'; ctx.font = '900 84px Outfit, system-ui, sans-serif'; ctx.fillText(def.name, S / 2, 810);
        ctx.fillStyle = '#c7cbff'; ctx.font = '500 36px Inter, system-ui, sans-serif'; ctx.fillText(def.desc.slice(0, 60), S / 2, 870);
        ctx.fillStyle = '#FFD43B'; ctx.font = '800 40px Outfit, system-ui, sans-serif'; ctx.fillText(`${u.name} · Nexus Arcade`, S / 2, 990);
        const url = cv.toDataURL('image/png');
        const a = document.createElement('a'); a.href = url; a.download = `logro-${def.id}.png`; document.body.appendChild(a); a.click(); a.remove();
        Nexus.ui.toast('Tarjeta descargada', { type: 'success' });
    }

    // ── Celebraciones por rareza ────────────────────────────
    function toastFor(def) {
        Nexus.audio.play('achievement');
        const R = A().RARITY[def.rarity];
        Nexus.ui.toastHtml(`
            ${badge(def, 'sm')}
            <div class="toast-body">
                <span class="toast-kicker">Logro desbloqueado · ${esc(R.label)}</span>
                <strong>${esc(def.name)}</strong>
                <span class="toast-sub text-body-secondary fw-medium">${esc(def.desc)} · ${rewardLine(def)}</span>
            </div>`, { duration: def.rarity === 'rare' ? 5500 : 4500, className: 'toast-achievement rarity-' + def.rarity });
    }

    function overlayFor(def, full) {
        Nexus.audio.play(full ? 'levelup' : 'achievement');
        const el = document.createElement('div');
        el.className = 'rw-celebrate ' + (full ? 'is-legendary' : 'is-epic');
        el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Logro desbloqueado: ' + def.name);
        el.innerHTML = `
            <div class="rw-cel-card position-relative z-1 d-flex flex-column align-items-center text-center" style="--rc:${RCOLOR[def.rarity]}">
                <span class="rw-cel-kicker text-uppercase">${full ? '¡Logro legendario!' : 'Logro épico'}</span>
                ${badge(def, 'xl spin')}
                <h2>${esc(def.name)}</h2>
                <p>${esc(def.desc)}</p>
                <p class="rw-cel-reward d-inline-flex flex-wrap justify-content-center align-items-center fw-bold">${rewardLine(def)}</p>
                <div class="rw-cel-actions d-flex mt-2">
                    ${full ? '<button type="button" class="btn btn-ghost" data-share>Compartir</button>' : ''}
                    <button type="button" class="btn btn-primary" data-close>¡Genial!</button>
                </div>
            </div>`;
        document.body.appendChild(el);
        requestAnimationFrame(() => el.classList.add('in'));
        const stop = full ? confetti(el) : () => {};
        const close = () => { stop(); el.classList.remove('in'); setTimeout(() => el.remove(), 250); document.removeEventListener('keydown', onKey, true); window.removeEventListener('hashchange', close); };
        window.addEventListener('hashchange', close);
        const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
        document.addEventListener('keydown', onKey, true);
        el.addEventListener('click', (e) => {
            if (e.target.closest('[data-share]')) { shareCard(def); return; }
            if (e.target.closest('[data-close]') || e.target === el) close();
        });
        const btn = el.querySelector('[data-close]'); if (btn) btn.focus();
    }

    /** Celebra un logro según su rareza. */
    function achievement(def) {
        if (def.rarity === 'legendary') overlayFor(def, true);
        else if (def.rarity === 'epic') overlayFor(def, false);
        else toastFor(def);
    }

    /** Confeti sobre el modal de resultados si en la partida cayó un legendario. */
    function burst(host) { return confetti(host || document.body, 120); }

    // ── Avisos del sistema de recompensas ───────────────────
    const inGame = () => /^#\/game\//.test(location.hash);
    Nexus.bus.on('achievement:unlock', achievement);
    // Misión completada: NO se cobra sola; se avisa y se reclama desde Misiones
    Nexus.bus.on('rewards:missions', ({ done }) => {
        if (inGame() && document.querySelector('.modal-result')) return;   // ya se ven en el modal de resultados
        done.forEach((m, i) => setTimeout(() => Nexus.ui.toastHtml(`<span class="toast-icon">${diamond(22)}</span><div class="toast-body"><span class="toast-kicker">Misión ${esc(RW().TIER_LABEL[m.tier].toLowerCase())} completada</span><strong>${esc(m.text)}</strong><span class="toast-sub text-body-secondary fw-medium">Reclama ${RW().missionRombos(m)} Rombos en Misiones →</span></div>`, { duration: 5000, className: 'toast-mission', href: '#/achievements/misiones' }), i * 900));
    });
    Nexus.bus.on('rewards:claimable', ({ kind, stage }) => {
        if (kind !== 'community' || inGame()) return;
        Nexus.ui.toastHtml(`<span class="toast-icon big">🌍</span><div class="toast-body"><span class="toast-kicker">¡Meta de comunidad ${stage} alcanzada!</span><strong>Entre todos lo habéis conseguido</strong><span class="toast-sub text-body-secondary fw-medium">Reclama tu premio en Misiones →</span></div>`, { duration: 6000, className: 'toast-mission', href: '#/achievements/misiones' });
    });

    /** Aviso de lo conseguido al reclamar una misión o una meta: Rombos y cosméticos. */
    function claimed({ title, tier, rombos, items = [], count = 1 }) {
        Nexus.audio.play(items.length || tier === 'community' ? 'levelup' : 'achievement');
        const el = document.createElement('div');
        el.className = 'rw-celebrate is-claim';
        el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Recompensa reclamada');
        const kicker = tier === 'community' ? 'Meta de comunidad' : count > 1 ? `${count} recompensas reclamadas` : `Misión ${esc((RW().TIER_LABEL[tier] || '').toLowerCase())}`;
        const prev = Nexus.ui.rewardPreview;
        el.innerHTML = `
            <div class="rw-cel-card rw-claim-card position-relative z-1 d-flex flex-column align-items-center text-center" style="--rc:#FFD43B">
                <span class="rw-cel-kicker text-uppercase">${kicker}</span>
                <span class="rw-claim-gem" aria-hidden="true">${diamond(84)}</span>
                <h2>¡Recompensa reclamada!</h2>
                ${title && count === 1 ? `<p>${esc(title)}</p>` : ''}
                ${rombos ? `<p class="rw-claim-amount d-inline-flex align-items-center fw-bold">${diamond(28)}<span data-count="${rombos}">+${rombos}</span><small>Rombos</small></p>` : ''}
                ${items.length ? `<div class="rw-claim-items d-flex flex-wrap justify-content-center">${items.map(it => `<figure class="rw-claim-item m-0 d-flex flex-column align-items-center">${prev ? prev(it) : ''}<figcaption><small class="text-uppercase">${esc((RW().KIND_ONE || RW().KINDS)[it.kind] || '')}</small><b>${esc(it.name)}</b></figcaption></figure>`).join('')}</div>` : ''}
                ${!rombos && !items.length ? '<p class="text-body-secondary">Hoy ya alcanzaste el tope diario de Rombos.</p>' : ''}
                <div class="rw-cel-actions d-flex mt-2">
                    ${items.length ? '<a class="btn btn-ghost" href="#/cosmetics" data-close>Ver en Cosméticos</a>' : ''}
                    <button type="button" class="btn btn-primary" data-close>¡Genial!</button>
                </div>
            </div>`;
        document.body.appendChild(el);
        requestAnimationFrame(() => el.classList.add('in'));
        const stop = confetti(el, items.length ? 140 : 70);
        const close = () => { stop(); el.classList.remove('in'); setTimeout(() => el.remove(), 250); document.removeEventListener('keydown', onKey, true); window.removeEventListener('hashchange', close); };
        window.addEventListener('hashchange', close);
        const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
        document.addEventListener('keydown', onKey, true);
        el.addEventListener('click', (e) => { if (e.target.closest('[data-close]') || e.target === el) close(); });
        const btn = el.querySelector('button[data-close]'); if (btn) btn.focus();
        return close;
    }
    Nexus.bus.on('rewards:mastery', ({ game }) => {
        const g = Nexus.games.registry.get(game);
        setTimeout(() => Nexus.ui.toastHtml(`<span class="toast-icon big">${g ? esc(g.emoji) : '👑'}</span><div class="toast-body"><span class="toast-kicker">¡Maestría!</span><strong>${g ? esc(g.name) : ''}</strong><span class="toast-sub text-body-secondary fw-medium">Título «Maestro de ${g ? esc(g.name) : ''}», marco Maestría y 500 Rombos</span></div>`, { duration: 6000, className: 'toast-achievement rarity-legendary' }), 1800);
    });

    // ── Títulos (insignia común: barra lateral, perfil, clasificaciones, tienda y ruleta) ──
    /** Insignia de un título por id (o el objeto del catálogo). size: 'sm' | 'md' | 'lg'. '' si no existe. */
    function titleChip(ref, size = 'md') {
        const it = typeof ref === 'string' ? RW().item(ref) : ref;
        if (!it || it.kind !== 'title') return '';
        const cc = Array.isArray(it.colors) && it.colors.length >= 2 && it.colors.every(c => /^#[0-9a-fA-F]{6}$/.test(c)) ? it.colors : null;
        const style = cc ? ` style="--ta:${cc[0]};--tb:${cc[1]};--tx:${lum(cc[0], cc[1]) > .6 ? '#1b1640' : '#fff'}"` : '';
        return `<span class="nx-title d-inline-flex align-items-center overflow-hidden align-middle tone-${esc(cc ? 'custom' : it.tone || 'oro')} nx-title-${esc(size)}${it.exclusive ? ' nx-title-excl' : ''}"${style} title="${it.exclusive ? 'Título exclusivo' : 'Título'}: ${esc(it.name)}"><span class="nx-title-ic rounded-circle" aria-hidden="true">${titleIcon(it)}</span><span class="nx-title-tx text-nowrap overflow-hidden">${esc(it.name)}</span></span>`;
    }
    let tSeq = 0;
    /** Icono de un título: su SVG propio (cosmetics/svg/<id>.svg) o, en los antiguos, el icono de serie. */
    function titleIcon(it, at = null) {
        const own = it.svg && RW().svg ? RW().svg(it.id) : '';
        if (!own) return Nexus.ui.icons && Nexus.ui.icons.GLYPHS[it.icon] ? Nexus.ui.icons.svg(it.icon) : '◆';
        const body = own.split('{i}').join(`tt${++tSeq}-`);
        // Etiqueta <svg> raíz: fuera tamaño y posición propios; se ajusta a la insignia (o a donde se coloque)
        return body.replace(/^\s*<svg\b([^>]*)>/i, (m, attrs) => {
            const a = attrs.replace(/\s(?:width|height|x|y|class|aria-hidden|focusable)\s*=\s*(?:"[^"]*"|'[^']*')/gi, '');
            const pos = at ? ` x="${at.x}" y="${at.y}" width="${at.size}" height="${at.size}"${at.color ? ` color="${at.color}" style="color:${at.color}"` : ''}` : '';
            return `<svg class="nx-title-svg"${pos} focusable="false" aria-hidden="true"${a}>`;
        });
    }
    Nexus.ui.titleChip = titleChip;
    Nexus.ui.titleIcon = titleIcon;
    /** Luminosidad media (0-1) de dos colores #rrggbb. */
    function lum(...cs) {
        const v = cs.map(c => { const n = parseInt(c.slice(1), 16); return (0.299 * (n >> 16 & 255) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255; });
        return v.reduce((a, b) => a + b, 0) / v.length;
    }

    // ── Cosméticos de la base de datos: estilos (marcos y fondos), avatares y dibujos de Nexito ──
    const HEX = /^#[0-9a-fA-F]{6}$/;
    /** Anillo de color con la forma del avatar (cuadrado redondeado): máscara de borde de N px. */
    const RING = (n) => `padding:${n}px;-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0)`;
    /**
     * Adapta el CSS de un marco a los avatares cuadrados con puntas redondeadas: los anillos hechos con
     * máscara circular (radial-gradient(farthest-side…)) pasan a máscara de borde, y los que giraban
     * (rw-spin) pasan a girar el color (fr-turn + conic-gradient(from var(--fr-a))), no la pieza.
     */
    function squareFrame(css) {
        let out = String(css || '')
            .replace(/-webkit-mask\s*:\s*radial-gradient\(\s*farthest-side\s*,\s*transparent\s+calc\(100%\s*-\s*([\d.]+)px\)[^;}]*?\)\s*\)\s*;?/g, (m, n) => RING(n) + ';')
            .replace(/(^|[;{\s])mask\s*:\s*radial-gradient\(\s*farthest-side[^;}]*?\)\s*\)\s*;?/g, '$1');
        if (/\brw-spin\b/.test(out)) out = out.replace(/\brw-spin\b/g, 'fr-turn').replace(/(repeating-)?conic-gradient\((?!\s*from\s+var)\s*(?:from\s+[-\d.]+deg\s*,?)?/g, (m, rep) => `${rep || ''}conic-gradient(from var(--fr-a),`);
        return out;
    }
    /** Ancho interior (sin borde) del avatar con el que se dibujan los marcos: el grande, de 92 px. */
    const FRAME_REF = 86;
    /**
     * Medidas proporcionales al avatar: los marcos se diseñan sobre el icono grande del perfil (86 px por dentro) y sus
     * anillos van en píxeles; aquí cada px del ::before y del ::after pasa a cqw (1 % del ancho del avatar, que es su
     * contenedor: .avatar.has-frame), para que grosor, vuelo y resplandor guarden la misma relación a cualquier tamaño.
     * No toca lo que hay dentro de url(…) ni las reglas del propio avatar.
     */
    function scaleFrame(css) {
        const keep = [], px = (t) => t.replace(/(-?(?:\d+\.?\d*|\.\d+))px\b/gi, (m, n) => `${+(n * 100 / FRAME_REF).toFixed(3)}cqw`);
        const out = String(css || '').replace(/\/\*[\s\S]*?\*\/|url\(\s*(?:"[^"]*"|'[^']*'|[^)]*)\s*\)/g, (m) => `\u0001${keep.push(m) - 1}\u0002`)
            .replace(/([^{}]*)\{([^{}]*)\}/g, (m, sel, body) => (/::?(before|after)\b/.test(sel) || /^\s*(from|to|[\d.]+%)/.test(sel) ? `${sel}{${px(body)}}` : m));
        return out.replace(/\u0001(\d+)\u0002/g, (m, i) => keep[i]);
    }
    Nexus.ui.squareFrame = squareFrame;
    Nexus.ui.scaleFrame = scaleFrame;
    function paintCatalog() {
        const RWs = Nexus.services.rewards; if (!RWs) return;
        const css = [], art = Nexus.ui.art && Nexus.ui.art.nexito.register ? Nexus.ui.art.nexito : null;
        if (art) art.clear();
        for (const it of RWs.CATALOG) {
            const c = (it.colors || []).filter(x => HEX.test(x)), id = String(it.id).replace(/[^a-z0-9-]/g, '');
            if (it.kind === 'frame' && it.css) css.push(scaleFrame(squareFrame(it.css)));
            else if (it.kind === 'banner' && it.css) css.push(it.css);
            else if (it.kind === 'frame' && c.length >= 3) {
                css.push(scaleFrame(`.avatar.frame-${id}::after{inset:-6px;background:conic-gradient(from var(--fr-a),${c[0]},${c[1]},${c[2]},${c[0]});${RING(4)};filter:drop-shadow(0 0 6px ${c[0]}aa);animation:fr-turn 6s linear infinite}`));
            } else if (it.kind === 'banner' && c.length >= 2) {
                const [a, b, d = c[1]] = c;
                const bg = it.pattern === 'radial' ? `radial-gradient(circle at 30% 25%,${b},${a} 72%)`
                    : it.pattern === 'aurora' ? `radial-gradient(ellipse at 25% 20%,${b}99,transparent 55%),radial-gradient(ellipse at 75% 45%,${d}88,transparent 60%),${a}`
                    : `linear-gradient(135deg,${a},${b}${c[2] ? ',' + c[2] : ''})`;
                css.push(`.b-${id}{background:${bg}!important}`);
            } else if (it.kind === 'avatar' && it.image && Nexus.services.avatars) {
                Nexus.services.avatars.add({ id: it.id.slice(3), name: it.name, src: it.image });
            } else if (/^pet-/.test(it.kind) && art) {
                art.register(it, RWs.svg(it.id));
            }
        }
        let el = document.getElementById('nx-catalog-css');
        if (!el) { el = document.createElement('style'); el.id = 'nx-catalog-css'; document.head.appendChild(el); }
        el.textContent = css.join('\n');
    }
    Nexus.bus.on('rewards:catalog', () => paintCatalog());
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', paintCatalog); else setTimeout(paintCatalog, 0);

    Nexus.ui.celebrate = { achievement, claimed, badge, burst, confetti, shareCard, rewardLine, diamond, RCOLOR };
})();
