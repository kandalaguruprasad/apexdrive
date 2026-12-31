// Installs the phone app on an Android emulator, pairs it by hand with the real PC code and presses the throttle.
// Usage: node test/phone.test.js <file.apk>   (needs adb and ONE running emulator)
const { execFile, execFileSync } = require('child_process'), assert = require('assert');
const { Bridge } = require('../bridge');

const APK = process.argv[2], CODE = 246810, PKG = 'com.apexdrive.controller';
const adb = (...a) => execFileSync('adb', ['-e', ...a], { encoding: 'utf8', timeout: 120000 }); // -e: only ever an emulator, never a real phone
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, f) => { for (let i = 0; i < 40; i++) { const v = await f(); if (v) return v; await sleep(500); } throw new Error('waited too long for: ' + what); };
const find = (text) => { // the middle of a text on the phone's screen
  try { adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml'); } catch { return null; }
  const m = adb('shell', 'cat', '/sdcard/ui.xml').match(new RegExp(`text="${text}"[^>]*bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]"`, 'i'));
  return m && [(+m[1] + +m[3]) >> 1, (+m[2] + +m[4]) >> 1].map(String);
};
const tap = async (text) => adb('shell', 'input', 'tap', ...await until(text, () => find(text)));

(async () => {
  const seen = []; const bridge = new Bridge({ code: CODE, backend: { apply: (s) => seen.push(s), close() {} } });
  await bridge.start();
  adb('shell', 'settings', 'put', 'secure', 'immersive_mode_confirmations', 'confirmed');
  adb('shell', 'settings', 'put', 'secure', 'show_ime_with_hard_keyboard', '0');
  adb('install', '-r', APK); console.log('PASS the phone app installs');

  adb('shell', 'am', 'start', '-W', '-n', PKG + '/.Main');
  await tap('Enter IP and code manually');
  await tap('PC IPv4 address'); adb('shell', 'input', 'text', '10.0.2.2'); // the emulator's name for this computer
  await tap('Six-digit pairing code'); adb('shell', 'input', 'text', String(CODE));
  await tap('Connect');
  await until('the first message from the phone', () => bridge.connected); console.log('PASS the phone app pairs with the PC code');
  await sleep(1500); assert.ok(bridge.connected && bridge.hz > 30, 'too few messages: ' + bridge.hz); console.log('PASS messages keep coming, ' + Math.round(bridge.hz) + ' per second');

  const [w, h] = adb('shell', 'wm', 'size').match(/(\d+)x(\d+)/).slice(1).map(Number).sort((a, b) => b - a); // landscape
  const x = String(Math.round(w * 716 / 800)), y = String(Math.round(h * 190 / 360)); seen.length = 0;
  // Hold the throttle. This one must not block: the messages arrive while it is held.
  const hold = new Promise((ok, no) => execFile('adb', ['-e', 'shell', 'input', 'swipe', x, y, x, y, '2500'], (e) => (e ? no(e) : ok())));
  await hold;
  const most = Math.max(...seen.map((s) => s.gas)); assert.ok(most > 0.5 && most <= 1, 'throttle: ' + most); assert.ok(seen.every((s) => s.brake === 0), 'the brake moved');
  await until('the throttle to go back', () => bridge.state.gas === 0); console.log('PASS the throttle arrives (' + Math.round(most * 100) + '%) and goes back to zero');

  adb('shell', 'am', 'force-stop', PKG);
  await until('neutral', () => !bridge.connected); assert.deepStrictEqual(bridge.state, { steer: 0, gas: 0, brake: 0, buttons: 0 }); console.log('PASS neutral after the phone app stops');
  bridge.stop(); console.log('ALL 5 PASSED'); process.exit(0);
})().catch((e) => { console.log('::error::FAIL ' + String(e.message || e).replace(/\r?\n/g, ' ').slice(0, 900)); process.exit(1); });
