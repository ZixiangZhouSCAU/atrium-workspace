const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('gradosWindow', {
  minimize: () => ipcRenderer.send('win:minimize'),
  toggleMaximize: () => ipcRenderer.send('win:toggle-maximize'),
  close: () => ipcRenderer.send('win:close'),
  isMaximized: () => ipcRenderer.invoke('win:is-maximized'),
  openExternal: (url) => ipcRenderer.invoke('win:open-external', url),
  onMaximizeChange: (cb) => {
    const handler = (_e, val) => cb(Boolean(val))
    ipcRenderer.on('win:maximize-changed', handler)
    return () => ipcRenderer.removeListener('win:maximize-changed', handler)
  },
})
