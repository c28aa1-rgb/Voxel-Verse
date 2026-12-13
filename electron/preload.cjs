const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('voxel', {
  getConfig: () => ipcRenderer.invoke('config:get'),
  setSettings: (patch) => ipcRenderer.invoke('settings:set', patch),
  setHitRegion: (rect) => ipcRenderer.send('hit-region', rect),
  quit: () => ipcRenderer.send('app:quit'),
  retryBridge: () => ipcRenderer.invoke('bridge:retry'),
  onSettings: (callback) => {
    const listener = (_, value) => callback(value);
    ipcRenderer.on('settings', listener);
    return () => ipcRenderer.removeListener('settings', listener);
  },
  onBridge: (callback) => {
    const listener = (_, value) => callback(value);
    ipcRenderer.on('bridge-status', listener);
    return () => ipcRenderer.removeListener('bridge-status', listener);
  },
  fetchLyrics: (query, search) => ipcRenderer.invoke('lyrics:fetch', query, search),
});
