import { mirrorLandmark } from '../camera/coordinates'
import type { Point } from '../camera/coordinates'
import { gestureConfig } from '../gestures/gestureConfig'
import type { GestureSnapshot } from '../gestures/gestureTracker'
import type { BubbleSource } from '../diagnostics/diagnosticEvents'
import type { DiagnosticSession } from '../diagnostics/diagnosticSession'
import { projectRing, projectSoapFilm } from './bubbleAnchor'
import type { CameraFrame } from './bubbleAnchor'
import { bubbleBlur, BubbleField, bubbleFieldConfig, createBubble } from './bubblePhysics'
import type { Bubble } from './bubblePhysics'
import { segmentCircleHit } from './collision'

export const bubbleInteractionConfig = {
  minRadius: 10,
  maxInitialRadius: 32,
  maxRadius: 80,
  growthPerSecond: 17,
  maxGrowthMs: 4_000,
  popSeconds: 0.32,
}

type InteractionGesture = Pick<GestureSnapshot, 'state' | 'handId' | 'filmHandId' | 'effectiveGrowthMs' | 'growthObserved'> & {
  hands: readonly { id: number; ring?: readonly Point[]; indexOnly: boolean; indexTip: Point }[]
}

export interface BubblePop extends Point {
  radius: number
  contact: Point
  age: number
}

export class BubbleInteraction {
  private field = new BubbleField()
  private ring?: readonly Point[]
  private ringHandId?: number
  private filmRing?: readonly Point[]
  private filmHandId?: number
  private filmObserved = false
  private growing?: { bubble: Bubble; startRadius: number; startGrowthMs: number; appliedGrowthMs?: number }
  private tips = new Map<number, Point>()
  private lastFrame?: CameraFrame
  private lastTimestamp?: number
  private pops: BubblePop[] = []
  lastHit?: Point

  constructor(private config = bubbleInteractionConfig, private diagnostics?: DiagnosticSession, private onPop?: () => void) {}

  spawn(x: number, y: number, source: BubbleSource = 'pointer') {
    const reserved = this.growing ? 1 : 0
    if (this.field.active.length + reserved < bubbleFieldConfig.maxBubbles) {
      const bubble = this.field.spawn(x, y)
      if (this.diagnostics && bubble) this.diagnostics.report('bubble', {
        action: 'created', source, id: this.diagnostics.bubbleInfo(bubble, source).id, radius: bubble.radius,
      })
    } else this.diagnostics?.report('bubble', { action: 'blocked', source, id: null, reason: 'capacity' })
  }

  clearTracking() {
    this.ring = this.growing = undefined
    this.ringHandId = undefined
    this.filmRing = this.filmHandId = undefined
    this.filmObserved = false
    this.tips.clear()
    this.lastFrame = this.lastTimestamp = undefined
    this.lastHit = undefined
  }

