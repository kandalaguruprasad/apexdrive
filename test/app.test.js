// Opens the real app with a temporary folder and another port: an installed copy is not touched.
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'app-test-'));
app.setPath('userData', dir);
// Stands in for the Windows startup list. Like Windows, it only says "on" for the arguments it was made with.
let startup = null;
app.setLoginItemSettings = ({ openAtLogin, args = [] }) => { startup = openAtLogin ? args.join(' ') : null; };
app.getLoginItemSettings = ({ args = [] } = {}) => ({ openAtLogin: startup === args.join(' ') });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, f) => { for (let i = 0; i < 100; i++) { const v = await f(); if (v) return v; await sleep(100); } throw new Error('waited too long for: ' + what); };
let pass = 0, fail = 0;
const ok = async (name, f) => { try { await f(); pass++; console.log('PASS', name); } catch (e) { fail++; console.log('FAIL', name, '->', e.message); } };
const end = () => { console.log(fail ? `${fail} FAILED, ${pass} passed` : `ALL ${pass} PASSED`); app.exit(fail ? 1 : 0); };
setTimeout(() => { console.log('FAIL the test took too long'); app.exit(1); }, 60000);

const { Bridge, MAGIC } = require('../bridge'), dgram = require('dgram'), start = Bridge.prototype.start;
// Listens on a test port, and also reports a busy port, to see that the message stays visible.
Bridge.prototype.start = async function () { await start.call(this, 27993); throw Object.assign(new Error('busy'), { code: 'EADDRINUSE' }); };
require('../main.js');

app.whenReady().then(async () => {
  const win = await until('the window', () => BrowserWindow.getAllWindows().find((w) => !w.webContents.isLoading() && w.webContents.getURL()));
  const js = (code) => win.webContents.executeJavaScript(code, true), text = (id) => js(`document.getElementById('${id}').textContent`);
  const code = await until('the pairing code', async () => { const c = await text('pin'); return /^\d{6}$/.test(c) && c; });

  await ok('the window shows a QR code and waits for a phone', async () => { assert.strictEqual(await text('title'), 'Waiting for phone'); assert.ok(await js("document.getElementById('qr').src.startsWith('data:image/png')")); });
  await ok('switching the controller off and on works, and the port message stays', async () => {
    for (let i = 0; i < 2; i++) { await js("document.getElementById('mM').click()"); await until('monitor', async () => /^Monitor only/.test(await text('modeNote'))); await js("document.getElementById('mC').click()"); await until('controller', async () => !/^Monitor only/.test(await text('modeNote'))); }
    const warn = await text('warn'); assert.match(warn, /already in use/); assert.doesNotMatch(warn, /Duplicate/);
  });
  await ok('steering and pedals from a phone are shown live, and stop when it is gone', async () => {
    await js("document.getElementById('mM').click()"); // no controller while testing
    const phone = dgram.createSocket('udp4'); let seq = 0;
    const timer = setInterval(() => { const b = Buffer.alloc(28); b.writeUInt32LE(MAGIC, 0); b.writeUInt32LE(+code, 4); b.writeUInt32LE(++seq, 8); b.writeFloatLE(-0.5, 12); b.writeFloatLE(0.7, 16); phone.send(b, 27993, '127.0.0.1'); }, 10);
    await until('live values', async () => (await text('title')) === 'Connected' && (await text('steerv')) === '-50%' && (await text('gasv')) === '70%');
    clearInterval(timer); phone.close(); await until('neutral', async () => (await text('title')) === 'Waiting for phone' && (await text('gasv')) === '0%');
  });
  await ok('"Start with Windows" shows what is really set', async () => {
    await js("document.getElementById('auto').click()"); await sleep(400); assert.strictEqual(startup, '--hidden'); assert.strictEqual(await js("document.getElementById('auto').checked"), true);
    await js("document.getElementById('auto').click()"); await sleep(400); assert.strictEqual(startup, null); assert.strictEqual(await js("document.getElementById('auto').checked"), false);
  });
  await ok('"New code" makes another code', async () => { await js("document.getElementById('newcode').click()"); await until('a new code', async () => (await text('pin')) !== code); });
  await ok('the window cannot open a web page', async () => { await js("location.href = 'https://example.com/'; 0"); await sleep(500); assert.match(win.webContents.getURL(), /^file:/); });
  end();
});
