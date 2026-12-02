const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopBridge', {
  isDesktop: true,
  openMiniTimer: () => ipcRenderer.send('mini-timer:open'),
  closeMiniTimer: () => ipcRenderer.send('mini-timer:close'),
  updateMiniTimer: (snapshot) => ipcRenderer.send('mini-timer:update', snapshot),
  sendMiniAction: (action) => ipcRenderer.send('mini-timer:action', action),
  startExternalAuth: (bridgeBaseUrl, state) =>
    ipcRenderer.invoke('auth:external', { bridgeBaseUrl, state }),
  onMiniSnapshot: (callback) => {
    const handler = (_event, snapshot) => callback(snapshot);
    ipcRenderer.on('mini-timer:snapshot', handler);
    return () => ipcRenderer.removeListener('mini-timer:snapshot', handler);
  },
  onMiniAction: (callback) => {
    const handler = (_event, action) => callback(action);
    ipcRenderer.on('mini-timer:action', handler);
    return () => ipcRenderer.removeListener('mini-timer:action', handler);
  },
  onMiniClosed: (callback) => {
    const handler = () => callback();
    ipcRenderer.on('mini-timer:closed', handler);
    return () => ipcRenderer.removeListener('mini-timer:closed', handler);
  },
});
