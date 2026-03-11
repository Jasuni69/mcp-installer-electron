

export function ConfigStep(props: {
  installDir: string, setInstallDir: (v: string) => void,
  clients: { desktop: boolean; code: boolean }, setClients: (v: {desktop: boolean, code: boolean}) => void,
  sql: { server: string; database: string }, setSql: (v: any) => void,
  hasSql: boolean
}) {
  const browse = async () => {
    const res = await window.ipcRenderer.api.browseDirectory()
    if (res) props.setInstallDir(res)
  }

  return (
    <div className="flex flex-col h-full gap-6">
      
      {/* Install Location */}
      <div className="bg-surface rounded-xl p-4 border border-cardBorder">
        <label className="block text-sm font-bold text-fg mb-2">Install Location</label>
        <div className="flex gap-2">
          <input 
            type="text" 
            value={props.installDir}
            onChange={e => props.setInstallDir(e.target.value)}
            className="flex-1 bg-baseDark text-fg px-3 py-2 rounded focus:outline-none focus:ring-1 focus:ring-accent border border-overlay/30"
          />
          <button onClick={browse} className="bg-overlay hover:bg-overlay/80 px-4 rounded text-sm font-medium transition-colors">
            Browse
          </button>
        </div>
        <p className="text-xs text-muted mt-2">Where the server bundles (.zip) will be extracted.</p>
      </div>

      {/* Target Clients */}
      <div className="bg-surface rounded-xl p-4 border border-cardBorder">
        <label className="block text-sm font-bold text-fg mb-3">Install configurations for:</label>
        <div className="flex gap-4">
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={props.clients.desktop} onChange={e => props.setClients({...props.clients, desktop: e.target.checked})} className="w-4 h-4 accent-accent" />
            <span className="text-sm font-medium">Claude Desktop</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={props.clients.code} onChange={e => props.setClients({...props.clients, code: e.target.checked})} className="w-4 h-4 accent-accent" />
            <span className="text-sm font-medium">Claude Code</span>
          </label>
        </div>
      </div>

      {/* Conditional Azure SQL */}
      {props.hasSql && (
        <div className="bg-surface rounded-xl p-4 border border-accent/30 shadow-[0_0_15px_rgba(137,180,250,0.1)]">
          <label className="block text-sm font-bold text-accent mb-3">Azure SQL Configuration</label>
          <div className="space-y-3">
            <div>
              <label className="block text-xs text-muted mb-1">Server URL (e.g. your-db.database.windows.net)</label>
              <input 
                type="text" 
                value={props.sql.server}
                onChange={e => props.setSql({...props.sql, server: e.target.value})}
                className="w-full bg-baseDark text-fg px-3 py-2 rounded focus:outline-none focus:ring-1 focus:ring-accent border border-overlay/30 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-muted mb-1">Database Name</label>
              <input 
                type="text" 
                value={props.sql.database}
                onChange={e => props.setSql({...props.sql, database: e.target.value})}
                className="w-full bg-baseDark text-fg px-3 py-2 rounded focus:outline-none focus:ring-1 focus:ring-accent border border-overlay/30 text-sm"
              />
            </div>
            <p className="text-xs text-ok mt-2">Using secure Entra ID (DefaultAzureCredential) authentication.</p>
          </div>
        </div>
      )}

    </div>
  )
}
