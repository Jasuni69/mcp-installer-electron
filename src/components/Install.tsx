import { useEffect, useRef, useState } from 'react'
import { TerminalSquare } from 'lucide-react'

export function InstallStep(props: {
  config: any
  onDone: (success: boolean) => void
}) {
  const [logs, setLogs] = useState<string[]>([])
  const [progress, setProgress] = useState(0)
  const [msg, setMsg] = useState('Initializing...')
  const bottomRef = useRef<HTMLDivElement>(null)
  const [done, setDone] = useState(false)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [logs])

  useEffect(() => {
    let unsubs: (() => void)[] = []
    
    unsubs.push(window.ipcRenderer.on('log-message', (_e, m) => {
      setLogs(l => [...l, m])
    }) as unknown as () => void)

    unsubs.push(window.ipcRenderer.on('install-progress', (_e, data) => {
      setMsg(data.message)
      setProgress((data.step / data.total) * 100)
    }) as unknown as () => void)

    const run = async () => {
      const res = await window.ipcRenderer.api.runInstall(props.config)
      setDone(true)
      props.onDone(res.success)
    }
    
    run()

    return () => unsubs.forEach(u => u())
  }, [])

  return (
    <div className="flex flex-col h-full gap-4">
      
      {/* Nice Progress Bar Header */}
      <div className="bg-surface border border-cardBorder rounded-xl p-5 shadow-sm">
        <div className="flex justify-between items-center mb-2">
          <span className={`text-sm font-bold ${done ? 'text-ok' : 'text-accent'}`}>
            {done ? 'Installation Complete' : msg}
          </span>
          <span className="text-xs font-mono text-muted">{Math.round(progress)}%</span>
        </div>
        <div className="h-2 w-full bg-baseDark rounded-full overflow-hidden">
          <div 
            className={`h-full transition-all duration-300 ease-out ${done ? 'bg-ok' : 'bg-accent'}`}
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {/* Terminal Log View */}
      <div className="flex-1 bg-baseDark rounded-xl p-4 font-mono text-xs overflow-y-auto border border-overlay shadow-inner custom-scrollbar relative">
        <div className="absolute top-2 right-2 text-overlay"><TerminalSquare size={16} /></div>
        
        {logs.map((l, i) => {
          let color = 'text-muted'
          if (l.includes('✓')) color = 'text-ok font-bold'
          else if (l.includes('✗') || l.includes('FATAL') || l.includes('Error')) color = 'text-warn font-bold'
          else if (l.startsWith('---')) color = 'text-accent font-bold'
          else if (l.includes('Downloading') || l.includes('Extracting')) color = 'text-fg'

          return <div key={i} className={`whitespace-pre-wrap ${color} mb-1 leading-relaxed`}>{l}</div>
        })}
        <div ref={bottomRef} />
      </div>

    </div>
  )
}
