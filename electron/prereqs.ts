import { execSync, spawn } from 'node:child_process'
import os from 'node:os'
import { findExecutable, refreshProcessPath, broadcastEnvChange } from './pathManager'
import { PREREQ_FIXES } from './constants'

export type PrereqResult = { ok: boolean; detail: string }

export function checkPrereqs(): Record<string, PrereqResult | string> {
  const results: Record<string, PrereqResult | string> = {}

  // uv
  const uv = findExecutable('uv')
  if (uv) {
    try {
      const out = execSync(`"${uv}" --version`, { encoding: 'utf-8', stdio: 'pipe' }).trim()
      results['uv'] = { ok: true, detail: out }
    } catch {
      results['uv'] = { ok: true, detail: uv }
    }
  } else {
    results['uv'] = { ok: false, detail: 'Not found' }
  }

  // git
  const git = findExecutable('git')
  if (git) {
    try {
      const out = execSync(`"${git}" --version`, { encoding: 'utf-8', stdio: 'pipe' }).trim()
      results['git'] = { ok: true, detail: out }
    } catch {
      results['git'] = { ok: true, detail: git }
    }
  } else {
    results['git'] = { ok: false, detail: 'Not found — optional (used for git integration)' }
  }

  // Azure CLI
  const az = findExecutable('az') || findExecutable('az.cmd')
  if (az) {
    try {
      const out = execSync(`"${az}" --version`, { encoding: 'utf-8', stdio: 'pipe', timeout: 10000 })
      const verLine = out.split('\n')[0].trim()
      results['azure_cli'] = { ok: true, detail: verLine }
    } catch {
      results['azure_cli'] = { ok: true, detail: az }
    }
  } else {
    results['azure_cli'] = { ok: false, detail: 'Not found — install from https://aka.ms/installazurecliwindows' }
  }

  // Azure Auth
  if (az) {
    try {
      execSync(`"${az}" account get-access-token`, { encoding: 'utf-8', stdio: 'pipe', timeout: 10000 })
      let tenantId = ''
      try {
        tenantId = execSync(`"${az}" account show --query tenantId -o tsv`, { encoding: 'utf-8', stdio: 'pipe', timeout: 10000 }).trim()
      } catch {}
      
      results['azure_auth'] = { ok: true, detail: tenantId ? `Authenticated — tenant ${tenantId}` : 'Authenticated' }
      results['_tenant_id'] = tenantId
    } catch {
      results['azure_auth'] = { ok: false, detail: 'Not logged in — run: az login' }
    }
  } else {
    results['azure_auth'] = { ok: false, detail: 'Azure CLI not found' }
  }

  // ODBC
  results['odbc_driver'] = checkOdbc()

  // Dotnet 9
  results['dotnet9'] = checkDotnet9()

  return results
}

function checkOdbc(): PrereqResult {
  if (os.platform() === 'win32') {
    try {
      const out = execSync(`reg query "HKLM\\SOFTWARE\\ODBC\\ODBCINST.INI\\ODBC Drivers"`, { encoding: 'utf-8', stdio: 'pipe' })
      if (out.includes('ODBC Driver 18') || out.includes('ODBC Driver 17')) {
        return { ok: true, detail: 'Found' }
      }
    } catch {}
  } else {
    try {
      const out = execSync(`odbcinst -q -d`, { encoding: 'utf-8', stdio: 'pipe' })
      if (out.includes('ODBC Driver 18') || out.includes('ODBC Driver 17')) {
        return { ok: true, detail: 'Found' }
      }
    } catch {}
  }
  return { ok: false, detail: 'Not found — needed for Azure SQL (download from Microsoft)' }
}

function checkDotnet9(): PrereqResult {
  const d = findExecutable('dotnet') || 'C:\\Program Files\\dotnet\\dotnet.exe'
  try {
    const out = execSync(`"${d}" --list-runtimes`, { encoding: 'utf-8', stdio: 'pipe', timeout: 10000 })
    for (const line of out.split('\n')) {
      if (line.includes('9.') && (line.includes('Microsoft.NETCore.App') || line.includes('Microsoft.WindowsDesktop.App'))) {
        return { ok: true, detail: line.trim() }
      }
    }
  } catch {}
  return { ok: false, detail: 'No 9.x runtime found — run: winget install Microsoft.DotNet.Runtime.9' }
}

export async function installPrereqWinget(wingetId: string, logCallback?: (msg: string) => void): Promise<boolean> {
  const winget = findExecutable('winget')
  if (!winget) return false

  if (logCallback) logCallback(`Installing ${wingetId} via winget...`)

  return new Promise((resolve) => {
    const proc = spawn(winget, ['install', '--id', wingetId, '--silent', '--accept-source-agreements', '--accept-package-agreements'], {
      windowsHide: true,
    })

    proc.stdout.on('data', (data) => {
      const line = data.toString().trim()
      if (line && logCallback) logCallback(`  ${line}`)
    })

    proc.stderr.on('data', (data) => {
      const line = data.toString().trim()
      if (line && logCallback) logCallback(`  ${line}`)
    })

    proc.on('close', (code) => {
      if (code === 0) {
        refreshProcessPath()
        broadcastEnvChange()
        if (logCallback) logCallback(`✓ Installed ${wingetId}`)
        resolve(true)
      } else {
        if (logCallback) logCallback(`✗ winget returned exit code ${code}`)
        resolve(false)
      }
    })

    proc.on('error', (err) => {
      if (logCallback) logCallback(`✗ ${wingetId} install failed: ${err.message}`)
      resolve(false)
    })
  })
}

export function loadAzAccounts(): any[] {
  const az = findExecutable('az') || findExecutable('az.cmd')
  if (!az) return []

  try {
    const out = execSync(`"${az}" account list --query "[].{name:name, id:id, tenantId:tenantId, user:user.name, isDefault:isDefault}" -o json`, {
      encoding: 'utf-8',
      stdio: 'pipe',
      timeout: 10000,
    })
    return JSON.parse(out)
  } catch {
    return []
  }
}

export async function runAzLogin(logCallback?: (msg: string) => void): Promise<boolean> {
  const az = findExecutable('az') || findExecutable('az.cmd')
  if (!az) {
    if (logCallback) logCallback(`Azure CLI not found — cannot sign in`)
    return false
  }

  if (logCallback) logCallback(`Opening Azure login in browser...`)

  return new Promise((resolve) => {
    const proc = spawn(az, ['login'], { windowsHide: true })
    
    proc.stdout.on('data', (data) => {
      if (logCallback) logCallback(`  ${data.toString().trim()}`)
    })

    proc.on('close', (code) => {
      resolve(code === 0)
    })

    proc.on('error', () => {
      resolve(false)
    })
  })
}
