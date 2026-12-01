import { useEffect, useRef } from 'react'
import { Calendar, FlipHorizontal2, RotateCcw, Volume2, X } from 'lucide-react'
import { filterPresets } from '../features/filters/filterPresets'
import { DEFAULT_SETTINGS } from '../features/settings/settings'
import type { CameraSettings } from '../features/settings/settings'

export function SettingsPanel({ settings, onChange, onClose }: {
  settings: CameraSettings
  onChange: (settings: CameraSettings) => void
  onClose: () => void
}) {
  const panel = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = panel.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])

  function close() {
    panel.current?.close()
    onClose()
  }

  return (
    <dialog ref={panel} className="settings-panel" aria-labelledby="settings-title"
      onKeyDown={(event) => {
        if (event.key !== 'Tab') return
        const controls = event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)')
        const first = controls[0]
        const last = controls[controls.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last?.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first?.focus()
        }
      }}
      onCancel={(event) => { event.preventDefault(); close() }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return
        const rect = event.currentTarget.getBoundingClientRect()
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close()
      }}>
      <div className="flex items-center justify-between gap-3">
        <h2 id="settings-title">settings</h2>
        <button className="icon-control" type="button" autoFocus aria-label="Close settings" onClick={close}>
          <X size={20} strokeWidth={1.65} aria-hidden="true" />
        </button>
      </div>
      <fieldset className="settings-filters">
        <legend>Filter</legend>
        <div className="settings-filter-grid">
          {Object.entries(filterPresets).map(([id, preset]) => (
            <button key={id} type="button" aria-pressed={settings.filter === id} onClick={() => onChange({
              ...settings, filter: id as CameraSettings['filter'], grain: preset.values.grain,
            })}>{preset.name}</button>
          ))}
        </div>
      </fieldset>
      <div className="settings-grain">
        <div className="flex items-center justify-between gap-3">
          <label htmlFor="settings-grain">Grain</label>
          <output htmlFor="settings-grain">{Math.round(settings.grain * 100)}%</output>
        </div>
        <input id="settings-grain" type="range" min="0" max="1" step="0.01" value={settings.grain}
          disabled={settings.filter === 'original'} aria-describedby={settings.filter === 'original' ? 'grain-bypass' : undefined}
          onChange={(event) => onChange({ ...settings, grain: event.target.valueAsNumber })} />
        {settings.filter === 'original' && <p id="grain-bypass">Original bypasses filters and grain.</p>}
      </div>
      <div className="settings-toggles">
        <label className="settings-toggle">
          <span><Calendar size={18} strokeWidth={1.65} aria-hidden="true" />Date stamp</span>
          <input type="checkbox" role="switch" checked={settings.showDateStamp}
            onChange={(event) => onChange({ ...settings, showDateStamp: event.target.checked })} />
        </label>
        <label className="settings-toggle">
          <span><FlipHorizontal2 size={18} strokeWidth={1.65} aria-hidden="true" />Mirror camera</span>
          <input type="checkbox" role="switch" checked={settings.mirrorCamera}
            onChange={(event) => onChange({ ...settings, mirrorCamera: event.target.checked })} />
        </label>
        <label className="settings-toggle settings-unavailable">
          <span><Volume2 size={18} strokeWidth={1.65} aria-hidden="true" /><span>Sound effects<small id="sound-pending">Coming soon</small></span></span>
          <input type="checkbox" role="switch" checked={settings.soundEnabled} disabled aria-describedby="sound-pending" />
        </label>
      </div>
      <button type="button" className="settings-reset" onClick={() => onChange({ ...DEFAULT_SETTINGS })}>
        <RotateCcw size={16} strokeWidth={1.65} aria-hidden="true" />Reset to default
      </button>
    </dialog>
  )
}
