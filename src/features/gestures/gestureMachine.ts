import { gestureConfig } from './gestureConfig'
import type { DiagnosticSink } from '../diagnostics/diagnosticEvents'

type State = 'IDLE' | 'READY' | 'BLOWING' | 'RELEASING'
type HandInput = { id: number; circle: boolean; distance: number | undefined; distanceUnavailable?: string }

class GestureHold {
  elapsed = 0
  private lastSeen?: number
  private lastPositive?: number

  update(value: boolean | undefined, now: number) {
    if (value === false || (this.lastSeen !== undefined && now - this.lastSeen > gestureConfig.trackingGraceMs)) {
      this.clear()
    }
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

  clear() {
    this.elapsed = 0
    this.lastSeen = this.lastPositive = undefined
  }
}

export class GestureMachine {
  private state: State = 'IDLE'
  private handId?: number
  private filmHandId?: number
  private releasingAt = 0
  private needsNeutralMouth = false
  private circles = new Map<number, GestureHold>()
  private proximity = new Map<number, { near: boolean; seenAt: number; limit: number }>()
  private mouthHold = new GestureHold()
  private neutralMouthHold = new GestureHold()
  private effectiveGrowthMs = 0
  private lastValidAt = 0
  private previousSampleValid = false

  constructor(private diagnostics?: DiagnosticSink) {}

