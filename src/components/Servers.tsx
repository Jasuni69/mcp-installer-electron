

export const AVAILABLE_SERVERS = [
  { id: 'fabric', label: 'Fabric Core (138+ tools)', desc: 'Workspaces, lakehouses, SQL, DAX, notebooks, pipelines, OneLake, Git, CI/CD' },
  { id: 'powerbi', label: 'Power BI Modeling', desc: 'Live semantic model editing in Power BI Desktop — measures, translations, metadata' },
  { id: 'translation', label: 'Translation Audit', desc: 'Scan Power BI reports for untranslated content, PASS/FAIL verdict' },
  { id: 'azure_sql', label: 'Azure SQL', desc: 'Query, analyze, and manage Azure SQL databases' }
]

export function ServersStep({ selected, onChange }: { selected: string[], onChange: (s: string[]) => void }) {
  const toggle = (id: string) => {
    if (selected.includes(id)) onChange(selected.filter(x => x !== id))
    else onChange([...selected, id])
  }

  return (
    <div className="flex flex-col h-full gap-3">
      <p className="text-sm text-muted mb-2">Select the specific MCP tools you want to install.</p>
      
      {AVAILABLE_SERVERS.map(s => {
        const isSelected = selected.includes(s.id)
        return (
          <div 
            key={s.id}
            onClick={() => toggle(s.id)}
            className={`p-4 rounded-xl border-2 cursor-pointer transition-all flex items-center shadow-sm
              ${isSelected ? 'bg-accent/10 border-accent' : 'bg-surface border-transparent hover:border-overlay'}`}
          >
            <div className={`w-5 h-5 rounded border flex items-center justify-center mr-4 transition-colors
              ${isSelected ? 'bg-accent border-accent text-baseDark' : 'border-muted text-transparent'}`}
            >
              ✓
            </div>
            <div>
              <div className={`font-bold ${isSelected ? 'text-accent' : 'text-fg'}`}>{s.label}</div>
              <div className="text-xs text-muted mt-1">{s.desc}</div>
            </div>
          </div>
        )
      })}
    </div>
  )
}
