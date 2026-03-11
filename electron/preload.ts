import { ipcRenderer, contextBridge } from 'electron'

contextBridge.exposeInMainWorld('ipcRenderer', {
  on(channel: string, listener: (event: any, ...args: any[]) => void) {
    ipcRenderer.on(channel, listener)
    return () => ipcRenderer.off(channel, listener)
  },
  off(channel: string, listener: (...args: any[]) => void) {
    return ipcRenderer.off(channel, listener)
  },
  send(channel: string, ...args: any[]) {
    return ipcRenderer.send(channel, ...args)
  },
  invoke(channel: string, ...args: any[]) {
    return ipcRenderer.invoke(channel, ...args)
  },
  
  // Custom API wrapper
  api: {
    checkPrereqs: () => ipcRenderer.invoke('check-prereqs'),
    installWinget: (id: string) => ipcRenderer.invoke('install-winget', { id }),
    azLogin: () => ipcRenderer.invoke('az-login'),
    getAzAccounts: () => ipcRenderer.invoke('get-az-accounts'),
    browseDirectory: () => ipcRenderer.invoke('browse-directory'),
    runInstall: (params: any) => ipcRenderer.invoke('run-install', params),
  }
})
