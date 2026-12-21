// Retransmisor del multijugador para las pruebas: ejecuta la clase NexusRelay real de backend/worker.js en Node,
// con un adaptador mínimo de WebSocket y de la API de hibernación de los Durable Objects (sin dependencias).
// Uso: node tests/relay_test_server.mjs [puerto]   → ws://localhost:<puerto>/rt   (por defecto 18840)
import http from 'node:http';
import crypto from 'node:crypto';
import { NexusRelay } from '../backend/worker.js';

const PORT = Number(process.argv[2] || process.env.PORT || 18840);
const sockets = new Set();
const store = new Map();
const ctx = {
    acceptWebSocket(ws) { sockets.add(ws); },
    getWebSockets() { return [...sockets].filter(s => s.open); },
    storage: {
        async list({ prefix }) { return new Map([...store].filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k, structuredClone(v)])); },
        async put(k, v) { store.set(k, structuredClone(v)); },
        async delete(k) { return store.delete(k); }
    }
};
let relay = new NexusRelay(ctx, {});
let stats = { messages: 0 };

function frame(text) {
    const data = Buffer.from(text), len = data.length;
    let head;
    if (len < 126) head = Buffer.from([0x81, len]);
    else if (len < 65536) head = Buffer.from([0x81, 126, len >> 8, len & 255]);
    else { head = Buffer.alloc(10); head[0] = 0x81; head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2); }
    return Buffer.concat([head, data]);
}

class Sock {
    constructor(sock) { this.sock = sock; this.open = true; this.att = null; this.buf = Buffer.alloc(0); this.queue = Promise.resolve(); }
    serializeAttachment(v) { this.att = structuredClone(v); }
    deserializeAttachment() { return this.att ? structuredClone(this.att) : null; }
    send(text) { if (!this.open) throw new Error('cerrado'); this.sock.write(frame(text)); }
    close(code = 1000) { if (!this.open) return; this.open = false; try { this.sock.end(Buffer.from([0x88, 2, code >> 8, code & 255])); } catch (_) { /* noop */ } }
}

const server = http.createServer((req, res) => {
    if (req.url === '/stats') { res.end(JSON.stringify({ clients: ctx.getWebSockets().length, retained: [...store.keys()], ...stats })); return; }
    if (req.url === '/hibernate') { relay = new NexusRelay(ctx, {}); res.end('ok'); return; }   // simula que el objeto se duerme
    res.writeHead(426); res.end('WebSocket only');
});
server.on('upgrade', (req, sock) => {
    if (!req.url.startsWith('/rt')) { sock.destroy(); return; }
    const accept = crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    sock.setNoDelay(true);
    const ws = new Sock(sock);
    relay.accept(ws);
    const run = (fn) => { ws.queue = ws.queue.then(fn).catch(e => console.error('[relay]', e)); };
    const gone = () => { if (ws.goneDone) return; ws.goneDone = true; ws.open = false; sockets.delete(ws); run(() => relay.webSocketClose(ws, 1006)); };
    sock.on('data', (chunk) => {
        ws.buf = Buffer.concat([ws.buf, chunk]);
        for (;;) {
            const b = ws.buf; if (b.length < 2) return;
            const op = b[0] & 15, masked = b[1] & 128; let len = b[1] & 127, p = 2;
            if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); p = 4; }
            else if (len === 127) { if (b.length < 10) return; len = Number(b.readBigUInt64BE(2)); p = 10; }
            const mask = masked ? b.subarray(p, p + 4) : null; if (masked) p += 4;
            if (b.length < p + len) return;
            const data = Buffer.from(b.subarray(p, p + len));
            if (mask) for (let i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
            ws.buf = b.subarray(p + len);
            if (op === 8) { ws.goneDone = true; ws.open = false; sockets.delete(ws); run(() => relay.webSocketClose(ws, 1000)); try { sock.end(); } catch (_) { /* noop */ } return; }
            if (op === 9) { sock.write(Buffer.concat([Buffer.from([0x8A, data.length]), data])); continue; }
            if (op === 1) { stats.messages++; const text = data.toString(); run(() => relay.webSocketMessage(ws, text)); }
        }
    });
    sock.on('close', gone); sock.on('error', gone);
});
server.listen(PORT, () => console.log('Retransmisor de pruebas en ws://localhost:' + PORT + '/rt'));
