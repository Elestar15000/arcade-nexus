/* ============================================================
   NEXUS ARCADE · games/parchis/game.js — Parchís
     · Contra la máquina: tablero de 4 o de 6, eliges tu color,
       cuántos rivales (bots) y su nivel.
     · Online: mesa de 2 a 6 jugadores. En la sala cada uno elige
       su color (se lo queda quien lo elige primero); el anfitrión
       elige tablero de 4 o de 6 y activa o desactiva los bots, que
       ocupan los huecos con colores al azar de los que quedan al
       empezar. Quien no haya elegido color recibe uno al azar.
   El anfitrión lleva la partida con TableSession (cartas/table.js)
   y manda a todos el estado; los asientos de quien se va los juega
   un bot. El tablero es un SVG generado para 4 o 6 brazos.
   ============================================================ */
(function () {
    'use strict';

    const { esc, formatNumber, formatTime } = Nexus.util;
    const Kit = Nexus.games.kit;
    const L = Nexus.games.parchisLogic;
    const { TableSession, TableLobby } = Nexus.games.cards;
    const { COLORS, TOKENS } = L;
    const ACCENT = '#f59e0b';
    const BOT_NAMES = ['Lola', 'Paco', 'Pepa', 'Manolo', 'Carmen', 'Antonio', 'Rosario', 'Julián'];
    const LEVELS = [
        { id: 'easy', emoji: '🌱', label: 'Fácil', desc: 'Mueve casi al azar; come cuando lo ve claro.', mult: 1 },
        { id: 'normal', emoji: '🎯', label: 'Normal', desc: 'Come, se protege en los seguros y busca la meta.', mult: 1.5 },
        { id: 'hard', emoji: '🔥', label: 'Difícil', desc: 'Calcula el peligro de cada casilla y no regala nada.', mult: 2.2 }
    ];
    const hex = (c) => COLORS[c].hex;
    /** Letra de cada color en las fichas rivales (no depender sólo del color): Amarillo, aZul, Rojo, Verde, Morado, Naranja. */
    const GLYPH = ['A', 'Z', 'R', 'V', 'M', 'N'];
    /** Pinta los puntos de un dado ya dibujado. */
    const setPips = (die, d) => { if (die && d) die.querySelectorAll('i').forEach((pip, i) => pip.classList.toggle('on', PIPS[d].includes(i))); };
    /** Etiqueta del dado de un movimiento (dos dados): «3», o «1+4» al salir sumando 5. */
    const dLabel = (v, d) => d === 'sum' && v.dice ? `${v.dice[0]}+${v.dice[1]}` : String(d);
    /** Reglas con dos dados: un poco más de tiempo por turno online (dos movimientos). */
    const RULES2 = Object.assign(Object.create(L), { turnTime: 35 });
    const rulesFor = (dice) => (+dice === 2 ? RULES2 : L);
    const STAR = (x, y, r) => { const p = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; p.push((x + Math.cos(a) * rr).toFixed(1) + ',' + (y + Math.sin(a) * rr).toFixed(1)); } return p.join(' '); };
    const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
    const dieHtml = (d, cls = '') => `<span class="pa-die ${cls}" aria-label="${d ? 'Dado: ' + d : 'Dado'}">${Array.from({ length: 9 }, (_, i) => `<i${d && PIPS[d].includes(i) ? ' class="on"' : ''}></i>`).join('')}</span>`;

    // ── Geometría del tablero (4 o 6 brazos) ────────────────
    const W = 40;                       // lado de casilla
    function makeBoard(size) {
        const n = size, g = L.geo(size), u0 = 1.5 * W / Math.tan(Math.PI / n);
        const th = (c) => Math.PI / 2 + c * 2 * Math.PI / n;
        const P = (c, u, v) => { const t = th(c), cu = Math.cos(t), su = Math.sin(t); return [cu * u - su * v, su * u + cu * v]; };
        const cell = (c, v, r) => ({ arm: c, v, r, c: P(c, u0 + (r + 0.5) * W, v * W),
            poly: [P(c, u0 + r * W, (v - 0.5) * W), P(c, u0 + (r + 1) * W, (v - 0.5) * W), P(c, u0 + (r + 1) * W, (v + 0.5) * W), P(c, u0 + r * W, (v + 0.5) * W)] });
        const sqCell = (sq) => {
            const m = sq % L.ARM, a = Math.floor(sq / L.ARM);
            if (m === 0) return cell(a % n, 0, 7);
            if (m <= 8) return cell(a % n, 1, 8 - m);
            return cell((a + 1) % n, -1, m - 9);
        };
        const hallCell = (c, i) => cell(c, 0, 7 - i);              // i = 1 … 7
        const R = u0 / Math.cos(Math.PI / n);                        // radio del polígono central
        const centerPoly = Array.from({ length: n }, (_, i) => { const a = th(i) + Math.PI / n; return [Math.cos(a) * R, Math.sin(a) * R]; });
        const metaTri = (c) => { const a1 = th(c) - Math.PI / n, a2 = th(c) + Math.PI / n; return [[0, 0], [Math.cos(a1) * R, Math.sin(a1) * R], [Math.cos(a2) * R, Math.sin(a2) * R]]; };
        // Casas: en la cuña entre el brazo c y el siguiente
        const homeR = n === 4 ? 122 : 78;
        const homeD = n === 4 ? (u0 + 4 * W) * Math.SQRT2 : R + 8 * W * Math.sqrt(3) / 3;
        const homeC = (c) => { const a = th(c) + Math.PI / n; return [Math.cos(a) * homeD, Math.sin(a) * homeD]; };
        const homeSlot = (c, k) => { const [x, y] = homeC(c), o = homeR * 0.4; return [x + (k % 2 ? o : -o), y + (k < 2 ? -o : o)]; };
        const metaSlot = (c, k) => P(c, u0 * (n === 4 ? 0.6 : 0.68), (k - 1.5) * (n === 4 ? 17 : 22));
        const wedge = (c) => {
            const a = P(c, u0, 1.5 * W), b = P(c, u0 + 8 * W, 1.5 * W), d = P((c + 1) % n, u0 + 8 * W, -1.5 * W), e = P((c + 1) % n, u0, -1.5 * W);
            if (n === 4) { const corner = [b[0] + d[0] - a[0], b[1] + d[1] - a[1]]; return [a, b, corner, d]; }
            return [a, b, d, e];
        };
        // Extensión
        let min = Infinity, max = -Infinity;
        const grow = ([x, y], r = 0) => { min = Math.min(min, x - r, y - r); max = Math.max(max, x + r, y + r); };
        for (let c = 0; c < n; c++) { for (const v of [-1, 0, 1]) for (const p of cell(c, v, 7).poly) grow(p); for (const p of wedge(c)) grow(p); grow(homeC(c), homeR); }
        const half = Math.max(-min, max) + 14;
        return { n, g, u0, th, P, cell, sqCell, hallCell, centerPoly, metaTri, homeR, homeC, homeSlot, metaSlot, wedge, half };
    }
    const pts = (arr) => arr.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');

    function boardSvg(B, colors) {
        const n = B.n, g = B.g, parts = [];
        const outline = [];
        for (let c = 0; c < n; c++) { const w = B.wedge(c); outline.push(...(n === 4 ? [w[1], w[2], w[3]] : [w[1], w[2]])); }
        parts.push(n === 4 ? `<rect class="pa-bg" x="${-B.half + 6}" y="${-B.half + 6}" width="${2 * B.half - 12}" height="${2 * B.half - 12}" rx="26"/>`
            : `<polygon class="pa-bg" points="${pts(outline.map(([x, y]) => [x * 1.035, y * 1.035]))}" stroke-linejoin="round"/>`);
        // Casas
        for (let c = 0; c < n; c++) {
            const col = COLORS[c], used = colors.includes(c);
            parts.push(`<polygon class="pa-wedge${used ? '' : ' off'}" points="${pts(B.wedge(c))}" style="--c:${col.hex}"/>`);
            const [hx, hy] = B.homeC(c);
            parts.push(`<circle class="pa-home${used ? '' : ' off'}" data-color="${c}" cx="${hx.toFixed(1)}" cy="${hy.toFixed(1)}" r="${B.homeR}" style="--c:${col.hex};--d:${col.dark}"/>`);
            for (let k = 0; k < TOKENS; k++) { const [x, y] = B.homeSlot(c, k); parts.push(`<circle class="pa-slot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="15"/>`); }
        }
        // Recorrido común
        for (let sq = 1; sq <= g.track; sq++) {
            const ce = B.sqCell(sq), m = sq % L.ARM, exitOf = m === 5 ? Math.floor(sq / L.ARM) % n : -1;
            const cls = exitOf >= 0 ? 'pa-cell exit' : L.isSafe(sq) ? 'pa-cell safe' : 'pa-cell';
            parts.push(`<polygon class="${cls}" points="${pts(ce.poly)}"${exitOf >= 0 ? ` style="--c:${hex(exitOf)}"` : ''}/>`);
            const [nx, ny] = ce.c;
            if (L.isSafe(sq)) parts.push(`<polygon class="pa-safe-mark" points="${STAR(nx, ny, 12)}"${exitOf >= 0 ? ` style="--c:${hex(exitOf)}"` : ''}><title>Seguro</title></polygon>`);
            else parts.push(`<text class="pa-num" x="${nx.toFixed(1)}" y="${(ny + 3.5).toFixed(1)}">${sq}</text>`);
        }
        // Pasillos y meta
        for (let c = 0; c < n; c++) {
            for (let i = 1; i <= 7; i++) parts.push(`<polygon class="pa-cell hall" points="${pts(B.hallCell(c, i).poly)}" style="--c:${hex(c)}"/>`);
            parts.push(`<polygon class="pa-meta" points="${pts(B.metaTri(c))}" style="--c:${hex(c)}"/>`);
        }
        parts.push(`<polygon class="pa-center" points="${pts(B.centerPoly)}"/>`);
        return parts.join('');
    }

    // ── Vestíbulo online con elección de color y bots ───────
    class ParchisLobby extends TableLobby {
        constructor(o) {
            super(o);
            this.picks = new Map();          // 'host' | 'g:<id>' → color
            let b = true; try { b = localStorage.getItem('nexus.parchis.bots') !== '0'; } catch (_) { /* sin almacenamiento */ }
            this.bots = b;
            let f = false; try { f = localStorage.getItem('nexus.parchis.full') === '1'; } catch (_) { /* sin almacenamiento */ }
            this.full = f;
            let d2 = false; try { d2 = localStorage.getItem('nexus.parchis.dice') === '2'; } catch (_) { /* sin almacenamiento */ }
            this.dice = d2 ? 2 : 1;
        }
        get myKey() { return this.net && this.net.role === 'host' ? 'host' : 'g:' + (this.net ? this.net.conn.id : ''); }
        tableOpts() {
            if (this.net && this.net.role === 'guest') return this.net.opts || {};
            return { size: this.n, bots: this.bots, full: !!this.full, dice: this.dice === 2 ? 2 : 1 };
        }
        seatList() {
            const n = this.net;
            if (!n) return [];
            if (n.role === 'guest') return n.seats || [];
            const me = Nexus.games.OnlineLobby.myInfo(this.game), P = Nexus.games.players;
            const people = [{ key: 'host', kind: 'host', name: me.name, avatar: me.avatar, p: P.pub(me) }];
            for (const g of n.conn.guestList()) if (people.length < this.n) people.push({ key: 'g:' + g.id, kind: g.ready ? 'guest' : 'joining', name: g.info.name, avatar: g.info.avatar, id: g.id, p: P.pub(g.info) });
            for (const [k, c] of Array.from(this.picks)) if (!people.some(p => p.key === k) || c >= this.n) this.picks.delete(k);
            const seats = people.map(p => Object.assign(p, { color: this.picks.has(p.key) ? this.picks.get(p.key) : null }));
            const nb = this.bots ? Math.max(0, this.n - people.length) : 0;
            for (let i = 0; i < nb; i++) seats.push({ key: 'b:' + i, kind: 'bot', name: 'Bot', avatar: '🤖', color: null });
            return seats;
        }
        /** El primero que elige un color se lo queda. c = null libera el suyo. */
        choose(key, c) {
            if (c === null) { this.picks.delete(key); return true; }
            if (!(c >= 0 && c < this.n)) return false;
            for (const [k, v] of this.picks) if (v === c && k !== key) return false;
            this.picks.set(key, c);
            return true;
        }
        click(e) {
            const b = e.target.closest('[data-ol-do]');
            if (b && this.el.contains(b) && this.net) {
                const d = b.dataset.olDo;
                if (d === 'pcolor') {
                    Nexus.audio.play('click');
                    const c = Number(b.dataset.c), mine = this.colorOf(this.myKey) === c;
                    if (this.net.role === 'host') {
                        if (!this.choose('host', mine ? null : c)) { Nexus.ui.toast('Ese color ya lo ha elegido otro jugador', { icon: '🎨' }); return; }
                        this.sendRoom(); this.showRoom();
                    } else this.net.conn.send({ t: 'tb', k: 'pick', c: mine ? null : c }, true);
                    return;
                }
                if (d === 'pdice' && this.net.role === 'host') {
                    Nexus.audio.play('click');
                    this.dice = this.dice === 2 ? 1 : 2;
                    try { localStorage.setItem('nexus.parchis.dice', String(this.dice)); } catch (_) { /* sin almacenamiento */ }
                    this.sendRoom(); this.showRoom();
                    return;
                }
                if (d === 'pfull' && this.net.role === 'host') {
                    Nexus.audio.play('click');
                    this.full = !this.full;
                    try { localStorage.setItem('nexus.parchis.full', this.full ? '1' : '0'); } catch (_) { /* sin almacenamiento */ }
                    this.sendRoom(); this.showRoom();
                    return;
                }
                if (d === 'pbots' && this.net.role === 'host') {
                    Nexus.audio.play('click');
                    this.bots = !this.bots;
                    try { localStorage.setItem('nexus.parchis.bots', this.bots ? '1' : '0'); } catch (_) { /* sin almacenamiento */ }
                    this.sendRoom(); this.showRoom();
                    return;
                }
            }
            super.click(e);
        }
        colorOf(key) { const s = this.seatList().find(x => x.key === key); return s ? s.color : null; }
        message(m, gid) {
            if (m && m.t === 'tb' && this.net) {
                if (this.net.role === 'host' && m.k === 'pick' && !this.playing) {
                    const c = m.c === null || m.c === undefined ? null : Number(m.c);
                    if (!this.choose('g:' + gid, c)) this.net.conn.send({ t: 'tb', k: 'nopick', c }, true, gid);
                    this.sendRoom(); if (this.view === 'room') this.showRoom();
                    return;
                }
                if (this.net.role === 'guest' && m.k === 'nopick') { Nexus.ui.toast('Ese color ya lo ha elegido otro jugador', { icon: '🎨' }); return; }
            }
            super.message(m, gid);
        }
        showRoom() {
            const n = this.net; if (!n) { this.show(); return; }
            this.view = 'room';
            const host = n.role === 'host', seats = this.seatList(), opts = this.tableOpts();
            const size = +opts.size === 6 ? 6 : 4, bots = opts.bots !== false, full = !!opts.full, two = +opts.dice === 2;
            const mine = this.colorOf(this.myKey);
            const people = seats.filter(s => s.kind !== 'bot').length;
            const owner = (c) => seats.find(s => s.color === c);
            this.el.hidden = false;
            this.el.innerHTML = `<div class="ol-panel pa-room">
                <h2 class="ol-title">MESA ${esc(n.code)}</h2>
                ${host ? `<div class="ol-code-big" aria-label="Código de sala">${esc(n.code).split('').map(ch => `<span>${ch}</span>`).join('')}</div>
                <div class="ol-row"><button class="btn btn-ghost" data-ol-do="copy-code" type="button">📋 Copiar código</button><button class="btn btn-ghost" data-ol-do="copy-link" type="button">🔗 Copiar enlace</button></div>` : ''}
                <div class="pa-room-opts">
                    <div class="ol-setting"><span class="ol-setting-l">Tablero</span>
                        <div class="ol-setting-opts" role="radiogroup" aria-label="Tablero">${[4, 6].map(v => `<button type="button" class="ol-chip${v === size ? ' on' : ''}" role="radio" aria-checked="${v === size}" ${host ? `data-ol-do="seats" data-n="${v}" ${v < people ? 'disabled' : ''}` : 'disabled'}>${v} colores</button>`).join('')}</div></div>
                    <div class="ol-setting"><span class="ol-setting-l">Bots</span>
                        <div class="ol-setting-opts"><button type="button" class="ol-chip pa-bots${bots ? ' on' : ''}" role="switch" aria-checked="${bots}" ${host ? 'data-ol-do="pbots"' : 'disabled'}>🤖 ${bots ? 'Activados: rellenan los huecos' : 'Desactivados: sólo personas'}</button></div>
                        ${host ? '' : '<small>Lo elige el anfitrión</small>'}</div>
                    <div class="ol-setting"><span class="ol-setting-l">Dados</span>
                        <div class="ol-setting-opts"><button type="button" class="ol-chip pa-dice-chip${two ? ' on' : ''}" role="switch" aria-checked="${two}" ${host ? 'data-ol-do="pdice"' : 'disabled'}>🎲${two ? '🎲 Dos dados' : ' Un dado'}</button></div></div>
                    <div class="ol-setting"><span class="ol-setting-l">Fin</span>
                        <div class="ol-setting-opts"><button type="button" class="ol-chip pa-full${full ? ' on' : ''}" role="switch" aria-checked="${full}" ${host ? 'data-ol-do="pfull"' : 'disabled'}>🏁 ${full ? 'Hasta el final (todos los puestos)' : 'Al primero que gana'}</button></div></div>
                </div>
                <h3 class="pa-room-h">🎨 Elige tu color <small>(se lo queda quien lo elige primero)</small></h3>
                <div class="pa-colors" role="group" aria-label="Colores">${COLORS.slice(0, size).map((col, c) => {
                    const o = owner(c), me = mine === c, taken = o && !me;
                    return `<button type="button" class="pa-color${me ? ' mine' : ''}${taken ? ' taken' : ''}" style="--c:${col.hex}" data-ol-do="pcolor" data-c="${c}" ${taken ? 'disabled' : ''} aria-pressed="${me}">
                        <span class="pa-color-dot"></span><b>${esc(col.name)}</b><small>${me ? 'Tú · toca para soltarlo' : o ? esc(o.name) : 'Libre'}</small></button>`;
                }).join('')}</div>
                <div class="pa-seats">${seats.map((s, i) => Nexus.games.cards.seatPlate(this.game, s, i, this.myKey, {
                    cls: `pa-seat ${s.kind}`, color: s.color !== null && s.color !== undefined && s.kind !== 'bot' ? hex(s.color) : '',
                    lead: `<span class="pa-seat-n">${i + 1}</span>`, botText: 'Color al azar al empezar',
                    tail: `${s.kind === 'bot' ? '<span class="pa-seat-color rnd">🎲</span>' : s.color !== null ? `<span class="pa-seat-color" style="--c:${hex(s.color)}" title="${esc(COLORS[s.color].name)}"></span>` : '<span class="pa-seat-color none" title="Sin elegir">?</span>'}
                        ${host && (s.kind === 'guest' || s.kind === 'joining') ? `<button class="btn btn-ghost btn-sm" data-ol-do="kick" data-id="${esc(s.id)}" type="button">Echar</button>` : ''}` })).join('')}</div>
                <p class="ol-hint">${host ? (seats.length < 2 ? 'Hace falta al menos otro jugador: comparte el código o activa los bots.' : 'Quien no elija color tendrá uno al azar. Empieza cuando quieras.') : 'Esperando a que el anfitrión empiece la partida…'}</p>
                <div class="ol-row">
                    ${host ? `<button class="btn btn-primary btn-glow" data-ol-do="start" type="button" ${seats.length < 2 ? 'disabled' : ''}>▶ Empezar partida</button>` : '<div class="ol-spinner"></div>'}
                    <button class="btn btn-ghost" data-ol-do="cancel" type="button">🚪 ${host ? 'Cerrar mesa' : 'Salir de la mesa'}</button>
                </div>
            </div>`;
        }
        startGame() {
            const n = this.net; if (!n || n.role !== 'host') return;
            const seats = this.seatList();
            if (seats.some(s => s.kind === 'joining')) { Nexus.ui.toast('Espera a que terminen de conectar todos', { icon: '⏳' }); return; }
            if (seats.length < 2) { Nexus.ui.toast('Hace falta al menos otro jugador (o activar los bots)', { icon: '👥' }); return; }
            // Colores: los elegidos se respetan; personas sin color y bots, al azar de los que quedan
            const free = Nexus.util.shuffle(Array.from({ length: this.n }, (_, c) => c).filter(c => !seats.some(s => s.color === c)));
            for (const s of seats) if (s.kind !== 'bot' && s.color === null) s.color = free.pop();
            const names = Nexus.util.shuffle(BOT_NAMES.slice());
            for (const s of seats) if (s.kind === 'bot') { s.color = free.pop(); s.name = names.pop(); }
            seats.sort((a, b) => a.color - b.color);
            n.conn.lock(true);
            const seatSpec = seats.map(s => ({ kind: s.kind === 'host' ? 'me' : s.kind === 'guest' ? 'remote' : 'bot', name: s.name, avatar: s.avatar, guestId: s.id }));
            const pub = seats.map(s => (s.kind === 'bot' ? { name: s.name, avatar: s.avatar, bot: true, color: s.color }
                : Object.assign(Nexus.games.players.pub(s.p || s), { name: s.name, avatar: s.avatar, color: s.color })));
            seatSpec.forEach((s, i) => { if (s.kind === 'remote') n.conn.send({ t: 'tb', k: 'start', seats: pub, you: i }, true, s.guestId); });
            this.playing = true; this.hide();
            const you = Math.max(0, seatSpec.findIndex(s => s.kind === 'me'));
            this.o.onStart({ role: 'host', seats: seatSpec, pub, you, opts: { size: this.n, colors: seats.map(s => s.color), level: 'normal', full: !!this.full, dice: this.dice === 2 ? 2 : 1 }, send: (gid, msg) => n.conn.send(msg, true, gid) });
        }
    }

    // ── Juego ───────────────────────────────────────────────
    class ParchisGame {
        constructor(root) {
            this.root = root; this.destroyed = false; this.timers = new Set();
            this.kind = 'cpu'; this.state = 'menu'; this.v = null; this.session = null;
            this.cfg = this.loadCfg();
            this.build(); this.bind();
            this.lobby = new ParchisLobby({
                game: 'parchis', el: this.$('#pa-online'), title: 'PARCHÍS ONLINE', seats: { min: 2, max: 6, default: 4 },
                seatsText: 'Mesa de 2 a 6 jugadores en tablero de 4 o de 6 colores.',
                onStart: (ctx) => this.startOnline(ctx), onView: (v) => this.onView(v), onRemoteAction: (gid, a) => this.remoteAction(gid, a),
                onGuestLeft: (gid) => this.guestLeft(gid), onHostLost: (was) => this.hostLost(was), onExit: () => this.showHome(), onStatus: () => this.updateHud()
            });
            this.unsub = Nexus.bus.on('settings:change', () => this.applySpeed());
            const code = Nexus.games.OnlineLobby.inviteCode('parchis');
            if (code) { this.overlay.hidden = true; this.showPing(true); this.lobby.show(); this.lobby.join(code); }
            else if (!this.resumeSaved()) this.showHome();
        }
        loadCfg() {
            const d = { size: 4, color: 0, rivals: 3, level: 'normal', full: false, dice: 1 };
            try { const s = JSON.parse(localStorage.getItem('nexus.parchis.cpu') || 'null'); if (s) Object.assign(d, s); } catch (_) { /* sin almacenamiento */ }
            d.size = d.size === 6 ? 6 : 4;
            if (!(d.color >= 0 && d.color < d.size)) d.color = 0;
            d.rivals = Math.max(1, Math.min(d.size - 1, d.rivals | 0 || d.size - 1));
            if (!LEVELS.some(l => l.id === d.level)) d.level = 'normal';
            d.full = !!d.full; d.dice = +d.dice === 2 ? 2 : 1;
            return d;
        }
        saveCfg() { try { localStorage.setItem('nexus.parchis.cpu', JSON.stringify(this.cfg)); } catch (_) { /* sin almacenamiento */ } }

        build() {
            this.root.innerHTML = `
            <div class="game ax-game parchis nx-skin" style="--ax-accent:${ACCENT};--ol-a:${ACCENT};--ol-b:#ef4444">
                ${Kit.header({ emoji: Nexus.ui.icons.logo('parchis'), title: 'Parchís', hero: { badge: 'Tablero', sub: 'Saca con un 5, come y cuenta 20, y mete tus cuatro fichas en la meta' }, pills: [
                    { id: 'turn', icon: '🎯', init: '–', title: 'Turno' },
                    { id: 'meta', icon: '🏁', init: '0/4', title: 'En la meta' },
                    { id: 'ping', icon: '📶', init: '–', title: 'Latencia' }] })}
                <div class="pa-body">
                    <div class="pa-main">
                        <div class="pa-bar" id="pa-bar">
                            <div class="pa-turn" id="pa-turn"></div>
                            <div class="pa-bonus" id="pa-bonus" aria-live="polite"></div>
                            <button class="pa-speed" id="pa-speed" type="button" aria-pressed="false" title="Partida rápida: bots y pausas más deprisa">⏩ ×2</button>
                            <button class="pa-roll" id="pa-roll" type="button" disabled>${dieHtml(0)}<span>Tirar</span></button>
                        </div>
                        <div class="pa-board-wrap" id="pa-wrap">
                            <svg class="pa-board" id="pa-board" role="group" aria-label="Tablero de parchís"><g id="pa-static"></g><g id="pa-tokens"></g><g id="pa-targets"></g></svg>
                            <div class="pa-bigdie" id="pa-bigdie" hidden aria-hidden="true"></div>
                            <div class="pa-opening" id="pa-opening" hidden></div>
                            <div class="pa-floats" id="pa-floats" aria-hidden="true"></div>
                            <div class="pa-bubble" id="pa-bubble" hidden></div>
                        </div>
                    </div>
                    <aside class="pa-side">
                        <div class="ax-card"><h3>👥 Jugadores</h3><div class="pa-players" id="pa-players"></div></div>
                        <div class="ax-card pa-log-card"><h3>📜 Partida</h3><ol class="pa-log" id="pa-log"></ol></div>
                        <div class="ax-card"><div class="pa-side-btns"><button class="btn btn-ghost" id="pa-menu" type="button">☰ Menú</button><button class="btn btn-ghost" id="pa-leave" type="button">🚪 Abandonar</button></div></div>
                    </aside>
                    <div class="ax-overlay pa-overlay" id="pa-overlay"></div>
                    <div class="ol-overlay" id="pa-online" hidden></div>
                </div>
            </div>`;
            this.$ = (q) => this.root.querySelector(q);
            this.showPing(false);
            // El parchís puede ser más alto que la pantalla (menús, jugadores, historial): la vista se desplaza en vertical
            this.vc = this.root.closest('.view-container'); if (this.vc) this.vc.classList.add('vc-scroll');
            this.overlay = this.$('#pa-overlay');
            this.svg = this.$('#pa-board');
        }
        bind() {
            this.$('#pa-roll').addEventListener('click', () => this.roll());
            this.$('#pa-bar').addEventListener('click', (e) => { const b = e.target.closest('[data-usedie]'); if (b) this.chooseDie(Number(b.dataset.usedie)); });
            this.$('#pa-speed').addEventListener('click', () => { Nexus.audio.play('click'); Nexus.services.settings.set('parchis.fast', !Nexus.services.settings.get('parchis.fast')); });
            this.onResize = () => this.fit();
            window.addEventListener('resize', this.onResize);
            window.addEventListener('orientationchange', this.onResize);
            this.svg.addEventListener('click', (e) => {
                if (!this.v) return;
                const t = e.target.closest('[data-tok],[data-target]');
                if (!t) { this.tapNearest(e); return; }
                const k = Number(t.dataset.tok !== undefined ? t.dataset.tok.split(':')[1] : t.dataset.target);
                const s = t.dataset.tok !== undefined ? Number(t.dataset.tok.split(':')[0]) : this.v.me;
                if (s !== this.v.me) return;
                if (t.dataset.target !== undefined && t.dataset.d) { this.act({ type: 'move', k, d: t.dataset.d === 'sum' ? 'sum' : Number(t.dataset.d) }); return; }
                this.moveToken(k);
            });
            this.svg.addEventListener('pointerover', (e) => { const t = e.target.closest('[data-tok],[data-target]'); this.hover(t ? (t.dataset.tok || `${this.v && this.v.me}:${t.dataset.target}`) : null); });
            this.svg.addEventListener('pointerout', (e) => { if (e.target.closest('[data-tok],[data-target]')) this.hover(null); });
            this.svg.addEventListener('focusin', (e) => { const t = e.target.closest('[data-tok]'); if (t) this.hover(t.dataset.tok); });
            this.svg.addEventListener('keydown', (e) => {
                const t = e.target.closest && e.target.closest('.pa-tok.can');
                if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); this.moveToken(Number(t.dataset.tok.split(':')[1])); }
            });
            this.$('#pa-menu').addEventListener('click', () => this.openMenu());
            this.$('#pa-leave').addEventListener('click', () => this.abandon());
            this.overlay.addEventListener('click', (e) => this.onOverlay(e));
            this.onKey = (e) => {
                if (this.destroyed || this.state !== 'playing' || !this.v || document.querySelector('.modal-overlay.active')) return;
                if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
                if ((e.key === ' ' || e.key === 'Enter') && this.canRoll()) { e.preventDefault(); this.roll(); }
                else if (/^[1-4]$/.test(e.key) && this.v.myTurn && this.v.legal.length) { e.preventDefault(); this.moveToken(Number(e.key) - 1); }
                else if (/^[ab]$/i.test(e.key) && this.v.two && this.v.myTurn && this.v.phase === 'move' && this.v.left.length) {
                    // Dos dados: A/B eligen el primer o el segundo dado que queda
                    e.preventDefault(); const d = this.v.left[e.key.toLowerCase() === 'a' ? 0 : 1]; if (d !== undefined) this.chooseDie(d);
                }
            };
            document.addEventListener('keydown', this.onKey);
        }

        // ── Acciones ────────────────────────────────────────
        canRoll() { const v = this.v; return !!v && this.state === 'playing' && v.myTurn && v.phase === 'roll' && !this.anim; }
        roll() { if (this.canRoll()) { Nexus.audio.play('paDice'); this.act({ type: 'roll' }); } }
        moveToken(k) {
            const v = this.v;
            if (!v || !v.myTurn || !v.legal.length) return;
            if (!v.legal.some(m => m.k === k)) {
                // Dos fichas en la misma casilla: vale cualquiera de las dos
                const p = v.tokens[v.me][k], twin = v.legal.find(m => v.tokens[v.me][m.k] === p);
                if (twin) k = twin.k; else { Nexus.audio.play('error'); this.bubble(v.two && v.phase === 'move' ? `Esa ficha no puede mover con ${v.left.join(' ni con ')}` : 'Esa ficha no puede mover ' + v.steps); return; }
            }
            if (v.two && v.phase === 'move') {
                // Dos dados: si la ficha puede usar más de un dado, se elige tocando el destino (o el dado de la barra)
                const opts = v.legal.filter(m => m.k === k), ds = [...new Set(opts.map(m => String(m.d)))];
                const pref = this.pref !== undefined ? opts.find(m => String(m.d) === String(this.pref)) : null;
                if (pref) { this.act({ type: 'move', k, d: pref.d }); return; }
                if (ds.length === 1) { this.act({ type: 'move', k, d: opts[0].d }); return; }
                this.sel = k; this.hover(`${v.me}:${k}`);
                this.bubble(`¿Con qué dado? Toca su destino (${opts.map(m => '+' + dLabel(v, m.d)).join(' o ')}) o pulsa A / B`);
                return;
            }
            this.act({ type: 'move', k });
        }
        /** Dos dados: elige el dado con el que mover (si ya hay ficha elegida, mueve; si no, se recuerda para el siguiente toque). */
        chooseDie(d) {
            const v = this.v; if (!v || !v.two || !v.myTurn || v.phase !== 'move' || !v.left.includes(d)) return;
            Nexus.audio.play('click');
            if (this.sel !== undefined && this.sel !== null) {
                const m = v.legal.find(x => x.k === this.sel && x.d === d);
                if (m) { this.act({ type: 'move', k: m.k, d }); return; }
            }
            const only = v.legal.filter(m => m.d === d), ps = new Set(only.map(m => v.tokens[v.me][m.k]));
            if (!only.length) { Nexus.audio.play('error'); this.bubble(`Con el ${d} no puedes mover ninguna ficha`); return; }
            if (ps.size === 1) { this.act({ type: 'move', k: only[0].k, d }); return; }
            this.pref = d; this.renderBar(); this.renderTargets();
        }
        act(a) {
            if (!this.v || this.state !== 'playing') return;
            clearTimeout(this.autoT);
            this.sel = null; this.pref = undefined;
            if (this.session) { if (!this.session.act(this.mySeat, a)) Nexus.audio.play('error'); }
            else this.lobby.send(a);
        }

        // ── Partidas ────────────────────────────────────────
        fast() { return !!Nexus.services.settings.get('parchis.fast'); }
        speed() { return this.fast() ? 0.45 : 1; }
        applySpeed() {
            const f = this.speed();
            if (this.session) { this.session.botDelay = [420 * f, 800 * f]; this.session.pauseScale = this.fast() ? 0.6 : 1; }
            const b = this.$ && this.$('#pa-speed'); if (b) { b.classList.toggle('on', this.fast()); b.setAttribute('aria-pressed', String(this.fast())); }
        }
        startCpu() {
            const me = Nexus.games.OnlineLobby.myInfo(), cfg = this.cfg;
            // Colores repartidos alrededor del tablero (con un rival, enfrentados)
            const cols = L.spreadColors(cfg.size, cfg.rivals + 1, cfg.color);
            const names = Nexus.util.shuffle(BOT_NAMES.slice());
            const seats = [{ kind: 'me', name: me.name, avatar: me.avatar, color: cfg.color }];
            for (let i = 0; i < cfg.rivals; i++) seats.push({ kind: 'bot', name: names[i], avatar: '🤖', color: cols[i + 1] });
            seats.sort((a, b) => a.color - b.color);
            this.begin('cpu', seats.map(s => (s.kind === 'bot' ? { name: s.name, avatar: s.avatar, bot: true, color: s.color }
                : Object.assign(Nexus.games.players.pub(me), { name: s.name, avatar: s.avatar, color: s.color }))), seats.findIndex(s => s.kind === 'me'));
            this.level = LEVELS.find(l => l.id === cfg.level) || LEVELS[1];
            this.session = new TableSession(rulesFor(cfg.dice), seats, { onView: (v) => this.onView(v), opts: { size: cfg.size, colors: seats.map(s => s.color), level: cfg.level, full: !!cfg.full, dice: cfg.dice === 2 ? 2 : 1 } });
            this.applySpeed();
            this.session.start();
        }
        begin(kind, pub, you) {
            if (this.resultModal) { this.resultModal.close(); this.resultModal = null; }
            if (this.session) { this.session.destroy(); this.session = null; }
            this.kind = kind; this.pub = pub; this.mySeat = you; this.state = 'playing';
            this.v = null; this.B = null; this.anim = null; this.lastSeq = 0;
            this.overlay.hidden = true;
            this.showPing(kind === 'online');
            this.applySpeed();
            this.t0 = Date.now();
            Nexus.audio.play('tdRound');
        }
        startOnline(ctx) {
            this.begin('online', ctx.pub, ctx.you);
            this.level = null;
            if (ctx.role === 'host') {
                this.session = new TableSession(rulesFor(ctx.opts && ctx.opts.dice), ctx.seats, { onView: (v) => this.onView(v), send: ctx.send, opts: ctx.opts });
                this.applySpeed();
                this.session.onAfk = (seat) => { if (this.pub[seat]) this.pub[seat].bot = true; this.bubble(`${this.pub[seat] ? this.pub[seat].name : 'Un jugador'} no responde: le sustituye un bot`); };
                this.session.start();
            }
        }
        remoteAction(gid, a) {
            if (!this.session) return;
            const seat = this.session.seats.findIndex(s => s.kind === 'remote' && s.guestId === gid);
            if (seat >= 0) this.session.act(seat, a);
        }
        guestLeft(gid) {
            if (!this.session) return;
            const seat = this.session.seats.findIndex(s => s.kind === 'remote' && s.guestId === gid);
            if (seat >= 0) { this.session.toBot(seat); this.pub[seat].bot = true; this.bubble(`${this.pub[seat].name} se fue: le sustituye un bot`); }
        }
        hostLost(wasPlaying) {
            if (!wasPlaying || this.state !== 'playing') return;
            this.state = 'over';
            Nexus.ui.modal.resultModal({ emoji: '📴', kind: 'lose', title: 'MESA CERRADA', subtitle: 'El anfitrión se ha ido y la partida no puede seguir.', stats: [], result: { xp: 0, unlocked: [], records: {} },
                actions: [{ label: 'Volver al vestíbulo', kind: 'primary', onClick: () => this.later(() => this.lobby.show(), 50) }] });
        }

        onView(v) {
            if (this.destroyed || !v) return;
            const prev = this.v;
            this.v = v;
            if (v.names) v.names.forEach((nm, i) => { if (this.pub[i] && nm && nm !== this.pub[i].name) this.pub[i].name = nm; });
            if (!this.B || this.B.n !== v.size) { this.setBoard(v); this.fit(); this.scrollToBoard(); }
            if (!v.myTurn || v.phase !== 'move' || (this.v && this.v.left && v.left && this.v.left.length !== v.left.length)) { this.sel = null; this.pref = undefined; }
            this.turnEnd = v.tl !== null && v.tl !== undefined ? Date.now() + v.tl : 0;
            this.react(prev, v);
            this.render();
            if (this.kind === 'cpu') this.save();
            if (v.over && this.state === 'playing') this.finish();
            // Un solo movimiento posible: se hace solo
            clearTimeout(this.autoT);
            if (v.myTurn && (v.phase === 'move' || v.phase === 'bonus') && Nexus.services.settings.get('parchis.autoMove') !== false) {
                // (con dos dados cuenta también el dado: mismo movimiento con dados distintos no es «uno solo»)
                const ps = new Set(v.legal.map(m => v.tokens[v.me][m.k] + (v.two ? '|' + m.d : '')));
                if (ps.size === 1) this.autoT = this.later(() => { if (this.v === v) this.act({ type: 'move', k: v.legal[0].k, d: v.legal[0].d }); }, 450);
            }
        }
        react(p, v) {
            const ev = v.ev;
            if (ev && ev.seq !== this.lastSeq) {
                this.lastSeq = ev.seq;
                const nm = (s) => (this.pub[s] ? this.pub[s].name : '');
                if (ev.type === 'opening') this.showOpening(v, ev);
                else if (ev.type === 'roll') {
                    if (ev.seat !== v.me) Nexus.audio.play('paDice');
                    this.rollAnim(ev.dice || ev.die, v.colors[ev.seat]);
                } else if (ev.type === 'move') {
                    this.startAnim(v, ev);
                    const arrive = this.stepMs() * (ev.to - Math.max(0, ev.from) + 1);
                    if (ev.cap) { const at = this.posOf(v, ev.cap.s, ev.cap.k, ev.cap.from); this.later(() => { this.floatText(at, '+20', hex(v.colors[ev.seat])); this.floatText(at, '¡Ñam!', '#ef4444', true); }, arrive); }
                    if (ev.home) this.later(() => this.floatText(this.posOf(v, ev.seat, ev.k, v.FIN), v.ranking && v.ranking.includes(ev.seat) ? '🏁' : '+10', hex(v.colors[ev.seat])), arrive);
                    if (ev.cap) { this.later(() => Nexus.audio.play(ev.cap.s === v.me ? 'paCaptured' : 'paCapture'), 260 + 45 * (ev.to - Math.max(0, ev.from))); this.bubble(ev.cap.s === v.me ? `¡${nm(ev.seat)} se come una de tus fichas!` : ev.seat === v.me ? '¡Te comes una ficha! Cuentas 20' : `${nm(ev.seat)} se come una ficha de ${nm(ev.cap.s)}`); }
                    if (ev.home) {
                        this.later(() => Nexus.audio.play('paHome'), 300);
                        const done = v.ranking && v.ranking.includes(ev.seat);
                        if (done && !v.over) this.bubble(ev.seat === v.me ? `¡Has terminado ${v.ranking.indexOf(ev.seat) + 1}º!` : `${nm(ev.seat)} termina ${v.ranking.indexOf(ev.seat) + 1}º`);
                        else if (ev.seat === v.me && !v.over) this.bubble('¡Ficha en la meta! Cuentas 10');
                    }
                } else if (ev.type === 'burn') {
                    Nexus.audio.play('error');
                    this.bubble(v.two ? (ev.seat === v.me ? '¡Tres dobles seguidos! Tu última ficha vuelve a casa' : `Tres dobles de ${nm(ev.seat)}: su ficha vuelve a casa`) : (ev.seat === v.me ? '¡Tres 6 seguidos! Tu última ficha vuelve a casa' : `Tres 6 de ${nm(ev.seat)}: su ficha vuelve a casa`));
                }
            }
            if (p && v.myTurn && !p.myTurn && v.phase === 'roll') Nexus.audio.play('click');
            if (p && v.myTurn && v.phase === 'roll' && p.phase !== 'roll' && p.turn === v.turn && (v.two ? p.isDouble : p.die === 6)) this.bubble(v.two ? '¡Dobles! Vuelves a tirar' : 'Has sacado un 6: vuelves a tirar');
            if (v.two && v.myTurn && v.phase === 'move' && p && p.phase === 'rolled' && v.isDouble && v.dbl === 2) this.bubble('Segundos dobles: si sacas otros, tu última ficha vuelve a casa');
        }
        /** Dado del botón y dado grande sobre el tablero (se ve rodar también la tirada de los rivales). */
        rollAnim(d, color) {
            const ds = Array.isArray(d) ? d : [d];
            this.syncRollDice(ds.length);
            const els = [...this.$('#pa-roll').querySelectorAll('.pa-die')];
            const big = this.$('#pa-bigdie');
            big.innerHTML = ds.map(() => dieHtml(1, 'big')).join(''); big.style.setProperty('--c', color !== undefined ? hex(color) : ACCENT);
            big.classList.toggle('two', ds.length === 2);
            big.hidden = false; big.classList.remove('show', 'out'); void big.offsetWidth; big.classList.add('show');
            const bds = [...big.querySelectorAll('.pa-die')];
            els.forEach(el => { el.classList.remove('spin'); void el.getBoundingClientRect(); el.classList.add('spin'); });
            let n = 0;
            clearInterval(this.diceIv); clearTimeout(this.bigT);
            this.diceIv = setInterval(() => {
                if (this.destroyed) return clearInterval(this.diceIv);
                n++;
                ds.forEach((dv, j) => { const f = n >= 7 ? dv : 1 + Math.floor(Math.random() * 6); setPips(els[j], f); setPips(bds[j], f); });
                if (n >= 7) {
                    clearInterval(this.diceIv); this.diceIv = null; this.renderBar();
                    big.classList.add('out');
                    this.bigT = setTimeout(() => { big.hidden = true; }, 700 * (this.fast() ? 0.6 : 1));
                }
            }, 75);
        }
        /** El botón «Tirar» lleva uno o dos dados según el modo. */
        syncRollDice(n) {
            const btn = this.$('#pa-roll'); if (!btn) return;
            const have = btn.querySelectorAll('.pa-die').length;
            if (have !== n) { btn.querySelectorAll('.pa-die').forEach(e => e.remove()); btn.insertAdjacentHTML('afterbegin', Array.from({ length: n }, () => dieHtml(0)).join('')); btn.classList.toggle('two', n === 2); }
        }
        /** Tirada inicial: un dado por jugador; los empatados vuelven a tirar. */
        showOpening(v, ev) {
            const el = this.$('#pa-opening'); if (!el || !ev.rounds || !ev.rounds.length) return;
            const nm = (s) => esc(this.pub[s] ? this.pub[s].name : COLORS[v.colors[s]].name);
            el.innerHTML = `<div class="pa-open-card"><h4>🎲 Tirada inicial</h4>${ev.rounds.map((r, i) => `<div class="pa-open-round">${i ? '<small>Desempate</small>' : ''}<div class="pa-open-dice">${Object.keys(r).map(s => `<span class="pa-open-p${+s === ev.seat && i === ev.rounds.length - 1 ? ' win' : ''}" style="--c:${hex(v.colors[s])}"><span class="pa-open-dd">${(Array.isArray(r[s]) ? r[s] : [r[s]]).map(x => dieHtml(x)).join('')}</span><b>${nm(+s)}</b></span>`).join('')}</div></div>`).join('')}
                <p>Empieza <b>${nm(ev.seat)}</b></p></div>`;
            el.hidden = false; el.classList.remove('out'); void el.offsetWidth;
            Nexus.audio.play('paDice');
            clearTimeout(this.openT);
            this.openT = setTimeout(() => { el.classList.add('out'); this.openT = setTimeout(() => { el.hidden = true; }, 320); }, 1100 + 700 * ev.rounds.length);
        }
        /** Texto flotante sobre el tablero (+20, +10…) en coordenadas del SVG. */
        floatText(xy, text, color, small = false) {
            const box = this.$('#pa-floats'); if (!box || !this.B || !xy) return;
            const h = this.B.half, f = document.createElement('span');
            f.className = 'pa-float' + (small ? ' small' : ''); f.textContent = text; f.style.setProperty('--c', color);
            f.style.left = ((xy[0] + h) / (2 * h) * 100) + '%'; f.style.top = ((xy[1] + h) / (2 * h) * 100) + '%';
            box.appendChild(f);
            setTimeout(() => f.remove(), 1500);
        }
        /** Tamaño del tablero: lo más grande que quepa en la ventana (también en móvil apaisado). */
        fit() {
            const wrap = this.$('#pa-wrap'); if (!wrap || this.destroyed) return;
            const vc = this.root.closest('.view-container');
            const ch = vc ? vc.clientHeight : window.innerHeight;
            const top = vc ? wrap.getBoundingClientRect().top - vc.getBoundingClientRect().top + vc.scrollTop : wrap.getBoundingClientRect().top + window.scrollY;
            // En el móvil vertical la barra de tirar va abajo y fija: se le reserva su altura
            const bar = window.matchMedia('(max-width: 560px)').matches ? this.$('#pa-bar').offsetHeight + 14 : 0;
            let avail = ch - top - 14 - bar;
            if (avail < 300) avail = ch - 16 - bar;          // móvil apaisado: el tablero ocupa la altura (la cabecera queda arriba)
            wrap.style.setProperty('--pa-fit', Math.max(240, Math.round(avail)) + 'px');
        }
        /** Al empezar: la vista arriba del todo (o, en móvil apaisado, con el tablero entero a la vista). */
        scrollToBoard() {
            const vc = this.root.closest('.view-container'); if (!vc) return;
            if (window.matchMedia('(max-height: 520px) and (orientation: landscape)').matches) {
                const body = this.$('.pa-body');
                vc.scrollTop = body.getBoundingClientRect().top - vc.getBoundingClientRect().top + vc.scrollTop - 4;
            } else vc.scrollTop = 0;
        }
        /** La latencia sólo tiene sentido online. */
        showPing(on) { const p = this.root.querySelector('[data-pill="ping"]'); if (p) p.closest('.pill').style.display = on ? '' : 'none'; }
        stepMs() { return 55 * (this.fast() ? 0.6 : 1); }

        // ── Tablero ─────────────────────────────────────────
        setBoard(v) {
            this.B = makeBoard(v.size);
            const h = this.B.half;
            this.svg.setAttribute('viewBox', `${-h} ${-h} ${2 * h} ${2 * h}`);
            this.$('#pa-static').innerHTML = boardSvg(this.B, v.colors);
        }
        /** Coordenadas de una ficha (s, k) con progreso p; slot = 0/1 si comparte casilla. */
        posOf(v, s, k, p, slot = 0, shared = false) {
            const B = this.B, c = v.colors[s];
            if (p < 0) return B.homeSlot(c, k);
            if (p >= v.FIN) return B.metaSlot(c, k);
            const ce = p <= v.E ? B.sqCell(L.square(B.g, c, p)) : B.hallCell(c, p - v.E);
            if (!shared) return ce.c;
            const a = B.th(ce.arm), off = slot ? 10 : -10;
            return [ce.c[0] - Math.sin(a) * off, ce.c[1] + Math.cos(a) * off];
        }
        layout(v) {
            const groups = new Map(), out = [];
            for (let s = 0; s < v.n; s++) for (let k = 0; k < TOKENS; k++) {
                const p = v.tokens[s][k];
                const key = p < 0 || p >= v.FIN ? `x${s}:${k}` : p <= v.E ? 'q' + L.square(this.B.g, v.colors[s], p) : `h${s}:${p}`;
                if (!groups.has(key)) groups.set(key, []);
                groups.get(key).push({ s, k, p });
            }
            for (const list of groups.values()) list.forEach((t, i) => out.push(Object.assign(t, { xy: this.posOf(v, t.s, t.k, t.p, i, list.length > 1) })));
            return out;
        }
        render() {
            const v = this.v; if (!v || !this.B) return;
            const movable = new Set(v.myTurn ? v.legal.map(m => m.k) : []);
            const toks = this.layout(v);
            const meta = (t) => t.p >= v.FIN;
            this.$('#pa-tokens').innerHTML = toks.map(t => {
                const c = v.colors[t.s], col = COLORS[c], can = t.s === v.me && movable.has(t.k);
                const r = meta(t) ? 9 : 14;
                const mv = can && v.legal.find(m => m.k === t.k);
                return `<g class="pa-tok${can ? ' can' : ''}${t.s === v.turn && !v.over ? ' turn' : ''}" data-tok="${t.s}:${t.k}" transform="translate(${t.xy[0].toFixed(1)},${t.xy[1].toFixed(1)})" ${can ? 'tabindex="0" role="button"' : ''} aria-label="Ficha ${t.k + 1} de ${esc(col.name)}${mv ? (mv.cap ? ': mover y comer' : ': mover') : ''}">
                    ${can ? `<circle class="pa-tok-hit" r="24"/><circle class="pa-tok-glow" r="${r + 6}" style="--c:${col.hex}"/>` : ''}
                    <circle class="pa-tok-shadow" r="${r}" cy="2.5"/>
                    <circle class="pa-tok-body" r="${r}" style="fill:${col.hex};stroke:${col.dark}"/>
                    <circle class="pa-tok-ring" r="${r * 0.58}" style="stroke:${col.dark}"/>
                    ${meta(t) ? '' : t.s === v.me ? `<text class="pa-tok-n" y="4">${t.k + 1}</text>` : `<text class="pa-tok-n g" y="4">${GLYPH[c]}</text>`}
                </g>`;
            }).join('');
            this.renderTargets();
            // Casa del jugador que tiene el turno
            this.svg.querySelectorAll('.pa-home').forEach(h => h.classList.toggle('turn', !v.over && Number(h.dataset.color) === v.colors[v.turn]));
            if (this.anim) this.animFrame();
            this.renderBar(); this.renderSide(); this.updateHud();
        }
        /** Destinos de los movimientos posibles: siempre visibles (también en táctil) y se pueden tocar. */
        renderTargets() {
            const v = this.v, tg = this.$('#pa-targets'); if (!tg) return;
            if (!v || !v.myTurn || !(v.phase === 'move' || v.phase === 'bonus') || this.anim) { tg.innerHTML = ''; return; }
            const seen = new Set(), col = hex(v.colors[v.me]);
            const two = v.two && v.phase === 'move';
            const legal = two && this.pref !== undefined ? v.legal.filter(m => m.d === this.pref) : v.legal;
            tg.innerHTML = legal.map(m => {
                const key = v.tokens[v.me][m.k] + '>' + m.to + (two ? '|' + m.d : ''); if (seen.has(key)) return ''; seen.add(key);
                const [x, y] = this.posOf(v, v.me, m.k, m.to);
                // Con dos dados el destino lleva el dado que se usa (+3, +5 o 1+4 al salir sumando)
                const lbl = two ? (m.d === 'sum' ? dLabel(v, m.d) : '+' + m.d) : String(m.k + 1);
                return `<g class="pa-dest${m.cap ? ' cap' : ''}${two ? ' die' : ''}" data-target="${m.k}"${two ? ` data-d="${m.d}"` : ''} transform="translate(${x.toFixed(1)},${y.toFixed(1)})" style="--c:${col}" aria-hidden="true">
                    <circle r="15"/><text y="4">${lbl}</text></g>`;
            }).join('');
        }
        hover(tok) {
            const v = this.v; if (!v) return;
            const k = tok && Number(tok.split(':')[0]) === v.me ? Number(tok.split(':')[1]) : null;
            this.svg.querySelectorAll('.pa-dest').forEach(d => { d.classList.toggle('hot', Number(d.dataset.target) === k || (k !== null && v.tokens[v.me][Number(d.dataset.target)] === v.tokens[v.me][k] && v.legal.some(m => m.k === Number(d.dataset.target)))); d.classList.toggle('dim', k !== null && !d.classList.contains('hot')); });
        }
        /** Toque fuera de una ficha (pantallas pequeñas): mueve la ficha movible o el destino más cercano. */
        tapNearest(e) {
            const v = this.v; if (!v || !v.myTurn || !v.legal.length || !this.B) return;
            const ctm = this.svg.getScreenCTM(); if (!ctm) return;
            const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
            let best = null, bd = 40, bestM = null;
            const toks = this.layout(v);
            for (const m of v.legal) {
                const t = toks.find(x => x.s === v.me && x.k === m.k), dst = this.posOf(v, v.me, m.k, m.to);
                for (const [xy, isDst] of [[t && t.xy, false], [dst, true]]) { if (!xy) continue; const d = Math.hypot(xy[0] - pt.x, xy[1] - pt.y); if (d < bd) { bd = d; best = m.k; bestM = isDst ? m : null; } }
            }
            // Dos dados: tocar cerca de un destino elige también el dado
            if (bestM && v.two && v.phase === 'move') { this.act({ type: 'move', k: bestM.k, d: bestM.d }); return; }
            if (best !== null) this.moveToken(best);
        }
        // Animación de la ficha casilla a casilla (y la comida, de vuelta a casa)
        startAnim(v, ev) {
            const path = [];
            if (ev.from < 0) path.push(this.posOf(v, ev.seat, ev.k, -1), this.posOf(v, ev.seat, ev.k, 0));
            else for (let p = ev.from; p <= ev.to; p++) path.push(this.posOf(v, ev.seat, ev.k, p));
            const dur = this.stepMs();
            this.anim = { s: ev.seat, k: ev.k, path, t0: performance.now(), dur, cap: ev.cap ? { s: ev.cap.s, k: ev.cap.k, from: this.posOf(v, ev.cap.s, ev.cap.k, ev.cap.from), to: this.posOf(v, ev.cap.s, ev.cap.k, -1) } : null };
            Nexus.audio.play('paMove');
            const tick = () => { if (this.destroyed || !this.anim) return; if (this.animFrame()) requestAnimationFrame(tick); };
            requestAnimationFrame(tick);
        }
        /** Coloca las fichas animadas; devuelve false al terminar. */
        animFrame() {
            const a = this.anim; if (!a) return false;
            const el = this.svg.querySelector(`[data-tok="${a.s}:${a.k}"]`);
            const t = (performance.now() - a.t0) / a.dur, segs = a.path.length - 1;
            const end = a.path[a.path.length - 1];
            let done = t >= segs;
            if (el) {
                let x, y, lift = 0;
                if (done || segs <= 0) [x, y] = end;
                else { const i = Math.floor(t), f = t - i, p0 = a.path[i], p1 = a.path[i + 1]; x = p0[0] + (p1[0] - p0[0]) * f; y = p0[1] + (p1[1] - p0[1]) * f; lift = Math.sin(f * Math.PI) * 5; if (f < 0.08 && i > 0 && i !== a.lastStep) { a.lastStep = i; Nexus.audio.play('paStep'); } }
                // La posición final de la vista ya separa dos fichas en la misma casilla
                if (done) { const fin = this.finalPos(a.s, a.k); if (fin) [x, y] = fin; }
                el.setAttribute('transform', `translate(${x.toFixed(1)},${(y - lift).toFixed(1)})${lift ? ' scale(1.12)' : ''}`);
            }
            if (a.cap) {
                const ce = this.svg.querySelector(`[data-tok="${a.cap.s}:${a.cap.k}"]`);
                if (ce) {
                    const t2 = Math.max(0, Math.min(1, (t - segs) / 9));
                    ce.classList.toggle('eaten', t2 > 0 && t2 < 1);
                    const [x0, y0] = t <= segs ? a.cap.from : a.cap.from, [x1, y1] = a.cap.to;
                    const x = x0 + (x1 - x0) * t2, y = y0 + (y1 - y0) * t2 - Math.sin(t2 * Math.PI) * 40;
                    ce.setAttribute('transform', `translate(${x.toFixed(1)},${y.toFixed(1)})`);
                }
                done = t >= segs + 9;
            }
            if (done) { this.anim = null; this.renderBar(); }
            return !done;
        }
        finalPos(s, k) { const v = this.v; if (!v) return null; const t = this.layout(v).find(x => x.s === s && x.k === k); return t ? t.xy : null; }

        // ── Paneles ─────────────────────────────────────────
        renderBar() {
            const v = this.v; if (!v) return;
            const c = v.colors[v.turn], nm = this.pub[v.turn] ? this.pub[v.turn].name : '';
            let msg;
            if (v.over) msg = `🏆 Gana ${esc(this.pub[v.winner] ? this.pub[v.winner].name : '')}`;
            else if (v.myTurn && v.phase === 'roll') msg = v.two ? (v.dbl ? '¡Dobles! Vuelve a tirar' : 'Te toca: tira los dados') : v.die === 6 ? '¡Otro 6! Vuelve a tirar' : 'Te toca: tira el dado';
            else if (v.myTurn && v.phase === 'move' && v.two) msg = v.legal.some(m => m.d === 'sum') ? `${v.dice[0]} + ${v.dice[1]} = 5: sacas ficha` : v.left.length === 2 ? (this.pref !== undefined ? `Elige ficha para mover <b>${this.pref}</b>` : `Mueve con el <b>${v.left[0]}</b> y el <b>${v.left[1]}</b>${v.isDouble ? ' (dobles)' : ''}`) : `Te queda el <b>${v.left[0]}</b>`;
            else if (v.myTurn && v.phase === 'move') msg = v.steps === 5 && v.legal.some(m => m.exit) ? 'Un 5: sacas ficha' : `Elige ficha para mover <b>${v.steps}</b>${v.steps === 7 ? ' (6 que vale 7)' : ''}`;
            else if (v.myTurn && v.phase === 'bonus') msg = `Premio: cuenta <b>${v.steps}</b> con una ficha`;
            else msg = `Turno de <b>${esc(nm)}</b>${this.pub[v.turn] && this.pub[v.turn].bot ? ' 🤖' : ''}${v.phase === 'bonus' ? ` · premio de ${v.steps}` : ''}`;
            if (!v.over && v.ranking && v.ranking.includes(v.me) && !v.myTurn) msg = `Has terminado ${v.ranking.indexOf(v.me) + 1}º · ${msg}`;
            const tl = this.turnEnd && !v.over ? `<span class="pa-timer" data-timer></span>` : '';
            // Premios pendientes: el que se está contando y los que vienen detrás
            const prizes = v.over ? [] : (v.phase === 'bonus' ? [v.steps] : []).concat(v.bonus || []);
            const bh = prizes.map((b, i) => `<span class="pa-prize${i === 0 && v.phase === 'bonus' ? ' now' : ''}" title="${b === 20 ? 'Premio por comer' : 'Premio por llegar a la meta'}">+${b}</span>`).join('');
            // Dos dados: los dados de la tirada (los usados, apagados); en tu turno se pueden tocar para elegir con cuál mover
            let dh = '';
            if (v.two && v.dice && !v.over && (v.phase === 'move' || v.phase === 'moving' || v.phase === 'bonus' || v.phase === 'rolled' || v.phase === 'wait')) {
                const rest = v.left.slice();
                dh = v.dice.map(d => { const i = rest.indexOf(d); const live = i >= 0; if (live) rest.splice(i, 1);
                    const can = live && v.myTurn && v.phase === 'move';
                    return `<button type="button" class="pa-dchip${live ? '' : ' used'}${can && this.pref === d ? ' on' : ''}" ${can ? `data-usedie="${d}"` : 'disabled'} title="${live ? 'Mover con el ' + d : 'Dado usado'}">${dieHtml(d)}</button>`; }).join('');
            }
            const bh2 = dh + bh;
            const be = this.$('#pa-bonus'); if (be && be.innerHTML !== bh2) be.innerHTML = bh2;
            const html = `<span class="pa-turn-dot" style="--c:${hex(c)}"></span><span class="pa-turn-txt">${msg}</span>${tl}`;
            const el = this.$('#pa-turn'); if (el.innerHTML !== html) el.innerHTML = html;
            const btn = this.$('#pa-roll');
            btn.disabled = !this.canRoll();
            btn.classList.toggle('ready', this.canRoll());
            btn.style.setProperty('--c', hex(c));
            this.syncRollDice(v.two ? 2 : 1);
            if (!this.diceIv) { const dies = btn.querySelectorAll('.pa-die'); if (v.two) { if (v.dice) dies.forEach((die, i) => setPips(die, v.dice[i])); } else setPips(dies[0], v.die); }
            this.tickTimer();
        }
        tickTimer() {
            clearInterval(this.timerIv);
            if (!this.turnEnd) return;
            const tick = () => {
                if (this.destroyed) return clearInterval(this.timerIv);
                const left = Math.max(0, this.turnEnd - Date.now()), s = Math.ceil(left / 1000);
                this.root.querySelectorAll('[data-timer]').forEach(e => { e.textContent = `⏱ ${s}`; e.classList.toggle('low', s <= 5); });
                if (!left) clearInterval(this.timerIv);
            };
            tick(); this.timerIv = setInterval(tick, 250);
        }
        renderSide() {
            const v = this.v; if (!v) return;
            const P = Nexus.games.players, online = this.kind === 'online';
            const items = v.colors.map((c, i) => {
                const p = this.pub[i] || {}, toks = v.tokens[i], st = v.stats[i];
                const home = toks.filter(x => x >= v.FIN).length, inBase = toks.filter(x => x < 0).length;
                const rank = v.ranking ? v.ranking.indexOf(i) : -1;
                return { info: p, cls: `${i === v.turn && !v.over ? 'turn' : ''}${i === v.me ? ' me' : ''}${rank >= 0 ? ' done' : ''}`, color: hex(c), html: `
                    <span class="pa-player-av">${P.av(p, 'sm')}<span class="pa-player-tok" title="${esc(COLORS[c].name)}">${GLYPH[c]}</span></span>
                    <span class="pa-player-info"><b>${esc(p.name || '')}${i === v.me ? ' <small>(tú)</small>' : ''}${p.bot ? ' <small>🤖</small>' : ''}</b>${online && !p.bot ? P.tags(p, 'parchis', { level: false, of: false, hideUnranked: true }) : ''}
                        <small><span title="Fichas en casa">${inBase} en casa</span> · <span title="Fichas rivales comidas">${st.captures} ${st.captures === 1 ? 'comida' : 'comidas'}</span></small>
                        <span class="pa-prog" title="Recorrido: ${Math.round(v.progress[i] * 100)} %"><i style="width:${Math.round(v.progress[i] * 100)}%"></i></span></span>
                    <span class="pa-player-meta" title="Fichas en la meta">${rank >= 0 && (v.full || v.over) ? `<em class="pa-rank">${rank + 1}º</em>` : ''}🏁 ${home}/4</span>` };
            });
            const pe = this.$('#pa-players');
            P.paintList(pe, items, 'pa-player');
            items.forEach((it, i) => pe.children[i].style.setProperty('--c', it.color));
            const log = v.log.slice(-14).reverse().map(l => `<li>${esc(l)}</li>`).join('');
            const le = this.$('#pa-log'); if (le.innerHTML !== log) le.innerHTML = log;
        }
        updateHud() {
            const v = this.v;
            const set = (id, t) => { const el = this.root.querySelector(`[data-pill="${id}"]`); if (el && el.textContent !== t) el.textContent = t; };
            if (v) {
                set('turn', v.over ? 'Fin' : v.myTurn ? 'Tu turno' : (this.pub[v.turn] ? this.pub[v.turn].name : '…'));
                set('meta', `${v.tokens[v.me].filter(p => p >= v.FIN).length}/4`);
            }
            set('ping', this.kind === 'online' && this.lobby.rtt != null ? Math.round(this.lobby.rtt) + ' ms' : '–');
        }
        bubble(text) {
            const el = this.$('#pa-bubble');
            el.textContent = text; el.hidden = false;
            el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
            clearTimeout(this.bubbleT); this.bubbleT = setTimeout(() => { el.hidden = true; }, 2300);
        }

        // ── Fin ─────────────────────────────────────────────
        finish() {
            this.state = 'over';
            const v = this.v, me = v.me, online = this.kind === 'online', won = v.winner === me;
            const order = v.ranking && v.ranking.length === v.n ? v.ranking : v.colors.map((_, i) => i).sort((a, b) => (b === v.winner) - (a === v.winner) || v.progress[b] - v.progress[a]);
            const place = order.indexOf(me) + 1;
            const st = v.stats[me], homes = v.tokens[me].filter(p => p >= v.FIN).length;
            const mult = online ? 2 : this.level ? this.level.mult : 1;
            const sizeK = (v.n >= 5 ? 1.4 : v.n >= 3 ? 1.15 : 1);
            const score = Math.round((won ? 1000 + 120 * st.captures + 60 * (v.n - 1) : Math.round(v.progress[me] * 400) + 60 * st.captures) * mult * sizeK);
            const time = Math.round((Date.now() - this.t0) / 1000);
            const rivalsHome = v.tokens.some((t, i) => i !== me && t.some(p => p >= v.FIN));
            const result = Nexus.services.progress.recordGame({
                game: 'parchis', mode: online ? 'online' : (this.level ? this.level.id : 'normal'), won, score, time, xp: won ? (online ? 70 : 45) : 14,
                extra: { online, level: online ? 'online' : (this.level && this.level.id), size: v.size, players: v.n, place, captures: st.captures, captured: st.captured, homes,
                    tripleSix: st.tripleSix, barriers: st.barriers, perfect: won && !rivalsHome, untouched: won && st.captured === 0 }
            });
            Nexus.audio.play(won ? 'win' : 'lose');
            this.save();
            const actions = online ? [
                { label: '↩ Volver a la mesa', kind: 'primary', onClick: () => this.later(() => this.lobby.afterGame(), 50) },
                { label: '🚪 Salir', kind: 'ghost', onClick: () => this.later(() => { this.lobby.leave(); this.lobby.show(); }, 50) }
            ] : [
                { label: '🔄 Otra partida', kind: 'primary', onClick: () => this.later(() => this.startCpu(), 50) },
                { label: '⚙️ Cambiar mesa', kind: 'ghost', onClick: () => this.later(() => this.showCpu(), 50) },
                { label: '🏠 Biblioteca', kind: 'ghost', onClick: () => { location.hash = '#/library'; } }
            ];
            const wName = this.pub[v.winner] ? this.pub[v.winner].name : '';
            this.later(() => {
                if (this.destroyed) return;
                const rm = this.resultModal = Nexus.ui.modal.resultModal({
                    emoji: won ? '🏆' : '🎲', kind: won ? 'win' : 'lose', title: won ? '¡VICTORIA!' : 'DERROTA',
                    subtitle: won ? `Tus cuatro fichas llegan a la meta (${v.n} jugadores)` : `Gana ${wName} con el ${COLORS[v.colors[v.winner]].name.toLowerCase()}${v.full ? ` · tú quedas ${place}º` : ''}`,
                    stats: [{ label: 'Puesto', value: `${place}º de ${v.n}` }, { label: 'Fichas en la meta', value: `${homes}/4` }, { label: 'Fichas comidas', value: String(st.captures) }, { label: 'Tiempo', value: formatTime(time) }, { label: 'Puntuación', value: formatNumber(score) }],
                    result, actions
                });
                if (online && rm && rm.closed) rm.closed.then(() => { if (this.resultModal === rm) this.resultModal = null; if (!this.destroyed && this.state === 'over' && !this.lobby.active && this.lobby.net) this.lobby.afterGame(); });
            }, 1400);
        }
        abandon() {
            if (this.state !== 'playing') { this.openMenu(); return; }
            Nexus.ui.modal.confirm({ title: 'Abandonar', icon: '🚪', danger: true, confirmLabel: 'Abandonar', message: this.kind === 'online' ? 'Si sales, un bot ocupará tu sitio y la partida contará como derrota.' : 'La partida contará como derrota.' })
                .then(ok => { if (ok && !this.destroyed) this.quit(); });
        }
        quit() {
            if (this.state === 'playing') Nexus.services.progress.recordGame({ game: 'parchis', mode: this.kind === 'online' ? 'online' : (this.level ? this.level.id : 'normal'), won: false, score: 0, time: 0, xp: 3, extra: { online: this.kind === 'online', abandoned: true } });
            this.state = 'menu';
            if (this.session) { this.session.destroy(); this.session = null; }
            this.clearSave();
            if (this.kind === 'online') { this.lobby.leave(); this.lobby.show(); } else this.showHome();
        }

        // ── Guardado (contra la máquina) ────────────────────
        saveKey() { const u = Nexus.services.users.current(); return u ? `run:${u.id}:parchis` : null; }
        clearSave() { const k = this.saveKey(); if (k) Nexus.storage.remove(k); }
        save() {
            const k = this.saveKey(); if (!k) return;
            if (this.kind !== 'cpu' || this.state !== 'playing' || !this.session || this.session.state.over) { Nexus.storage.remove(k); return; }
            Nexus.storage.set(k, { v: 1, st: this.session.state, seats: this.session.seats, pub: this.pub, me: this.mySeat, level: this.level ? this.level.id : 'normal', t: Date.now() - this.t0 });
        }
        resumeSaved() {
            const k = this.saveKey(); if (!k) return false;
            const r = Nexus.storage.get(k);
            if (!r || r.v !== 1 || !r.st || r.st.game !== 'parchis' || !Array.isArray(r.seats) || r.seats.length !== r.st.n) return false;
            this.begin('cpu', r.pub, r.me);
            this.level = LEVELS.find(l => l.id === r.level) || LEVELS[1];
            this.t0 = Date.now() - Math.max(0, Math.min(36e5 * 6, r.t || 0));
            this.session = new TableSession(rulesFor(r.st.two ? 2 : 1), r.seats, { onView: (v) => this.onView(v), opts: { size: r.st.size, colors: r.st.colors, dice: r.st.two ? 2 : 1 } });
            const st = r.st;
            // Una pausa a medias (animación) se completa al volver
            if (st.pause) st.pause = 300;
            this.session.state = st;
            this.applySpeed();
            this.session.start();
            Nexus.ui.toast('Partida recuperada', { icon: '🎲' });
            return true;
        }

        // ── Menús ───────────────────────────────────────────
        showHome() {
            if (this.state !== 'playing') this.state = 'menu';
            const resumable = this.state === 'playing' && this.kind === 'cpu';
            const best = Nexus.services.progress.stats('parchis');
            this.overlay.hidden = false;
            this.overlay.innerHTML = `<div class="ax-panel">
                <div class="pa-logo">${dieHtml(5, 'logo')} PARCHÍS</div>
                <p class="ax-sub">El de toda la vida: saca con un 5, cuenta 20 al comer y 10 al llegar, barreras y seguros. Tablero de 4 o de 6 colores.</p>
                <div class="pa-choices">
                    <button type="button" class="pa-choice" data-do="go-cpu"><span>🤖</span><strong>Contra la máquina</strong><small>De 1 a 5 rivales, 3 niveles</small></button>
                    <button type="button" class="pa-choice" data-do="go-online"><span>🌐</span><strong>Online</strong><small>De 2 a 6 jugadores, con o sin bots</small></button>
                </div>
                ${best.played ? `<div class="ax-best">Llevas <b>${best.wins}</b> victorias en ${best.played} partidas</div>` : ''}
                <details class="ax-help pa-rules"><summary>📖 Reglas</summary><ul>
                    <li>Cada jugador tiene 4 fichas en casa. Con un <b>5</b> sacas una a tu salida (si puedes sacar, es obligatorio).</li>
                    <li>Se avanza lo que marca el dado. Con un <b>6</b> vuelves a tirar; si ya no te queda ninguna ficha en casa, el 6 vale <b>7</b>. Con tres 6 seguidos, tu última ficha movida vuelve a casa.</li>
                    <li><b>Comer:</b> si caes en una casilla normal donde hay una ficha rival, vuelve a su casa y tú cuentas <b>20</b> con la ficha que quieras. En tu salida también comes al sacar ficha si está ocupada.</li>
                    <li>Empieza quien saca más en la <b>tirada inicial</b>; si hay empate, los empatados vuelven a tirar.</li>
                    <li>Las casillas con <b>estrella</b> son seguros: ahí no se come. Pueden estar dos fichas de distinto color y <b>no</b> forman barrera (se puede pasar).</li>
                    <li><b>Barrera:</b> dos fichas del mismo color en una casilla. Nadie puede pasar; con un 6 estás obligado a abrirla si puedes, y en ese turno no puedes volver a formarla con las mismas dos fichas.</li>
                    <li>Al final de la vuelta entras en tu <b>pasillo</b> de color (ahí no hay barreras, sólo caben dos fichas por casilla); a la meta se llega con la cuenta exacta y se premia con <b>10</b>.</li>
                    <li>Gana quien mete antes sus cuatro fichas. Con <b>«hasta el final»</b> se sigue jugando por los demás puestos.</li>
                    <li><b>Con dos dados:</b> cada dado se juega por separado y en el orden que quieras (una ficha puede usar los dos). Se sale con un 5 o con dos dados que suman 5 (1+4, 2+3); con dobles 5 salen dos. Con <b>dobles</b> vuelves a tirar y, si tienes barrera, el primer movimiento debe abrirla; tres dobles seguidos mandan a casa tu última ficha. Hay que usar los dos dados si se puede (si sólo cabe uno, el mayor); el 6 no vale 7 y los premios se cuentan al acabar los dos dados. Para elegir el dado toca su destino (+3, +5), toca el dado en la barra o pulsa A / B.</li>
                    <li>Las fichas rivales llevan la inicial de su color (A, Z, R, V, M, N) para distinguirlas sin depender del color.</li>
                    <li>Controles: «Tirar» (o espacio) y toca la ficha que quieras mover (o teclas 1-4). Si sólo hay un movimiento posible, se hace solo. «⏩ ×2» acelera la partida.</li>
                </ul></details>
                ${resumable ? '<div class="ax-play-row"><button class="btn btn-ghost" data-do="close" type="button">▶ Volver a la partida</button></div>' : ''}
            </div>`;
        }
        showCpu() {
            const cfg = this.cfg;
            const ms = Nexus.services.progress.stats('parchis').byMode[cfg.level];
            this.overlay.hidden = false;
            this.overlay.innerHTML = `<div class="ax-panel pa-setup">
                <h2 class="ax-big">CONTRA LA MÁQUINA</h2>
                <p class="ax-sub">Tablero</p>
                <div class="segmented pa-seg" role="radiogroup" aria-label="Tablero">${[4, 6].map(n => `<button type="button" class="${n === cfg.size ? 'active' : ''}" data-size="${n}" role="radio" aria-checked="${n === cfg.size}">${n} colores</button>`).join('')}</div>
                <p class="ax-sub">Tu color</p>
                <div class="pa-colors pa-colors-cpu" role="radiogroup" aria-label="Tu color">${COLORS.slice(0, cfg.size).map((col, c) => `<button type="button" class="pa-color${c === cfg.color ? ' mine' : ''}" style="--c:${col.hex}" data-color="${c}" role="radio" aria-checked="${c === cfg.color}"><span class="pa-color-dot"></span><b>${esc(col.name)}</b></button>`).join('')}</div>
                <p class="ax-sub">Rivales <small>(se reparten alrededor del tablero; con uno, enfrente)</small></p>
                <div class="segmented pa-seg" role="radiogroup" aria-label="Rivales">${Array.from({ length: cfg.size - 1 }, (_, i) => i + 1).map(n => `<button type="button" class="${n === cfg.rivals ? 'active' : ''}" data-rivals="${n}" role="radio" aria-checked="${n === cfg.rivals}">${n}</button>`).join('')}</div>
                <p class="ax-sub">Dados</p>
                <div class="segmented pa-seg" role="radiogroup" aria-label="Dados">${[[1, '🎲 Un dado'], [2, '🎲🎲 Dos dados']].map(([n, l]) => `<button type="button" class="${n === cfg.dice ? 'active' : ''}" data-dice="${n}" role="radio" aria-checked="${n === cfg.dice}">${l}</button>`).join('')}</div>
                <p class="ax-sub">Fin de la partida</p>
                <div class="segmented pa-seg" role="radiogroup" aria-label="Fin de la partida">${[[false, 'Al primero que gana'], [true, 'Hasta el final']].map(([f, l]) => `<button type="button" class="${f === cfg.full ? 'active' : ''}" data-full="${f ? 1 : 0}" role="radio" aria-checked="${f === cfg.full}">${l}</button>`).join('')}</div>
                ${Kit.modeCards(LEVELS.map(l => ({ ...l, desc: l.desc + ' (×' + String(l.mult).replace('.', ',') + ')' })), cfg.level)}
                <div class="ax-best">${ms && ms.played ? `En ${esc((LEVELS.find(l => l.id === cfg.level) || {}).label || '')}: <b>${ms.wins}</b> victorias en ${ms.played} partidas` : 'Aún no has jugado en este nivel'}</div>
                <div class="ax-play-row"><button class="btn btn-ghost" data-do="home" type="button">← Volver</button>
                    <button class="btn btn-primary btn-glow" data-do="start" type="button">▶ Jugar</button></div>
            </div>`;
        }
        openMenu() {
            if (this.kind === 'online' && this.state === 'playing') { this.abandon(); return; }
            if (this.kind === 'online' && this.lobby.net) { this.lobby.showRoom(); return; }
            this.showHome();
        }
        onOverlay(e) {
            const t = e.target.closest('[data-size],[data-color],[data-rivals],[data-mode],[data-full],[data-dice]');
            if (t) {
                const cfg = this.cfg;
                if (t.dataset.size) { cfg.size = Number(t.dataset.size); if (cfg.color >= cfg.size) cfg.color = 0; cfg.rivals = Math.min(cfg.rivals, cfg.size - 1); if (cfg.size === 6 && cfg.rivals === 3) cfg.rivals = 5; if (cfg.size === 4 && cfg.rivals > 3) cfg.rivals = 3; }
                else if (t.dataset.color) cfg.color = Number(t.dataset.color);
                else if (t.dataset.rivals) cfg.rivals = Number(t.dataset.rivals);
                else if (t.dataset.mode) cfg.level = t.dataset.mode;
                else if (t.dataset.full !== undefined) cfg.full = t.dataset.full === '1';
                else if (t.dataset.dice !== undefined) cfg.dice = t.dataset.dice === '2' ? 2 : 1;
                this.saveCfg(); Nexus.audio.play('click'); this.showCpu(); return;
            }
            const b = e.target.closest('[data-do]'); if (!b) return;
            Nexus.audio.play('click');
            const d = b.dataset.do;
            if (d === 'go-cpu') this.showCpu();
            else if (d === 'go-online') {
                if (this.state === 'playing' && this.kind === 'cpu') { if (this.session) this.session.destroy(); this.session = null; this.state = 'menu'; }
                this.overlay.hidden = true; this.kind = 'online'; this.showPing(true); this.lobby.show();
            } else if (d === 'home') this.showHome();
            else if (d === 'start') { this.clearSave(); this.startCpu(); }
            else if (d === 'close') this.overlay.hidden = true;
        }

        later(fn, ms) { const id = setTimeout(() => { this.timers.delete(id); if (!this.destroyed) fn(); }, ms); this.timers.add(id); return id; }
        destroy() {
            clearInterval(this.timerIv); clearInterval(this.diceIv); clearTimeout(this.autoT);
            if (this.state === 'playing' && this.kind === 'online') this.quit();
            else if (this.state === 'playing') this.save();
            this.destroyed = true;
            if (this.session) this.session.destroy();
            this.timers.forEach(clearTimeout); this.timers.clear();
            clearTimeout(this.bubbleT);
            document.removeEventListener('keydown', this.onKey);
            window.removeEventListener('resize', this.onResize); window.removeEventListener('orientationchange', this.onResize);
            if (this.vc) this.vc.classList.remove('vc-scroll');
            clearTimeout(this.bigT); clearTimeout(this.openT);
            if (this.unsub) this.unsub();
            if (this.resultModal) this.resultModal.close();
            this.lobby.destroy();
        }
    }

    // ── Logros ──────────────────────────────────────────────
    const A = Nexus.services.achievements;
    const ev = (c) => (c.event && c.event.game === 'parchis' && !c.event.extra.abandoned) ? c.event : null;
    const cpuWin = (c, lv) => { const e = ev(c); return !!e && e.won && !e.extra.online && lv.includes(e.mode); };
    A.register([
        { id: 'pa_first', game: 'parchis', name: '¡Parchís!', desc: 'Gana una partida a la máquina.', icon: '🎲', rarity: 'common', test: (c) => cpuWin(c, ['easy', 'normal', 'hard']) },
        { id: 'pa_normal', game: 'parchis', name: 'Jugador de casino', desc: 'Gana a la máquina en Normal o Difícil.', icon: '🎯', rarity: 'common', test: (c) => cpuWin(c, ['normal', 'hard']) },
        { id: 'pa_hard', game: 'parchis', name: 'Maestro del tablero', desc: 'Gana a la máquina en Difícil.', icon: '🔥', rarity: 'epic', test: (c) => cpuWin(c, ['hard']) },
        { id: 'pa_six', game: 'parchis', name: 'Mesa grande', desc: 'Gana una partida de 6 jugadores.', icon: '⬡', rarity: 'rare', test: (c) => { const e = ev(c); return !!e && e.won && e.extra.players >= 6; } },
        { id: 'pa_eat', game: 'parchis', name: '¡Me como una y cuento 20!', desc: 'Cómete una ficha rival.', icon: '🍽️', rarity: 'common', test: (c) => { const e = ev(c); return !!e && e.extra.captures >= 1; } },
        { id: 'pa_shark', game: 'parchis', name: 'Tiburón', desc: 'Cómete 5 fichas en una misma partida.', icon: '🦈', rarity: 'rare', test: (c) => { const e = ev(c); return !!e && e.extra.captures >= 5; } },
        { id: 'pa_untouched', game: 'parchis', name: 'Intocable', desc: 'Gana sin que te coman ninguna ficha.', icon: '🛡️', rarity: 'epic', test: (c) => { const e = ev(c); return !!e && e.extra.untouched; } },
        { id: 'pa_perfect', game: 'parchis', name: 'Paseo triunfal', desc: 'Gana antes de que ningún rival meta una ficha.', icon: '👑', rarity: 'legendary', test: (c) => { const e = ev(c); return !!e && e.extra.perfect; } },
        { id: 'pa_triple', game: 'parchis', name: 'Gafe', desc: 'Saca tres 6 seguidos (o tres dobles con dos dados).', icon: '😵', rarity: 'common', test: (c) => { const e = ev(c); return !!e && e.extra.tripleSix >= 1; } },
        { id: 'pa_online', game: 'parchis', name: 'Parchís en red', desc: 'Juega una partida online.', icon: '🌐', rarity: 'common', test: (c) => { const e = ev(c); return !!e && e.extra.online; } },
        { id: 'pa_online_win', game: 'parchis', name: 'Rey de la mesa', desc: 'Gana una partida online.', icon: '🏆', rarity: 'rare', test: (c) => { const e = ev(c); return !!e && e.extra.online && e.won; } },
        { id: 'pa_wins10', game: 'parchis', name: 'Veterano del parchís', desc: 'Gana 10 partidas.', icon: '🥇', rarity: 'epic', ...A.counter((c) => c.stats('parchis').wins || 0, 10) }
    ]);

    Nexus.games.registry.register({
        id: 'parchis', name: 'Parchís', emoji: '🎲', accent: ACCENT,
        tagline: 'Tablero de 4 o 6 · Contra la máquina · Online con bots',
        description: 'El parchís de toda la vida en tablero de 4 o de 6 colores: saca con un 5, come y cuenta 20, barreras, seguros y pasillo hasta la meta. Contra bots en 3 niveles u online de 2 a 6 jugadores eligiendo color en la sala.',
        tags: ['Tablero', 'Multijugador'],
        modes: LEVELS.map(l => ({ id: l.id, label: l.label })).concat([{ id: 'online', label: 'Online' }]),
        metrics: [{ id: 'wins', label: 'Victorias' }, { id: 'score', label: 'Puntuación' }],
        mount: (root) => new ParchisGame(root)
    });

    Nexus.games.parchisBoard = { makeBoard };
})();
