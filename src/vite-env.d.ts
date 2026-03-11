declare global {
  interface Window {
    ipcRenderer: import('electron').IpcRenderer & {
      api: {
        checkPrereqs: () => Promise<any>
        installWinget: (id: string) => Promise<boolean>
        azLogin: () => Promise<boolean>
        getAzAccounts: () => Promise<any[]>
        browseDirectory: () => Promise<string | null>
        runInstall: (params: any) => Promise<{success: boolean, error?: string}>
      }
    }
  }
}

export {}
