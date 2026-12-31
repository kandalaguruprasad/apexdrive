const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('apex', {
  getState: () => ipcRenderer.invoke('state:get'),
  onState: (fn) => ipcRenderer.on('state', (_e, s) => fn(s)),
  onLive: (fn) => ipcRenderer.on('live', (_e, s) => fn(s)),
  setIp: (ip) => ipcRenderer.send('ip:set', ip),
  setMode: (m) => ipcRenderer.send('mode:set', m),
  setAutostart: (on) => ipcRenderer.send('autostart:set', on),
  newCode: () => ipcRenderer.send('code:new'),
  copy: () => ipcRenderer.send('pairing:copy'),
});
