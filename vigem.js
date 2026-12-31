// Virtual Xbox 360 controller through ViGEmBus (ViGEmClient.dll, same library the old Python vgamepad used).
const koffi = require('koffi');
const path = require('path');
const fs = require('fs');

const VIGEM_OK = 0x20000000;
// Button order must match the phone app: bit0..bit5
const BUTTONS = [0x0100 /*LB*/, 0x0200 /*RB*/, 0x1000 /*A*/, 0x2000 /*B*/, 0x4000 /*X*/, 0x8000 /*Y*/];

// Named types may be made only once, however often the controller is switched on and off.
koffi.struct('XUSB_REPORT', {
  wButtons: 'uint16', bLeftTrigger: 'uint8', bRightTrigger: 'uint8',
  sThumbLX: 'int16', sThumbLY: 'int16', sThumbRX: 'int16', sThumbRY: 'int16',
});

function dllPath() {
  const candidates = [
    process.resourcesPath && path.join(process.resourcesPath, 'ViGEmClient.dll'),
    path.join(__dirname, 'vendor', 'ViGEmClient.dll'),
  ].filter(Boolean);
  const found = candidates.find((p) => fs.existsSync(p));
  if (!found) throw new Error('ViGEmClient.dll not found next to the app.');
  return found;
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

class Gamepad {
  constructor() {
    const lib = koffi.load(dllPath());
    this.fn = {
      alloc: lib.func('void *vigem_alloc()'),
      connect: lib.func('uint32 vigem_connect(void *client)'),
      targetAlloc: lib.func('void *vigem_target_x360_alloc()'),
      targetAdd: lib.func('uint32 vigem_target_add(void *client, void *target)'),
      update: lib.func('uint32 vigem_target_x360_update(void *client, void *target, XUSB_REPORT report)'),
      remove: lib.func('uint32 vigem_target_remove(void *client, void *target)'),
      free: lib.func('void vigem_target_free(void *target)'),
      disconnect: lib.func('void vigem_disconnect(void *client)'),
      clientFree: lib.func('void vigem_free(void *client)'),
    };
    this.client = this.fn.alloc();
    if (!this.client) throw new Error('Could not allocate the ViGEm client.');
    const err = this.fn.connect(this.client);
    if (err !== VIGEM_OK) {
      this.fn.clientFree(this.client);
      throw new Error(err === 0xE0000001
        ? 'ViGEmBus driver is not installed. Install ViGEmBus, or use monitor-only mode.'
        : 'Could not connect to ViGEmBus (code 0x' + err.toString(16) + ').');
    }
    this.target = this.fn.targetAlloc();
    const add = this.fn.targetAdd(this.client, this.target);
    if (add !== VIGEM_OK) { this.close(); throw new Error('Could not create the virtual controller (code 0x' + add.toString(16) + ').'); }
    this.apply({ steer: 0, gas: 0, brake: 0, buttons: 0 });
  }

  apply(s) {
    let mask = 0;
    BUTTONS.forEach((m, i) => { if (s.buttons & (1 << i)) mask |= m; });
    this.fn.update(this.client, this.target, {
      wButtons: mask,
      bLeftTrigger: Math.round(clamp(s.brake, 0, 1) * 255),
      bRightTrigger: Math.round(clamp(s.gas, 0, 1) * 255),
      sThumbLX: Math.round(clamp(s.steer, -1, 1) * 32767), sThumbLY: 0, sThumbRX: 0, sThumbRY: 0,
    });
  }

  close() {
    try { this.apply({ steer: 0, gas: 0, brake: 0, buttons: 0 }); } catch {}
    try { this.fn.remove(this.client, this.target); } catch {}
    try { this.fn.free(this.target); } catch {}
    try { this.fn.disconnect(this.client); this.fn.clientFree(this.client); } catch {}
    this.client = this.target = null;
  }
}

module.exports = { Gamepad };