  track(gesture: InteractionGesture, frame: CameraFrame, timestamp: number) {
    this.collide(gesture.hands, frame, timestamp)
    if (this.filmHandId !== gesture.filmHandId) this.filmRing = undefined
    this.filmHandId = gesture.filmHandId
    const filmRing = gesture.hands.find((hand) => hand.id === gesture.filmHandId)?.ring
    if (filmRing) this.filmRing = filmRing
    if (this.diagnostics) this.filmObserved = Boolean(filmRing)

    if (gesture.state === 'IDLE') {
      this.ring = this.growing = undefined
      this.ringHandId = undefined
      this.diagnostics?.report('growth', {
        reason: 'awaiting_gesture', effectiveGrowthMs: gesture.effectiveGrowthMs,
        radius: null, bubbleId: null, anchorSource: 'missing',
      })
      return
    }

    if (this.ringHandId !== gesture.handId) this.ring = undefined
    this.ringHandId = gesture.handId
    const ring = gesture.hands.find((hand) => hand.id === gesture.handId)?.ring
    const nextAnchor = ring && projectRing(ring, frame)
    if (nextAnchor) this.ring = ring
    const anchor = nextAnchor ?? (this.ring && projectRing(this.ring, frame))
    let reason = 'awaiting_gesture'

    if (gesture.state === 'BLOWING' && anchor) {
      if (!this.growing && !this.field.full && gesture.growthObserved) {
        const startRadius = Math.min(this.config.maxRadius, this.config.maxInitialRadius, Math.max(this.config.minRadius, anchor.radius))
        const bubble = createBubble(anchor.x, anchor.y, { radius: startRadius })
        this.growing = { bubble, startRadius, startGrowthMs: gesture.effectiveGrowthMs }
        if (this.diagnostics) this.diagnostics.report('bubble', {
          action: 'created', source: 'gesture', id: this.diagnostics.bubbleInfo(bubble, 'gesture').id,
          radius: bubble.radius, effectiveGrowthMs: gesture.effectiveGrowthMs,
        })
      }
      if (this.growing) {
        const { bubble, startRadius, startGrowthMs } = this.growing
        const elapsed = Math.min(this.config.maxGrowthMs, Math.max(0, gesture.effectiveGrowthMs - startGrowthMs))
        const radius = Math.min(this.config.maxRadius, startRadius + elapsed / 1_000 * this.config.growthPerSecond)
        bubble.radius = Math.max(bubble.radius, radius)
        bubble.blur = bubbleBlur(bubble.radius, bubble.focus)
        if (this.diagnostics) {
          this.growing.appliedGrowthMs = elapsed
          reason = !gesture.growthObserved ? 'growth_paused'
            : bubble.radius >= this.config.maxRadius ? 'radius_limit'
            : elapsed >= this.config.maxGrowthMs ? 'time_limit' : 'growing'
        }
      } else if (this.diagnostics) reason = this.field.full ? 'capacity' : 'growth_unobserved'
    } else if (gesture.state === 'BLOWING') reason = 'growth_anchor_missing'

    if (gesture.state === 'RELEASING') {
      if (this.growing) {
        const { bubble } = this.growing
        if (anchor) {
          bubble.x = anchor.x
          bubble.y = anchor.y
        }
        this.field.add(bubble)
        if (this.diagnostics) this.diagnostics.report('bubble', {
          action: 'released', source: 'gesture', id: this.diagnostics.bubbleInfo(bubble).id,
          radius: bubble.radius, effectiveGrowthMs: gesture.effectiveGrowthMs, appliedGrowthMs: this.growing.appliedGrowthMs,
        })
      }
      if (!nextAnchor) this.ring = undefined
      this.growing = undefined
      reason = 'release_cooldown'
    }
    if (this.diagnostics) {
      const bubble = this.growing?.bubble
      this.diagnostics.report('growth', {
        reason, effectiveGrowthMs: gesture.effectiveGrowthMs, radius: bubble?.radius ?? null,
        appliedGrowthMs: this.growing?.appliedGrowthMs,
        bubbleId: bubble ? this.diagnostics.bubbleInfo(bubble).id : null,
        anchorSource: nextAnchor ? 'current' : anchor ? 'cached' : 'missing',
      })
    }
  }

  update(seconds: number, width: number, height: number) {
    if (this.growing) this.growing.bubble.age += seconds
    for (const pop of this.pops) pop.age += seconds
    if (this.pops.length) this.pops = this.pops.filter((pop) => pop.age < this.config.popSeconds)
    return this.field.update(seconds, width, height)
  }

  attached(frame: CameraFrame) {
    const bubble = this.growing?.bubble
    const anchor = bubble && this.ring ? projectRing(this.ring, frame) : undefined
    if (anchor && bubble) {
      bubble.x = anchor.x
      bubble.y = anchor.y
    }
    const film = !bubble && this.filmRing ? projectSoapFilm(this.filmRing, frame) : undefined
    return {
      anchor: bubble ? anchor : film, film, bubble, startRadius: this.growing?.startRadius,
      filmSource: this.filmObserved ? 'current' as const : this.filmRing ? 'cached' as const : 'missing' as const,
    }
  }

  get popEffects(): readonly BubblePop[] {
    return this.pops
  }

  private collide(hands: InteractionGesture['hands'], frame: CameraFrame, timestamp: number) {
    const previous = this.lastFrame
    if (!previous || previous.x !== frame.x || previous.y !== frame.y
      || previous.width !== frame.width || previous.height !== frame.height || previous.mirrored !== frame.mirrored
      || (this.lastTimestamp !== undefined && timestamp - this.lastTimestamp > gestureConfig.trackingGraceMs)) {
      this.tips.clear()
    }
    this.lastFrame = frame
    this.lastTimestamp = timestamp

    const tips = new Map<number, Point>()
    for (const hand of hands) {
      if (!hand.indexOnly) continue
      const end = mirrorLandmark(hand.indexTip, frame)
      const start = this.tips.get(hand.id) ?? end
      tips.set(hand.id, end)
      for (const bubble of this.field.active.slice()) {
        const contact = segmentCircleHit(start, end, bubble)
        if (!contact) continue
        this.field.remove(bubble)
        this.onPop?.()
        if (this.diagnostics) this.diagnostics.report('bubble', {
          action: 'popped', ...this.diagnostics.bubbleInfo(bubble), radius: bubble.radius,
        })
        this.lastHit = contact
        this.pops.push({ x: bubble.x, y: bubble.y, radius: bubble.radius, contact, age: 0 })
      }
    }
    this.tips = tips
  }
}
