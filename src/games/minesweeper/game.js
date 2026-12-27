/* ============================================================
   NEXUS ARCADE · games/minesweeper/game.js
   Buscaminas Quantum: buscaminas con poderes, orbes y combos.
   Adaptado a Nexus Arcade: se monta en un contenedor, usa el
   audio/modal/progreso compartidos y registra sus logros.
   Correcciones respecto a la versión original:
     · el Escudo se activa a mano: protege la siguiente casilla que
       destapes (si es mina, no explota); uno por partida,
     · los poderes son limitados: no se recargan durante la partida
       (los orbes sólo dan puntos) y se ha quitado Rayos X,
     · una mina desactivada ya no cuenta como casilla segura,
     · no se pueden usar poderes antes de la primera casilla,
     · un "acorde" no sigue revelando tras explotar,
     · barajado Fisher-Yates y tablero que se ajusta a la pantalla,
     · pulsación larga / modo bandera para pantallas táctiles.
   Móvil (FULL): ocupa toda la pantalla sin desplazar nada y el tablero
   se ve siempre entero (los apaisados, girados si así salen casillas
   más grandes). Al tocar una casilla tapada no se destapa: se abre un
   menú junto a ella para descubrirla o marcarla (openPick).
   La hierba clara y oscura es la clase «alt» de cada casilla.
   ============================================================ */
