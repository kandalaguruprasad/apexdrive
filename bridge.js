// ApexDrive UDP receiver (wire-compatible with bridge.py v0.2).
// Packet (28 bytes, little endian): magic u32 0x41505831, pairing code u32, sequence u32, steer f32, throttle f32, brake f32, buttons u32
// ACK (8 bytes): 0x41505841, code
const dgram = require('dgram');
const { EventEmitter } = require('events');

const MAGIC = 0x41505831, ACK_MAGIC = 0x41505841, PORT = 27990, TIMEOUT_MS = 250, SIZE = 28;
const NEUTRAL = Object.freeze({ steer: 0, gas: 0, brake: 0, buttons: 0 });

function parse(buf, code) {
  if (buf.length !== SIZE) return null;
  if (buf.readUInt32LE(0) !== MAGIC || buf.readUInt32LE(4) !== code) return null;
  const seq = buf.readUInt32LE(8);
  const steer = buf.readFloatLE(12), gas = buf.readFloatLE(16), brake = buf.readFloatLE(20), buttons = buf.readUInt32LE(24);
  if (![steer, gas, brake].every(Number.isFinite)) return null;
  if (steer < -1 || steer > 1 || gas < 0 || gas > 1 || brake < 0 || brake > 1 || (buttons & ~63) !== 0) return null;
  return { seq, state: { steer, gas, brake, buttons } };
}
const newer = (a, b) => { const d = (a - b) >>> 0; return d > 0 && d < 0x80000000; };

class Session {
  constructor(code) { this.code = code; this.peer = null; this.seq = null; this.last = -1e9; }
  accept(buf, peer, now) {
    const p = parse(buf, this.code);
    if (!p) return null;
    if (now - this.last > TIMEOUT_MS) { this.peer = null; this.seq = null; }
    if (this.peer !== null && peer !== this.peer) return null;
    if (this.seq !== null && !newer(p.seq, this.seq)) return null;
    this.peer = peer; this.seq = p.seq; this.last = now;
    return p.state;
  }
}

class Bridge extends EventEmitter {
  /** @param {{code:number, backend:{apply:Function,close?:Function}|null}} o  backend null = monitor only */
  constructor({ code, backend = null }) {
    super();
    this.code = code; this.backend = backend; this.session = new Session(code);
    this.state = NEUTRAL; this.connected = false; this.count = 0; this.hz = 0; this.windowStart = Date.now();
  }

  start(port = PORT) {
    return new Promise((resolve, reject) => {
      this.sock = dgram.createSocket('udp4');
      this.sock.once('error', reject);
      this.sock.on('message', (msg, rinfo) => this._onPacket(msg, rinfo));
      this.sock.bind(port, '0.0.0.0', () => {
        this.sock.removeListener('error', reject);
        this.sock.on('error', (e) => this.emit('error', e));
        // watchdog: neutral after 250 ms without a valid packet, plus a UI tick every 100 ms
        this.timer = setInterval(() => this._tick(), 25);
        this.lastEmit = 0;
        resolve();
      });
    });
  }

  setCode(code) { this.code = code; this.session = new Session(code); this._neutral(); }
  setBackend(b) { if (this.backend && this.backend.close) { try { this.backend.close(); } catch {} } this.backend = b; if (b) try { b.apply(this.state); } catch {} }

  _apply(s) { if (this.backend) { try { this.backend.apply(s); } catch (e) { this.emit('error', e); } } }
  _neutral() { this.state = NEUTRAL; this.connected = false; this._apply(NEUTRAL); }

  _onPacket(msg, rinfo) {
    const now = Date.now();
    const st = this.session.accept(msg, rinfo.address + ':' + rinfo.port, now);
    if (!st) return;
    this.state = st; this.connected = true; this.count++; this._apply(st);
    const ack = Buffer.alloc(8); ack.writeUInt32LE(ACK_MAGIC, 0); ack.writeUInt32LE(this.code, 4);
    this.sock.send(ack, rinfo.port, rinfo.address);
  }

  _tick() {
    const now = Date.now();
    if (this.connected && now - this.session.last > TIMEOUT_MS) this._neutral();
    if (now - this.windowStart >= 1000) { this.hz = this.count / ((now - this.windowStart) / 1000); this.count = 0; this.windowStart = now; }
    if (now - this.lastEmit >= 100) {
      this.lastEmit = now;
      this.emit('state', { ...this.state, connected: this.connected, hz: this.connected ? this.hz : 0, peer: this.connected ? this.session.peer : '' });
    }
  }

  stop() {
    clearInterval(this.timer);
    this._neutral();
    try { this.sock && this.sock.close(); } catch {}
    if (this.backend && this.backend.close) { try { this.backend.close(); } catch {} }
  }
}

module.exports = { Bridge, Session, parse, newer, MAGIC, ACK_MAGIC, PORT, SIZE };
