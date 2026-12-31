// Integration tests: real UDP sockets, plus an end-to-end check through the real ViGEm driver read back via XInput.
const dgram = require('dgram'), assert = require('assert');
const { Bridge, parse, newer, MAGIC, ACK_MAGIC } = require('../bridge');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = async (n, f) => { try { await f(); pass++; console.log('PASS', n); } catch (e) { fail++; console.log('FAIL', n, '->', e.message); } };

const CODE = 123456;
const pkt = (seq, s = 0, g = 0, b = 0, f = 0, code = CODE, magic = MAGIC) => {
  const x = Buffer.alloc(28); x.writeUInt32LE(magic, 0); x.writeUInt32LE(code, 4); x.writeUInt32LE(seq >>> 0, 8);
  x.writeFloatLE(s, 12); x.writeFloatLE(g, 16); x.writeFloatLE(b, 20); x.writeUInt32LE(f, 24); return x;
};

(async () => {
  const applied = [];
  const bridge = new Bridge({ code: CODE, backend: { apply: (s) => applied.push(s), close() {} } });
  await bridge.start(27991);
  const phone = dgram.createSocket('udp4'); const acks = [];
  phone.on('message', (m) => acks.push(m)); phone.bind(0);
  const send = (b) => new Promise((r) => phone.send(b, 27991, '127.0.0.1', r));

  await ok('parse validates size, magic, code, ranges, flags, NaN', () => {
    assert.ok(parse(pkt(1, 0.5, 1, 0, 63), CODE));
    for (const bad of [pkt(1, 0, 0, 0, 0, 999), pkt(1, 0, 0, 0, 0, CODE, 1), pkt(1, 1.5), pkt(1, 0, -0.1), pkt(1, 0, 0, 2), pkt(1, 0, 0, 0, 64), pkt(1, NaN), Buffer.alloc(27)]) assert.strictEqual(parse(bad, CODE), null);
  });
  await ok('sequence comparison handles wrap-around', () => { assert.ok(newer(2, 1)); assert.ok(!newer(1, 2)); assert.ok(!newer(5, 5)); assert.ok(newer(0, 0xffffffff)); });
  await ok('valid packet is applied and ACKed with the code', async () => {
    await send(pkt(1, -0.5, 0.25, 0.75, 5)); await sleep(80);
    const last = applied[applied.length - 1]; assert.ok(Math.abs(last.steer + 0.5) < 1e-6 && Math.abs(last.gas - 0.25) < 1e-6 && Math.abs(last.brake - 0.75) < 1e-6 && last.buttons === 5);
    assert.strictEqual(acks.length, 1); assert.strictEqual(acks[0].readUInt32LE(0), ACK_MAGIC); assert.strictEqual(acks[0].readUInt32LE(4), CODE);
  });
  await ok('old / duplicate / malformed / wrong-code packets are ignored', async () => {
    const n = applied.length; await send(pkt(1, 1)); await send(pkt(0, 1)); await send(Buffer.from('junk')); await send(pkt(9, 1, 0, 0, 0, 111111)); await sleep(80);
    assert.strictEqual(applied.length, n);
  });
  await ok('a second sender cannot hijack an active session', async () => {
    const other = dgram.createSocket('udp4'); other.bind(0);
    await send(pkt(2, 0.1)); await sleep(40); const n = applied.length; // the first phone is active right now (a session expires after 250 ms)
    await new Promise((r) => other.send(pkt(50, 1), 27991, '127.0.0.1', r)); await sleep(80); other.close(); assert.strictEqual(applied.length, n);
  });
  await ok('neutral after 250 ms without packets', async () => {
    await send(pkt(3, 0.9, 1, 0, 1)); await sleep(60); assert.strictEqual(bridge.connected, true);
    await sleep(450); assert.strictEqual(bridge.connected, false); assert.deepStrictEqual(applied[applied.length - 1], { steer: 0, gas: 0, brake: 0, buttons: 0 });
  });
  await ok('120 Hz stream with sequence wrap is accepted', async () => {
    const n = applied.length; let seq = 0xfffffff0;
    for (let i = 0; i < 40; i++) { await send(pkt(seq++, Math.sin(i / 5), 0.5, 0, 0)); await sleep(8); }
    assert.ok(applied.length - n >= 35, 'applied ' + (applied.length - n));
  });
  phone.close(); bridge.stop();

  if (process.env.CI) console.log('SKIP END-TO-END: needs the ViGEmBus driver, which the build server does not have');
  else await ok('END-TO-END: real ViGEm virtual Xbox controller is seen by XInput', async () => {
    const { Gamepad } = require('../vigem'); const koffi = require('koffi');
    const xinput = koffi.load('xinput1_4.dll');
    const STATE = koffi.struct('XINPUT_STATE', { packet: 'uint32', wButtons: 'uint16', lt: 'uint8', rt: 'uint8', lx: 'int16', ly: 'int16', rx: 'int16', ry: 'int16' });
    const get = xinput.func('uint32 XInputGetState(uint32 idx, _Out_ XINPUT_STATE *s)');
    const pad = new Gamepad();
    try {
      pad.apply({ steer: 0.5, gas: 1, brake: 0.2, buttons: 0b000101 }); await sleep(400);
      let found = null;
      for (let i = 0; i < 4; i++) { const s = {}; if (get(i, s) === 0 && s.rt === 255) { found = s; break; } }
      assert.ok(found, 'no XInput pad reports the values we sent');
      assert.ok(Math.abs(found.lx - 16384) <= 2, 'steer lx=' + found.lx); assert.strictEqual(found.lt, 51);
      assert.strictEqual(found.wButtons & 0x1300, 0x1100, 'buttons LB + A expected, got 0x' + found.wButtons.toString(16));
    } finally { pad.close(); }
  });
  if (!process.env.CI) await ok('the controller can be switched off and on again', () => {
    const { Gamepad } = require('../vigem');
    for (let i = 0; i < 3; i++) new Gamepad().close();
  });
  console.log(fail ? `${fail} FAILED, ${pass} passed` : `ALL ${pass} PASSED`); process.exit(fail ? 1 : 0);
})();
