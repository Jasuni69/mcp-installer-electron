import { app, BrowserWindow, ipcMain, dialog } from 'electron'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkPrereqs, installPrereqWinget, runAzLogin, loadAzAccounts } from './prereqs'
import { fetchManifest, fetchReleaseInfo, downloadServer, downloadExtras } from './downloader'
import { generateServerConfig, writeDesktopConfig, writeCodeConfig } from './configWriter'
import { writeVersions, readLocalVersions } from './updater'
import { SERVERS, DEFAULT_INSTALL_DIR } from './constants'
import { execSync } from 'node:child_process'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// The built directory structure
//
// ├─┬─┬ dist
// │ │ └── index.html
// │ │
// │ ├─┬ dist-electron
// │ │ ├── main.js
// │ │ └── preload.js
// │
process.env.APP_ROOT = path.join(__dirname, '..')

// 🚧 Use ['ENV_NAME'] avoid vite:define plugin - Vite@2.x
export const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL']
export const MAIN_DIST = path.join(process.env.APP_ROOT, 'dist-electron')
export const RENDERER_DIST = path.join(process.env.APP_ROOT, 'dist')

process.env.VITE_PUBLIC = VITE_DEV_SERVER_URL ? path.join(process.env.APP_ROOT, 'public') : RENDERER_DIST

let win: BrowserWindow | null

function createWindow() {
  win = new BrowserWindow({
    width: 900,
    height: 700,
    minWidth: 800,
    minHeight: 600,
    webPreferences: {
      preload: path.join(__dirname, 'preload.mjs'),
      nodeIntegration: false,
      contextIsolation: true,
    },
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#1e1e2e',
      symbolColor: '#cdd6f4',
      height: 32,
    },
    backgroundColor: '#1e1e2e',
    show: false, // Show when ready to prevent flickering
  })

  // Test active push message to Renderer-process.
  win.webContents.on('did-finish-load', () => {
    win?.webContents.send('main-process-message', (new Date).toLocaleString())
  })

  if (VITE_DEV_SERVER_URL) {
    win.loadURL(VITE_DEV_SERVER_URL)
    // win.webContents.openDevTools()
  } else {
    // win.loadFile('dist/index.html')
    win.loadFile(path.join(RENDERER_DIST, 'index.html'))
  }

  win.once('ready-to-show', () => {
    win?.show()
  })
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
    win = null
  }
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow()
  }
})

app.whenReady().then(createWindow)

// IPC Handlers
ipcMain.handle('ping', () => 'pong')

ipcMain.handle('check-prereqs', () => {
  return checkPrereqs()
})

ipcMain.handle('install-winget', async (event, params: { id: string }) => {
  return await installPrereqWinget(params.id, (msg) => {
    win?.webContents.send('log-message', msg)
  })
})

ipcMain.handle('az-login', async () => {
  return await runAzLogin((msg) => {
    win?.webContents.send('log-message', msg)
  })
})

ipcMain.handle('get-az-accounts', () => {
  return loadAzAccounts()
})

ipcMain.handle('browse-directory', async () => {
  if (!win) return DEFAULT_INSTALL_DIR
  const result = await dialog.showOpenDialog(win, {
    properties: ['openDirectory', 'createDirectory']
  })
  return result.filePaths.length > 0 ? result.filePaths[0] : null
})

ipcMain.handle('run-install', async (event, params) => {
  const { installDir, selectedServers, clients, sqlConfig, force } = params
  
  win?.webContents.send('log-message', '--- Started Installation ---')
  win?.webContents.send('log-message', `Target Directory: ${installDir}`)

  try {
    const manifest = await fetchManifest()
    const release = await fetchReleaseInfo()
    
    // Process servers
    const newConfigs: Record<string, any> = {}
    const newVersions: Record<string, string> = {}
    
    // We send step progress back to the UI
    let step = 1
    const totalSteps = selectedServers.length * 2 + (clients.desktop ? 1 : 0) + (clients.code ? 1 : 0) + 1

    for (const key of selectedServers) {
      win?.webContents.send('install-progress', { step: step++, message: `Downloading ${SERVERS[key].label}...`, total: totalSteps })
      
      const p = await downloadServer(key, installDir, manifest, 
        (msg) => win?.webContents.send('log-message', msg)
      )
      
      win?.webContents.send('install-progress', { step: step++, message: `Syncing dependencies for ${SERVERS[key].label} (uv)...`, total: totalSteps })
      try {
        execSync(`uv sync`, { cwd: p, windowsHide: true })
        win?.webContents.send('log-message', `✓ uv sync complete for ${key}`)
      } catch (err: any) {
        win?.webContents.send('log-message', `✗ uv sync failed for ${key}: ${err.message}`)
      }

      const cfg = generateServerConfig(key, installDir, sqlConfig?.server, sqlConfig?.database)
      cfg._installDir = installDir // hidden reference for config writer to use
      newConfigs[SERVERS[key].label] = cfg
      
      if (manifest.servers[key]) {
        newVersions[key] = manifest.servers[key].version
      }
    }

    // Extras
    await downloadExtras(installDir, release, (msg) => win?.webContents.send('log-message', msg))
    
    // Configs
    if (clients.desktop) {
      win?.webContents.send('install-progress', { step: step++, message: 'Writing Claude Desktop config...', total: totalSteps })
      writeDesktopConfig(newConfigs, (msg) => win?.webContents.send('log-message', msg))
    }
    
    if (clients.code) {
      win?.webContents.send('install-progress', { step: step++, message: 'Writing Claude Code config...', total: totalSteps })
      writeCodeConfig(newConfigs, (msg) => win?.webContents.send('log-message', msg))
    }

    writeVersions(installDir, newVersions, (msg) => win?.webContents.send('log-message', msg))

    win?.webContents.send('install-progress', { step: totalSteps, message: 'Complete!', total: totalSteps })
    return { success: true }
  } catch (err: any) {
    win?.webContents.send('log-message', `FATAL ERROR: ${err.message}`)
    return { success: false, error: err.message }
  }
})
