import https from 'node:https'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import extract from 'extract-zip'
import { RELEASES_API } from './constants'

export class DownloadError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'DownloadError'
  }
}

export class ChecksumError extends DownloadError {
  constructor(message: string) {
    super(message)
    this.name = 'ChecksumError'
  }
}

export class ManifestError extends DownloadError {
  constructor(message: string) {
    super(message)
    this.name = 'ManifestError'
  }
}

export async function fetchReleaseInfo(apiUrl = RELEASES_API): Promise<any> {
  return new Promise((resolve, reject) => {
    https.get(apiUrl, {
      headers: {
        'Accept': 'application/vnd.github.v3+json',
        'User-Agent': 'mcp-installer-electron'
      }
    }, (res) => {
      let data = ''
      res.on('data', chunk => data += chunk)
      res.on('end', () => {
        if (res.statusCode === 403) {
          reject(new DownloadError('GitHub API rate limit exceeded. Try again later.'))
        } else if (res.statusCode === 404) {
          reject(new DownloadError('No releases found. The repository may not have published any releases yet.'))
        } else if (res.statusCode !== 200) {
          reject(new DownloadError(`GitHub API error: HTTP ${res.statusCode}`))
        } else {
          try {
            resolve(JSON.parse(data))
          } catch (e) {
            reject(new DownloadError('Failed to parse release info JSON.'))
          }
        }
      })
    }).on('error', (err) => reject(new DownloadError(`Network error: ${err.message}`)))
  })
}

export async function fetchManifest(apiUrl = RELEASES_API): Promise<any> {
  const release = await fetchReleaseInfo(apiUrl)
  const assets: any[] = release.assets || []

  const manifestAsset = assets.find(a => a.name === 'manifest.json')
  if (!manifestAsset) {
    throw new ManifestError('Release does not contain a manifest.json asset. The release may have been published incorrectly.')
  }

  return new Promise((resolve, reject) => {
    https.get(manifestAsset.browser_download_url, { headers: { 'User-Agent': 'mcp-installer-electron' } }, (res) => {
      // Handle redirects, github download URLs often 302
      if (res.statusCode === 301 || res.statusCode === 302) {
        https.get(res.headers.location!, (redirectRes) => {
          let data = ''
          redirectRes.on('data', chunk => data += chunk)
          redirectRes.on('end', () => {
            try {
              const manifest = JSON.parse(data)
              if (!manifest.servers) reject(new ManifestError("manifest.json is missing 'servers' key"))
              resolve(manifest)
            } catch (e) {
              reject(new ManifestError('manifest.json is not valid JSON'))
            }
          })
        }).on('error', err => reject(new ManifestError(`Failed to fetch manifest redirect: ${err.message}`)))
      } else {
        let data = ''
        res.on('data', chunk => data += chunk)
        res.on('end', () => {
          try {
            const manifest = JSON.parse(data)
            if (!manifest.servers) reject(new ManifestError("manifest.json is missing 'servers' key"))
            resolve(manifest)
          } catch (e) {
            reject(new ManifestError('manifest.json is not valid JSON'))
          }
        })
      }
    }).on('error', err => reject(new ManifestError(`Failed to download manifest.json: ${err.message}`)))
  })
}

export function computeSha256(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256')
    const stream = fs.createReadStream(filePath)
    stream.on('data', data => hash.update(data))
    stream.on('end', () => resolve(hash.digest('hex')))
    stream.on('error', err => reject(err))
  })
}

export async function verifyChecksum(filePath: string, expectedSha256: string): Promise<boolean> {
  const actual = await computeSha256(filePath)
  return actual.toLowerCase() === expectedSha256.toLowerCase()
}