  update(hands: readonly HandInput[], mouth: boolean | undefined, now: number) {
    const before = this.state
    let transitionReason: string | undefined
    const growthReasons = this.diagnostics ? [] as string[] : undefined
    this.mouthHold.update(mouth, now)
    this.neutralMouthHold.update(mouth === false, now)
    if (this.neutralMouthHold.elapsed >= gestureConfig.neutralMouthMs) this.needsNeutralMouth = false

    // Each input qualifies independently, even before the other is present.
    for (const hand of hands) {
      if (!this.circles.has(hand.id) && hand.circle) this.circles.set(hand.id, new GestureHold())
      if (hand.circle && hand.distance !== undefined) {
        const previous = this.proximity.get(hand.id)
        const held = previous?.near && now - previous.seenAt <= gestureConfig.trackingGraceMs
        const limit = gestureConfig.proximity[held ? 'exit' : 'enter']
        const near = hand.distance <= limit
        this.proximity.set(hand.id, { near, seenAt: now, limit })
      } else if (!hand.circle) this.proximity.delete(hand.id)
    }
    for (const [id, hold] of this.circles) {
      hold.update(hands.find((hand) => hand.id === id)?.circle, now)
      if (!hold.active) this.circles.delete(id)
    }
    const ready = [...this.circles].filter(([, hold]) => hold.elapsed >= gestureConfig.circleHoldMs)
    this.filmHandId = ready.find(([id]) => id === this.filmHandId)?.[0] ?? ready.at(0)?.[0]
    for (const [id, sample] of this.proximity) {
      if (now - sample.seenAt > gestureConfig.trackingGraceMs) this.proximity.delete(id)
    }
    if (this.diagnostics) {
      for (const hand of hands) {
        const sample = this.proximity.get(hand.id)
        this.diagnostics.report('proximity', {
          handId: hand.id, distance: hand.distance ?? null, near: sample?.near ?? null,
          source: hand.distance !== undefined ? 'current' : sample ? 'cached' : 'missing',
          ageMs: sample ? now - sample.seenAt : null, limit: sample?.limit, unavailable: hand.distanceUnavailable,
        })
      }
      for (const [handId, sample] of this.proximity) {
        if (hands.some((hand) => hand.id === handId)) continue
        this.diagnostics.report('proximity', {
          handId, distance: null, near: sample.near, source: 'cached',
          ageMs: now - sample.seenAt, limit: sample.limit, unavailable: 'hand_not_observed',
        })
      }
    }

    const current = hands.find((hand) => hand.id === this.handId)
    const near = current?.distance === undefined ? undefined : this.proximity.get(current.id)?.near

    if (this.state === 'BLOWING') {
      const releaseReason = current?.circle === false ? 'ring_opened'
        : near === false ? 'left_proximity'
        : this.neutralMouthHold.elapsed >= gestureConfig.mouthReleaseMs ? 'mouth_released'
        : now - this.lastValidAt > gestureConfig.trackingGraceMs ? 'growth_grace_expired'
        : undefined
      if (releaseReason) {
        transitionReason = releaseReason
        growthReasons?.push(releaseReason)
        this.state = 'RELEASING'
        this.releasingAt = now
        this.needsNeutralMouth = this.neutralMouthHold.elapsed < gestureConfig.neutralMouthMs
      } else {
        const valid = current?.circle === true && mouth === true && near === true
        if (valid) {
          if (this.previousSampleValid) this.effectiveGrowthMs += now - this.lastValidAt
          this.lastValidAt = now
        }
        if (!valid && growthReasons) {
          if (!current) growthReasons.push('growth_hand_missing')
          if (mouth !== true) growthReasons.push(mouth === undefined ? 'mouth_missing' : 'mouth_releasing')
          if (near === undefined) growthReasons.push('distance_unobserved')
        }
        this.previousSampleValid = valid
      }
    } else if (this.state !== 'RELEASING' || now - this.releasingAt >= gestureConfig.releaseMs) {
      const eligible = hands.flatMap(({ id, distance }) =>
        distance !== undefined && this.proximity.get(id)?.near && ready.some(([readyId]) => readyId === id)
          ? [{ id, distance }] : [],
      ).sort((a, b) => a.distance - b.distance)[0]
      const kept = ready.find(([id]) => id === this.handId)
      this.handId = eligible?.id ?? kept?.[0] ?? ready[0]?.[0]
      this.effectiveGrowthMs = 0
      this.state = this.handId === undefined ? 'IDLE' : 'READY'
      if (eligible && mouth === true && this.mouthHold.elapsed >= gestureConfig.mouthHoldMs && !this.needsNeutralMouth) {
        transitionReason = 'growth_conditions_met'
        this.state = 'BLOWING'
        this.lastValidAt = now
        this.previousSampleValid = true
      } else {
        if (growthReasons) {
          if (!ready.length) growthReasons.push('circle_not_qualified')
          else if (!eligible) {
            const observed = hands.filter((hand) => ready.some(([id]) => hand.id === id))
            growthReasons.push(observed.some((hand) => hand.distance !== undefined) ? 'out_of_proximity' : 'distance_unobserved')
          }
          if (mouth !== true) growthReasons.push(mouth === undefined ? 'mouth_missing' : 'mouth_rejected')
          else if (this.mouthHold.elapsed < gestureConfig.mouthHoldMs) growthReasons.push('mouth_hold_pending')
          if (this.needsNeutralMouth) growthReasons.push('rearm_needs_neutral')
        }
        transitionReason = this.state === 'READY' ? (before === 'RELEASING' ? 'release_finished_ring_held' : 'circle_qualified')
          : before === 'RELEASING' ? 'release_finished_no_ring' : 'qualified_circle_lost'
      }
    } else {
      growthReasons?.push('release_cooldown')
    }
    if (this.diagnostics && growthReasons) {
      const filmReason = this.filmHandId !== undefined
        ? hands.some((hand) => hand.id === this.filmHandId) ? 'circle_qualified' : 'circle_cached'
        : !hands.length ? 'hand_missing' : hands.some((hand) => hand.circle) ? 'circle_hold_pending' : 'circle_rejected'
      if (before !== this.state && transitionReason) {
        this.diagnostics.report('transition', {
          from: before, to: this.state, reason: transitionReason, handId: this.handId ?? null,
          effectiveGrowthMs: this.effectiveGrowthMs,
        })
      }
      this.diagnostics.report('gesture', {
        state: this.state, handId: this.handId ?? null, filmHandId: this.filmHandId ?? null,
        filmReason, growthReasons, circleHeldMs: Math.max(0, ...[...this.circles.values()].map((hold) => hold.elapsed)),
        mouthHeldMs: this.mouthHold.elapsed, neutralHeldMs: this.neutralMouthHold.elapsed,
        effectiveGrowthMs: this.effectiveGrowthMs, releaseRemainingMs: this.state === 'RELEASING'
          ? Math.max(0, gestureConfig.releaseMs - (now - this.releasingAt)) : 0,
        rearmPending: this.needsNeutralMouth,
      })
    }

    const hand = hands.find((candidate) => candidate.id === this.handId)
    const distance = hand?.distance
    return {
      state: this.state,
      handId: this.handId,
      filmHandId: this.filmHandId,
      mouthHeldMs: this.mouthHold.elapsed,
      distance,
      near: this.handId === undefined ? undefined : this.proximity.get(this.handId)?.near,
      effectiveGrowthMs: this.effectiveGrowthMs,
      growthObserved: this.state === 'BLOWING' && this.previousSampleValid,
    }
  }
}
