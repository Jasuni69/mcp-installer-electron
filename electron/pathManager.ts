import { execSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export function findExecutable(name: string): string | null {
  if (os.platform() !== 'win32') {
    try {
      return execSync(`which ${name}`, { encoding: 'utf-8', stdio: 'pipe' }).trim()
    } catch {
      return null
    }
  }

  // Windows: use where.exe
  try {
    const out = execSync(`where ${name}`, { encoding: 'utf-8', stdio: 'pipe' })
    const lines = out.split('\n').map(l => l.trim()).filter(Boolean)
    if (lines.length > 0) return lines[0]
  } catch {
    // Fall back to manual search
  }

  const appdata = process.env.LOCALAPPDATA || ''
  const extra: string[] = [
    path.join(appdata, 'Programs', 'uv', `${name}.exe`),
    path.join(os.homedir(), '.local', 'bin', `${name}.exe`),
    path.join(os.homedir(), '.cargo', 'bin', `${name}.exe`),
  ]

  if (name === 'az' || name === 'az.cmd') {
    extra.push(
      'C:\\Program Files\\Microsoft SDKs\\Azure\\CLI2\\wbin\\az.cmd',
      'C:\\Program Files (x86)\\Microsoft SDKs\\Azure\\CLI2\\wbin\\az.cmd'
    )
  }
  if (name === 'dotnet') {
    extra.push('C:\\Program Files\\dotnet\\dotnet.exe')
  }
  if (name === 'git') {
    extra.push(
      'C:\\Program Files\\Git\\cmd\\git.exe',
      'C:\\Program Files (x86)\\Git\\cmd\\git.exe'
    )
  }

  for (const p of extra) {
    if (fs.existsSync(p)) return p
  }

  return null
}

export function refreshProcessPath() {
  if (os.platform() !== 'win32') return []

  const newParts: string[] = []
  try {
    // In node.js, reading registry is painful natively. We can use a PowerShell script or query.exe.
    // Querying HKLM & HKCU path vars directly
    const getRegPath = (key: string) => {
      try {
        const out = execSync(`reg query "${key}" /v Path`, { encoding: 'utf-8', stdio: 'pipe' })
        const match = out.match(/REG_(?:SZ|EXPAND_SZ)\s+(.*)/i)
        return match ? match[1].trim() : ''
      } catch {
        return ''
      }
    }

    const sysPath = getRegPath('HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment')
    const userPath = getRegPath('HKCU\\Environment')

    const current = new Set((process.env.PATH || '').split(';').map(p => p.trim()).filter(Boolean))

    const evaluateParts = (parts: string) => {
      for (let p of parts.split(';')) {
        p = p.trim()
        if (p && !current.has(p)) {
          newParts.push(p)
          current.add(p)
        }
      }
    }

    evaluateParts(sysPath)
    evaluateParts(userPath)

    if (newParts.length > 0) {
      process.env.PATH = (process.env.PATH ? process.env.PATH + ';' : '') + newParts.join(';')
    }
  } catch {
    // Ignore errors
  }

  return newParts
}

export function broadcastEnvChange(): boolean {
  if (os.platform() !== 'win32') return false

  try {
    // In Node.js we don't have ctypes. We can use powershell to broadcast WM_SETTINGCHANGE.
    const script = `
      Add-Type -TypeDefinition @"
      using System;
      using System.Runtime.InteropServices;
      public class Env {
          [DllImport("user32.dll", SetLastError = true, CharSet = CharSet.Auto)]
          public static extern IntPtr SendMessageTimeout(
              IntPtr hWnd, uint Msg, UIntPtr wParam, string lParam,
              uint fuFlags, uint uTimeout, out UIntPtr lpdwResult);
      }
"@
      $HWND_BROADCAST = [IntPtr]0xffff
      $WM_SETTINGCHANGE = 0x001a
      $result = [UIntPtr]::Zero
      [Env]::SendMessageTimeout($HWND_BROADCAST, $WM_SETTINGCHANGE, [UIntPtr]::Zero, "Environment", 2, 5000, [ref]$result)
    `
    execSync(`powershell -NoProfile -ExecutionPolicy Bypass -Command "${script.replace(/\n/g, ' ')}"`, { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
}
