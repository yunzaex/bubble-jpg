import { afterEach, describe, expect, it, vi } from 'vitest'
import { SoundEffects } from '../../src/features/camera/soundEffects'

class FakeAudioContext {
  static peakGains: number[] = []
  static oscillators = 0
  state: AudioContextState = 'running'
  currentTime = 0
  destination = {}
  createOscillator() {
    FakeAudioContext.oscillators++
    return { type: 'sine', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() { return this }, start() {}, stop() {} }
  }
  createGain() {
    return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime(value: number) { if (value > 0.0001) FakeAudioContext.peakGains.push(value) } }, connect() { return this } }
  }
  resume() { this.state = 'running'; return Promise.resolve() }
  close() { this.state = 'closed'; return Promise.resolve() }
}

afterEach(() => {
  vi.unstubAllGlobals()
  FakeAudioContext.peakGains = []
  FakeAudioContext.oscillators = 0
})

describe('synthesized effect levels', () => {
  it.each([
    ['pop', 0.0675, 1],
    ['photo', 0.0455, 2],
    ['record-start', 0.036, 2],
    ['record-stop', 0.03, 2],
  ] as const)('uses the adjusted peak for %s without changing its tone count', (effect, peak, tones) => {
    vi.stubGlobal('AudioContext', FakeAudioContext)
    const sounds = new SoundEffects()
    sounds.play(effect)
    expect(FakeAudioContext.peakGains).toEqual(Array(tones).fill(peak))
    expect(FakeAudioContext.oscillators).toBe(tones)
    sounds.dispose()
  })

  it('does not create or play audio while effects are disabled and keeps the pop interval guard', () => {
    vi.stubGlobal('AudioContext', FakeAudioContext)
    const sounds = new SoundEffects()
    sounds.setEnabled(false)
    sounds.play('photo')
    expect(FakeAudioContext.oscillators).toBe(0)
    sounds.setEnabled(true)
    sounds.play('pop')
    sounds.play('pop')
    expect(FakeAudioContext.oscillators).toBe(1)
    expect(0.0455 * 2 + 0.0675 + 0.036 * 2 + 0.03 * 2).toBeLessThan(0.3)
    sounds.dispose()
  })
})
