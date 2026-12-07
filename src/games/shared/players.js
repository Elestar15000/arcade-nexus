/* ============================================================
   NEXUS ARCADE · games/shared/players.js
   Fichas de jugador de los juegos online (salas de espera y
   partida): fondo de perfil, icono con su marco, título y puesto
   en el ranking de ese juego.

     const P = Nexus.games.players;
     P.me(game)                 → mi info pública (la que viaja a los demás)
     P.pub(info)                → copia limpia de una info (para repartir asientos)
     P.rank(game, info)         → { pos, of } | null  (pos 0 = sin clasificar)
     P.prefetch()               → descarga el ranking (evento 'players:ranks' al llegar)
     P.plate(info, o)           → ficha completa de sala   (o: game, size 'seat'|'row', you, host, state, stateText, sub, cls, color)
     P.decor(info)              → capas de fondo para meter en una tarjeta del juego (con clase nxp-host)
     P.av(info, size)           → icono con marco
     P.tags(info, game, o)      → chips de título + puesto (+ nivel)
     P.paint(el, info, html)    → rellena una tarjeta del juego manteniendo su fondo (no se reinicia al repintar)
     P.paintList(box, items)    → igual para una lista de tarjetas
     P.backdrop(el, info)       → sólo pone el fondo en una tarjeta que el juego ya rellena a su manera

   El puesto se calcula con el ranking que descarga cada navegador
   (por el id del jugador), así que no se puede falsear; si aún no
   ha llegado se usa el que envió el propio jugador.
   ============================================================ */
