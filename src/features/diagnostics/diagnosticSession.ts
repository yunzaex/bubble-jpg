import type { BubbleSource, DiagnosticEvent, DiagnosticEvents, DiagnosticSink, QualityMode } from './diagnosticEvents'

const recentMs = 20_000
const markerSideMs = 10_000
const maxMarkers = 12
const maxRecentEvents = 8_192

export class DiagnosticSession implements DiagnosticSink {
  private origin: number
  private seq = 0
  private recent: DiagnosticEvent[] = []
  private first = 0
  private pinned = new Map<number, DiagnosticEvent>()
  private markers: { id: number; atMs: number; fromMs: number; untilMs: number; stoppedAt?: number }[] = []
  private transitions: { atMs: number; data: DiagnosticEvents['transition'] }[] = []
  private bubbles = new WeakMap<object, { id: number; source?: BubbleSource }>()
  private nextBubbleId = 0
  private stoppedAt?: number
  recording = false
  recordingEpoch = 0
  quality: QualityMode = 'sharp'
  gesture?: DiagnosticEvents['gesture']
  film?: DiagnosticEvents['film']
  growth?: DiagnosticEvents['growth']
  tracking?: DiagnosticEvents['tracking']['action']

  constructor(private now: () => number = () => performance.now()) {
    this.origin = now()
  }

  get hasLog() { return this.recent.length > this.first || this.pinned.size > 0 }
  get markerCount() { return this.markers.length }
  get canMark() { return this.recording && this.markers.length < maxMarkers }
  get history() { return this.transitions }
  get markerSecondsLeft() {
    const latest = this.markers.at(-1)
    if (!this.recording || !latest || latest.stoppedAt !== undefined) return 0
    return Math.max(0, Math.ceil((latest.untilMs - this.relativeTime()) / 1_000))
  }

  bubbleInfo(bubble: object, source?: BubbleSource) {
    const existing = this.bubbles.get(bubble)
    if (existing) return existing
    const info = { id: ++this.nextBubbleId, source }
    this.bubbles.set(bubble, info)
    return info
  }

  start() {
    if (this.recording) return
    this.stoppedAt = undefined
    this.recording = true
    this.recordingEpoch++
    this.report('recording', { action: 'start', quality: this.quality })
  }

  stop() {
    if (!this.recording) return
    this.report('recording', { action: 'stop', quality: this.quality })
    this.stoppedAt = this.relativeTime()
    for (const marker of this.markers) {
      if (marker.stoppedAt === undefined && marker.untilMs > this.stoppedAt) marker.stoppedAt = this.stoppedAt
    }
    this.recording = false
  }

  reset() {
    this.recent = []
    this.first = 0
    this.pinned.clear()
    this.markers = []
    this.transitions = []
    this.seq = 0
    this.origin = this.now()
    this.stoppedAt = undefined
    if (this.recording) {
      this.recordingEpoch++
      this.report('recording', { action: 'start', quality: this.quality })
    }
  }

  mark() {
    if (!this.canMark) return
    const atMs = this.relativeTime()
    const id = this.markers.length + 1
    const fromMs = Math.max(0, atMs - markerSideMs)
    this.markers.push({ id, atMs, fromMs, untilMs: atMs + markerSideMs })
    for (let i = this.first; i < this.recent.length; i++) {
      const event = this.recent[i]
      if (event.atMs >= fromMs) this.pinned.set(event.seq, event)
    }
    this.report('marker', { id })
  }

  setQuality(mode: QualityMode) {
    this.quality = mode
    this.report('quality', { mode })
  }

  report<K extends keyof DiagnosticEvents>(type: K, data: DiagnosticEvents[K]) {
    if (type === 'film') this.film = data as DiagnosticEvents['film']
    if (type === 'gesture') this.gesture = data as DiagnosticEvents['gesture']
    if (type === 'growth') this.growth = data as DiagnosticEvents['growth']
    if (type === 'tracking') {
      this.tracking = (data as DiagnosticEvents['tracking']).action
      if (this.tracking === 'stopped' || this.tracking === 'failed') this.gesture = this.film = this.growth = undefined
    }
    if (type === 'transition') {
      this.transitions = [...this.transitions.slice(-4), {
        atMs: this.relativeTime(), data: data as DiagnosticEvents['transition'],
      }]
    }
    if (!this.recording) return

    const atMs = this.relativeTime()
    const event = { seq: ++this.seq, atMs, type, data } as DiagnosticEvent
    this.recent.push(event)
    this.trim(atMs)
    const active = this.markers.at(-1)
    if (active && active.stoppedAt === undefined && atMs <= active.untilMs) this.pinned.set(event.seq, event)
  }

  exportLog() {
    const atMs = this.stoppedAt ?? this.relativeTime()
    this.trim(atMs)
    const events = new Map(this.pinned)
    for (let i = this.first; i < this.recent.length; i++) {
      const event = this.recent[i]
      events.set(event.seq, event)
    }
    return {
      schemaVersion: 1,
      elapsedMs: atMs,
      recording: this.recording,
      recentWindowMs: recentMs,
      markers: this.markers.map((marker) => ({
        ...marker, capturedThroughMs: Math.min(marker.untilMs, marker.stoppedAt ?? atMs),
      })),
      events: [...events.values()].sort((a, b) => a.seq - b.seq),
    }
  }

  private relativeTime() {
    return Math.round(this.now() - this.origin)
  }

  private trim(atMs: number) {
    while (this.first < this.recent.length && (this.recent[this.first].atMs < atMs - recentMs
      || this.recent.length - this.first > maxRecentEvents)) this.first++
    if (this.first >= 1_024) {
      this.recent = this.recent.slice(this.first)
      this.first = 0
    }
  }
}
