import fs from 'node:fs'
import path from 'node:path'

export function writeVersions(
  installDir: string,
  newVersions: Record<string, string>,
  logCallback?: (msg: string) => void
): void {
  const vfile = path.join(installDir, 'versions.json')
  let existing: Record<string, string> = {}

  if (fs.existsSync(vfile)) {
    try {
      existing = JSON.parse(fs.readFileSync(vfile, 'utf8'))
    } catch {}
  }

  const merged = { ...existing, ...newVersions }

  try {
    fs.writeFileSync(vfile, JSON.stringify(merged, null, 2), 'utf8')
  } catch (e: any) {
    if (logCallback) logCallback(`Failed to write versions.json: ${e.message}`)
  }
}

export function readLocalVersions(installDir: string): Record<string, string> {
  const vfile = path.join(installDir, 'versions.json')
  if (!fs.existsSync(vfile)) return {}

  try {
    return JSON.parse(fs.readFileSync(vfile, 'utf8'))
  } catch {
    return {}
  }
}