export function downloadFile(
  url: string,
  dest: string,
  progressCallback?: (downloaded: number, total: number) => void
): Promise<string> {
  return new Promise((resolve, reject) => {
    const dir = path.dirname(dest)
    fs.mkdirSync(dir, { recursive: true })

    const tempPath = dest + '.tmp'
    const file = fs.createWriteStream(tempPath)

    const requestLib = url.startsWith('https') ? https : require('http')

    const get = (targetUrl: string) => {
      requestLib.get(targetUrl, { headers: { 'User-Agent': 'mcp-installer-electron'} }, (res: any) => {
        if (res.statusCode === 301 || res.statusCode === 302) {
          get(res.headers.location!)
          return
        }

        if (res.statusCode !== 200) {
          file.close()
          fs.unlinkSync(tempPath)
          return reject(new DownloadError(`Download failed: HTTP ${res.statusCode}`))
        }

        const total = parseInt(res.headers['content-length'] || '0', 10)
        let downloaded = 0

        res.pipe(file)

        res.on('data', (chunk: any) => {
          downloaded += chunk.length
          if (progressCallback && total) progressCallback(downloaded, total)
        })

        file.on('finish', () => {
          file.close()
          if (fs.existsSync(dest)) fs.unlinkSync(dest)
          fs.renameSync(tempPath, dest)
          resolve(dest)
        })
      }).on('error', (err: any) => {
        file.close()
        if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath)
        reject(new DownloadError(`Network error during download: ${err.message}`))
      })
    }
    get(url)
  })
}

export async function downloadServer(
  serverDirName: string,
  installDir: string,
  manifest: any,
  logCallback?: (msg: string) => void,
  progressCallback?: (downloaded: number, total: number) => void
): Promise<string> {
  const serverInfo = manifest.servers?.[serverDirName]
  if (!serverInfo) {
    throw new ManifestError(`Server '${serverDirName}' not found in manifest.`)
  }

  const assetName = serverInfo.asset_name || `${serverDirName}.zip`
  const expectedSha = serverInfo.sha256 || ''
  const downloadUrl = serverInfo.url || ''

  if (!downloadUrl) throw new ManifestError(`No download URL for ${serverDirName} in manifest`)

  if (logCallback) logCallback(`Downloading ${assetName}...`)

  const zipPath = path.join(installDir, assetName)
  await downloadFile(downloadUrl, zipPath, progressCallback)

  if (expectedSha) {
    if (logCallback) logCallback(`Verifying checksum for ${assetName}...`)
    const ok = await verifyChecksum(zipPath, expectedSha)
    if (!ok) {
      if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath)
      throw new ChecksumError(`SHA256 mismatch for ${assetName}. The file may be corrupted.`)
    }
  } else {
    if (logCallback) logCallback(`  ⚠ No SHA256 in manifest for ${assetName} — skipping verification`)
  }

  const extractDir = path.join(installDir, serverDirName)
  if (logCallback) logCallback(`Extracting ${assetName}...`)

  try {
    // Preserve .venv
    const venvDir = path.join(extractDir, '.venv')
    const venvBackup = path.join(installDir, `.venv-backup-${serverDirName}`)

    if (fs.existsSync(venvDir)) {
      if (fs.existsSync(venvBackup)) fs.rmSync(venvBackup, { recursive: true, force: true })
      fs.renameSync(venvDir, venvBackup)
    }

    if (fs.existsSync(extractDir)) {
      fs.rmSync(extractDir, { recursive: true, force: true })
    }

    await extract(zipPath, { dir: extractDir })

    // Restore .venv
    if (fs.existsSync(venvBackup)) {
      if (!fs.existsSync(extractDir)) fs.mkdirSync(extractDir, { recursive: true })
      fs.renameSync(venvBackup, path.join(extractDir, '.venv'))
    }
  } catch (err: any) {
    throw new DownloadError(`Extraction failed for ${assetName}: ${err.message}`)
  } finally {
    if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath)
  }

  if (logCallback) logCallback(`✓ ${serverDirName} ready`)
  return extractDir
}

export async function downloadExtras(
  installDir: string,
  releaseInfo: any,
  logCallback?: (msg: string) => void
): Promise<boolean> {
  const assets: any[] = releaseInfo.assets || []
  const extrasAsset = assets.find(a => a.name === 'extras.zip')
  
  if (!extrasAsset) return false

  if (logCallback) logCallback('Downloading extras (agents, skills, templates)...')

  const zipPath = path.join(installDir, 'extras.zip')
  try {
    await downloadFile(extrasAsset.browser_download_url, zipPath)
    await extract(zipPath, { dir: installDir })
    if (logCallback) logCallback('✓ Extras extracted')
    return true
  } catch (err: any) {
    if (logCallback) logCallback(`⚠ Could not download extras: ${err.message}`)
    return false
  } finally {
    if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath)
  }
}
