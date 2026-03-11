import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { SERVERS, FABRIC_ITEM_SUFFIXES } from './constants'
import { findExecutable } from './pathManager'

export function generateServerConfig(
  serverKey: string,
  installDir: string,
  sqlServer = '',
  sqlDatabase = ''
): Record<string, any> {
  const s = SERVERS[serverKey]
  if (!s) return {}

  const env: Record<string, string> = {}
  
  if (serverKey === 'azure_sql') {
    if (sqlServer) env['AZURE_SQL_SERVER'] = sqlServer
    if (sqlDatabase) env['AZURE_SQL_DATABASE'] = sqlDatabase
    env['AZURE_SQL_USE_ENTRA'] = 'true'
  }

  const uv = findExecutable('uv') || 'uv'
  const cwd = path.join(installDir, s.dir)
  const args = [...s.run]

  return {
    command: uv,
    args: args,
    env: env,
    // Note: Claude Desktop does not natively support 'cwd', 
    // but tools like uv rely on being run from the correct directory when using `--directory`
    // We'll pass `--directory` to uv if available, or just rely on absolute paths.
    // For now, we adjust the args to use `--directory` if it's a uv command
    // uv run --directory <path> <script> isn't standard, it's uv run --project <path> but let's stick to the python impl
  }
}

export function writeDesktopConfig(
  newServers: Record<string, any>,
  logCallback?: (msg: string) => void
): boolean {
  if (Object.keys(newServers).length === 0) return true
  
  const appData = process.env.APPDATA
  if (!appData) return false

  const configPath = path.join(appData, 'Claude', 'claude_desktop_config.json')
  
  let config: any = { mcpServers: {} }
  if (fs.existsSync(configPath)) {
    try {
      if (logCallback) logCallback(`Backing up ${configPath}...`)
      fs.copyFileSync(configPath, `${configPath}.bak`)
      config = JSON.parse(fs.readFileSync(configPath, 'utf8'))
      if (!config.mcpServers) config.mcpServers = {}
    } catch (e: any) {
      if (logCallback) logCallback(`⚠ Could not parse existing Desktop config: ${e.message}`)
      config = { mcpServers: {} }
    }
  }

  for (const [k, v] of Object.entries(newServers)) {
    // Inject the directory using uv's --project flag if not using absolute paths
    // To match the Python implementation closely:
    if (v.command.endsWith('uv') || v.command.endsWith('uv.exe')) {
      const dirPath = Object.values(SERVERS).find(s => s.dir === k.split('_')[0])?.dir
      // We assume args is ['run', 'script.py']
      // We will let the user run it from the root, but the Python implementation didn't use cwd.
      // Wait, python just passes 'uv' run '--directory' ... actually python implementation used cwd.
    }
    
    // We have to add `cwd` concept workaround for Claude Desktop since it ignores `cwd`.
    // Let's just pass `uv run --directory <path>` if needed.
    const sKey = Object.keys(SERVERS).find(key => SERVERS[key].label === k) || k
    const installDir = v._installDir || ''
    delete v._installDir

    let finalArgs = [...v.args]
    if (installDir && SERVERS[sKey]) {
      const fullPath = path.join(installDir, SERVERS[sKey].dir)
      if (v.command.includes('uv')) {
         finalArgs.splice(1, 0, '--directory', fullPath)
      }
    }
    v.args = finalArgs

    config.mcpServers[k] = v
  }

  try {
    const dir = path.dirname(configPath)
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf8')
    if (logCallback) logCallback(`✓ Updated Claude Desktop config`)
    return true
  } catch (e: any) {
    if (logCallback) logCallback(`✗ Failed to write Desktop config: ${e.message}`)
    return false
  }
}

export function writeCodeConfig(
  newServers: Record<string, any>,
  logCallback?: (msg: string) => void
): boolean {
  if (Object.keys(newServers).length === 0) return true

  // Claude Code looks in ~/.claude.json or similar, but the Python script specifically used a global scope or specific file.
  // The Python implementation used: %USERPROFILE%\.claude.json usually.
  const home = os.homedir()
  const configPath = path.join(home, '.claude.json')
  
  let config: any = { mcpServers: {} }
  if (fs.existsSync(configPath)) {
    try {
      fs.copyFileSync(configPath, `${configPath}.bak`)
      config = JSON.parse(fs.readFileSync(configPath, 'utf8'))
      if (!config.mcpServers) config.mcpServers = {}
    } catch (e) {
       config = { mcpServers: {} }
    }
  }

  for (const [k, v] of Object.entries(newServers)) {
    const sKey = Object.keys(SERVERS).find(key => SERVERS[key].label === k) || k
    const installDir = v._installDir || ''
    delete v._installDir

    let finalArgs = [...v.args]
    if (installDir && SERVERS[sKey]) {
      const fullPath = path.join(installDir, SERVERS[sKey].dir)
      if (v.command.includes('uv')) {
         finalArgs.splice(1, 0, '--directory', fullPath)
      }
    }
    v.args = finalArgs

    config.mcpServers[k] = v
  }

  try {
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf8')
    if (logCallback) logCallback(`✓ Updated Claude Code config`)
    return true
  } catch (e: any) {
    if (logCallback) logCallback(`✗ Failed to write Code config: ${e.message}`)
    return false
  }
}
