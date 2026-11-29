import { gestureConfig } from './gestureConfig'

type State = 'IDLE' | 'READY' | 'BLOWING' | 'RELEASING'
type HandInput = { id: number; circle: boolean }

class GestureHold {
  elapsed = 0
  private lastSeen?: number
  private lastPositive?: number

  update(value: boolean | undefined, now: number) {
    if (value === false || this.expired(now)) this.clear()
    if (value !== true) {
      this.lastPositive = undefined
      return
    }

    if (this.lastPositive !== undefined) this.elapsed += now - this.lastPositive
    this.lastPositive = this.lastSeen = now
  }

  get active() {
    return this.lastSeen !== undefined
  }

  expired(now: number) {
    return this.lastSeen !== undefined && now - this.lastSeen > gestureConfig.trackingGraceMs
  }

  clear() {
    this.elapsed = 0
    this.lastSeen = this.lastPositive = undefined
  }
}

export class GestureMachine {
  private state: State = 'IDLE'
  private handId?: number
  private lastFrame?: number
  private releasingAt = 0
  private needsNeutralMouth = false
  private circleHold = new GestureHold()
  private mouthHold = new GestureHold()
  private readyMouthHold = new GestureHold()
  private neutralMouthHold = new GestureHold()

  update(hands: readonly HandInput[], mouth: boolean | undefined, now: number) {
    const gap = this.lastFrame !== undefined && now - this.lastFrame > gestureConfig.trackingGraceMs
    const mouthExpired = this.mouthHold.expired(now)
    this.lastFrame = now
    this.mouthHold.update(mouth, now)
    if (this.needsNeutralMouth) {
      this.neutralMouthHold.update(mouth === false, now)
      if (this.neutralMouthHold.elapsed >= gestureConfig.neutralMouthMs) this.needsNeutralMouth = false
    }

    if (this.state === 'RELEASING') {
      if (now - this.releasingAt >= gestureConfig.releaseMs) this.resetCircle()
      return this.snapshot()
    }

    if (gap) {
      if (this.state === 'BLOWING') {
        this.release(now, mouth)
        return this.snapshot()
      }
      this.resetCircle()
    }

    if (this.needsNeutralMouth) return this.snapshot()

    this.handId ??= hands.find((hand) => hand.circle)?.id
    const circle = hands.find((hand) => hand.id === this.handId)?.circle
    const circleExpired = this.circleHold.expired(now)
    this.circleHold.update(circle, now)
    switch (this.state) {
      case 'IDLE':
        if (!this.circleHold.active) this.handId = undefined
        if (circle && this.circleHold.elapsed >= gestureConfig.circleHoldMs) {
          this.state = 'READY'
          this.readyMouthHold.update(mouth, now)
        }
        break
      case 'READY':
        if (circleExpired || !this.circleHold.active) this.resetCircle()
        else {
          this.readyMouthHold.update(mouth, now)
          if (circle && mouth && this.readyMouthHold.elapsed >= gestureConfig.mouthHoldMs) this.state = 'BLOWING'
        }
        break
      case 'BLOWING':
        if (circleExpired || mouthExpired || !this.circleHold.active || !this.mouthHold.active) {
          this.release(now, mouth)
        }
        break
    }

    return this.snapshot()
  }

  private release(now: number, mouth: boolean | undefined) {
    this.state = 'RELEASING'
    this.releasingAt = now
    this.needsNeutralMouth = true
    this.neutralMouthHold.clear()
    this.neutralMouthHold.update(mouth === false, now)
  }

  private resetCircle() {
    this.state = 'IDLE'
    this.handId = undefined
    this.circleHold.clear()
    this.readyMouthHold.clear()
  }

  private snapshot() {
    return { state: this.state, handId: this.handId, mouthHeldMs: this.mouthHold.elapsed }
  }
}
