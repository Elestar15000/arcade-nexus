/* ============================================================
   NEXUS ARCADE · games/cardgames/table.js
   Mesa común de los juegos de cartas (Brisca, Guiñote, Chinchón,
   Póker y Mentiroso):
     · Cartas de baraja española dibujadas en SVG propio.
     · TableSession: el anfitrión (o tu navegador, contra la
       máquina) lleva el estado completo y manda a cada jugador sólo
       su vista (nunca las cartas de los demás). Los asientos vacíos
       o de quien se va los juegan bots.
     · TableLobby: vestíbulo online multiasiento (2 a 4 jugadores)
       sobre src/core/net.js: crear sala, código, enlace, buscador.
     · CardTableGame: interfaz (asientos alrededor de la mesa, tu
       mano, centro propio de cada juego, marcador y registro).
   ============================================================ */
import { Nexus } from '../../core/namespace.js';
import { arcade } from '../sdk.js';
import { players as playersMod } from '../shared/players.js';
import { kit } from '../shared/kit.js';
import { cardCore } from './core.js';
import { frenchCards } from './french.js';
import { spanishArt } from './spanish.js';
import { OnlineLobby } from '../shared/online.js';
(function () {
    'use strict';

    const { esc, formatNumber } = Nexus.util;
    const P = () => playersMod;
    const Kit = kit;
    // Mesas con la cabecera y la piel de la identidad Nexus (assets/css/games/brand.css)
    // full: a pantalla completa en móvil, tableta y ventanas estrechas (barra propia .cg-top; assets/css/games/card-table.css)
    const SKIN = {
        chinchon: { badge: 'Cartas', sub: 'Forma combinaciones y cierra la ronda antes que nadie', full: true },
        brisca: { badge: 'Cartas', sub: 'Gana bazas, cuenta los puntos y llévate dos manos', full: true },
        guinote: { badge: 'Cartas', sub: 'Cantes, arrastre y una pareja en la que confiar', full: true },
        mentiroso: { badge: 'Cartas', sub: 'Miente con buena cara… y pilla a quien lo haga', full: true }
    };
    const K = cardCore;
    const { suitOf, rankOf } = K;

    // ── Cartas ──────────────────────────────────────────────
    const SUIT_SVG = {
        o: '<circle cx="12" cy="12" r="10" fill="#fbbf24" stroke="#92400e" stroke-width="1.4"/><circle cx="12" cy="12" r="6.2" fill="none" stroke="#b45309" stroke-width="1.3"/><circle cx="12" cy="12" r="2.4" fill="#b45309"/>',
        c: '<path d="M4.5 3.5h15c0 5.4-2.8 8.6-6.3 9.5v4.2h3.3v2.6H7.5v-2.6h3.3V13C7.3 12.1 4.5 8.9 4.5 3.5z" fill="#ef4444" stroke="#7f1d1d" stroke-width="1.2" stroke-linejoin="round"/><path d="M7 5.5h10" stroke="#fde68a" stroke-width="1.2"/>',
        e: '<path d="M12 1.5l2.3 3.2v11h-4.6v-11z" fill="#93c5fd" stroke="#1e3a8a" stroke-width="1.1" stroke-linejoin="round"/><rect x="6" y="15.5" width="12" height="2.4" rx="1.1" fill="#f59e0b" stroke="#78350f" stroke-width=".9"/><rect x="10.9" y="17.9" width="2.2" height="4.6" rx=".8" fill="#92400e"/>',
        b: '<path d="M9.6 22.5l1.6-14.2C9 7.4 8.6 4.1 11.4 2.2c3.1-.6 4.6 2.6 2.6 5.6l.9 14.7z" fill="#22c55e" stroke="#14532d" stroke-width="1.2" stroke-linejoin="round"/><circle cx="12.4" cy="11" r="1" fill="#14532d"/><circle cx="12.6" cy="15.5" r="1" fill="#14532d"/>'
    };
    const suitSvg = (s, cls = '') => `<svg class="pc-suit ${cls}" viewBox="0 0 24 24" aria-hidden="true">${SUIT_SVG[s]}</svg>`;
    const FIG = { 10: 'S', 11: 'C', 12: 'R' };

    function cardHtml(c, o = {}) {
        if (c && !o.back && /^[SHDC]/.test(c) && frenchCards) return frenchCards.html(c, o);   // baraja francesa (Póker)
        if (!c || o.back) return `<span class="pc back ${o.cls || ''}" ${o.attrs || ''}><i></i></span>`;
        if (o.rich) {      // baraja ilustrada: el dibujo entero de spanish.js y el número encima
            const j = K.isJoker(c), t = j ? '★' : rankOf(c);
            return `<span class="pc rich ${j ? 'jk' : 's-' + suitOf(c)} ${o.cls || ''}" data-card="${esc(c)}" title="${j ? 'Comodín (25 si queda suelto)' : esc(K.cardName(c))}" ${o.attrs || ''}><i class="pc-art" style='background-image:${spanishArt.url(c)}'></i><b class="pc-n lh-1 tl">${t}</b><b class="pc-n lh-1 br">${t}</b></span>`;
        }
        if (K.isJoker(c)) return `<span class="pc joker ${o.cls || ''}" data-card="${esc(c)}" title="Comodín (25 si queda suelto)" ${o.attrs || ''}><b class="pc-n lh-1 tl">★</b><span class="pc-joker">🃏</span><b class="pc-n lh-1 br">★</b></span>`;
        const s = suitOf(c), r = rankOf(c), fig = r >= 10;
        const pips = fig ? `<span class="pc-fig">${FIG[r]}</span>${suitSvg(s, 'mid')}` : (r === 1 ? suitSvg(s, 'ace') : suitSvg(s, 'mid'));
        return `<span class="pc s-${s}${fig ? ' fig' : ''} ${o.cls || ''}" data-card="${esc(c)}" title="${esc(K.cardName(c))}" ${o.attrs || ''}>
            <b class="pc-n lh-1 tl">${r}</b>${pips}<b class="pc-n lh-1 br">${r}</b></span>`;
    }

    // ── Sesión autoritativa ─────────────────────────────────
    class TableSession {
        /** seats: [{ kind: 'me'|'remote'|'bot', name, avatar, guestId }] */
        constructor(rules, seats, { onView, send, botDelay = [650, 1150], opts }) {
            this.rules = rules; this.seats = seats; this.onView = onView; this.send = send; this.botDelay = botDelay;
            this.state = rules.setup(seats.length, seats.map(s => s.name), seats.map(s => s.kind), opts || {});
            this.seq = 0; this.timer = 0; this.turnTimer = 0; this.deadline = 0; this.destroyed = false;
            // Online: tiempo por turno para que un jugador inactivo no bloquee la mesa
            this.online = seats.some(s => s.kind === 'remote');
            this.misses = seats.map(() => 0);
        }
        start() { this.schedule(); this.broadcast(); }
        act(seat, a, auto = false) {
            if (this.destroyed || this.state.over || this.state.pause) return false;
            if (!this.rules.validate(this.state, seat, a)) return false;
            this.rules.apply(this.state, seat, a);
            if (!auto) this.misses[seat] = 0;
            this.seq++;
            this.schedule(); this.broadcast();
            return true;
        }
        schedule() {
            clearTimeout(this.timer); clearTimeout(this.turnTimer); this.deadline = 0;
            if (this.destroyed || this.state.over) return;
            if (this.state.pause) {
                this.timer = setTimeout(() => { this.rules.step(this.state); this.seq++; this.schedule(); this.broadcast(); }, this.state.pause * TableSession.speed * (this.pauseScale || 1));
                return;
            }
            const t = this.rules.turn(this.state);
            if (t === null || t === undefined) return;
            if (this.seats[t].kind !== 'bot') {
                if (!this.online) return;
                const ms = (this.rules.turnTime || TableSession.turnTime) * 1000 * TableSession.turnScale;
                this.deadline = Date.now() + ms;
                this.turnTimer = setTimeout(() => this.timeout(t), ms);
                return;
            }
            const [a, b] = this.botDelay;
            this.timer = setTimeout(() => {
                if (this.destroyed) return;
                const act = this.rules.bot(this.state, t);
                if (!this.act(t, act)) console.warn('[cartas] jugada de bot no válida', act);
            }, (a + Math.random() * (b - a)) * TableSession.speed);
        }
        /** Se acabó el tiempo: jugada automática (pasar o retirarse en el póker, la del bot en el resto). */
        timeout(t) {
            if (this.destroyed || this.state.over || this.rules.turn(this.state) !== t) return;
            const a = this.rules.autoAction ? this.rules.autoAction(this.state, t) : this.rules.bot(this.state, t);
            this.misses[t]++;
            if (this.state.log) this.state.log.push(`⏱ Se acabó el tiempo de ${this.state.names ? this.state.names[t] : 'un jugador'}: jugada automática.`);
            if (!this.act(t, a, true)) { console.warn('[cartas] jugada automática no válida', a); return; }
            // Tres turnos seguidos sin jugar: le sustituye un bot (la mesa sigue)
            if (this.misses[t] >= 3 && this.seats[t].kind === 'remote') { this.toBot(t); if (this.onAfk) this.onAfk(t); }
        }
        broadcast() {
            const tl = this.deadline ? Math.max(0, this.deadline - Date.now()) : null;
            this.seats.forEach((s, i) => {
                const v = this.rules.view(this.state, i); if (v) v.tl = tl;
                if (s.kind === 'me') this.onView(v);
                else if (s.kind === 'remote' && this.send) this.send(s.guestId, { t: 'tb', k: 'view', v, s: this.seq });
            });
        }
        toBot(seat) { const s = this.seats[seat]; if (!s) return; s.kind = 'bot'; s.name += ' 🤖'; this.state.names[seat] = s.name; this.schedule(); }
        destroy() { this.destroyed = true; clearTimeout(this.timer); clearTimeout(this.turnTimer); }
    }

    /** Factor de tiempo de pausas y bots (las pruebas lo bajan). */
    TableSession.speed = 1;
    /** Segundos por turno en las mesas online (cada reglamento puede fijar rules.turnTime). */
    TableSession.turnTime = 30;
    /** Factor del tiempo de turno (independiente de speed para que las pruebas rápidas no expulsen a nadie). */
    TableSession.turnScale = 1;

    // ── Vestíbulo online multiasiento ───────────────────────
    const ERRORS = { notfound: 'No hay ninguna sala abierta con ese código.', full: 'Esa mesa está llena o la partida ya ha empezado.', version: 'El anfitrión usa otra versión del juego. Recargad la página.' };

    class TableLobby {
        constructor(o) {
            this.o = o; this.el = o.el; this.game = o.game;
            this.net = null; this.lobby = null; this.view = 'off'; this.playing = false; this.destroyed = false;
            this.n = o.seats.default;
            this.order = [];          // orden de los asientos: 'host' | 'g:<id>' | 'b:<n>' (en parejas: 1 y 3 contra 2 y 4)
            this.pick = null;         // asiento elegido para cambiarlo de pareja
            this.onClick = (e) => this.click(e);
            this.onSubmit = (e) => { if (e.target.closest('.ol-join-form')) { e.preventDefault(); const i = this.el.querySelector('.ol-code-input'); this.join(i ? i.value : ''); } };
            this.onInput = (e) => { if (e.target.classList.contains('ol-code-input')) { const v = arcade.net.normalizeCode(e.target.value); if (v !== e.target.value) e.target.value = v; } };
            this.el.addEventListener('click', this.onClick);
            this.el.addEventListener('submit', this.onSubmit);
            this.el.addEventListener('input', this.onInput);
            this.offRanks = arcade.on('players:ranks', () => {
                if (this.playing) return;
                if (this.view === 'room') this.showRoom(); else if (this.view === 'home') this.renderRooms();
            });
        }
        get role() { return this.net ? this.net.role : null; }
        get rtt() { return this.net ? this.net.conn.rtt : null; }
        get mode() { return this.net ? this.net.conn.mode : null; }
        get active() { return this.view !== 'off'; }
        hide() { this.view = 'off'; this.el.hidden = true; }

        ensureLobby() {
            if (this.lobby) return this.lobby;
            const hub = new arcade.net.Hub();
            const browser = new arcade.net.RoomBrowser({ game: this.game, hub });
            const lb = this.lobby = { hub, browser, rooms: [], status: 'connecting' };
            browser.on('rooms', (l) => { lb.rooms = l; if (this.view === 'home') this.renderRooms(); });
            browser.on('status', (n) => { lb.status = n > 0 ? 'online' : 'offline'; if (this.view === 'home') this.renderStatus(); });
            browser.start().then(() => { lb.status = 'online'; if (this.view === 'home') this.renderStatus(); })
                .catch(() => { lb.status = 'error'; if (this.view === 'home') this.renderStatus(); });
            return lb;
        }
        closeLobby() { if (!this.lobby) return; try { this.lobby.browser.stop(); } catch (_) { /* noop */ } this.lobby.hub.close(); this.lobby = null; }

        show(errorMsg) {
            this.view = 'home'; this.ensureLobby(); P().prefetch();
            const pub = arcade.settings.get('online.publicRooms') !== false;
            this.el.hidden = false;
            this.el.innerHTML = `<div class="ol-panel m-auto text-center">
                <h2 class="ol-title m-0">${esc(this.o.title)}</h2>
                <div class="ol-status align-self-center flex-wrap justify-content-center" data-ol="status"></div>
                ${errorMsg ? `<div class="ol-error" role="alert">${esc(errorMsg)}</div>` : ''}
                <div class="ol-grid">
                    <div class="ol-box text-start">
                        <h3>🏠 Crear mesa</h3>
                        <p class="ol-hint">Tu navegador hace de servidor y reparte las cartas. ${esc(this.o.seatsText)}</p>
                        <label class="ol-check"><input type="checkbox" data-ol="public" ${pub ? 'checked' : ''}> Pública (aparece en el buscador)</label>
                        <button class="btn btn-primary btn-glow" data-ol-do="create" type="button">＋ Crear mesa</button>
                    </div>
                    <form class="ol-box text-start ol-join-form" autocomplete="off">
                        <h3>🔑 Unirse con código</h3>
                        <p class="ol-hint">5 caracteres, sin I, O, 0 ni 1.</p>
                        <input class="ol-code-input" maxlength="5" placeholder="ABCDE" aria-label="Código de sala" autocapitalize="characters" spellcheck="false">
                        <button class="btn btn-ghost" type="submit">Entrar →</button>
                    </form>
                </div>
                <div class="ol-box text-start"><h3>🔎 Mesas abiertas</h3><div class="ol-rooms overflow-y-auto" data-ol="rooms"></div></div>
                <div class="ol-row justify-content-center flex-wrap"><button class="btn btn-ghost" data-ol-do="exit" type="button">← Volver</button></div>
            </div>`;
            this.el.querySelector('[data-ol="public"]').addEventListener('change', (e) => arcade.settings.set('online.publicRooms', e.target.checked));
            this.renderStatus(); this.renderRooms();
        }
        renderStatus() {
            const el = this.el.querySelector('[data-ol="status"]'); if (!el || !this.lobby) return;
            const st = this.lobby.status, hub = this.lobby.hub;
            el.dataset.state = st;
            el.innerHTML = st === 'online' ? `<i></i> Conectado a la red de partidas · ${hub.online}/${hub.total} servidores`
                : st === 'error' ? '<i></i> No se pudo conectar con la red de partidas. <button class="ol-link fw-bold" data-ol-do="retry" type="button">Reintentar</button>'
                    : st === 'offline' ? '<i></i> Conexión perdida, reintentando…' : '<i></i> Conectando con la red de partidas…';
        }
        renderRooms() {
            const el = this.el.querySelector('[data-ol="rooms"]'); if (!el || !this.lobby) return;
            const rooms = this.lobby.rooms;
            el.innerHTML = rooms.length ? rooms.map(r => OnlineLobby.roomRow(r, this.game, `${r.n}/${r.max} jugadores · sala ${esc(r.code)}`)).join('') : `<p class="ol-empty text-center">${this.lobby.status === 'online' ? 'No hay mesas públicas abiertas ahora mismo. ¡Crea una!' : 'Buscando mesas…'}</p>`;
        }

        click(e) {
            const b = e.target.closest('[data-ol-do]'); if (!b || !this.el.contains(b)) return;
            arcade.audio.play('click');
            const d = b.dataset.olDo;
            if (d === 'create') this.create();
            else if (d === 'join') this.join(b.dataset.code);
            else if (d === 'retry') { this.closeLobby(); this.show(); }
            else if (d === 'exit') { this.leave(); this.closeLobby(); this.hide(); if (this.o.onExit) this.o.onExit(); }
            else if (d === 'cancel') { this.leave(); this.show(); }
            else if (d === 'copy-code') this.copy(this.net.code, 'Código copiado');
            else if (d === 'copy-link') this.copy(location.href.split('#')[0] + `#/game/${this.game}/${this.net.code}`, 'Enlace copiado');
            else if (d === 'start') this.startGame();
            else if (d === 'opt') {
                const defs = this.o.options || [], def = defs.find(x => x.key === b.dataset.k);
                if (def && def.choices.some(c => c.id === b.dataset.v)) {
                    this.tableOpts()[def.key] = b.dataset.v;
                    try { localStorage.setItem(`nexus.tableopt.${this.game}.${def.key}`, b.dataset.v); } catch (_) { /* sin almacenamiento */ }
                    this.sendRoom(); this.showRoom();
                }
            }
            else if (d === 'seats') { this.n = Number(b.dataset.n); this.net.conn.maxPlayers = this.n; this.net.conn._list(); this.sendRoom(); this.showRoom(); }
            else if (d === 'kick') { this.net.conn.kick(b.dataset.id); this.sendRoom(); this.showRoom(); }
            else if (d === 'swap') this.swapSeat(Number(b.dataset.i));
            else if (d === 'shuffle') { this.pick = null; this.shuffleTeams(); }
        }
        copy(text, ok) {
            const done = () => Nexus.ui.toast(ok, { icon: '📋' });
            if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => Nexus.ui.toast(text, { icon: '🔗', duration: 8000 }));
            else Nexus.ui.toast(text, { icon: '🔗', duration: 8000 });
        }

        // Anfitrión
        async create() {
            if (this.net) return;
            const cb = this.el.querySelector('[data-ol="public"]');
            this.n = this.o.seats.default;
            this.order = []; this.pick = null;
            const host = new arcade.net.RoomHost({ game: this.game, info: OnlineLobby.myInfo(this.game), isPublic: cb ? cb.checked : true, maxPlayers: this.n });
            this.net = { role: 'host', conn: host, code: host.code };
            this.view = 'opening';
            this.el.innerHTML = '<div class="ol-panel m-auto text-center"><div class="ol-spinner align-self-center"></div><p class="ol-hint">Abriendo mesa…</p></div>';
            host.on('guest', (g, mode) => {
                arcade.audio.play('orbCollect');
                Nexus.ui.toast(`${g.info.name} se sienta a la mesa (${mode === 'p2p' ? 'directa' : 'retransmitida'})`, { icon: '🤝' });
                if (this.playing) { host.kick(g.id); return; }
                this.sendRoom(); this.showRoom();
            });
            host.on('joining', () => { if (!this.playing) this.showRoom(); });
            host.on('message', (m, gid) => this.message(m, gid));
            host.on('guestLeft', (g, reason) => this.guestLeft(g, reason));
            host.on('rtt', () => this.o.onStatus && this.o.onStatus());
            try {
                await host.open();
                if (this.destroyed || !this.net || this.net.conn !== host) { host.close(); return; }
                this.showRoom();
            } catch (err) { host.close(); this.net = null; this.show('No se pudo abrir la mesa: ' + err.message); }
        }

        /**
         * Asientos actuales. Por defecto: anfitrión, invitados por orden de llegada y bots en los huecos.
         * En los juegos por parejas el anfitrión puede recolocarlos (this.order), y el orden se conserva
         * aunque entre o salga gente: quien llega ocupa un hueco de bot y quien se va deja un bot.
         */
        seatList() {
            const n = this.net;
            if (n.role === 'guest') return n.seats || [];
            const me = OnlineLobby.myInfo(this.game);
            const people = new Map([['host', { kind: 'host', name: me.name, avatar: me.avatar, p: P().pub(me) }]]);
            for (const g of n.conn.guestList()) if (people.size < this.n) people.set('g:' + g.id, { kind: g.ready ? 'guest' : 'joining', name: g.info.name, avatar: g.info.avatar, id: g.id, p: P().pub(g.info) });
            let ord = this.order.slice(0, this.n);
            while (ord.length < this.n) ord.push(null);
            ord = ord.map(k => (k && (k.startsWith('b:') || people.has(k)) ? k : null));
            for (const k of people.keys()) {
                if (ord.includes(k)) continue;
                let i = ord.indexOf(null);
                if (i < 0) i = ord.findIndex(x => x && x.startsWith('b:'));
                if (i >= 0) ord[i] = k;
            }
            let b = 0;
            ord = ord.map(k => { if (k) return k; while (ord.includes('b:' + b)) b++; return 'b:' + (b++); });
            this.order = ord;
            return ord.map(k => Object.assign({ key: k }, people.get(k) || { kind: 'bot', name: 'Bot', avatar: '🤖' }));
        }
        /** Parejas: primer toque elige un asiento, el segundo lo intercambia con otro. */
        swapSeat(i) {
            if (!this.net || this.net.role !== 'host' || !this.o.teams) return;
            this.seatList();
            if (this.pick === null || this.pick === i) this.pick = this.pick === i ? null : i;
            else { const o = this.order; [o[this.pick], o[i]] = [o[i], o[this.pick]]; this.pick = null; this.sendRoom(); }
            this.showRoom();
        }
        shuffleTeams() {
            this.seatList();
            const o = this.order;
            for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; }
            this.sendRoom(); this.showRoom();
        }
        sendRoom() { if (this.net && this.net.role === 'host') { const seats = this.seatList(); this.net.conn.send({ t: 'tb', k: 'room', seats, n: this.n, opts: this.tableOpts() }, true); } }

        // ── Opciones de mesa (p. ej. Chinchón a 50 o a 100): las elige el anfitrión y el invitado las ve ──
        tableOpts() {
            const defs = this.o.options || [];
            if (this.net && this.net.role === 'guest') return this.net.opts || {};
            if (!this.opts) {
                this.opts = {};
                for (const d of defs) { let v = d.def; try { const s = localStorage.getItem(`nexus.tableopt.${this.game}.${d.key}`); if (s && d.choices.some(c => c.id === s)) v = s; } catch (_) { /* sin almacenamiento */ } this.opts[d.key] = v; }
            }
            return this.opts;
        }
        optsHtml() {
            const defs = this.o.options || []; if (!defs.length) return '';
            const host = this.net && this.net.role === 'host', cur = this.tableOpts();
            return defs.map(d => `<div class="ol-setting"><span class="ol-setting-l text-uppercase">${esc(d.label)}</span><div class="ol-setting-opts flex-wrap justify-content-center" role="radiogroup" aria-label="${esc(d.label)}">${d.choices.map(c =>
                `<button type="button" class="ol-chip${String(cur[d.key]) === c.id ? ' on' : ''}" role="radio" aria-checked="${String(cur[d.key]) === c.id}" ${host ? `data-ol-do="opt" data-k="${esc(d.key)}" data-v="${esc(c.id)}"` : 'disabled'}>${esc(c.label)}</button>`).join('')}</div>${host ? '' : '<small>Lo elige el anfitrión</small>'}</div>`).join('');
        }

        showRoom() {
            const n = this.net; if (!n) { this.show(); return; }
            this.view = 'room';
            const host = n.role === 'host';
            const seats = this.seatList();
            const teamOf = (i) => (this.o.teams ? (i % 2 === 0 ? 'A' : 'B') : null);
            if (this.pick !== null && this.pick >= seats.length) this.pick = null;
            const seatItem = (s, i) => seatPlate(this.game, s, i, this.mySeatKey(), {
                cls: `cg-seat-item ${s.kind}${this.pick === i ? ' picked' : ''}${host && this.o.teams && this.pick !== null && this.pick !== i ? ' pickable' : ''}`,
                lead: `<span class="cg-seat-n">${i + 1}</span>`, botText: 'Hueco libre: lo jugará un bot',
                tail: `${host && this.o.teams ? `<button class="btn btn-ghost btn-sm cg-swap" data-ol-do="swap" data-i="${i}" type="button" aria-label="${this.pick === null ? 'Cambiar de sitio a ' + esc(s.name) : this.pick === i ? 'Cancelar' : 'Cambiar por ' + esc(s.name)}" title="${this.pick === i ? 'Cancelar' : 'Cambiar de sitio'}">${this.pick === i ? '✕' : '⇄'}</button>` : ''}
                        ${host && (s.kind === 'guest' || s.kind === 'joining') ? `<button class="btn btn-ghost btn-sm" data-ol-do="kick" data-id="${esc(s.id)}" type="button">Echar</button>` : ''}` });
            this.el.hidden = false;
            this.el.innerHTML = `<div class="ol-panel m-auto text-center">
                <h2 class="ol-title m-0">MESA ${esc(n.code)}</h2>
                ${host ? `<div class="ol-code-big justify-content-center" aria-label="Código de sala">${esc(n.code).split('').map(ch => `<span>${ch}</span>`).join('')}</div>
                <div class="ol-row justify-content-center flex-wrap"><button class="btn btn-ghost" data-ol-do="copy-code" type="button">📋 Copiar código</button><button class="btn btn-ghost" data-ol-do="copy-link" type="button">🔗 Copiar enlace</button></div>` : ''}
                ${host && this.o.seats.min !== this.o.seats.max ? `<div class="btn-group segmented ol-seg" role="radiogroup" aria-label="Jugadores">${Array.from({ length: this.o.seats.max - this.o.seats.min + 1 }, (_, k) => this.o.seats.min + k)
                    .map(v => `<button type="button" class="btn ${v === this.n ? 'active' : ''}" data-ol-do="seats" data-n="${v}" ${v < 1 + n.conn.guests.size ? 'disabled' : ''}>${v} jugadores</button>`).join('')}</div>` : ''}
                ${this.o.teams ? `
                <div class="cg-teams text-start">${['A', 'B'].map((t, ti) => `
                    <div class="cg-team cg-team-${t}">
                        <h3>Pareja ${t}</h3>
                        <div class="cg-seats-list text-start">${seats.map((s, i) => (i % 2 === ti ? seatItem(s, i) : '')).join('')}</div>
                    </div>`).join('')}</div>
                ${host ? `<div class="ol-row justify-content-center flex-wrap mt-1"><button class="btn btn-ghost btn-sm" data-ol-do="shuffle" type="button">🔀 Parejas al azar</button></div>
                    <p class="ol-hint">${this.pick !== null ? `Toca el asiento con el que quieres cambiar a <b>${esc(seats[this.pick].name)}</b>.` : 'Toca ⇄ en un jugador y luego en otro para cambiarlos de sitio y elegir las parejas (también los bots).'}</p>`
                    : '<p class="ol-hint">El anfitrión elige las parejas. Juegan alternos: Pareja A, Pareja B, Pareja A, Pareja B.</p>'}`
                : `<div class="cg-seats-list text-start">${seats.map((s, i) => seatItem(s, i)).join('')}</div>`}
                ${this.optsHtml()}
                <p class="ol-hint">${host ? 'Comparte el código. Los huecos libres los juegan bots; empieza cuando quieras.' : 'Esperando a que el anfitrión empiece la partida…'}</p>
                <div class="ol-row justify-content-center flex-wrap">
                    ${host ? `<button class="btn btn-primary btn-glow" data-ol-do="start" type="button">▶ Empezar partida</button>` : '<div class="ol-spinner align-self-center"></div>'}
                    <button class="btn btn-ghost" data-ol-do="cancel" type="button">🚪 ${host ? 'Cerrar mesa' : 'Salir de la mesa'}</button>
                </div>
            </div>`;
        }

        startGame() {
            const n = this.net; if (!n || n.role !== 'host') return;
            const seats = this.seatList();
            n.conn.lock(true);
            const seatSpec = seats.map(s => ({ kind: s.kind === 'host' ? 'me' : (s.kind === 'guest' ? 'remote' : 'bot'), name: s.name, avatar: s.avatar, guestId: s.id }));
            const pub = seats.map(s => (s.kind !== 'host' && s.kind !== 'guest' ? { name: s.name, avatar: s.avatar, bot: true } : Object.assign(P().pub(s.p || s), { name: s.name, avatar: s.avatar })));
            seatSpec.forEach((s, i) => { if (s.kind === 'remote') n.conn.send({ t: 'tb', k: 'start', seats: pub, you: i }, true, s.guestId); });
            this.playing = true; this.pick = null; this.hide();
            const you = Math.max(0, seatSpec.findIndex(s => s.kind === 'me'));
            this.o.onStart({ role: 'host', seats: seatSpec, pub, you, opts: Object.assign({}, this.tableOpts()), send: (gid, msg) => n.conn.send(msg, true, gid) });
        }

        // Invitado
        join(raw) {
            const code = arcade.net.normalizeCode(raw);
            if (code.length !== 5) { this.show('El código debe tener 5 caracteres.'); return; }
            if (this.net) return;
            const lb = this.ensureLobby();
            const guest = new arcade.net.RoomGuest({ game: this.game, code, info: OnlineLobby.myInfo(this.game), hub: lb.hub });
            this.net = { role: 'guest', conn: guest, code, seats: [] };
            this.view = 'joining'; this.el.hidden = false;
            this.el.innerHTML = `<div class="ol-panel m-auto text-center"><h2 class="ol-title m-0">MESA ${esc(code)}</h2>
                <div class="ol-waiting justify-content-center"><div class="ol-spinner align-self-center"></div><span>Buscando la mesa…</span></div>
                <div class="ol-row justify-content-center flex-wrap"><button class="btn btn-ghost" data-ol-do="cancel" type="button">✕ Cancelar</button></div></div>`;
            guest.on('ready', () => { if (this.net && this.net.conn === guest) { arcade.audio.play('orbCollect'); this.showRoom(); } });
            guest.on('error', (e) => { if (!this.net || this.net.conn !== guest) return; this.net = null; this.show(ERRORS[e] || 'No se pudo entrar en la mesa.'); });
            guest.on('lost', (reason) => this.hostLost(reason));
            guest.on('message', (m) => this.message(m));
            guest.on('rtt', () => this.o.onStatus && this.o.onStatus());
            guest.join().catch(() => { if (this.net && this.net.conn === guest) { this.net = null; this.show('No se pudo conectar con la red de partidas.'); } });
        }

        message(m, gid) {
            if (!m || m.t !== 'tb' || !this.net) return;
            if (this.net.role === 'host') {
                if (m.k === 'act' && this.playing) this.o.onRemoteAction(gid, m.a);
                return;
            }
            if (m.k === 'room') { this.net.seats = Array.isArray(m.seats) ? m.seats.slice(0, 8) : []; if (m.opts && typeof m.opts === 'object') this.net.opts = m.opts; if (!this.playing && (this.view === 'room' || this.view === 'joining')) this.showRoom(); }
            else if (m.k === 'start') { this.playing = true; this.hide(); this.o.onStart({ role: 'guest', pub: m.seats, you: m.you | 0, send: null }); }
            else if (m.k === 'view') this.o.onView(m.v, m.s);
            else if (m.k === 'reopen') { this.playing = false; }
        }
        send(a) { if (this.net && this.net.role === 'guest') this.net.conn.send({ t: 'tb', k: 'act', a }, true); }

        guestLeft(g, reason) {
            Nexus.ui.toast(`${(g && g.info && g.info.name) || 'Un jugador'} ${reason === 'left' ? 'se ha ido' : 'ha perdido la conexión'}`, { icon: '📴' });
            if (this.playing) this.o.onGuestLeft(g.id);
            else { this.sendRoom(); if (this.view === 'room') this.showRoom(); }
        }
        hostLost(reason) {
            const wasPlaying = this.playing;
            this.net = null; this.playing = false;
            const msg = reason === 'left' ? 'El anfitrión ha cerrado la mesa' : 'Se perdió la conexión con el anfitrión';
            Nexus.ui.toast(msg, { icon: '📴' });
            this.o.onHostLost(wasPlaying);
            if (!wasPlaying) this.show(msg + '.');
        }

        /** Tras una partida: el anfitrión reabre la mesa; todos vuelven a la sala. */
        afterGame() {
            this.playing = false;
            if (!this.net) { this.show(); return; }
            if (this.net.role === 'host') { this.net.conn.lock(false); this.net.conn.send({ t: 'tb', k: 'reopen' }, true); this.sendRoom(); }
            this.showRoom();
        }
        leave() {
            const n = this.net; if (!n) return;
            this.net = null; this.playing = false;
            try { n.conn.close(); } catch (_) { /* noop */ }
        }
        destroy() {
            this.destroyed = true; this.leave(); this.closeLobby();
            this.el.removeEventListener('click', this.onClick);
            this.el.removeEventListener('submit', this.onSubmit);
            this.el.removeEventListener('input', this.onInput);
            if (this.offRanks) this.offRanks();
        }
        /** Clave de mi asiento ('host' o 'g:<id>'). */
        mySeatKey() { return this.net && this.net.role === 'host' ? 'host' : 'g:' + (this.net ? this.net.conn.id : ''); }
    }

    /** Asiento de una mesa con la ficha del jugador (fondo, icono con marco, título y puesto). */
    function seatPlate(game, s, i, myKey, o) {
        const bot = s.kind === 'bot';
        const info = bot ? { name: s.name, avatar: s.avatar, bot: true } : Object.assign({}, s.p || {}, { name: s.name, avatar: s.avatar });
        return P().plate(info, Object.assign({
            game, size: 'row', you: s.key === myKey, host: s.kind === 'host',
            state: s.kind === 'joining' ? 'joining' : '', attrs: `data-seat="${i}"`
        }, o));
    }

    // ── Juego de mesa (interfaz) ────────────────────────────
    const BOT_NAMES = ['Lola', 'Paco', 'Pepa', 'Manolo', 'Carmen', 'Antonio'];
    const POS = { 2: ['bottom', 'top'], 3: ['bottom', 'right', 'left'], 4: ['bottom', 'right', 'top', 'left'],
        5: ['bottom', 'right', 'topright', 'topleft', 'left'], 6: ['bottom', 'right', 'topright', 'top', 'topleft', 'left'] };

    class CardTableGame {
        /**
         * spec: { id, name, emoji, accent, rules, seats:{min,max,default}, teams, title, seatsText,
         *         center(view, game) → html, seatBadge(view, i) → html, scoreHtml(view, game) → html,
         *         handHtml?(view, game) → html, onCard?(view, card, game) → action, extraButtons?(view, game) → [{label, onClick}],
         *         result(view) → { won, draw, score, extra }, help }
         */
        constructor(root, spec) {
            this.root = root; this.spec = spec; this.rules = spec.rules;
            this.destroyed = false; this.timers = new Set();
            this.kind = 'cpu'; this.state = 'menu'; this.v = null; this.session = null; this.nPlayers = spec.seats.default;
            this.build(); this.bind();
            this.lobby = new TableLobby({
                game: spec.id, el: this.$('#cg-online'), title: spec.title + ' ONLINE', seats: spec.seats, teams: spec.teams, seatsText: spec.seatsText, options: spec.rules.options || [],
                onStart: (ctx) => this.startOnline(ctx), onView: (v) => this.onView(v), onRemoteAction: (gid, a) => this.remoteAction(gid, a),
                onGuestLeft: (gid) => this.guestLeft(gid), onHostLost: (was) => this.hostLost(was), onExit: () => this.showHome(), onStatus: () => this.updateHud()
            });
            const code = OnlineLobby.inviteCode(spec.id);
            if (code) { this.overlay.hidden = true; this.lobby.show(); this.lobby.join(code); } else this.showHome();
        }

        build() {
            const s = this.spec;
            this.root.innerHTML = `
            <div class="game ax-game cg cg-${s.id}${SKIN[s.id] ? ' nx-skin' : ''}${SKIN[s.id] && SKIN[s.id].full ? ' cg-full' : ''}" style="--ax-accent:${s.accent};--ol-a:${s.accent};--ol-b:#fbbf24">
                ${Kit.header({ emoji: Nexus.ui.icons.logo(s.id, s.emoji), title: s.name, hero: SKIN[s.id], pills: [
                    { id: 'turn', icon: '🎯', init: '–', title: 'Turno' },
                    { id: 'score', icon: '🏆', init: '–', title: 'Marcador' },
                    { id: 'ping', icon: '📶', init: '–', title: 'Latencia' }] })}
                ${SKIN[s.id] && SKIN[s.id].full ? `<div class="cg-top">
                    <button type="button" class="cg-ic" data-nav-open aria-label="Navegación" title="Navegación">☰</button>
                    <a class="cg-ic" href="#/library" aria-label="Biblioteca" title="Biblioteca">🏠</a>
                    <div class="cg-top-turn" role="status"><b data-pill="turn">–</b><small data-pill="info"></small></div>
                    <button type="button" class="cg-ic" data-top="settings" aria-label="Ajustes" title="Ajustes">⚙️</button>
                    <button type="button" class="cg-ic cg-ic-main" data-top="side" aria-expanded="false" aria-controls="cg-side">🏆 <span>Marcador</span></button>
                </div>` : ''}
                <div class="cg-body" id="cg-body">
                    <div class="cg-main">
                        <div class="cg-table" id="cg-table">
                            <div class="cg-seat" data-pos="top"></div><div class="cg-seat" data-pos="left"></div><div class="cg-seat" data-pos="right"></div>
                            <div class="cg-seat" data-pos="topleft"></div><div class="cg-seat" data-pos="topright"></div>
                            <div class="cg-center" id="cg-center"></div>
                            <div class="cg-bubble" id="cg-bubble" hidden></div>
                        </div>
                        <div class="cg-mine">
                            <div class="cg-seat cg-me" data-pos="bottom"></div>
                            <div class="cg-hand" id="cg-hand" role="group" aria-label="Tu mano"></div>
                            <div class="cg-handtools" id="cg-handtools" hidden>
                                <span>✋ Arrastra para colocar · Ordenar:</span>
                                <button type="button" class="btn btn-ghost btn-sm" data-sort="suit">Por palo</button>
                                <button type="button" class="btn btn-ghost btn-sm" data-sort="value">Por valor</button>
                            </div>
                            <div class="cg-actions" id="cg-actions"></div>
                        </div>
                        ${SKIN[s.id] ? Kit.mascot() : ''}
                    </div>
                    <aside class="cg-side" id="cg-side">
                        ${SKIN[s.id] && SKIN[s.id].full ? '<button type="button" class="cg-ic cg-side-x" data-top="side" aria-label="Cerrar el marcador">✕</button>' : ''}
                        <div class="ax-card cg-score-card"><h3>🏆 Marcador</h3><div id="cg-score"></div></div>
                        <div class="ax-card cg-log-card flex-fill"><h3>📜 Partida</h3><ol class="cg-log" id="cg-log"></ol></div>
                        <div class="ax-card"><div class="cg-side-btns"><button class="btn btn-ghost" id="cg-menu" type="button">☰ Menú</button><button class="btn btn-ghost" id="cg-leave" type="button">🚪 Abandonar</button></div></div>
                    </aside>
                    <div class="ax-overlay overflow-y-auto cg-overlay" id="cg-overlay"></div>
                    <div class="ol-overlay justify-content-center overflow-y-auto" id="cg-online" hidden></div>
                </div>
            </div>`;
            this.$ = (q) => this.root.querySelector(q);
            this.overlay = this.$('#cg-overlay');
        }

        bind() {
            this.$('#cg-hand').addEventListener('click', (e) => {
                const c = e.target.closest('[data-card]'); if (!c || !this.v) return;
                if (Date.now() - (this.dragEndAt || 0) < 250) return;      // fin de un arrastre, no es un clic
                this.clickCard(c.dataset.card);
            });
            this.bindDrag();
            this.$('#cg-handtools').addEventListener('click', (e) => {
                const b = e.target.closest('[data-sort]'); if (!b || !this.v) return;
                arcade.audio.play('click');
                // En los juegos de orden libre (Chinchón) ordenar es una acción puntual: luego sigues moviendo a tu gusto
                if (this.spec.freeOrder) { this.sortMode = null; this.order = this.sortCards(this.v.hand, b.dataset.sort); this.render(); return; }
                this.sortMode = b.dataset.sort; this.order = this.sortCards(this.v.hand, this.sortMode); this.render();
            });
            this.$('#cg-table').addEventListener('click', (e) => {
                const b = e.target.closest('[data-act]'); if (!b || !this.v) return;
                try { this.act(JSON.parse(b.dataset.act)); } catch (_) { /* noop */ }
            });
            // Hueco de cerrar del Chinchón (mismo efecto que el botón «Cerrar»)
            this.$('#cg-table').addEventListener('click', (e) => {
                const b = e.target.closest('[data-ui]'); if (!b || !this.v) return;
                arcade.audio.play('click'); this.ui[b.dataset.ui] = !this.ui[b.dataset.ui]; this.render();
            });
            // Barra de pantalla completa: ajustes y panel del marcador
            this.root.addEventListener('click', (e) => {
                const b = e.target.closest('[data-top]');
                if (!b) { if (e.target.id === 'cg-side') this.toggleSide(false); return; }
                arcade.audio.play('click');
                if (b.dataset.top === 'side') this.toggleSide(); else { const g = this.$('.game-settings-btn'); if (g) g.click(); }
            });
            // Barra de apuesta libre del póker: rango, campo numérico y ± una ciega grande
            const syncRaise = (box, val) => {
                const r = box.querySelector('[data-pk="range"]'), n = box.querySelector('[data-pk="num"]'), go = box.querySelector('[data-pk="go"]');
                const min = +r.min, max = +r.max, step = +r.step || 1;
                let v = Math.round((Number(val) || min) / step) * step; v = Math.max(min, Math.min(max, v));
                if (Number(val) >= max) v = max;
                r.value = v; n.value = v;
                go.dataset.act = JSON.stringify({ type: 'raise', to: v });
                go.innerHTML = `${v >= max ? '💥 All-in' : '⬆️ Subir a'} <b>${v}</b>`;
            };
            this.$('#cg-actions').addEventListener('input', (e) => { const box = e.target.closest('.pk-raise'); if (box && e.target.dataset.pk) syncRaise(box, e.target.value); });
            this.$('#cg-actions').addEventListener('click', (e) => {
                const pm = e.target.closest('[data-pk="+"],[data-pk="-"]');
                if (pm) { const box = pm.closest('.pk-raise'), n = box.querySelector('[data-pk="num"]'); syncRaise(box, Number(n.value) + (pm.dataset.pk === '+' ? 1 : -1) * (+box.dataset.step || 1)); }
            });
            this.$('#cg-actions').addEventListener('click', (e) => {
                const b = e.target.closest('[data-act],[data-ui]'); if (!b || !this.v) return;
                if (b.dataset.ui) { this.ui[b.dataset.ui] = !this.ui[b.dataset.ui]; this.render(); return; }
                try { this.act(JSON.parse(b.dataset.act)); } catch (_) { /* noop */ }
            });
            this.$('#cg-menu').addEventListener('click', () => { this.toggleSide(false); this.openMenu(); });
            this.$('#cg-leave').addEventListener('click', () => { this.toggleSide(false); this.abandon(); });
            this.overlay.addEventListener('click', (e) => this.onOverlay(e));
            this.ui = {};
            if (this.spec.groups && window.ResizeObserver) { this.handRo = new ResizeObserver(() => this.fitGroups()); this.handRo.observe(this.$('#cg-hand')); }
        }

        /** Panel del marcador (a pantalla completa va escondido; en ordenador siempre está a la vista). */
        toggleSide(on) {
            const el = this.$('.cg'), v = on === undefined ? !el.classList.contains('side-open') : on;
            el.classList.toggle('side-open', v);
            const b = this.$('.cg-ic-main'); if (b) b.setAttribute('aria-expanded', String(v));
        }

        // ── Ordenar la mano (arrastrar o botones) ───────────
        get canReorder() { return !this.spec.handHtml; }
        sortCards(hand, mode) {
            const v = this.v, trump = v && v.trump;
            if (mode === 'value' && !this.rules.strength) {
                // Sin «fuerza» de cartas (Chinchón): por número y, dentro, por palo; comodines al final
                return hand.slice().sort((a, b) => K.isJoker(a) - K.isJoker(b) || K.RANKS.indexOf(K.rankOf(a)) - K.RANKS.indexOf(K.rankOf(b)) || K.SUITS.indexOf(K.suitOf(a)) - K.SUITS.indexOf(K.suitOf(b)));
            }
            if (mode === 'value' && this.rules.strength) {
                const pts = this.rules.pts || (() => 0);
                return hand.slice().sort((a, b) => (K.suitOf(b) === trump) - (K.suitOf(a) === trump)
                    || pts(b) - pts(a) || this.rules.strength(b) - this.rules.strength(a) || K.SUITS.indexOf(K.suitOf(a)) - K.SUITS.indexOf(K.suitOf(b)));
            }
            return K.sortHand(hand, trump);
        }
        /** Mano en el orden que ha elegido el jugador (las cartas nuevas se colocan según el modo de orden o al final). */
        myHand(v) {
            if (this.sortMode) { this.order = this.sortCards(v.hand, this.sortMode); return this.order; }
            const kept = (this.order || []).filter(c => v.hand.includes(c));
            const fresh = v.hand.filter(c => !kept.includes(c));
            this.order = kept.concat(fresh);
            return this.order;
        }
        bindDrag() {
            const hand = this.$('#cg-hand');
            const cardsEls = () => Array.from(hand.querySelectorAll('.pc[data-card]'));
            hand.addEventListener('pointerdown', (e) => {
                if (!this.canReorder || this.drag || (e.pointerType === 'mouse' && e.button !== 0)) return;
                const el = e.target.closest('.pc[data-card]'); if (!el) return;
                const r = el.getBoundingClientRect();
                this.drag = { el, id: e.pointerId, x0: e.clientX, y0: e.clientY, gx: e.clientX - r.left, gy: e.clientY - r.top, on: false };
            });
            const move = (e) => {
                const d = this.drag; if (!d || e.pointerId !== d.id) return;
                if (!d.on) {
                    if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 8) return;
                    d.on = true; d.el.classList.add('dragging'); hand.classList.add('sorting');
                    try { d.el.setPointerCapture(d.id); } catch (_) { /* noop */ }
                }
                e.preventDefault();
                // Busca el hueco más cercano y mueve la carta allí
                const others = cardsEls().filter(x => x !== d.el);
                let best = null, bd = Infinity, after = false;
                for (const o of others) {
                    const r = o.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
                    const dist = Math.hypot(e.clientX - cx, (e.clientY - cy) * 2);
                    if (dist < bd) { bd = dist; best = o; after = e.clientX > cx; }
                }
                if (best) {
                    const ref = after ? best.nextSibling : best;
                    if (ref !== d.el && d.el.nextSibling !== ref) best.parentNode.insertBefore(d.el, ref);
                }
                d.el.style.transform = '';
                const base = d.el.getBoundingClientRect();
                d.el.style.transform = `translate(${e.clientX - d.gx - base.left}px, ${e.clientY - d.gy - base.top}px) rotate(3deg)`;
            };
            const up = (e) => {
                const d = this.drag; if (!d || e.pointerId !== d.id) return;
                this.drag = null;
                if (!d.on) return;
                d.el.classList.remove('dragging'); d.el.style.transform = ''; hand.classList.remove('sorting');
                this.dragEndAt = Date.now();
                this.order = cardsEls().map(x => x.dataset.card);
                this.sortMode = null;
                arcade.audio.play('click');
                this.render();
            };
            hand.addEventListener('pointermove', move);
            hand.addEventListener('pointerup', up);
            hand.addEventListener('pointercancel', up);
        }

        clickCard(card) {
            const v = this.v;
            const a = this.spec.onCard ? this.spec.onCard(v, card, this) : (v.legal.includes(card) ? { type: 'play', card } : null);
            if (a) this.act(a);
            else if (v.turn === v.me && v.phase === 'play') { arcade.audio.play('error'); this.bubble('Esa carta no se puede jugar ahora'); }
        }

        act(a) {
            if (!this.v || this.state !== 'playing') return;
            if (this.session) {
                if (!this.session.act(this.mySeat, a)) arcade.audio.play('error');
            } else this.lobby.send(a);
            this.ui = {};
        }

        // ── Partidas ────────────────────────────────────────
        startCpu() {
            if (this.resultModal) { this.resultModal.close(); this.resultModal = null; }
            const me = OnlineLobby.myInfo();
            const names = Nexus.util.shuffle(BOT_NAMES.slice());
            const n = this.spec.seats.min === this.spec.seats.max ? this.spec.seats.min : this.nPlayers;
            const seats = [{ kind: 'me', name: me.name, avatar: me.avatar, p: P().pub(me) }];
            for (let i = 1; i < n; i++) seats.push({ kind: 'bot', name: names[i - 1], avatar: '🤖' });
            this.begin('cpu', seats.map(s => (s.kind === 'bot' ? { name: s.name, avatar: s.avatar, bot: true } : Object.assign({}, s.p, { name: s.name, avatar: s.avatar }))), 0);
            this.session = new TableSession(this.rules, seats, { onView: (v) => this.onView(v), opts: Object.assign({}, this.cpuOpts()) });
            this.session.start();
        }
        /** Opciones de mesa contra la máquina (mismas que online; se recuerdan por juego). */
        cpuOpts() {
            if (!this._cpuOpts) {
                this._cpuOpts = {};
                for (const d of (this.rules.options || [])) { let v = d.def; try { const s = localStorage.getItem(`nexus.tableopt.${this.spec.id}.${d.key}`); if (s && d.choices.some(c => c.id === s)) v = s; } catch (_) { /* sin almacenamiento */ } this._cpuOpts[d.key] = v; }
            }
            return this._cpuOpts;
        }

        begin(kind, pub, you) {
            if (this.resultModal) { this.resultModal.close(); this.resultModal = null; }
            if (this.session) { this.session.destroy(); this.session = null; }
            this.kind = kind; this.pub = pub; this.mySeat = you; this.state = 'playing';
            this.v = null; this.recorded = false; this.ui = {}; this.prevTrick = [];
            this.order = null; this.sortMode = this.spec.freeOrder ? null : 'suit'; this.drag = null;
            this.overlay.hidden = true;
            this.t0 = Date.now();
            arcade.audio.play('tdRound');
        }

        startOnline(ctx) {
            this.begin('online', ctx.pub, ctx.you);
            if (ctx.role === 'host') {
                this.session = new TableSession(this.rules, ctx.seats, { onView: (v) => this.onView(v), send: ctx.send, opts: ctx.opts });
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
            // Cuenta atrás del turno (sólo online): se calcula con el tiempo que queda al recibir la vista
            this.turnEnd = v.tl !== null && v.tl !== undefined ? Date.now() + v.tl : 0;
            this.tickTimer();
            this.sounds(prev, v);
            this.render();
            if (v.over && this.state === 'playing') this.finish();
        }

        sounds(p, v) {
            if (!p) return;
            if ((v.trick || []).length > (p.trick || []).length) arcade.audio.play('chessMove');
            if (v.trickWinner !== null && v.trickWinner !== undefined && p.trickWinner !== v.trickWinner) arcade.audio.play(v.players[v.trickWinner] && (v.teams ? v.trickWinner % 2 === v.me % 2 : v.trickWinner === v.me) ? 'orbCollect' : 'flip');
            if (v.lastCante && (!p.lastCante || p.lastCante.at !== v.lastCante.at)) { arcade.audio.play('achievement'); this.bubble(`🎵 ${this.pub[v.lastCante.seat].name}: ¡las ${v.lastCante.v}!`, v.lastCante.seat); }
            if (v.turn === v.me && p.turn !== v.me) arcade.audio.play('click');
            if (v.roundResult && !p.roundResult) arcade.audio.play('achievement');
            if (this.spec.sounds) this.spec.sounds(p, v, this);
        }

        bubble(text, seat) {
            const el = this.$('#cg-bubble');
            el.textContent = text; el.hidden = false;
            el.dataset.pos = seat === undefined ? 'center' : this.posOf(seat);
            el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
            clearTimeout(this.bubbleT); this.bubbleT = setTimeout(() => { el.hidden = true; }, 2200);
        }

        posOf(seat) { const v = this.v; const n = v ? v.n : this.pub.length; return POS[n][(seat - this.mySeat + n) % n]; }

        // ── Pintado ─────────────────────────────────────────
        render() {
            const v = this.v; if (!v) return;
            const n = v.n, S = this.spec, root = this.$('.cg');
            root.dataset.n = n; root.dataset.phase = v.phase; root.style.setProperty('--hn', Math.max(2, v.hand.length));
            // Asientos
            const used = new Set(Array.from({ length: n }, (_, i) => this.posOf(i)));
            this.root.querySelectorAll('.cg-seat').forEach(el => { if (!used.has(el.dataset.pos)) { el.hidden = true; el.innerHTML = ''; } });
            for (let i = 0; i < n; i++) {
                const pos = this.posOf(i), el = this.root.querySelector(`.cg-seat[data-pos="${pos}"]`);
                const p = this.pub[i] || { name: '?', avatar: '❔' }, pl = v.players[i];
                el.hidden = false;
                el.classList.toggle('turn', v.turn === i);
                el.classList.toggle('out', pl.active === false);
                el.classList.toggle('mate', !!v.teams && i !== v.me && i % 2 === v.me % 2);
                const backs = pos === 'bottom' ? '' : `<span class="cg-backs">${Array.from({ length: Math.min(pl.count, 8) }, () => '<i></i>').join('')}</span>`;
                P().paint(el, p, `<span class="cg-av">${P().av(p, S.avSize || 'sm')}</span>
                    <span class="cg-name"><b>${esc(p.name)}${i === v.me ? ' <small>(tú)</small>' : ''}</b>${(S.showTitle || this.kind === 'online') && !p.bot ? P().tags(p, this.spec.id, { level: false, of: false, hideUnranked: true }) : ''}${S.seatTag ? S.seatTag(v, i) : ''}${S.seatPoints ? '' : `<small>${S.seatBadge(v, i)}</small>`}</span>${S.seatPoints ? S.seatPoints(v, i) : ''}${backs}
                    ${v.turn === i && this.turnEnd ? '<span class="cg-timer text-center" data-timer aria-live="off"></span>' : ''}`);
            }
            // Centro
            this.$('#cg-center').innerHTML = this.spec.center(v, this);
            this.animateTrick(v);
            // Mano
            const myTurn = v.turn === v.me;
            if (!(this.drag && this.drag.on)) {
                this.$('#cg-hand').innerHTML = this.spec.handHtml ? this.spec.handHtml(v, this)
                    : this.myHand(v).map(c => cardHtml(c, { rich: S.rich, cls: (this.spec.cardCls ? this.spec.cardCls(v, c, this) : (v.legal.includes(c) ? 'playable' : (myTurn && v.phase === 'play' ? 'dim' : ''))) + ' movable' })).join('');
            }
            this.$('#cg-hand').classList.toggle('my-turn', myTurn);
            this.fitGroups();
            const tools = this.$('#cg-handtools');
            tools.hidden = !this.canReorder || !v.hand.length;
            tools.querySelectorAll('[data-sort]').forEach(b => {
                b.classList.toggle('on', b.dataset.sort === this.sortMode);
                if (this.spec.freeOrder) { b.textContent = b.dataset.sort === 'suit' ? 'Por palo' : 'Por número'; b.title = b.dataset.sort === 'suit' ? 'Ordenar la mano por palo' : 'Ordenar la mano por número'; }
            });
            // Botones
            const btns = (v.buttons || []).map(b => `<button class="btn ${b.kind === 'primary' ? 'btn-primary' : 'btn-ghost'}${b.quick ? ' cg-quick' : ''}" type="button" data-act='${esc(JSON.stringify(b.action))}'${b.title ? ` title="${esc(b.title)}"` : ''}>${esc(b.label)}</button>`);
            if (this.spec.extraButtons) btns.push(...this.spec.extraButtons(v, this));
            this.$('#cg-actions').innerHTML = btns.join('');
            // Marcador y registro
            this.$('#cg-score').innerHTML = this.spec.scoreHtml(v, this);
            this.root.querySelectorAll('.ch-sum-box').forEach(b => { b.scrollTop = 1e6; });      // las últimas rondas, a la vista
            this.$('#cg-log').innerHTML = v.log.map(l => `<li>${esc(l)}</li>`).join('');
            this.$('#cg-log').scrollTop = 1e6;
            this.updateHud();
        }

        /** Mano por grupos (Mentiroso): las cartas más grandes con las que todos los grupos caben en su hueco, en las filas que hagan falta. */
        fitGroups() {
            if (!this.spec.groups || !this.v) return;
            const el = this.$('#cg-hand'), cs = getComputedStyle(el), gap = 6;
            const W = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), H = el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
            const sizes = [...el.querySelectorAll('.mt-group')].map(g => g.children.length);
            if (!(W > 0 && H > 0) || !sizes.length) return;
            const fits = (cw) => {
                let rows = 1, x = 0;
                for (const n of sizes) { const w = cw * (1 + 0.4 * (n - 1)) + 1; if (w > W) return false; if (x && x + gap + w > W) { rows++; x = w; } else x += (x ? gap : 0) + w; }
                return rows * cw * 1.6 + (rows - 1) * gap <= H;
            };
            let cw = Math.min(130, Math.floor(H / 1.6)); while (cw > 20 && !fits(cw)) cw--;
            el.style.setProperty('--cw', cw + 'px');
        }

        animateTrick(v) {
            const prev = this.prevTrick || [];
            const cur = v.trick || [];
            this.$('#cg-center').querySelectorAll('[data-trick-seat]').forEach(el => {
                const s = Number(el.dataset.trickSeat), c = el.dataset.card;
                if (!prev.some(t => t.s === s && t.c === c)) el.classList.add('fly-' + this.posOf(s));
                if (v.trickWinner !== null && v.trickWinner !== undefined) {
                    const tw = v.trickWinner;
                    this.later(() => { const e2 = this.$(`#cg-center [data-trick-seat="${s}"]`); if (e2) e2.classList.add('sweep-' + this.posOf(tw)); }, 800);
                }
            });
            this.prevTrick = cur.slice();
        }

        /** Actualiza la cuenta atrás del turno (barra en el asiento que juega; aviso sonoro en los 5 últimos segundos). */
        tickTimer() {
            clearInterval(this.timerIv);
            if (!this.turnEnd) { this.root.querySelectorAll('[data-timer]').forEach(e => e.remove()); return; }
            const total = Math.max(1, this.turnEnd - Date.now()), tick = () => {
                if (this.destroyed) return clearInterval(this.timerIv);
                const left = Math.max(0, this.turnEnd - Date.now()), s = Math.ceil(left / 1000);
                this.root.querySelectorAll('[data-timer]').forEach(e => { e.textContent = `⏱ ${s}`; e.style.setProperty('--p', (left / total * 100).toFixed(1) + '%'); e.classList.toggle('low', s <= 5); });
                const mine = this.v && this.v.turn === this.v.me;
                if (mine && s <= 5 && s > 0 && s !== this.lastBeep) { this.lastBeep = s; arcade.audio.play('click'); }
                if (!left) clearInterval(this.timerIv);
            };
            tick(); this.timerIv = setInterval(tick, 250);
        }

        updateHud() {
            const v = this.v;
            const set = (sel, t) => { this.root.querySelectorAll(sel).forEach(el => { if (el.textContent !== t) el.textContent = t; }); };
            if (v) {
                set('[data-pill="turn"]', v.over ? 'Fin' : v.turn === v.me ? 'Tu turno' : (v.turn !== null && v.turn !== undefined ? this.pub[v.turn].name : this.spec.idleText ? this.spec.idleText(v) : '…'));
                set('[data-pill="score"]', this.spec.pill(v));
                if (this.spec.info) set('[data-pill="info"]', this.spec.info(v) + (this.kind === 'online' && this.lobby.rtt != null ? ` · ${Math.round(this.lobby.rtt)} ms` : ''));
                const tt = this.$('.cg-top-turn'); if (tt) tt.classList.toggle('mine', !v.over && v.turn === v.me);
            }
            set('[data-pill="ping"]', this.kind === 'online' && this.lobby.rtt != null ? Math.round(this.lobby.rtt) + ' ms' : '–');
        }

        // ── Fin ─────────────────────────────────────────────
        finish() {
            this.state = 'over'; this.toggleSide(false);
            const v = this.v, r = this.spec.result(v);
            const online = this.kind === 'online';
            const result = arcade.finish({
                game: this.spec.id, mode: online ? 'online' : 'cpu', won: r.won, score: Math.max(0, Math.round(r.score)), time: Math.round((Date.now() - this.t0) / 1000),
                xp: r.won ? (online ? 60 : 40) : 12, extra: Object.assign({ online, draw: !!r.draw, players: v.n }, v.stats || {}, r.extra || {}),
                updateExtra: r.updateExtra
            });
            arcade.audio.play(r.won ? 'win' : r.draw ? 'achievement' : 'lose');
            const actions = online ? [
                { label: '↩ Volver a la mesa', kind: 'primary', onClick: () => this.later(() => this.lobby.afterGame(), 50) },
                { label: '🚪 Salir', kind: 'ghost', onClick: () => this.later(() => { this.lobby.leave(); this.lobby.show(); }, 50) }
            ] : [
                { label: '🔄 Otra partida', kind: 'primary', onClick: () => this.later(() => this.startCpu(), 50) },
                { label: '🏠 Biblioteca', kind: 'ghost', onClick: () => { location.hash = '#/library'; } }
            ];
            this.later(() => {
                if (this.destroyed) return;
                const rm = this.resultModal = Nexus.ui.modal.resultModal({
                    emoji: r.won ? '🏆' : r.draw ? '🤝' : '🃏', kind: r.won ? 'win' : r.draw ? '' : 'lose',
                    title: r.won ? '¡VICTORIA!' : r.draw ? 'EMPATE' : 'DERROTA', subtitle: v.over.text,
                    extraHtml: r.html || '', stats: r.stats || [], result, actions
                });
                if (online && rm && rm.closed) rm.closed.then(() => { if (this.resultModal === rm) this.resultModal = null; if (!this.destroyed && this.state === 'over' && !this.lobby.active && this.lobby.net) this.lobby.afterGame(); });
            }, 1300);
        }

        abandon() {
            if (this.state !== 'playing') { this.openMenu(); return; }
            Nexus.ui.modal.confirm({ title: 'Abandonar', icon: '🚪', danger: true, confirmLabel: 'Abandonar', message: this.kind === 'online' ? 'Si sales, un bot ocupará tu sitio y la partida contará como derrota.' : 'La partida contará como derrota.' })
                .then(ok => { if (ok && !this.destroyed) this.quit(); });
        }
        quit() {
            if (this.state === 'playing') {
                arcade.finish({ game: this.spec.id, mode: this.kind === 'online' ? 'online' : 'cpu', won: false, score: 0, time: 0, xp: 3, extra: { online: this.kind === 'online', abandoned: true } });
            }
            this.state = 'menu';
            if (this.session) { this.session.destroy(); this.session = null; }
            if (this.kind === 'online') { this.lobby.leave(); this.lobby.show(); } else this.showHome();
        }

        // ── Menús ───────────────────────────────────────────
        showHome() {
            if (this.state !== 'playing') this.state = 'menu';
            const s = this.spec, top = this.$('.cg-top-turn');
            if (top && this.state !== 'playing') { top.classList.remove('mine'); top.firstElementChild.textContent = s.name; top.lastElementChild.textContent = ''; }
            const resumable = this.state === 'playing' && this.kind === 'cpu';
            this.overlay.hidden = false;
            this.overlay.innerHTML = `<div class="ax-panel text-center">
                ${s.rich ? `<div class="ch-hero" aria-hidden="true">${(s.hero || ['b10', 'e11', 'j1', 'c12', 'o1']).map(c => (c === '?' ? cardHtml(null) : cardHtml(c, { rich: true }))).join('')}</div>` : ''}
                <div class="cg-logo">${esc(Nexus.ui.icons.logo(s.id, s.emoji))} ${esc(s.title)}</div>
                <p class="ax-sub">${esc(s.tagline)}</p>
                <div class="ch-choices">
                    <button type="button" class="ch-choice cg-choice" data-do="go-cpu"><span>🤖</span><strong>Contra la máquina</strong><small>${esc(s.cpuText)}</small></button>
                    <button type="button" class="ch-choice cg-choice" data-do="go-online"><span>🌐</span><strong>Online</strong><small>${esc(s.seatsText)}</small></button>
                </div>
                <details class="ax-help text-start"><summary>📖 Cómo se juega</summary><ul>${s.help.map(h => `<li>${h}</li>`).join('')}</ul></details>
                ${resumable ? '<div class="ax-play-row"><button class="btn btn-ghost" data-do="close" type="button">▶ Volver a la partida</button></div>' : ''}
            </div>`;
        }
        showCpu() {
            const s = this.spec;
            if (s.seats.min === s.seats.max && !(this.rules.options || []).length) { this.startCpu(); return; }
            const cur = this.cpuOpts();
            const opts = (this.rules.options || []).map(d => `<p class="ax-sub">${esc(d.label)}</p><div class="btn-group segmented cg-seg" role="radiogroup">${d.choices.map(c =>
                `<button type="button" class="btn ${String(cur[d.key]) === c.id ? 'active' : ''}" data-opt="${esc(d.key)}" data-v="${esc(c.id)}">${esc(c.label)}</button>`).join('')}</div>`).join('');
            this.overlay.hidden = false;
            this.overlay.innerHTML = `<div class="ax-panel text-center">
                <h2 class="ax-big m-0">CONTRA LA MÁQUINA</h2>
                <p class="ax-sub">¿Cuántos jugadores en la mesa? Los demás asientos los ocupan bots.</p>
                <div class="btn-group segmented cg-seg" role="radiogroup">${Array.from({ length: s.seats.max - s.seats.min + 1 }, (_, k) => s.seats.min + k)
                    .map(n => `<button type="button" class="btn ${n === this.nPlayers ? 'active' : ''}" data-players="${n}">${n} jugadores</button>`).join('')}</div>
                ${opts}
                <div class="ax-play-row"><button class="btn btn-ghost" data-do="home" type="button">← Volver</button>
                    <button class="btn btn-primary btn-glow" data-do="start" type="button">▶ Repartir</button></div>
            </div>`;
        }
        openMenu() {
            if (this.kind === 'online' && this.state === 'playing') { this.abandon(); return; }
            if (this.kind === 'online' && this.lobby.net) { this.lobby.showRoom(); return; }
            this.showHome();
        }
        onOverlay(e) {
            const p = e.target.closest('[data-players]');
            if (p) { this.nPlayers = Number(p.dataset.players); arcade.audio.play('click'); this.showCpu(); return; }
            const op = e.target.closest('[data-opt]');
            if (op) {
                this.cpuOpts()[op.dataset.opt] = op.dataset.v;
                try { localStorage.setItem(`nexus.tableopt.${this.spec.id}.${op.dataset.opt}`, op.dataset.v); } catch (_) { /* sin almacenamiento */ }
                arcade.audio.play('click'); this.showCpu(); return;
            }
            const b = e.target.closest('[data-do]'); if (!b) return;
            arcade.audio.play('click');
            const d = b.dataset.do;
            if (d === 'go-cpu') this.showCpu();
            else if (d === 'go-online') {
                if (this.state === 'playing' && this.kind === 'cpu') { if (this.session) this.session.destroy(); this.session = null; this.state = 'menu'; }
                this.overlay.hidden = true; this.lobby.show();
            } else if (d === 'home') this.showHome();
            else if (d === 'start') this.startCpu();
            else if (d === 'close') this.overlay.hidden = true;
        }

        later(fn, ms) { const id = setTimeout(() => { this.timers.delete(id); if (!this.destroyed) fn(); }, ms); this.timers.add(id); return id; }

        destroy() {
            clearInterval(this.timerIv);
            if (this.handRo) this.handRo.disconnect();
            if (this.state === 'playing' && this.kind === 'online') this.quit();
            this.destroyed = true;
            if (this.session) this.session.destroy();
            this.timers.forEach(clearTimeout); this.timers.clear();
            clearTimeout(this.bubbleT);
            if (this.resultModal) this.resultModal.close();
            this.lobby.destroy();
        }
    }

    Nexus.games.cards = { cardHtml, suitSvg, TableSession, TableLobby, CardTableGame, seatPlate };
})();

export const cards = Nexus.games.cards;
