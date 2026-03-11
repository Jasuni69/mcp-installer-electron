import { useState, useEffect } from 'react'
import { CheckCircle2, ChevronRight, Download, Server, Settings, TerminalSquare } from 'lucide-react'
import { PrereqsStep } from './components/Prereqs'
import { ServersStep } from './components/Servers'
import { ConfigStep } from './components/Config'
import { InstallStep } from './components/Install'

const STEPS = [
  { id: 'prereqs', label: 'Prerequisites', icon: <CheckCircle2 size={18} /> },
  { id: 'servers', label: 'Select Servers', icon: <Server size={18} /> },
  { id: 'config', label: 'Configuration', icon: <Settings size={18} /> },
  { id: 'install', label: 'Installing...', icon: <Download size={18} /> },
  { id: 'done', label: 'Complete', icon: <TerminalSquare size={18} /> },
]

function App() {
  const [currentStep, setCurrentStep] = useState(0)

  // Global State
  const [selectedServers, setSelectedServers] = useState<string[]>(['fabric', 'powerbi'])
  const [installDir, setInstallDir] = useState<string>('')
  const [clients, setClients] = useState({ desktop: true, code: true })
  const [sql, setSql] = useState({ server: '', database: '' })
  
  // Try to default to home dir
  useEffect(() => {
    window.ipcRenderer.api.browseDirectory().then((p: string | null) => {
       if (p && !installDir) setInstallDir(p) 
    })
  }, [])

  const nextStep = () => setCurrentStep(s => Math.min(STEPS.length - 1, s + 1))
  const prevStep = () => setCurrentStep(s => Math.max(0, s - 1))

  const handleInstallDone = () => {
    setTimeout(() => {
      setCurrentStep(STEPS.findIndex(s => s.id === 'done'))
    }, 1500)
  }

  const renderStep = () => {
    switch (currentStep) {
      case 0: return <PrereqsStep />
      case 1: return <ServersStep selected={selectedServers} onChange={setSelectedServers} />
      case 2: return <ConfigStep 
                installDir={installDir} setInstallDir={setInstallDir}
                clients={clients} setClients={setClients}
                sql={sql} setSql={setSql}
                hasSql={selectedServers.includes('azure_sql')}
              />
      case 3: return <InstallStep config={{
                installDir, selectedServers, clients, sqlConfig: sql
              }} onDone={handleInstallDone} />
      case 4: return (
        <div className="flex flex-col items-center justify-center h-full text-center gap-4">
          <div className="w-16 h-16 bg-ok/20 text-ok rounded-full flex items-center justify-center mb-2">
             <CheckCircle2 size={32} />
          </div>
          <h2 className="text-2xl font-bold text-ok">Installation Complete!</h2>
          <p className="text-muted max-w-md">
            All configured servers have been installed.
            <br/><br/>
            Remember to completely restart Claude Desktop and your VSCode terminal for changes to take effect.
          </p>
        </div>
      )
      default: return null
    }
  }

  return (
    <div className="h-screen w-screen flex flex-col bg-bg text-fg overflow-hidden selection:bg-accent/30">
      
      {/* Custom Titlebar Drag Area */}
      <div className="h-8 w-full drag-region flex items-center px-4 shrink-0 bg-transparent absolute top-0 left-0 z-50">
        <span className="text-xs text-muted font-medium pointer-events-none select-none">
          MCP Installer v2
        </span>
      </div>

      <div className="flex-1 flex flex-col pt-8">
        
        {/* Wizard Header */}
        <div className="flex items-center justify-center p-6 border-b border-cardBorder bg-card shrink-0 shadow-sm relative z-10">
          <div className="flex items-center space-x-2">
            {STEPS.map((step, idx) => (
              <div key={step.id} className="flex items-center">
                <div 
                  className={`flex items-center space-x-2 px-3 py-1.5 rounded-full text-sm font-medium transition-all duration-300
                    ${idx === currentStep ? 'bg-accent text-baseDark shadow-[0_0_15px_rgba(137,180,250,0.3)] shadow-accent/20' : 
                      idx < currentStep ? 'text-ok font-bold' : 'text-muted'}`}
                >
                  {step.icon}
                  <span className="hidden sm:inline">{step.label}</span>
                </div>
                {idx < STEPS.length - 1 && (
                  <ChevronRight size={16} className={`mx-1 ${idx < currentStep ? 'text-ok' : 'text-surface'}`} />
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Step Content */}
        <div className="flex-1 overflow-y-auto p-8 flex flex-col items-center">
          <div className="w-full max-w-3xl flex-1 flex flex-col h-full">
            
            <div className="flex-1 min-h-0 relative mb-6">
               {renderStep()}
            </div>

            {/* Navigation Buttons */}
            {currentStep < 3 && (
              <div className="flex justify-between items-center shrink-0 pt-4 border-t border-cardBorder">
                <button 
                  onClick={prevStep}
                  disabled={currentStep === 0}
                  className="px-6 py-2 rounded-lg bg-surface text-fg hover:bg-overlay disabled:opacity-0 disabled:pointer-events-none transition-all"
                  style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
                >
                  Back
                </button>
                
                <button 
                  onClick={nextStep}
                  disabled={currentStep === 1 && selectedServers.length === 0}
                  className="px-8 py-2 rounded-lg bg-accent text-baseDark font-bold hover:bg-accent hover:brightness-110 disabled:opacity-50 transition-all shadow-lg shadow-accent/20"
                  style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
                >
                  {currentStep === 2 ? 'Install' : 'Next'}
                </button>
              </div>
            )}

            {currentStep === 4 && (
              <div className="flex justify-center shrink-0 pt-4">
               <button 
                  onClick={() => window.close()}
                  className="px-8 py-2 rounded-lg bg-surface text-fg font-bold hover:bg-overlay transition-all shadow-lg"
                  style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
                >
                  Close Installer
                </button>
              </div>
            )}

          </div>
        </div>

      </div>
    </div>
  )
}

export default App
