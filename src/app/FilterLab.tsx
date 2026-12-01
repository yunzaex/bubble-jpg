import { useState } from 'react'
import { createFilterSettings, filterControls, filterPresets } from '../features/filters/filterPresets'
import type { FilterId, FilterParameters, FilterSettings } from '../features/filters/filterPresets'

const controls = Object.entries(filterControls) as [keyof FilterParameters, (typeof filterControls)[keyof FilterParameters]][]

export function FilterLab({ onChange }: { onChange: (settings: FilterSettings) => void }) {
  const [settings, setSettings] = useState(createFilterSettings)
  const [compare, setCompare] = useState(false)
  const [expanded, setExpanded] = useState(() => new URLSearchParams(window.location.search).get('filterLab') === 'true')
  const original = settings.preset === 'original'
  const active = compare ? 'original' : settings.preset

  function update(next: FilterSettings, bypass = compare) {
    setSettings(next)
    setCompare(bypass)
    onChange(bypass ? createFilterSettings('original') : next)
  }

  function download() {
    const json = JSON.stringify({ ...settings, preview: active }, null, 2)
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'bubble-jpg-filter.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1_000)
  }

  return (
    <details className="filter-lab" open={expanded} onToggle={(event) => setExpanded(event.currentTarget.open)}>
      <summary>Filter Lab</summary>
      <div className="filter-lab-content" aria-label="Filter Lab">
        <div className="filter-lab-actions">
          <label>Preset <select value={settings.preset} onChange={(event) => {
            update(createFilterSettings(event.target.value as FilterId), false)
          }}>
            {Object.entries(filterPresets).map(([id, preset]) => <option key={id} value={id}>{preset.name}</option>)}
          </select></label>
          <button type="button" aria-pressed={compare} disabled={original} onClick={() => update(settings, !compare)}>
            {compare ? 'Show current filter' : 'Compare Original'}
          </button>
        </div>
        <output aria-label="Filter preview" aria-live="polite">{filterPresets[active].name}</output>
        <fieldset disabled={original}>
          {controls.map(([key, spec]) => (
            <label key={key}>
              <span>{spec.label}</span>
              <input aria-label={spec.label} type="range" min={spec.min} max={spec.max} step={spec.step}
                value={settings.values[key]} onChange={(event) => {
                  update({ ...settings, values: { ...settings.values, [key]: event.target.valueAsNumber } })
                }} />
              <output aria-live="off">{settings.values[key].toFixed(3).replace(/0$/, '')}</output>
            </label>
          ))}
        </fieldset>
        <div className="filter-lab-actions">
          <button type="button" disabled={original} onClick={() => update({
            ...settings, values: { ...settings.values, grain: settings.values.grain > 0 ? 0 : filterPresets[settings.preset].values.grain },
          })}>{settings.values.grain > 0 ? 'Disable grain' : 'Use default grain'}</button>
          <button type="button" onClick={() => update(createFilterSettings(settings.preset), false)}>Reset preset</button>
          <button type="button" onClick={download}>Download filter JSON</button>
        </div>
      </div>
    </details>
  )
}
