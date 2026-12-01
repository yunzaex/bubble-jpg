import { useEffect, useReducer } from 'react'
import type { DiagnosticSession } from './diagnosticSession'
import type { QualityMode } from './diagnosticEvents'

function reasonLabel(reason: string) {
  const labels: Record<string, string> = {
    film_drawn: 'Film visible',
    growing_bubble_visible: 'Growing bubble covers the film',
    film_projection_missing: 'Film projection unavailable',
    film_ring_missing: 'Waiting for ring outline',
    awaiting_tracking: 'Waiting for tracking',
    hand_missing: 'Hand not observed',
    circle_hold_pending: 'Waiting for a steady circle',
    circle_rejected: 'Circle rejected',
    circle_not_qualified: 'Circle not held long enough',
    mouth_missing: 'Mouth not observed',
    mouth_rejected: 'Mouth shape rejected',
    mouth_hold_pending: 'Waiting for a steady mouth shape',
    rearm_needs_neutral: 'Waiting for a neutral mouth',
    out_of_proximity: 'Ring too far from lips',
    distance_unobserved: 'Current distance unavailable',
    growth_hand_missing: 'Growth hand not observed',
    mouth_releasing: 'Mouth release pending',
    growth_paused: 'Growth paused',
    growth_unobserved: 'Growth conditions unobserved',
    growth_anchor_missing: 'Growth anchor unavailable',
    capacity: 'Bubble limit reached',
    release_cooldown: 'Release in progress',
    growing: 'Growing',
    radius_limit: 'Maximum radius reached',
    time_limit: 'Maximum growth time reached',
  }
  return labels[reason] ?? reason.replaceAll('_', ' ')
}

export function DiagnosticPanel({ session }: { session: DiagnosticSession }) {
  const [, refresh] = useReducer((version: number) => version + 1, 0)

  useEffect(() => {
    const interval = window.setInterval(refresh, 250)
    function mark(event: KeyboardEvent) {
      if (event.key.toLowerCase() !== 'm' || event.repeat || event.ctrlKey || event.metaKey || event.altKey
        || (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable="true"]'))) return
      if (!session.canMark) return
      event.preventDefault()
      session.mark()
      refresh()
    }
    window.addEventListener('keydown', mark)
    return () => {
      window.clearInterval(interval)
      window.removeEventListener('keydown', mark)
    }
  }, [session])

  function download() {
    const json = JSON.stringify(session.exportLog(), null, 2)
    const href = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = href
    link.download = 'bubble-jpg-diagnostics.json'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(href), 1_000)
  }

  const film = reasonLabel(session.film?.reason ?? session.gesture?.filmReason ?? 'awaiting_tracking')
  const growth = session.growth?.reason
  const gates = session.gesture?.growthReasons ?? []
  const growthLabel = growth && !['awaiting_gesture', 'growth_paused', 'release_cooldown'].includes(growth)
    ? reasonLabel(growth)
    : gates.length ? gates.map(reasonLabel).join(' · ') : reasonLabel(growth ?? 'awaiting_tracking')

  return (
    <details className="diagnostic-panel" open aria-label="Webcam diagnostics">
      <summary>Diagnostics <span>{session.recording ? '● Recording' : 'Stopped'}</span></summary>
      <div className="diagnostic-content">
        <p><strong>Film</strong> {session.tracking === 'failed' ? 'Tracking failed' : film}</p>
        <p><strong>Growth</strong> {growthLabel}{session.growth?.radius != null ? ` · ${session.growth.radius.toFixed(1)} px` : ''}</p>
        {session.tracking === 'stalled' && <p>Inference samples paused</p>}
        {session.history.length > 0 && (
          <ul aria-label="Recent state transitions">
            {session.history.slice(-3).map(({ atMs, data }, index) => (
              <li key={`${atMs}-${index}`}>
                {(atMs / 1_000).toFixed(1)}s · {data.from} → {data.to} · {reasonLabel(data.reason)}
              </li>
            ))}
          </ul>
        )}
        <div className="diagnostic-actions">
          <button type="button" onClick={() => { if (session.recording) session.stop(); else session.start(); refresh() }}>
            {session.recording ? 'Stop recording' : 'Start recording'}
          </button>
          <button type="button" aria-keyshortcuts="M" disabled={!session.canMark} onClick={() => { session.mark(); refresh() }}>
            Mark (M)
          </button>
          <button type="button" disabled={!session.hasLog} onClick={() => { session.reset(); refresh() }}>Reset log</button>
          <button type="button" disabled={!session.hasLog} onClick={download}>Download JSON</button>
        </div>
        <label className="diagnostic-quality">
          Bubble quality
          <select value={session.quality} onChange={(event) => { session.setQuality(event.target.value as QualityMode); refresh() }}>
            <option value="sharp">No focus blur (default)</option>
            <option value="original">Original random (legacy)</option>
            <option value="fixed">Fixed material and focus</option>
          </select>
        </label>
        <p>Quality options apply to Canvas 2D.</p>
        <p role="status">
          {session.markerCount} / 12 markers{session.markerSecondsLeft ? ` · Capturing next ${session.markerSecondsLeft}s` : ''}
        </p>
      </div>
    </details>
  )
}
