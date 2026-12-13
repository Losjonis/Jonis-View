const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktop', {
  locale: process.argv.find(arg=>arg.startsWith('--jonis-locale='))?.slice('--jonis-locale='.length) || 'en',
  capture: (action, ...args) => { if (!['gpu-info','folder','choose','open','image','begin','chunk','finish','closed'].includes(action)) throw Error('Acción inválida'); return ipcRenderer.invoke('capture:' + action, ...args); },
  onExportStatus: callback => ipcRenderer.on('capture:export-status', (_event, name) => callback(name)),
  onCaptureClose: callback => ipcRenderer.on('capture:closing', callback),
  fullscreen: value => ipcRenderer.invoke('fullscreen', value),
  awake: value => ipcRenderer.invoke('awake', value),
  pin: value => ipcRenderer.invoke('window:pin', value),
  mini: value => ipcRenderer.invoke('window:mini', value),
  onMini: callback => ipcRenderer.on('window:mini', (_event, value) => callback(value)),
  presence: input => ipcRenderer.invoke('presence', input),
  presenceRefresh: () => ipcRenderer.invoke('presence:refresh'),
  onPresenceStatus: callback => ipcRenderer.on('presence:status', (_event, status) => callback(status)),
  onFullscreen: callback => ipcRenderer.on('fullscreen', (_event, value) => callback(value))
});
