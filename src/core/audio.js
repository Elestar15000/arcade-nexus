/* ============================================================
   NEXUS ARCADE · core/audio.js
   Efectos de sonido sintetizados con Web Audio (sin archivos).
   Respeta los ajustes del usuario (sonido on/off y volumen).
   ============================================================ */
import { Nexus } from './namespace.js';
(function () {
    'use strict';

    let ctx = null;

    function getCtx() {
        if (ctx) return ctx;
        try { ctx = new (window.AudioContext || window.webkitAudioContext)(); }
        catch (e) { ctx = null; }
        return ctx;
    }

    function enabled() {
        const s = Nexus.services.settings;
        return !s || s.get('sound');
    }
    function master() {
        const s = Nexus.services.settings;
        return s ? s.get('volume') : 0.6;
    }

    function tone(freq, duration, type = 'sine', volume = 0.08, delay = 0) {
        if (!enabled()) return;
        const c = getCtx();
        if (!c) return;
        try {
            if (c.state === 'suspended') c.resume();
            const t0 = c.currentTime + delay;
            const osc = c.createOscillator();
            const gain = c.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, t0);
            const v = Math.max(0.0002, volume * master() * 1.6);
            gain.gain.setValueAtTime(v, t0);
            gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
            osc.connect(gain); gain.connect(c.destination);
            osc.start(t0); osc.stop(t0 + duration);
        } catch (e) { /* el sonido nunca debe romper el juego */ }
    }

    function noise(volume, duration) {
        if (!enabled()) return;
        const c = getCtx();
        if (!c) return;
        try {
            if (c.state === 'suspended') c.resume();
            const size = Math.floor(c.sampleRate * duration);
            const buffer = c.createBuffer(1, size, c.sampleRate);
            const data = buffer.getChannelData(0);
            for (let i = 0; i < size; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / size);
            const src = c.createBufferSource();
            src.buffer = buffer;
            const gain = c.createGain();
            const v = Math.max(0.0002, volume * master() * 1.6);
            gain.gain.setValueAtTime(v, c.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + duration);
            src.connect(gain); gain.connect(c.destination);
            src.start();
        } catch (e) { /* idem */ }
    }

    const SOUNDS = {
        click:          () => tone(520, 0.05, 'triangle', 0.05),
        key:            () => tone(420, 0.04, 'triangle', 0.05),
        reveal:         () => tone(500, 0.08, 'sine', 0.06),
        flag:           () => tone(600, 0.1, 'triangle', 0.08),
        combo:          (n = 2) => tone(400 + Math.min(n, 20) * 50, 0.12, 'sine', 0.07),
        explosion:      () => noise(0.15, 0.3),
        win:            () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.2, 'sine', 0.1, i * 0.12)),
        lose:           () => [392, 330, 262].forEach((f, i) => tone(f, 0.25, 'triangle', 0.09, i * 0.16)),
        powerActivate:  () => { tone(400, 0.15, 'sine', 0.06); tone(700, 0.15, 'sine', 0.06, 0.08); },
        powerUse:       () => tone(900, 0.15, 'square', 0.05),
        orbCollect:     () => { tone(1200, 0.08, 'sine', 0.06); tone(1600, 0.08, 'sine', 0.06, 0.07); },
        flip:           () => tone(330, 0.07, 'triangle', 0.06),
        correct:        () => tone(660, 0.1, 'sine', 0.07),
        error:          () => { tone(180, 0.12, 'sawtooth', 0.05); tone(150, 0.15, 'sawtooth', 0.05, 0.1); },
        achievement:    () => [659, 880, 1175].forEach((f, i) => tone(f, 0.18, 'sine', 0.09, i * 0.1)),
        tdPop:          () => tone(760 + Math.random() * 240, 0.04, 'sine', 0.035),
        tdBoom:         () => noise(0.1, 0.14),
        tdSniper:       () => tone(240, 0.09, 'square', 0.04),
        tdPlace:        () => { tone(330, 0.07, 'triangle', 0.07); tone(500, 0.09, 'triangle', 0.07, 0.06); },
        tdUpgrade:      () => { tone(520, 0.08, 'sine', 0.07); tone(780, 0.12, 'sine', 0.07, 0.07); },
        tdSell:         () => tone(300, 0.12, 'triangle', 0.06),
        tdLeak:         () => tone(150, 0.2, 'sawtooth', 0.06),
        tdRound:        () => { tone(440, 0.08, 'triangle', 0.06); tone(660, 0.1, 'triangle', 0.06, 0.07); },
        tdRoundEnd:     () => tone(880, 0.12, 'sine', 0.05),
        pongHit:        (r = 1) => { tone(300 + Math.min(r, 4) * 110, 0.07, 'square', 0.045); tone(150 + Math.min(r, 4) * 55, 0.06, 'sine', 0.06); },
        pongWall:       () => tone(210, 0.05, 'triangle', 0.045),
        pongTurbo:      () => { noise(0.18, 0.18); tone(880, 0.16, 'sawtooth', 0.05); tone(1320, 0.2, 'square', 0.035, 0.04); },
        pongGoal:       () => [523, 784, 1047].forEach((f, i) => tone(f, 0.14, 'triangle', 0.08, i * 0.07)),
        pongMiss:       () => { tone(260, 0.18, 'sawtooth', 0.05); tone(180, 0.24, 'sawtooth', 0.05, 0.09); },
        pongBeep:       (go) => tone(go ? 988 : 523, go ? 0.25 : 0.12, 'square', 0.05),
        chessMove:      () => { tone(260, 0.05, 'triangle', 0.07); noise(0.03, 0.03); },
        chessCapture:   () => { tone(180, 0.08, 'square', 0.05); noise(0.09, 0.07); },
        chessCastle:    () => { tone(260, 0.05, 'triangle', 0.07); tone(300, 0.05, 'triangle', 0.07, 0.09); },
        chessCheck:     () => { tone(660, 0.09, 'square', 0.05); tone(880, 0.12, 'square', 0.045, 0.08); },
        bsFire:         () => { noise(0.12, 0.08); tone(140, 0.12, 'sawtooth', 0.04); },
        bsSplash:       () => { noise(0.05, 0.35); tone(320, 0.2, 'sine', 0.04, 0.05); },
        bsHit:          () => { noise(0.22, 0.3); tone(90, 0.3, 'sawtooth', 0.06); },
        bsSunk:         () => { noise(0.25, 0.6); [196, 147, 110].forEach((f, i) => tone(f, 0.3, 'sawtooth', 0.05, i * 0.14)); },
        biCue:          (p = 0.5) => { tone(180 + p * 120, 0.05, 'triangle', 0.05 + p * 0.05); noise(0.03 + p * 0.06, 0.04); },
        biClack:        (v = 0.5) => { tone(1500 + v * 900, 0.025, 'square', 0.015 + v * 0.05); tone(900, 0.03, 'triangle', 0.02 + v * 0.04); },
        biRail:         () => tone(120, 0.06, 'sine', 0.06),
        biPocket:       () => { tone(140, 0.12, 'sine', 0.08); tone(95, 0.18, 'triangle', 0.06, 0.06); },
        fbKick:         (v = 0.5) => { tone(220 + v * 180, 0.05, 'square', 0.03 + v * 0.06); noise(0.03 + v * 0.05, 0.03 + v * 0.05); },
        fbTouch:        (v = 0.3) => tone(520 + v * 300, 0.03, 'triangle', 0.02 + v * 0.04),
        fbWall:         (v = 0.4) => { tone(160, 0.05, 'sine', 0.04 + v * 0.05); noise(0.02, 0.02 + v * 0.03); },
        fbServe:        () => { tone(700, 0.04, 'triangle', 0.04); tone(520, 0.05, 'triangle', 0.04, 0.09); },
        dmMove:         () => { tone(300, 0.05, 'triangle', 0.08); noise(0.025, 0.03); },
        dmCapture:      () => { tone(210, 0.07, 'square', 0.05); noise(0.07, 0.06); },
        dmCrown:        () => { tone(660, 0.08, 'triangle', 0.07); tone(880, 0.1, 'triangle', 0.07, 0.08); tone(1320, 0.14, 'triangle', 0.06, 0.16); },
        bwRoll:         (v = 0.5) => { for (let i = 0; i < 6; i++) tone(70 + v * 30 + (i % 2) * 8, 0.22, 'sine', 0.05, i * 0.2); noise(0.6 + v * 0.4, 0.025); },
        bwPin:          (v = 0.5) => { noise(0.08 + v * 0.1, 0.05 + v * 0.1); tone(520 + v * 500, 0.05, 'triangle', 0.03 + v * 0.05); tone(260 + v * 200, 0.07, 'square', 0.015 + v * 0.03, 0.02); },
        bwStrike:       () => { noise(0.4, 0.12); [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.16, 'triangle', 0.08, 0.15 + i * 0.09)); },
        bwGutter:       () => { tone(110, 0.5, 'sine', 0.06); tone(82, 0.6, 'sine', 0.05, 0.1); },
        cpFlick:        (v = 0.5) => { tone(260 + v * 180, 0.05, 'triangle', 0.06 + v * 0.04); noise(0.03, 0.03 + v * 0.03); },
        cpKick:         (v = 0.5) => { tone(170 + v * 120, 0.07, 'sine', 0.08 + v * 0.06); noise(0.04, 0.04 + v * 0.04); },
        cpClack:        (v = 0.5) => { tone(700 + v * 500, 0.03, 'square', 0.02 + v * 0.04); },
        cpWall:         () => { tone(110, 0.07, 'sine', 0.06); noise(0.03, 0.03); },
        cpMagnet:       (n = 1) => { tone(520 + n * 130, 0.06, 'triangle', 0.08); tone(780 + n * 195, 0.14, 'sine', 0.07, 0.05); noise(0.03, 0.05); },
        cpWhistle:      () => { tone(2350, 0.18, 'sine', 0.06); tone(2480, 0.18, 'sine', 0.04); tone(2350, 0.32, 'sine', 0.06, 0.24); tone(2480, 0.32, 'sine', 0.04, 0.24); },
        ppHit:          (v = 0.5) => { tone(900 + v * 500, 0.03, 'triangle', 0.05 + v * 0.05); tone(420 + v * 200, 0.04, 'sine', 0.04); },
        ppBounce:       () => tone(1250, 0.025, 'sine', 0.045),
        ppNet:          () => { noise(0.06, 0.05); tone(220, 0.06, 'triangle', 0.03); },
        ppPoint:        () => [659, 880, 1175].forEach((f, i) => tone(f, 0.12, 'triangle', 0.07, i * 0.06)),
        vbHit:          (v = 0.3) => { tone(210 + v * 170, 0.08, 'sine', 0.13); tone(430 + v * 260, 0.035, 'triangle', 0.06); noise(0.025, 0.05); },
        vbSmash:        () => { noise(0.09, 0.16); tone(150, 0.16, 'sine', 0.17); tone(620, 0.05, 'square', 0.045); },
        vbJump:         () => { tone(300, 0.05, 'sine', 0.035); tone(430, 0.06, 'sine', 0.03, 0.04); },
        vbToss:         () => tone(360, 0.07, 'triangle', 0.05),
        vbNet:          () => { noise(0.07, 0.05); tone(190, 0.08, 'triangle', 0.045); },
        vbWall:         () => { noise(0.04, 0.035); tone(260, 0.05, 'triangle', 0.035); },
        vbSand:         () => { noise(0.24, 0.13); tone(95, 0.14, 'sine', 0.11); },
        vbWhistle:      () => { tone(2250, 0.2, 'sine', 0.045); tone(2390, 0.2, 'sine', 0.03); },
        vbPoint:        () => [587, 784, 1047].forEach((f, i) => tone(f, 0.13, 'triangle', 0.075, 0.12 + i * 0.07)),
        vbLose:         () => [392, 311].forEach((f, i) => tone(f, 0.16, 'triangle', 0.06, 0.12 + i * 0.11)),
        fbGoal:         () => { noise(0.45, 0.08); [392, 523, 659, 784].forEach((f, i) => tone(f, 0.18, 'triangle', 0.08, 0.05 + i * 0.08)); },
        paDice:         () => { for (let i = 0; i < 5; i++) { tone(300 + Math.random() * 500, 0.03, 'square', 0.035, i * 0.06); } noise(0.05, 0.05); },
        paMove:         () => tone(660, 0.05, 'triangle', 0.05),
        paStep:         () => tone(820, 0.025, 'triangle', 0.025),
        paCapture:      () => { tone(392, 0.09, 'square', 0.06); tone(523, 0.09, 'square', 0.06, 0.08); tone(784, 0.16, 'triangle', 0.07, 0.16); },
        paCaptured:     () => { tone(330, 0.12, 'sawtooth', 0.05); tone(220, 0.22, 'sawtooth', 0.05, 0.1); },
        paHome:         () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.12, 'triangle', 0.07, i * 0.07)); },
        levelup:        () => [523, 659, 784, 988, 1175].forEach((f, i) => tone(f, 0.16, 'triangle', 0.09, i * 0.09))
    };

    Nexus.audio = {
        play(name, arg) {
            const fn = SOUNDS[name];
            if (fn) fn(arg);
        }
    };

    // Los navegadores exigen un gesto del usuario antes de arrancar el audio
    document.addEventListener('pointerdown', () => { getCtx(); }, { once: true, passive: true });
})();
