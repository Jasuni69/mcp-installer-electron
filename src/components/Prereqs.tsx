import { useState, useEffect } from 'react'

export interface PrereqData {
  id: string
  label: string
  status: 'loading' | 'ok' | 'fail'
  detail: string
}

export function PrereqsStep() {
  const [prereqs, setPrereqs] = useState<PrereqData[]>([
    { id: 'uv', label: 'uv (Package Manager)', status: 'loading', detail: '' },
    { id: 'git', label: 'Git', status: 'loading', detail: '' },
    { id: 'azure_cli', label: 'Azure CLI', status: 'loading', detail: '' },
    { id: 'azure_auth', label: 'Azure Auth', status: 'loading', detail: '' },
    { id: 'dotnet9', label: '.NET 9.x', status: 'loading', detail: '' },
    { id: 'odbc_driver', label: 'ODBC Driver 18', status: 'loading', detail: '' },
  ])

  const [installing, setInstalling] = useState(false)
  const [logs, setLogs] = useState<string[]>([])

  const check = async () => {
    try {
      const results = await window.ipcRenderer.api.checkPrereqs()
      setPrereqs(prev => prev.map(p => {
        const res = results[p.id]
        if (res) {
          return { ...p, status: res.ok ? 'ok' : 'fail', detail: res.detail }
        }
        return p
      }))
    } catch (e: any) {
      console.error(e)
    }
  }

  useEffect(() => {
    check()
    
    // Listen for install logs
    const cleanup = window.ipcRenderer.on('log-message', (_e, msg) => {
      setLogs(l => [...l, msg])
    }) as unknown as () => void
    return () => { cleanup() }
  }, [])

  const installMissing = async () => {
    setInstalling(true)
    setLogs(['Starting prerequisite installation...'])
    
    const missing = prereqs.filter(p => p.status === 'fail' && p.id !== 'azure_auth' && p.id !== 'odbc_driver')
    
    for (const p of missing) {
      setLogs(l => [...l, `Installing ${p.label}...`])
      let wingetId = ''
      if (p.id === 'uv') wingetId = 'astral-sh.uv'
      if (p.id === 'git') wingetId = 'Git.Git'
      if (p.id === 'azure_cli') wingetId = 'Microsoft.AzureCLI'
      if (p.id === 'dotnet9') wingetId = 'Microsoft.DotNet.Runtime.9'
      
      if (wingetId) {
        await window.ipcRenderer.api.installWinget(wingetId)
      }
    }

    const auth = prereqs.find(p => p.id === 'azure_auth')
    if (auth?.status === 'fail') {
      const hasCli = await window.ipcRenderer.api.checkPrereqs()
      if (hasCli['azure_cli']?.ok) {
        setLogs(l => [...l, `Signing into Azure...`])
        await window.ipcRenderer.api.azLogin()
      }
    }

    setLogs(l => [...l, 'Refreshed environment variables. Re-checking...'])
    await check()
    setInstalling(false)
  }

  return (
    <div className="flex flex-col h-full gap-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {prereqs.map(p => (
          <div key={p.id} className="bg-surface rounded-lg p-3 flex items-center shadow-sm border border-cardBorder">
            <div className={`w-8 h-8 rounded flex items-center justify-center mr-3 font-bold ${
              p.status === 'loading' ? 'bg-overlay text-muted animate-pulse' :
              p.status === 'ok' ? 'bg-ok/20 text-ok' : 'bg-warn/20 text-warn'
            }`}>
              {p.status === 'ok' ? '✓' : p.status === 'fail' ? '✗' : '·'}
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-semibold text-fg text-sm">{p.label}</div>
              <div className="text-xs text-muted truncate" title={p.detail}>
                {p.status === 'loading' ? 'Checking...' : p.detail}
              </div>
            </div>
          </div>
        ))}
      </div>

      {prereqs.some(p => p.status === 'fail') && (
        <div className="mt-2 bg-overlay/30 p-4 rounded-lg flex items-center justify-between border border-warn/30">
          <div>
            <h3 className="font-bold text-warn text-sm">Missing Prerequisites</h3>
            <p className="text-xs text-muted">You need to install missing tools to run MCP servers smoothly.</p>
          </div>
          <button 
            onClick={installMissing}
            disabled={installing}
            className="px-4 py-2 bg-accent text-baseDark font-bold rounded shadow disabled:opacity-50"
          >
            {installing ? 'Installing...' : 'Install All Missing'}
          </button>
        </div>
      )}

      {installing && (
        <div className="flex-1 min-h-[100px] mt-2 bg-baseDark rounded-lg p-3 font-mono text-xs text-muted overflow-y-auto border border-cardBorder shadow-inner custom-scrollbar">
          {logs.map((L, i) => <div key={i}>{L}</div>)}
        </div>
      )}
    </div>
  )
}