import { Nexus } from '../../core/namespace.js';
import { arcade, definePlugin } from '../sdk.js';
import { kit } from '../shared/kit.js';
export default (function () {
    'use strict';

    // Móvil, tableta y ventanas estrechas: a pantalla completa (la misma condición que en minesweeper.css)
    const FULL = '(max-width: 1180px), (pointer: coarse) and (max-height: 560px)';
    const isFull = () => !!(window.matchMedia && matchMedia(FULL).matches);
    // Dibujos propios del menú de la casilla
    const SHOVEL = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M40 5.5 27.5 21" stroke="#5b2f1d" stroke-width="7.5" stroke-linecap="round"/><path d="M39.5 6 27.5 21" stroke="#b9713f" stroke-width="4.5" stroke-linecap="round"/><path d="M17.5 17.5 32 30.500c-1.5 8-9.5 13.5-22.5 13-1.3 0-2-.7-2-2C6.8 29 10.5 20 17.5 17.500Z" fill="#dfe6f7" stroke="#5d6a94" stroke-width="2" stroke-linejoin="round"/><path d="M17.5 21.500c-4.5 3-6.5 9-6.5 16.5" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none"/><path d="M26 23.5 17 35" stroke="#8c99c2" stroke-width="2.6" stroke-linecap="round"/></svg>';
    const FLAG = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M13 43h11" stroke="#7a1022" stroke-width="5" stroke-linecap="round"/><path d="M18 6v36" stroke="#fff3d6" stroke-width="4.5" stroke-linecap="round"/><path d="M20 6.5 41 16.5 20 27Z" fill="#ff4058" stroke="#ffd1d8" stroke-width="1.8" stroke-linejoin="round"/><path d="M20 19.5 34 20 20 27Z" fill="#c81e3c" opacity=".55"/></svg>';

    class MinesweeperGame {
        constructor(root) {
            this.root = root;
            this.destroyed = false;
            this.cleanups = [];
            this.buildTemplate();
            // ── Difficulty Configs ──
            this.difficulties = {
                easy:      { rows: 9,  cols: 9,  mines: 10 },
                medium:    { rows: 16, cols: 16, mines: 40 },
                hard:      { rows: 16, cols: 30, mines: 99 },
                nightmare: { rows: 20, cols: 30, mines: 145 }
            };

            // ── Power Definitions ──
            this.powerDefs = {
                shield:  { icon: '🛡️', name: 'Escudo',        desc: 'Protege la próxima casilla', maxCharges: 1 },
                scanner: { icon: '🔍', name: 'Scanner',       desc: 'Revela área 3×3',      maxCharges: 2 },
                sniper:  { icon: '🎯', name: 'Francotirador', desc: 'Revela celda segura',   maxCharges: 3 },
                emp:     { icon: '⚡',  name: 'EMP',           desc: 'Auto-marca minas',      maxCharges: 1 }
            };

            // ── DOM References ──
            this.boardEl = this.byId('board');
            this.fxCanvas = this.byId('fx-canvas');
            this.fxCtx = this.fxCanvas ? this.fxCanvas.getContext('2d') : null;
            this.powersContainer = this.byId('powers-container');

            // ── State ──
            this.currentDifficulty = 'easy';
            this.board = [];         // 2D: -1 = mine, 0-8 = number
            this.revealed = [];      // 2D: boolean
            this.flagged = [];       // 2D: boolean
            this.orbs = [];          // 2D: boolean (power orbs)
            this.rows = 0;
            this.cols = 0;
            this.mineCount = 0;
            this.cellSize = 36;

            this.gameOver = false;
            this.gameWon = false;
            this.gameStarted = false;
            this.firstClick = true;

            this.score = 0;
            this.combo = 0;
            this.maxCombo = 0;
            this.comboTimer = null;
            this.cellsRevealed = 0;
            this.totalSafeCells = 0;
            this.flagsPlaced = 0;
            this.powersUsed = 0;
            this.timer = 0;
            this.timerInterval = null;

            this.powers = {};
            this.activePower = null;

            // ── Callbacks (set by app.js) ──
            this.onGameEnd = null;
            this.onScoreUpdate = null;

            // ── Audio & Particles ──
            this.audioCtx = null;
            this.particles = [];
            this.animating = false;

            // ── Initialize ──
            this.bindEvents();
            this.newGame();
            this.updateRecords();
            this.unsubProgress = arcade.on('progress:update', () => this.updateRecords());
        }

        // ============================================
        // GAME LIFECYCLE
        // ============================================

        newGame(difficulty) {
            this.closePick(); this.toggleMenu(false);
            if (difficulty) this.currentDifficulty = difficulty;
            if (this.boardEl) this.later(() => this.updateRecords(), 0);   // récords de la dificultad elegida
            const cfg = this.difficulties[this.currentDifficulty];
            this.rows = cfg.rows;
            this.cols = cfg.cols;
            this.mineCount = cfg.mines;

            // Reset state
            this.board = [];
            this.revealed = [];
            this.flagged = [];
            this.defused = new Set();   // minas desactivadas con el Escudo: cuentan como bandera fija
            this.orbs = [];
            this.gameOver = false;
            this.gameWon = false;
            this.gameStarted = true;
            this.firstClick = true;
            this.score = 0;
            this.combo = 0;
            this.maxCombo = 0;
            this.cellsRevealed = 0;
            this.totalSafeCells = this.rows * this.cols - this.mineCount;
            this.flagsPlaced = 0;
            this.powersUsed = 0;
            this.timer = 0;
            this.activePower = null;
            this.stopTimer();
            if (this.comboTimer) clearTimeout(this.comboTimer);

            // Initialize empty board
            for (let r = 0; r < this.rows; r++) {
                this.board[r] = new Array(this.cols).fill(0);
                this.revealed[r] = new Array(this.cols).fill(false);
                this.flagged[r] = new Array(this.cols).fill(false);
                this.orbs[r] = new Array(this.cols).fill(false);
            }

            // Reset powers
            this.powers = {};
            for (const [id, def] of Object.entries(this.powerDefs)) {
                this.powers[id] = { ...def, charges: def.maxCharges };
            }

            // Update difficulty buttons
            this.root.querySelectorAll('.diff-btn').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.diff === this.currentDifficulty);
            });
            const cur = this.root.querySelector(`.difficulty-selector [data-diff="${this.currentDifficulty}"]`), lb = this.byId('ms-diff-label');
            if (cur && lb) lb.textContent = cur.querySelector('.diff-name').textContent;

            if (this.resultModal) { this.resultModal.close(); this.resultModal = null; }
            this.flagMode = false;
            const fm = this.byId('btn-flag-mode');
            if (fm) fm.classList.remove('active');

            // Render
            this.renderBoard();
            this.renderPowers();
            this.updateDisplays();
            this.updateComboDisplay();
            this.resizeFxCanvas();
            this.fitBoard();
        }

        generateBoard(safeRow, safeCol) {
            // Place mines (not near first click)
            const safeCells = new Set();
            for (let dr = -1; dr <= 1; dr++) {
                for (let dc = -1; dc <= 1; dc++) {
                    const nr = safeRow + dr, nc = safeCol + dc;
                    if (this.isValid(nr, nc)) safeCells.add(`${nr},${nc}`);
                }
            }

            let placed = 0;
            while (placed < this.mineCount) {
                const r = Math.floor(Math.random() * this.rows);
                const c = Math.floor(Math.random() * this.cols);
                if (this.board[r][c] !== -1 && !safeCells.has(`${r},${c}`)) {
                    this.board[r][c] = -1;
                    placed++;
                }
            }

            // Calculate numbers
            for (let r = 0; r < this.rows; r++) {
                for (let c = 0; c < this.cols; c++) {
                    if (this.board[r][c] === -1) continue;
                    let count = 0;
                    for (const [nr, nc] of this.getNeighbors(r, c)) {
                        if (this.board[nr][nc] === -1) count++;
                    }
                    this.board[r][c] = count;
                }
            }

            // Place power orbs (12% of safe cells)
            const safeCellList = [];
            for (let r = 0; r < this.rows; r++) {
                for (let c = 0; c < this.cols; c++) {
                    if (this.board[r][c] !== -1 && !(r === safeRow && c === safeCol)) {
                        safeCellList.push([r, c]);
                    }
                }
            }

            const orbCount = Math.floor(safeCellList.length * 0.12);
            const shuffled = Nexus.util.shuffle(safeCellList);
            for (let i = 0; i < orbCount && i < shuffled.length; i++) {
                const [r, c] = shuffled[i];
                this.orbs[r][c] = true;
            }
        }

        // ============================================
        // CELL INTERACTIONS
        // ============================================

        handleCellClick(row, col) {
            if (this.gameOver) return;
            if (this.flagged[row][col]) return;

            // Modo bandera (táctil): el toque coloca/quita bandera
            if (this.flagMode && !this.revealed[row][col]) {
                this.handleCellRightClick(row, col);
                return;
            }

            // Power interactions
            if (this.activePower) {
                this.usePower(this.activePower, row, col);
                return;
            }

            // Already revealed -> chord click
            if (this.revealed[row][col]) {
                this.chordClick(row, col);
                return;
            }

            // First click: generate board
            if (this.firstClick) {
                this.generateBoard(row, col);
                this.firstClick = false;
                this.startTimer();
            }

            this.revealCell(row, col);
        }

        handleCellRightClick(row, col) {
            if (this.gameOver) return;
            if (this.revealed[row][col]) return;
            if (this.defused && this.defused.has(row + ',' + col)) return;   // mina desactivada: bandera fija
            // Se pueden poner banderas antes del primer clic, como en el original

            this.flagCell(row, col);
        }

        revealCell(row, col) {
            if (!this.isValid(row, col)) return;
            if (this.gameOver) return; // p. ej. un "acorde" que sigue tras explotar
            if (this.revealed[row][col] || this.flagged[row][col]) return;

            const value = this.board[row][col];

            // Hit a mine
            if (value === -1) {
                // Escudo activado para esta casilla
                if (this.shieldArmed) {
                    this.shieldArmed = false;
                    // La mina desactivada queda como BANDERA FIJA (no revelada): cuenta en el contador
                    // de minas y en los acordes de los números vecinos, y no se puede quitar.
                    this.flagged[row][col] = true;
                    this.flagsPlaced++;
                    this.defused.add(row + ',' + col);

                    const cellEl = this.getCellElement(row, col);
                    if (cellEl) {
                        cellEl.classList.add('flagged', 'defused');
                        cellEl.textContent = '💣';
                        cellEl.setAttribute('data-number', '');
                        cellEl.title = 'Mina desactivada con el Escudo';
                    }

                    this.playSound('powerUse');
                    this.spawnPowerUse(row, col, '#6c5ce7');
                    this.renderPowers();
                    this.addScore(10, true);
                    this.incrementCombo();
                    this.updateDisplays();

                    // Recalculate: this mine is now "revealed safely"
                    // Don't count it as a safe cell for win condition
                    return;
                }

                // Game over
                this.revealed[row][col] = true;
                const cellEl = this.getCellElement(row, col);
                if (cellEl) {
                    cellEl.classList.add('revealed', 'mine', 'mine-hit');
                    cellEl.textContent = '💣';
                }
                this.playSound('explosion');
                this.spawnExplosion(row, col);
                this.endGame(false);
                return;
            }

            // Safe cell
            this.revealed[row][col] = true;
            this.cellsRevealed++;

            const cellEl = this.getCellElement(row, col);
            if (cellEl) {
                cellEl.classList.add('revealed');
                if (value > 0) {
                    cellEl.textContent = value;
                    cellEl.setAttribute('data-number', value);
                } else {
                    cellEl.textContent = '';
                }
            }

            this.playSound('reveal');
            this.spawnReveal(row, col);

            // Check power orb
            if (this.orbs[row][col]) {
                this.collectOrb(row, col);
            }

            // Scoring & combo
            this.addScore(10, true);
            this.incrementCombo();

            // Flood fill for 0-cells
            if (value === 0) {
                this.floodFill(row, col);
            }

            this.updateDisplays();
            this.checkWin();
        }

        floodFill(startRow, startCol) {
            const queue = [[startRow, startCol]];

            while (queue.length > 0) {
                const [r, c] = queue.shift();

                for (const [nr, nc] of this.getNeighbors(r, c)) {
                    if (this.revealed[nr][nc] || this.flagged[nr][nc]) continue;
                    if (this.board[nr][nc] === -1) continue;

                    this.revealed[nr][nc] = true;
                    this.cellsRevealed++;

                    const cellEl = this.getCellElement(nr, nc);
                    if (cellEl) {
                        cellEl.classList.add('revealed');
                        const val = this.board[nr][nc];
                        if (val > 0) {
                            cellEl.textContent = val;
                            cellEl.setAttribute('data-number', val);
                        } else {
                            cellEl.textContent = '';
                        }
                    }

                    // Check power orb
                    if (this.orbs[nr][nc]) {
                        this.collectOrb(nr, nc);
                    }

                    this.addScore(10, false); // No combo for flood fill

                    if (this.board[nr][nc] === 0) {
                        queue.push([nr, nc]);
                    }
                }
            }
        }

        flagCell(row, col) {
            this.flagged[row][col] = !this.flagged[row][col];
            const cellEl = this.getCellElement(row, col);

            if (this.flagged[row][col]) {
                this.flagsPlaced++;
                if (cellEl) {
                    cellEl.classList.add('flagged');
                    cellEl.textContent = '🚩';
                }
            } else {
                this.flagsPlaced--;
                if (cellEl) {
                    cellEl.classList.remove('flagged');
                    cellEl.textContent = '';
                }
            }

            this.playSound('flag');
            this.updateDisplays();
        }

        chordClick(row, col) {
            if (!this.revealed[row][col]) return;
            const value = this.board[row][col];
            if (value <= 0) return;

            // Count flags around
            let flagCount = 0;
            const neighbors = this.getNeighbors(row, col);
            for (const [nr, nc] of neighbors) {
                if (this.flagged[nr][nc]) flagCount++;
            }

            if (flagCount !== value) return;

            // Reveal unflagged neighbors
            for (const [nr, nc] of neighbors) {
                if (!this.revealed[nr][nc] && !this.flagged[nr][nc]) {
                    this.revealCell(nr, nc);
                }
            }
        }

        checkWin() {
            if (this.cellsRevealed >= this.totalSafeCells) {
                this.endGame(true);
            }
        }

        endGame(won) {
            this.closePick();
            this.gameOver = true;
            this.gameWon = won;
            this.gameStarted = false;
            this.stopTimer();
            this.resetCombo();

            // Reveal all mines
            for (let r = 0; r < this.rows; r++) {
                for (let c = 0; c < this.cols; c++) {
                    if (this.board[r][c] === -1 && !this.revealed[r][c]) {
                        const cellEl = this.getCellElement(r, c);
                        if (cellEl) {
                            if (won) {
                                cellEl.classList.add('flagged');
                                cellEl.textContent = '🚩';
                            } else {
                                cellEl.classList.add('revealed', 'mine');
                                cellEl.textContent = '💣';
                            }
                        }
                    }
                    // Show wrongly flagged cells
                    if (this.flagged[r][c] && this.board[r][c] !== -1 && !won) {
                        const cellEl = this.getCellElement(r, c);
                        if (cellEl) {
                            cellEl.classList.add('revealed');
                            cellEl.textContent = '❌';
                            cellEl.style.color = 'var(--danger)';
                        }
                    }
                }
            }

            if (won) {
                // Win bonus
                // Tiempo de referencia según la dificultad (antes 300 s en todas: en Veterano y Pesadilla casi nunca sumaba)
                const ref = { easy: 120, medium: 300, hard: 700, nightmare: 1000 }[this.currentDifficulty] || 300;
                const timeBonus = Math.max(0, ref - this.timer) * 5;
                const winBonus = 500 + this.mineCount * 10 + timeBonus;
                this.score += winBonus;
                this.playSound('win');
                this.spawnWin();
            } else {
                arcade.audio.play('lose');
            }

            // Guardar progreso (XP, estadísticas, logros) y mostrar resultado
            const mode = this.currentDifficulty;
            const result = arcade.finish({
                game: 'minesweeper', mode, won, score: this.score, time: this.timer,
                extra: {
                    maxCombo: this.maxCombo, powersUsed: this.powersUsed,
                    cellsRevealed: this.cellsRevealed, difficulty: mode
                }
            });
            this.showEndModal(won, result);
        }

        showEndModal(won, result) {
            const open = () => {
                if (this.destroyed) return;
                this.resultModal = Nexus.ui.modal.resultModal({
                    emoji: won ? '🏆' : '💣', kind: won ? 'win' : 'lose',
                    title: won ? '¡VICTORIA!' : 'GAME OVER',
                    subtitle: won ? '¡Has despejado el campo cuántico!' : 'Una mina ha explotado...',
                    stats: [
                        { label: 'Puntuación', value: this.score.toLocaleString('es-ES') },
                        { label: 'Tiempo', value: this.formatTime(this.timer) },
                        { label: 'Celdas', value: `${this.cellsRevealed} / ${this.totalSafeCells}` },
                        { label: 'Combo Máx', value: `×${this.maxCombo}` }
                    ],
                    result,
                    actions: [
                        { label: '🔄 Reintentar', kind: 'primary', onClick: () => { this.later(() => this.newGame(), 50); } },
                        { label: '🏠 Biblioteca', kind: 'ghost', onClick: () => { location.hash = '#/library'; } }
                    ]
                });
            };
            this.later(open, won ? 700 : 600);
        }

        // ============================================
        // POWERS SYSTEM
        // ============================================

        renderPowers() {
            if (!this.powersContainer) return;
            this.powersContainer.innerHTML = '';
            this.syncPowerMode();

            for (const [id, power] of Object.entries(this.powers)) {
                const btn = document.createElement('button');
                btn.className = 'power-btn';
                if (power.charges <= 0) btn.classList.add('disabled');
                if (this.activePower === id) btn.classList.add('active');
                btn.dataset.power = id;
                btn.title = `${power.name} · ${power.charges} / ${power.maxCharges}`;
                btn.setAttribute('aria-pressed', String(this.activePower === id));

                btn.innerHTML = `
                    <span class="power-icon flex-shrink-0">${power.icon}</span>
                    <span class="power-badge" aria-hidden="true">${power.charges}</span>
                    <div class="power-info">
                        <span class="power-name">${power.name}</span>
                        <span class="power-charges">${power.charges > 0 ? `${power.charges} / ${power.maxCharges}` : 'Agotado'}</span>
                    </div>
                `;

                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    if (this.gameOver) return;
                    if (power.charges <= 0) return;
                    this.togglePower(id);
                });

                this.powersContainer.appendChild(btn);
            }
        }

        togglePower(powerId) {
            this.closePick();
            if (this.firstClick) {
                Nexus.ui.toast('Revela primero una casilla para usar poderes.', { icon: '⚡' });
                return;
            }
            if (this.activePower === powerId) {
                this.deactivatePower();
                return;
            }

            this.deactivatePower();

            // Instant powers (no cell click needed)
            if (powerId === 'sniper') {
                this.useSniper();
                return;
            }

            // Targeted powers
            this.activePower = powerId;
            this.playSound('powerActivate');
            this.renderPowers();
            const hint = { shield: 'Escudo armado: toca una casilla tapada; si es mina, no explota', scanner: 'Escáner: toca una casilla para revelar su zona 3×3', emp: 'EMP: toca un número destapado para marcar sus minas' }[powerId];
            if (hint) Nexus.ui.toast(hint, { icon: this.powers[powerId].icon });

        }

        deactivatePower() {
            this.activePower = null;
            this.renderPowers();
        }

        /** Marca el tablero con el poder que se va a usar (cursor y realce visibles) y el estado del modo bandera. */
        syncPowerMode() {
            if (!this.boardEl) return;
            ['shield', 'scanner', 'emp'].forEach(id => this.boardEl.classList.toggle('pw-' + id, this.activePower === id));
            const flag = this.byId('btn-flag-mode');
            if (flag) { flag.classList.toggle('active', !!this.flagMode); flag.setAttribute('aria-pressed', String(!!this.flagMode)); }
            this.root.querySelectorAll('.stat-mines').forEach(pill => { pill.classList.toggle('active', !!this.flagMode); pill.setAttribute('aria-pressed', String(!!this.flagMode)); });
            this.boardEl.classList.toggle('flag-mode', !!this.flagMode);
        }

        usePower(powerId, row, col) {
            switch (powerId) {
                case 'shield':
                    this.useShield(row, col);
                    break;
                case 'scanner':
                    this.useScanner(row, col);
                    break;
                case 'emp':
                    this.useEMP(row, col);
                    break;
            }
        }

        useScanner(row, col) {
            if (this.powers.scanner.charges <= 0) return;
            this.powers.scanner.charges--;
            this.powersUsed++;

            this.playSound('powerUse');

            // Reveal 3x3 area safely
            for (let dr = -1; dr <= 1; dr++) {
                for (let dc = -1; dc <= 1; dc++) {
                    const nr = row + dr, nc = col + dc;
                    if (!this.isValid(nr, nc)) continue;
                    if (this.revealed[nr][nc]) continue;

                    const cellEl = this.getCellElement(nr, nc);

                    if (this.board[nr][nc] === -1) {
                        // Auto-flag mines
                        if (!this.flagged[nr][nc]) {
                            this.flagged[nr][nc] = true;
                            this.flagsPlaced++;
                            if (cellEl) {
                                cellEl.classList.add('flagged');
                                cellEl.textContent = '🚩';
                            }
                        }
                    } else {
                        // Reveal safe cells (si tenía una bandera equivocada, se quita)
                        if (this.flagged[nr][nc]) {
                            this.flagged[nr][nc] = false;
                            this.flagsPlaced--;
                            if (cellEl) cellEl.classList.remove('flagged');
                        }
                        this.revealed[nr][nc] = true;
                        this.cellsRevealed++;
                        const val = this.board[nr][nc];
                        if (cellEl) {
                            cellEl.classList.add('revealed', 'scanner-highlight');
                            if (val > 0) {
                                cellEl.textContent = val;
                                cellEl.setAttribute('data-number', val);
                            } else {
                                cellEl.textContent = '';
                            }
                        }

                        if (this.orbs[nr][nc]) this.collectOrb(nr, nc);
                        this.addScore(10, false);

                        // Flood fill if 0
                        if (val === 0) this.floodFill(nr, nc);
                    }

                    if (cellEl) {
                        setTimeout(() => cellEl.classList.remove('scanner-highlight'), 1000);
                    }
                }
            }

            this.spawnPowerUse(row, col, '#00cec9');
            this.deactivatePower();
            this.updateDisplays();
            this.checkWin();
        }

        /** Escudo: destapa la casilla elegida sin riesgo (si es mina, se desactiva). Uno por partida. */
        useShield(row, col) {
            if (this.powers.shield.charges <= 0 || this.revealed[row][col] || this.flagged[row][col]) return;
            this.powers.shield.charges--;
            this.powersUsed++;
            this.deactivatePower();
            this.shieldArmed = true;
            this.revealCell(row, col);
            this.shieldArmed = false;
            this.renderPowers();
            this.updateDisplays();
            this.checkWin();
        }

        useSniper() {
            if (this.powers.sniper.charges <= 0) return;

            // Find unrevealed safe cells
            const safeCells = [];
            for (let r = 0; r < this.rows; r++) {
                for (let c = 0; c < this.cols; c++) {
                    if (this.board[r][c] !== -1 && !this.revealed[r][c] && !this.flagged[r][c]) {
                        safeCells.push([r, c]);
                    }
                }
            }

            if (safeCells.length === 0) return;

            this.powers.sniper.charges--;
            this.powersUsed++;
            this.playSound('powerUse');

            // Reveal a random safe cell
            const [r, c] = safeCells[Math.floor(Math.random() * safeCells.length)];
            this.spawnPowerUse(r, c, '#fd79a8');

            // Use revealCell for proper handling
            this.revealed[r][c] = true;
            this.cellsRevealed++;
            const cellEl = this.getCellElement(r, c);
            const val = this.board[r][c];
            if (cellEl) {
                cellEl.classList.add('revealed');
                if (val > 0) {
                    cellEl.textContent = val;
                    cellEl.setAttribute('data-number', val);
                } else {
                    cellEl.textContent = '';
                    // Flood fill if 0
                    this.floodFill(r, c);
                }
            }

            if (this.orbs[r][c]) this.collectOrb(r, c);
            this.addScore(10, true);

            this.deactivatePower();
            this.updateDisplays();
            this.checkWin();
        }

        useEMP(row, col) {
            if (this.powers.emp.charges <= 0) return;
            const value = this.board[row][col];
            if (!this.revealed[row][col] || value <= 0) {
                Nexus.ui.toast('El EMP se usa sobre un número ya destapado', { icon: '⚡' });
                return;
            }

            // Find adjacent mines
            let minesFound = 0;
            for (const [nr, nc] of this.getNeighbors(row, col)) {
                if (this.board[nr][nc] === -1 && !this.flagged[nr][nc] && !this.revealed[nr][nc]) {
                    this.flagged[nr][nc] = true;
                    this.flagsPlaced++;
                    minesFound++;
                    const cellEl = this.getCellElement(nr, nc);
                    if (cellEl) {
                        cellEl.classList.add('flagged', 'scanner-highlight');
                        cellEl.textContent = '🚩';
                        setTimeout(() => cellEl.classList.remove('scanner-highlight'), 1000);
                    }
                }
            }

            if (minesFound > 0) {
                this.powers.emp.charges--;
                this.powersUsed++;
                this.playSound('powerUse');
                this.spawnPowerUse(row, col, '#fdcb6e');
            } else {
                Nexus.ui.toast('No quedan minas sin marcar alrededor: el EMP no se gasta', { icon: '⚡' });
                return;   // sigue armado para elegir otro número
            }

            this.deactivatePower();
            this.renderPowers();
            this.updateDisplays();
        }

        collectOrb(row, col) {
            this.orbs[row][col] = false;
            this.addScore(50, false);
            this.playSound('orbCollect');
            this.spawnOrb(row, col);

            const cellEl = this.getCellElement(row, col);
            if (cellEl) cellEl.classList.add('power-orb-found');

            // Los orbes sólo dan puntos: los poderes no se recargan durante la partida
        }

        // ============================================
        // COMBO SYSTEM
        // ============================================

        incrementCombo() {
            this.combo++;
            if (this.combo > this.maxCombo) this.maxCombo = this.combo;

            if (this.comboTimer) clearTimeout(this.comboTimer);
            this.comboTimer = setTimeout(() => this.resetCombo(), 1500);

            if (this.combo > 1) {
                this.playSound('combo');
            }

            this.updateComboDisplay();
        }

        resetCombo() {
            this.combo = 0;
            if (this.comboTimer) {
                clearTimeout(this.comboTimer);
                this.comboTimer = null;
            }
            this.updateComboDisplay();
        }

        updateComboDisplay() {
            const multiplierEl = this.byId('combo-multiplier');
            const barEl = this.byId('combo-bar');
            const labelEl = this.byId('combo-label');

            if (multiplierEl) {
                multiplierEl.textContent = `×${this.combo}`;
                multiplierEl.classList.toggle('active', this.combo > 0);
                multiplierEl.classList.toggle('mega', this.combo >= 10);
                if (this.combo > 1) {
                    multiplierEl.style.transform = 'scale(1.3)';
                    setTimeout(() => multiplierEl.style.transform = 'scale(1)', 200);
                }
            }

            if (barEl) {
                barEl.style.width = Math.min(100, (this.combo / 20) * 100) + '%';
            }

            if (labelEl) {
                if (this.combo === 0) labelEl.textContent = 'Sin combo';
                else if (this.combo < 5) labelEl.textContent = '¡Bueno!';
                else if (this.combo < 10) labelEl.textContent = '¡Genial!';
                else if (this.combo < 15) labelEl.textContent = '¡Increíble!';
                else if (this.combo < 20) labelEl.textContent = '¡LEGENDARIO!';
                else labelEl.textContent = '¡¡CUÁNTICO!!';
            }

            // Update info panel
            const maxComboEl = this.byId('info-max-combo');
            if (maxComboEl) maxComboEl.textContent = this.maxCombo;
        }

        // ============================================
        // SCORING & TIMER
        // ============================================

        addScore(base, withCombo) {
            const multiplier = withCombo ? (1 + this.combo * 0.5) : 1;
            const points = Math.round(base * multiplier);
            this.score += points;

            const scoreEl = this.byId('display-score');
            if (scoreEl) scoreEl.textContent = this.score.toLocaleString();
            this.syncTop();

            if (this.onScoreUpdate) this.onScoreUpdate(this.score);
        }

        startTimer() {
            this.stopTimer();
            this.timer = 0;
            this.timerInterval = setInterval(() => {
                this.timer++;
                const timerEl = this.byId('display-timer');
                if (timerEl) timerEl.textContent = this.formatTime(this.timer);
                this.syncTop();
            }, 1000);
        }

        stopTimer() {
            if (this.timerInterval) {
                clearInterval(this.timerInterval);
                this.timerInterval = null;
            }
        }

        formatTime(seconds) {
            const m = Math.floor(seconds / 60);
            const s = seconds % 60;
            return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
        }

        // ============================================
        // RENDERING
        // ============================================

        renderBoard() {
            if (!this.boardEl) return;
            this.boardEl.innerHTML = '';
            this.boardEl.style.setProperty('--cols', this.cols);
            this.boardEl.style.setProperty('--cell-size', this.cellSize + 'px');

            for (let r = 0; r < this.rows; r++) {
                for (let c = 0; c < this.cols; c++) {
                    const cell = document.createElement('div');
                    cell.className = (r + c) % 2 ? 'cell alt' : 'cell';
                    cell.dataset.row = r;
                    cell.dataset.col = c;
                    this.boardEl.appendChild(cell);
                }
            }
            this.rotated = false;
            this.orientBoard();
            this.syncPowerMode();
        }

        /** A pantalla completa, los tableros apaisados (16×30, 20×30) se muestran girados si así salen casillas más grandes.
         *  Sólo cambia el orden visual: cada casilla conserva su fila/columna lógica en data-row/data-col. */
        orientBoard() {
            if (!this.boardEl) return;
            const { w, h } = this.stageSize(), side = (cols, rows) => Math.min(w / cols, h / rows);
            const want = isFull() && side(this.rows, this.cols) > side(this.cols, this.rows) * 1.01;
            if (want !== !!this.rotated) {
                const key = (el) => { const r = +el.dataset.row, c = +el.dataset.col; return want ? c * this.rows + r : r * this.cols + c; };
                [...this.boardEl.children].sort((a, b) => key(a) - key(b)).forEach(el => this.boardEl.appendChild(el));
                this.rotated = want;
                this.boardEl.classList.toggle('rotated', want);
            }
            this.boardEl.style.setProperty('--cols', want ? this.rows : this.cols);
        }

        updateDisplays() {
            const scoreEl = this.byId('display-score');
            const minesEl = this.byId('display-mines');
            const cellsEl = this.byId('info-cells');
            const powersEl = this.byId('info-powers-used');
            const flagsEl = this.byId('info-flags');

            if (scoreEl) scoreEl.textContent = this.score.toLocaleString();
            if (minesEl) minesEl.textContent = this.mineCount - this.flagsPlaced;
            this.syncTop();
            if (cellsEl) cellsEl.textContent = `${this.cellsRevealed} / ${this.totalSafeCells}`;
            if (powersEl) powersEl.textContent = this.powersUsed;
            if (flagsEl) flagsEl.textContent = this.flagsPlaced;
        }

        resizeFxCanvas() {
            if (!this.fxCanvas) return;
            const wrapper = this.fxCanvas.parentElement;
            if (wrapper) {
                this.fxCanvas.width = wrapper.clientWidth;
                this.fxCanvas.height = wrapper.clientHeight;
            }
        }

        // ============================================
        // EVENT BINDING
        // ============================================

        bindEvents() {
            // Board clicks (event delegation)
            if (this.boardEl) {
                this.boardEl.addEventListener('click', (e) => {
                    const cell = e.target.closest('.cell');
                    if (!cell) return;
                    const row = parseInt(cell.dataset.row);
                    const col = parseInt(cell.dataset.col);
                    if (this.wantsPick(row, col)) { this.openPick(row, col); return; }
                    this.closePick();
                    this.handleCellClick(row, col);
                });

                this.boardEl.addEventListener('contextmenu', (e) => {
                    e.preventDefault();
                    if (this.touch) return;          // con el dedo manda la pulsación larga (si no, pondría y quitaría la bandera)
                    const cell = e.target.closest('.cell');
                    if (!cell) return;
                    const row = parseInt(cell.dataset.row);
                    const col = parseInt(cell.dataset.col);
                    this.handleCellRightClick(row, col);
                });
            }

            // Difficulty buttons
            this.root.querySelectorAll('.diff-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    const diff = btn.dataset.diff;
                    if (!diff || !this.difficulties[diff] || diff === this.currentDifficulty && this.firstClick) return;
                    // Confirmar si hay una partida empezada (antes se descartaba sin preguntar)
                    if (!this.firstClick && !this.gameOver) {
                        Nexus.ui.modal.confirm({ title: '¿Cambiar de dificultad?', message: 'Se perderá la partida en curso.', confirmLabel: 'Cambiar', icon: '💣' })
                            .then(ok => { if (ok && !this.destroyed) this.newGame(diff); });
                        return;
                    }
                    this.newGame(diff);
                });
            });

            // New game button
            const newGameBtn = this.byId('btn-new-game');
            if (newGameBtn) {
                newGameBtn.addEventListener('click', () => this.newGame());
            }

            // Keyboard
            this.onKeyDown = (e) => {
                if (e.key === 'Escape' && this.pick) { this.closePick(); return; }
                if (e.key === 'Escape' && this.activePower) this.deactivatePower();
            };
            document.addEventListener('keydown', this.onKeyDown);

            // Reajuste al cambiar el tamaño de ventana o al plegar/desplegar la barra lateral
            this.onLayout = Nexus.util.debounce(() => { this.closePick(); this.fitBoard(); }, 60);
            window.addEventListener('resize', this.onLayout);
            this.unsubLayout = arcade.on('layout:change', this.onLayout);

            // Botón modo bandera (táctil)
            const toggleFlag = () => { this.flagMode = !this.flagMode; this.syncPowerMode(); arcade.audio.play('click'); };
            const fm = this.byId('btn-flag-mode');
            if (fm) fm.addEventListener('click', toggleFlag);
            this.root.querySelectorAll('.stat-mines').forEach(b => b.addEventListener('click', () => { this.closePick(); toggleFlag(); }));

            // Con qué se ha tocado (dedo o ratón) y cierre del menú de la casilla al tocar fuera
            this.onPointer = (e) => { this.touch = e.pointerType === 'touch'; if (this.pick && !e.target.closest('.ms-pick, #board')) this.closePick(); };
            document.addEventListener('pointerdown', this.onPointer, true);
            this.byId('ms-pick').addEventListener('click', (e) => {
                const b = e.target.closest('[data-pick]'); if (!b || !this.pick) return;
                const { row, col } = this.pick; this.closePick();
                if (b.dataset.pick === 'dig') this.handleCellClick(row, col);
                else if (b.dataset.pick === 'flag') this.handleCellRightClick(row, col);
                else arcade.audio.play('click');
            });
            // Barra y menú del móvil
            this.root.querySelector('.ms-top').addEventListener('click', (e) => {
                const b = e.target.closest('[data-ms]'); if (!b) return;
                this.closePick();
                if (b.dataset.ms === 'menu') this.toggleMenu();
                else { const s = this.root.querySelector('.game-settings-btn'); if (s) s.click(); }
            });
            this.byId('ms-menu').addEventListener('click', (e) => {
                if (e.target.closest('[data-ms=close]') || e.target.id === 'ms-menu') this.toggleMenu(false);
                else if (e.target.closest('[data-ms=new]')) this.newGame();
                else if (e.target.closest('.diff-btn.active') && this.firstClick) this.toggleMenu(false);
            });
            this.byId('btn-new-small').addEventListener('click', () => this.askNewGame());

            // Pulsación larga = bandera (pantallas táctiles)
            if (this.boardEl) {
                let timer = null, fired = false;
                this.boardEl.addEventListener('touchstart', (e) => {
                    if (!arcade.settings.get('minesweeper.longPressFlag')) return;
                    const cell = e.target.closest('.cell');
                    if (!cell) return;
                    fired = false;
                    timer = setTimeout(() => {
                        fired = true; this.closePick();
                        this.handleCellRightClick(parseInt(cell.dataset.row), parseInt(cell.dataset.col));
                        if (navigator.vibrate) navigator.vibrate(30);
                    }, 450);
                }, { passive: true });
                ['touchend', 'touchmove', 'touchcancel'].forEach(t =>
                    this.boardEl.addEventListener(t, () => clearTimeout(timer), { passive: true }));
                this.boardEl.addEventListener('click', (e) => {
                    if (fired) { fired = false; e.stopImmediatePropagation(); }
                }, true);
            }
        }

        // ============================================
        // UTILITIES
        // ============================================

        isValid(row, col) {
            return row >= 0 && row < this.rows && col >= 0 && col < this.cols;
        }

        getNeighbors(row, col) {
            const neighbors = [];
            for (let dr = -1; dr <= 1; dr++) {
                for (let dc = -1; dc <= 1; dc++) {
                    if (dr === 0 && dc === 0) continue;
                    const nr = row + dr, nc = col + dc;
                    if (this.isValid(nr, nc)) neighbors.push([nr, nc]);
                }
            }
            return neighbors;
        }

        getCellElement(row, col) {
            if (!this.boardEl) return null;
            return this.boardEl.querySelector(`.cell[data-row="${row}"][data-col="${col}"]`);
        }

        getCellPosition(row, col) {
            const cellEl = this.getCellElement(row, col);
            if (!cellEl || !this.fxCanvas) return { x: 0, y: 0 };
            const cellRect = cellEl.getBoundingClientRect();
            const canvasRect = this.fxCanvas.getBoundingClientRect();
            return {
                x: cellRect.left - canvasRect.left + cellRect.width / 2,
                y: cellRect.top - canvasRect.top + cellRect.height / 2
            };
        }

        // ============================================
        // AUDIO (servicio compartido)
        // ============================================

        playSound(name) {
            arcade.audio.play(name, this.combo);
        }

        // ============================================
        // PARTICLE EFFECTS
        // ============================================

        startParticleLoop() {
            if (this.animating) return;
            this.animating = true;
            this._particleLoop();
        }

        _particleLoop() {
            if (!this.fxCtx || !this.fxCanvas) return;

            this.fxCtx.clearRect(0, 0, this.fxCanvas.width, this.fxCanvas.height);

            for (let i = this.particles.length - 1; i >= 0; i--) {
                const p = this.particles[i];
                p.x += p.vx;
                p.y += p.vy;
                p.vy += p.gravity || 0.1;
                p.life--;
                p.alpha = Math.max(0, p.life / p.maxLife);

                this.fxCtx.beginPath();
                this.fxCtx.arc(p.x, p.y, p.size * p.alpha, 0, Math.PI * 2);
                this.fxCtx.fillStyle = p.color.replace(')', `, ${p.alpha})`).replace('rgb', 'rgba');
                this.fxCtx.fill();

                if (p.life <= 0) {
                    this.particles.splice(i, 1);
                }
            }

            if (this.particles.length > 0) {
                requestAnimationFrame(() => this._particleLoop());
            } else {
                this.animating = false;
            }
        }

        spawnParticle(x, y, vx, vy, size, life, color, gravity) {
            this.particles.push({
                x, y, vx, vy, size,
                life, maxLife: life,
                color, alpha: 1,
                gravity: gravity || 0.1
            });
            this.startParticleLoop();
        }

        spawnExplosion(row, col) {
            const pos = this.getCellPosition(row, col);
            const colors = ['rgb(255, 107, 107)', 'rgb(255, 165, 0)', 'rgb(253, 203, 110)', 'rgb(255, 80, 80)'];
            for (let i = 0; i < 30; i++) {
                const angle = (Math.PI * 2 / 30) * i + Math.random() * 0.3;
                const speed = 2 + Math.random() * 4;
                this.spawnParticle(
                    pos.x, pos.y,
                    Math.cos(angle) * speed, Math.sin(angle) * speed,
                    2 + Math.random() * 3, 30 + Math.random() * 20,
                    colors[Math.floor(Math.random() * colors.length)],
                    0.12
                );
            }
        }

        spawnReveal(row, col) {
            const pos = this.getCellPosition(row, col);
            const colors = ['rgb(0, 206, 201)', 'rgb(79, 195, 247)', 'rgb(85, 239, 196)'];
            for (let i = 0; i < 4; i++) {
                this.spawnParticle(
                    pos.x + (Math.random() - 0.5) * 10,
                    pos.y,
                    (Math.random() - 0.5) * 1.5,
                    -(1 + Math.random() * 2),
                    1.5 + Math.random(),
                    20 + Math.random() * 10,
                    colors[Math.floor(Math.random() * colors.length)],
                    -0.02
                );
            }
        }

        spawnWin() {
            const w = this.fxCanvas ? this.fxCanvas.width : 400;
            const h = this.fxCanvas ? this.fxCanvas.height : 400;
            const colors = [
                'rgb(108, 92, 231)', 'rgb(0, 206, 201)', 'rgb(253, 121, 168)',
                'rgb(253, 203, 110)', 'rgb(0, 184, 148)', 'rgb(162, 155, 254)',
                'rgb(85, 239, 196)', 'rgb(255, 107, 107)'
            ];
            for (let i = 0; i < 120; i++) {
                this.spawnParticle(
                    Math.random() * w,
                    -10 - Math.random() * 50,
                    (Math.random() - 0.5) * 4,
                    2 + Math.random() * 3,
                    2 + Math.random() * 3,
                    60 + Math.random() * 40,
                    colors[Math.floor(Math.random() * colors.length)],
                    0.08
                );
            }
        }

        spawnPowerUse(row, col, color) {
            const pos = this.getCellPosition(row, col);
            for (let i = 0; i < 15; i++) {
                const angle = (Math.PI * 2 / 15) * i;
                this.spawnParticle(
                    pos.x, pos.y,
                    Math.cos(angle) * 3, Math.sin(angle) * 3,
                    2, 25,
                    color.startsWith('rgb') ? color : `rgb(${parseInt(color.slice(1,3),16)}, ${parseInt(color.slice(3,5),16)}, ${parseInt(color.slice(5,7),16)})`,
                    0.05
                );
            }
        }

        spawnOrb(row, col) {
            const pos = this.getCellPosition(row, col);
            for (let i = 0; i < 10; i++) {
                this.spawnParticle(
                    pos.x + (Math.random() - 0.5) * 15,
                    pos.y + (Math.random() - 0.5) * 15,
                    (Math.random() - 0.5) * 3,
                    -(1 + Math.random() * 2),
                    1.5 + Math.random(),
                    25 + Math.random() * 15,
                    Math.random() > 0.5 ? 'rgb(253, 203, 110)' : 'rgb(255, 255, 255)',
                    -0.03
                );
            }
        }

        // ============================================
        // MONTAJE / CICLO DE VIDA (Nexus Arcade)
        // ============================================

        buildTemplate() {
            this.root.innerHTML = `
                <div class="game minesweeper nx-skin">
                    ${kit.heroHeader({ emoji: Nexus.ui.icons.logo('minesweeper'), title: 'Buscaminas Quantum', badge: 'Clásico',
                        sub: 'Encuentra todas las minas, activa tus poderes y mantén tu racha.', stats: `
                            <div class="pill stat-score" title="Puntos"><span class="pill-ico" aria-hidden="true">💎</span><span class="pill-text"><small class="pill-label">Puntos</small><span class="pill-value" id="display-score">0</span></span></div>
                            <div class="pill stat-timer" title="Tiempo"><span class="pill-ico" aria-hidden="true">⏱️</span><span class="pill-text"><small class="pill-label">Tiempo</small><span class="pill-value" id="display-timer">00:00</span></span></div>
                            <button type="button" class="pill stat-mines" aria-pressed="false" title="Minas restantes · toca para el modo bandera"><span class="pill-ico" aria-hidden="true">🚩</span><span class="pill-text"><small class="pill-label">Minas</small><span class="pill-value" id="display-mines">0</span></span></button>` })}

                    <div class="ms-top">
                        <button type="button" class="ms-ic" data-nav-open aria-label="Navegación" title="Navegación">☰</button>
                        <button type="button" class="ms-diff" data-ms="menu" title="Dificultad y menú del juego"><b id="ms-diff-label">Recluta</b><span aria-hidden="true">▾</span></button>
                        <button type="button" class="ms-chip stat-mines" aria-pressed="false" title="Minas restantes · toca para el modo bandera"><span aria-hidden="true">🚩</span><b data-top="mines">0</b></button>
                        <span class="ms-chip ms-time" title="Tiempo"><span aria-hidden="true">⏱️</span><b data-top="time">00:00</b></span>
                        <button type="button" class="ms-ic" data-ms="settings" aria-label="Ajustes" title="Ajustes">⚙️</button>
                    </div>
                    <div class="game-body">
                        <aside class="panel panel-left">
                            <div class="panel-section">
                                <h3 class="panel-heading">⚡ Poderes</h3>
                                <div id="powers-container"></div>
                            </div>
                            <div class="panel-section">
                                <h3 class="panel-heading">🔥 Combo</h3>
                                <div class="combo-display text-center">
                                    <div class="combo-multiplier" id="combo-multiplier">×0</div>
                                    <div class="combo-bar-wrap overflow-hidden"><div class="combo-bar" id="combo-bar"></div></div>
                                    <div class="combo-label" id="combo-label">Sin combo</div>
                                </div>
                            </div>
                            <div class="ms-mini"><small>Puntos</small><b data-top="score">0</b></div>
                            <button type="button" class="ms-ic" id="btn-new-small" aria-label="Nueva partida" title="Nueva partida">🔄</button>
                            <div class="panel-section ms-tip" aria-hidden="true">
                                <p><b>💡 Consejo:</b> usa tus poderes con estrategia para alcanzar la victoria.</p>
                                ${kit.mascot()}
                            </div>
                        </aside>

                        <div class="board-area">
                            <div class="difficulty-selector" id="difficulty-selector">
                                <button class="diff-btn" data-diff="easy"><span class="diff-emoji">🌱</span><span class="diff-name">Recluta</span><span class="diff-detail">9×9 · 10💣</span></button>
                                <button class="diff-btn" data-diff="medium"><span class="diff-emoji">⚔️</span><span class="diff-name">Soldado</span><span class="diff-detail">16×16 · 40💣</span></button>
                                <button class="diff-btn" data-diff="hard"><span class="diff-emoji">🔥</span><span class="diff-name">Veterano</span><span class="diff-detail">16×30 · 99💣</span></button>
                                <button class="diff-btn" data-diff="nightmare"><span class="diff-emoji">💀</span><span class="diff-name">Pesadilla</span><span class="diff-detail">20×30 · 145💣</span></button>
                            </div>

                            <div class="ms-stage" id="ms-stage"><div class="board-wrapper" id="board-wrapper">
                                <div class="board" id="board" role="grid" aria-label="Campo de minas"></div>
                                <canvas id="fx-canvas"></canvas>
                            </div></div>

                            <div class="board-actions">
                                <button class="btn btn-primary btn-glow" id="btn-new-game" type="button">🔄 Nueva Partida</button>
                                <button class="btn btn-ghost" id="btn-flag-mode" type="button" aria-pressed="false" title="Toca para colocar banderas (táctil)">🚩 Modo bandera</button>
                            </div>
                        </div>

                        <aside class="panel panel-right">
                            <div class="panel-section">
                                <h3 class="panel-heading">📊 Partida</h3>
                                <div class="stat-rows">
                                    <div class="stat-row justify-content-between"><span>Celdas</span><span id="info-cells">0 / 0</span></div>
                                    <div class="stat-row justify-content-between"><span>Combo Máx</span><span id="info-max-combo">0</span></div>
                                    <div class="stat-row justify-content-between"><span>Poderes</span><span id="info-powers-used">0</span></div>
                                    <div class="stat-row justify-content-between"><span>Banderas</span><span id="info-flags">0</span></div>
                                </div>
                            </div>
                            <div class="panel-section">
                                <h3 class="panel-heading">🏆 Récords</h3>
                                <div class="stat-rows">
                                    <div class="stat-row justify-content-between"><span>Mejor Punt.</span><span id="info-best-score">0</span></div>
                                    <div class="stat-row justify-content-between"><span>Mejor Tiempo</span><span id="info-best-time">--:--</span></div>
                                    <div class="stat-row justify-content-between"><span>Racha</span><span id="info-streak">0</span></div>
                                    <div class="stat-row justify-content-between"><span>Victorias</span><span id="info-wins">0</span></div>
                                </div>
                            </div>
                        </aside>
                    </div>
                    <div class="ms-pick" id="ms-pick" role="menu" aria-label="Qué hacer con la casilla" hidden>
                        <button type="button" role="menuitem" class="ms-pk ms-pk-x" data-pick="close" aria-label="Cancelar"><svg viewBox="0 0 48 48" aria-hidden="true"><path d="M14 14l20 20M34 14 14 34" stroke="#fff" stroke-width="5" stroke-linecap="round"/></svg></button>
                        <button type="button" role="menuitem" class="ms-pk" data-pick="flag" aria-label="Marcar como mina">${FLAG}</button>
                        <button type="button" role="menuitem" class="ms-pk" data-pick="dig" aria-label="Descubrir">${SHOVEL}</button>
                    </div>
                    <div class="ms-menu" id="ms-menu" hidden><div class="ms-menu-card">
                        <h2>BUSCAMINAS <span>QUANTUM</span></h2>
                            <div class="ms-menu-diffs">
                                <button class="diff-btn" data-diff="easy"><span class="diff-emoji">🌱</span><span class="diff-name">Recluta</span><span class="diff-detail">9×9 · 10💣</span></button>
                                <button class="diff-btn" data-diff="medium"><span class="diff-emoji">⚔️</span><span class="diff-name">Soldado</span><span class="diff-detail">16×16 · 40💣</span></button>
                                <button class="diff-btn" data-diff="hard"><span class="diff-emoji">🔥</span><span class="diff-name">Veterano</span><span class="diff-detail">16×30 · 99💣</span></button>
                                <button class="diff-btn" data-diff="nightmare"><span class="diff-emoji">💀</span><span class="diff-name">Pesadilla</span><span class="diff-detail">20×30 · 145💣</span></button>
                            </div>
                        <div class="ms-menu-rec">
                            <div><small>Mejor puntuación</small><b data-copy="info-best-score">0</b></div><div><small>Mejor tiempo</small><b data-copy="info-best-time">--:--</b></div>
                            <div><small>Victorias</small><b data-copy="info-wins">0</b></div><div><small>Casillas</small><b data-copy="info-cells">0</b></div>
                        </div>
                        <button type="button" class="btn btn-primary btn-glow" data-ms="close">▶ Volver al tablero</button>
                        <div class="ms-menu-row"><button type="button" class="btn btn-ghost" data-nav-open>☰ Navegación</button><a class="btn btn-ghost" href="#/library">🏠 Biblioteca</a></div>
                    </div></div>
                </div>`;
            this.timers = new Set();
        }

        byId(id) { return this.root.querySelector('#' + id); }

        later(fn, ms) {
            const id = setTimeout(() => { this.timers.delete(id); if (!this.destroyed) fn(); }, ms);
            this.timers.add(id);
            return id;
        }

        /** Sitio que hay para las casillas (sin el marco del tablero). */
        stageSize() {
            const st = this.byId('ms-stage'), wr = this.byId('board-wrapper'), cs = getComputedStyle(wr);
            const fx = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + parseFloat(cs.borderLeftWidth) + parseFloat(cs.borderRightWidth);
            const fy = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) + parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth);
            return { w: Math.max(80, st.clientWidth - fx), h: Math.max(80, st.clientHeight - fy) };
        }
        /** Las casillas más grandes con las que el tablero cabe entero: nunca hay que desplazarlo. */
        fitBoard() {
            if (this.destroyed || !this.boardEl || !this.byId('ms-stage').clientWidth) return;
            // Si a pantalla completa sobra alto (tableros cuadrados en vertical), se aprovecha: dificultades a la vista y poderes con nombre
            const el = this.root.querySelector('.minesweeper'), W = el.clientWidth, H = el.clientHeight;
            el.classList.toggle('roomy', isFull() && H > W && H - 120 - Math.min(W, 96 * this.cols) * Math.max(this.rows / this.cols, this.cols / this.rows) > 190);
            this.orientBoard();
            const { w, h } = this.stageSize(), dpr = window.devicePixelRatio || 1;
            const dc = this.rotated ? this.rows : this.cols, dr = this.rotated ? this.cols : this.rows;
            // En píxeles reales enteros, para que no queden rendijas entre casillas
            const size = Math.floor(Math.min(w / dc, h / dr, isFull() ? 96 : 66) * dpr) / dpr;
            this.cellSize = size;
            this.boardEl.style.setProperty('--cell-size', size + 'px');
            this.resizeFxCanvas();
        }

        // ── Menú de la casilla (táctil) ─────────────────────
        /** ¿Hay que preguntar antes de tocar esta casilla? Sólo en móvil o con el dedo, y si está tapada. */
        wantsPick(row, col) {
            return (isFull() || this.touch) && !this.gameOver && !this.flagMode && !this.activePower && !this.revealed[row][col] && !this.defused.has(row + ',' + col);
        }
        /** Abre, junto a la casilla, descubrir (arriba), bandera (al lado) y cancelar (en la esquina); hacia el otro lado si no caben. */
        openPick(row, col) {
            const again = this.pick && this.pick.row === row && this.pick.col === col;
            this.closePick();
            if (again) return;                               // tocar otra vez la misma casilla lo cierra
            const cell = this.getCellElement(row, col), el = this.byId('ms-pick'), box = this.root.querySelector('.minesweeper').getBoundingClientRect();
            const r = cell.getBoundingClientRect(), cx = r.left + r.width / 2 - box.left, cy = r.top + r.height / 2 - box.top;
            const flagged = this.flagged[row][col], B = 60, d = r.width / 2 + B / 2 + 5, dx = Math.max(d, 54) + 1;
            const sx = cx - dx - 26 < 0 ? 1 : -1, sy = cy - dx - 26 < 0 ? 1 : -1;
            const put = (k, x, y) => { const b = el.querySelector(`[data-pick=${k}]`); b.style.left = x + 'px'; b.style.top = y + 'px'; b.style.setProperty('--fx', cx - x + 'px'); b.style.setProperty('--fy', cy - y + 'px'); };
            // En las casillas pegadas al borde, el grupo entero se corre hacia dentro lo justo
            const ox = Nexus.util.clamp(cx, 33, box.width - 33) - cx, oy = Nexus.util.clamp(cy, 33, box.height - 33) - cy;
            put('dig', cx + ox, cy + sy * d + oy); put('flag', cx + sx * d + ox, cy + oy); put('close', cx + sx * dx + ox, cy + sy * dx + oy);
            el.querySelector('[data-pick=dig]').hidden = flagged;           // con bandera, primero hay que quitarla
            const fb = el.querySelector('[data-pick=flag]'); fb.classList.toggle('off', flagged); fb.setAttribute('aria-label', flagged ? 'Quitar la bandera' : 'Marcar como mina');
            cell.classList.add('picking');
            this.pick = { row, col, cell }; el.hidden = false;
            arcade.audio.play('click');
        }
        closePick() {
            if (!this.pick) return;
            this.pick.cell.classList.remove('picking'); this.pick = null; this.byId('ms-pick').hidden = true;
        }

        // ── Barra y menú del móvil ──────────────────────────
        syncTop() {
            const set = (k, v) => { const e = this.root.querySelector(`[data-top="${k}"]`); if (e && e.textContent !== String(v)) e.textContent = v; };
            set('mines', this.mineCount - this.flagsPlaced); set('time', this.formatTime(this.timer)); set('score', this.score.toLocaleString('es-ES'));
        }
        toggleMenu(on) {
            const m = this.byId('ms-menu'); if (!m) return;
            m.hidden = on === undefined ? !m.hidden : !on;
            if (!m.hidden) for (const e of m.querySelectorAll('[data-copy]')) e.textContent = this.byId(e.dataset.copy).textContent;
        }
        askNewGame() {
            this.closePick();
            if (this.firstClick || this.gameOver) { this.newGame(); return; }
            Nexus.ui.modal.confirm({ title: '¿Empezar de nuevo?', message: 'Se perderá la partida en curso.', confirmLabel: 'Empezar', icon: '💣' }).then(ok => { if (ok && !this.destroyed) this.newGame(); });
        }

        /** Récords del usuario en el panel derecho. */
        updateRecords() {
            // Récords de la dificultad elegida (antes se mezclaban todas: un 0:20 en Recluta salía en Pesadilla)
            const gs = arcade.modeStats('minesweeper', this.currentDifficulty);
            const set = (id, v) => { const el = this.byId(id); if (el) el.textContent = v; };
            set('info-best-score', (gs.bestScore || 0).toLocaleString('es-ES'));
            set('info-best-time', gs.bestTime !== null && gs.bestTime !== undefined ? this.formatTime(gs.bestTime) : '--:--');
            set('info-streak', gs.bestStreak || 0);
            set('info-wins', gs.wins || 0);
        }

        destroy() {
            this.destroyed = true;
            this.stopTimer();
            if (this.comboTimer) clearTimeout(this.comboTimer);
            document.removeEventListener('keydown', this.onKeyDown);
            document.removeEventListener('pointerdown', this.onPointer, true);
            window.removeEventListener('resize', this.onLayout);
            if (this.unsubLayout) this.unsubLayout();
            if (this.unsubProgress) this.unsubProgress();
            this.timers.forEach(clearTimeout); this.timers.clear();
            if (this.resultModal) this.resultModal.close();
            this.particles = [];
        }
    }

    const plugin = definePlugin({ minesweeper: (root) => new MinesweeperGame(root) });
    return plugin;
})();