(function () {
    'use strict';

    const esc = (s) => Nexus.util.esc(String(s == null ? '' : s));
    const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
    const BANNER_RE = /^bn-[a-z0-9-]{1,40}$/;
    const FRAME_RE = /^fr-[a-z0-9-]{1,40}$/;
    const L = () => Nexus.services.leaderboard;

    /** Mi info pública para un juego (el puesto, si el ranking ya está descargado). */
    function me(game) {
        const u = Nexus.services.users.current() || {};
        const RW = Nexus.services.rewards, on = RW && RW.data();
        const info = {
            id: u.id || '', name: u.name || 'Jugador', avatar: u.avatar || 'nx-nexo', color: u.color || '#8b5cf6',
            level: Nexus.services.progress.level().level,
            title: on ? RW.title() : '', frame: on ? RW.frame() : '', banner: on ? RW.equipped('banner') : ''
        };
        if (game) { const r = rank(game, info); if (r && r.pos) { info.rank = r.pos; info.of = r.of; } }
        return info;
    }

    const int = (v, max) => Math.max(0, Math.min(max, v | 0));
    /** Copia limpia (lo que se reparte a los demás en los asientos). */
    function pub(i) {
        i = i && typeof i === 'object' ? i : {};
        const o = {
            name: String(i.name || 'Jugador').slice(0, 16), avatar: String(i.avatar || 'nx-nexo').slice(0, 32),
            color: /^#[0-9a-f]{6}$/i.test(i.color || '') ? i.color : '#8b5cf6',
            title: String(i.title || '').slice(0, 40), level: Math.max(1, Math.min(999, i.level | 0 || 1)),
            frame: FRAME_RE.test(i.frame || '') ? i.frame : '', banner: BANNER_RE.test(i.banner || '') ? i.banner : ''
        };
        if (ID_RE.test(i.id || '')) o.id = i.id;
        if (i.rank > 0) { o.rank = int(i.rank, 99999); o.of = int(i.of, 99999); }
        return o;
    }

    // ── Puesto en el ranking del juego ──────────────────────
    let cache = { at: -1, game: '', mine: '', map: null };
    function table(game) {
        const lb = L();
        if (!lb || !lb.loadedAt || !game) return null;
        // Mi fila sale de mis datos locales: si he jugado desde la descarga, se recalcula
        const d = Nexus.services.users.data(), gs = d && d.stats && d.stats[game];
        const mine = gs ? `${gs.played}:${gs.wins}:${gs.bestScore}` : '';
        if (cache.at === lb.loadedAt && cache.game === game && cache.mine === mine) return cache.map;
        const g = Nexus.games.registry && Nexus.games.registry.get(game);
        const metric = g && g.metrics && g.metrics[0] ? g.metrics[0].id : 'wins';
        let rows = [];
        try { rows = lb.forGame(game, 'all', metric); } catch (_) { rows = []; }
        const map = new Map(rows.map(r => [r.user.id, r.pos]));
        map.total = rows.length;
        cache = { at: lb.loadedAt, game, mine, map };
        return map;
    }
    function rank(game, info) {
        if (!info || info.bot || !game) return null;
        const t = table(game);
        // Quien aún no sale en mi copia del ranking (cuenta nueva, ranking sin actualizar) conserva el puesto que envió
        if (t && info.id && (t.get(info.id) || !(info.rank > 0))) return { pos: t.get(info.id) || 0, of: t.total };
        if (info.rank > 0) return { pos: info.rank | 0, of: info.of | 0 };
        return t ? { pos: 0, of: t.total } : null;
    }

    let pending = null;
    /** Descarga el ranking (como mucho cada minuto) y avisa para repintar las fichas. */
    function prefetch() {
        const lb = L();
        if (!lb || pending || (lb.loadedAt && Date.now() - lb.loadedAt < 60000)) return pending || Promise.resolve();
        pending = lb.load().then(() => { cache.at = -1; Nexus.bus.emit('players:ranks'); })
            .catch(() => { /* sin conexión: se usa el puesto que envía cada jugador */ })
            .then(() => { pending = null; });
        return pending;
    }

    // ── Pintado ─────────────────────────────────────────────
    const gameName = (game) => { const g = game && Nexus.games.registry && Nexus.games.registry.get(game); return g ? g.name : 'este juego'; };

    function rankHtml(game, info, o = {}) {
        const r = rank(game, info);
        if (!r) return '';
        if (!r.pos) return o.hideUnranked ? '' : `<span class="nxp-rank none" title="Todavía no está en el ranking de ${esc(gameName(game))}">Sin ranking</span>`;
        const medal = r.pos === 1 ? '🥇' : r.pos === 2 ? '🥈' : r.pos === 3 ? '🥉' : '🏆';
        const tier = r.pos <= 3 ? ` top${r.pos}` : r.pos <= 10 ? ' top10' : '';
        return `<span class="nxp-rank${tier}" title="Puesto ${r.pos}${r.of ? ' de ' + r.of : ''} en el ranking de ${esc(gameName(game))}">${medal} <b>#${r.pos}</b>${o.of !== false && r.of ? `<small>/${r.of}</small>` : ''}</span>`;
    }

    function tags(info, game, o = {}) {
        if (!info || info.bot) return o.bot ? `<span class="nxp-tag bot">${esc(o.bot)}</span>` : '';
        const t = info.title ? `<span class="nxp-title" title="Título">${esc(info.title)}</span>` : '';
        const lv = o.level === false ? '' : `<span class="nxp-tag">Nv. ${info.level | 0 || 1}</span>`;
        return `<span class="nxp-tags">${t}${rankHtml(game, info, o)}${lv}</span>`;
    }

    function av(info, size = 'md') {
        info = info || {};
        const frame = !info.bot && FRAME_RE.test(info.frame || '') ? info.frame : '';
        return Nexus.ui.avatar.user({ id: info.id, avatar: info.avatar || 'nx-nexo', frame }, size);
    }

    /** Capas de fondo (fondo de perfil equipado + velo para leer el texto). */
    function decor(info, o = {}) {
        const b = info && !info.bot && BANNER_RE.test(info.banner || '') ? info.banner : '';
        return `<span class="nxp-bg${b ? ' b-' + b : ' none'}" aria-hidden="true"></span><span class="nxp-scrim${o.scrim ? ' ' + o.scrim : ''}" aria-hidden="true"></span>`;
    }

    /**
     * Pinta una tarjeta de jugador de un juego conservando su fondo (así las animaciones del
     * fondo no se reinician cada vez que el juego repinta el turno, el marcador…).
     */
    function paint(el, info, html, cls) {
        if (!el) return;
        const key = info && !info.bot && BANNER_RE.test(info.banner || '') ? info.banner : '';
        el.classList.add('nxp-host');
        if (cls !== undefined && el.dataset.nxpCls !== cls) {
            if (el.dataset.nxpCls) el.dataset.nxpCls.split(' ').filter(Boolean).forEach(c => el.classList.remove(c));
            cls.split(' ').filter(Boolean).forEach(c => el.classList.add(c));
            el.dataset.nxpCls = cls;
        }
        let inner = el.lastElementChild;
        if (!inner || !inner.classList.contains('nxp-in') || el.dataset.nxpKey !== key) {
            el.dataset.nxpKey = key;
            el.innerHTML = decor(info) + '<span class="nxp-in"></span>';
            inner = el.lastElementChild; inner._h = null;
        }
        if (inner._h !== html) { inner._h = html; inner.innerHTML = html; }
    }
    /** Pone (o cambia) sólo el fondo de una tarjeta, sin tocar el resto de su contenido. */
    function backdrop(el, info) {
        if (!el) return;
        const key = info && !info.bot && BANNER_RE.test(info.banner || '') ? info.banner : '';
        el.classList.add('nxp-host');
        if (el.dataset.nxpKey === key && el.querySelector(':scope > .nxp-bg')) return;
        el.dataset.nxpKey = key;
        el.querySelectorAll(':scope > .nxp-bg, :scope > .nxp-scrim').forEach(x => x.remove());
        el.insertAdjacentHTML('afterbegin', decor(info));
    }
    /** Lo mismo para una lista de tarjetas: items = [{ info, html, cls }]. */
    function paintList(box, items, base = '') {
        if (!box) return;
        while (box.children.length > items.length) box.lastElementChild.remove();
        while (box.children.length < items.length) box.appendChild(document.createElement('div'));
        items.forEach((it, i) => { const el = box.children[i]; if (base && !el.classList.contains(base)) el.className = base; paint(el, it.info, it.html, it.cls || ''); });
    }

    const STATE = { ready: '✅ Listo', wait: '⏳ No listo', joining: '🔌 Conectando…', bot: '🤖 Bot', empty: '…' };
    /** Ficha completa para la sala de espera. */
    function plate(info, o = {}) {
        info = info || {};
        const size = o.size || 'seat', bot = !!info.bot;
        const accent = o.color || (Nexus.ui.avatar.accent ? Nexus.ui.avatar.accent(info.avatar || 'nx-nexo') : '#8b5cf6');
        const roles = [o.host ? '<span class="nxp-role host" title="Anfitrión">👑 Anfitrión</span>' : '', o.you ? '<span class="nxp-role you">Tú</span>' : ''].join('');
        const state = o.state ? `<span class="nxp-state ${esc(o.state)}">${o.stateText || STATE[o.state] || ''}</span>` : '';
        return `<div class="nxp nxp-${size} nxp-host${o.state ? ' is-' + esc(o.state) : ''}${o.you ? ' is-you' : ''}${bot ? ' is-bot' : ''} ${o.cls || ''}" style="--nxp-c:${esc(accent)}"${o.attrs ? ' ' + o.attrs : ''}>
            ${decor(info, { scrim: size })}
            ${o.lead || ''}
            <span class="nxp-av">${av(info, size === 'seat' ? 'xl' : 'md')}</span>
            <span class="nxp-body">
                <span class="nxp-roles">${roles}</span>
                <b class="nxp-name">${esc(info.name || 'Jugador')}</b>
                ${tags(info, o.game, { bot: bot ? (o.botText || 'Bot') : '' })}
                ${o.sub ? `<small class="nxp-sub">${o.sub}</small>` : ''}
            </span>
            ${state}${o.tail || ''}
        </div>`;
    }

    Nexus.games.players = { me, pub, rank, prefetch, plate, decor, av, tags, rankHtml, paint, paintList, backdrop, BANNER_RE, FRAME_RE };
})();
