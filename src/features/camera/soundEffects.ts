export type SoundEffect = 'pop' | 'photo' | 'record-start' | 'record-stop'

/** Small synthesized camera sounds; no audio assets, network requests, or microphone access. */
export class SoundEffects {
  private context?: AudioContext
  private enabled = true
  private lastPopAt = -Infinity

  setEnabled(enabled: boolean) { this.enabled = enabled }

  unlock() {
    if (!this.enabled) return
    try {
      this.context ??= new AudioContext()
      if (this.context.state === 'suspended') void this.context.resume().catch(() => {})
    } catch { /* Audio is optional and must never interrupt camera interactions. */ }
  }

  play(effect: SoundEffect) {
    if (!this.enabled) return
    const now = performance.now()
    if (effect === 'pop' && now - this.lastPopAt < 100) return
    if (effect === 'pop') this.lastPopAt = now
    try {
      this.unlock()
      const context = this.context
      if (!context) return
      if (context.state === 'suspended') {
        void context.resume().then(() => { if (this.enabled) this.schedule(effect) }).catch(() => {})
        return
      }
      if (context.state !== 'running') return
      this.schedule(effect)
    } catch { /* Unsupported or unavailable audio never affects app behavior. */ }
  }

  private schedule(effect: SoundEffect) {
    try {
      const context = this.context
      if (!context || context.state !== 'running' || !this.enabled) return
      const start = context.currentTime
      const tone = (frequency: number, duration: number, gain: number, type: OscillatorType, offset = 0) => {
        const oscillator = context.createOscillator()
        const volume = context.createGain()
        oscillator.type = type
        oscillator.frequency.setValueAtTime(frequency, start + offset)
        if (effect === 'pop' || effect === 'photo') oscillator.frequency.exponentialRampToValueAtTime(Math.max(80, frequency * 0.58), start + offset + duration)
        volume.gain.setValueAtTime(0.0001, start + offset)
        volume.gain.exponentialRampToValueAtTime(gain, start + offset + 0.008)
        volume.gain.exponentialRampToValueAtTime(0.0001, start + offset + duration)
        oscillator.connect(volume).connect(context.destination)
        oscillator.start(start + offset)
        oscillator.stop(start + offset + duration + 0.01)
      }
      if (effect === 'pop') tone(720, 0.075, 0.0675, 'sine')
      else if (effect === 'photo') { tone(1500, 0.045, 0.0455, 'square'); tone(900, 0.11, 0.0455, 'sine', 0.035) }
      else if (effect === 'record-start') { tone(660, 0.09, 0.036, 'sine'); tone(880, 0.11, 0.036, 'sine', 0.075) }
      else { tone(880, 0.08, 0.03, 'sine'); tone(587, 0.12, 0.03, 'sine', 0.07) }
    } catch { /* Unsupported or unavailable audio never affects app behavior. */ }
  }

  dispose() {
    const context = this.context
    this.context = undefined
    if (context && context.state !== 'closed') void context.close().catch(() => {})
  }
}
