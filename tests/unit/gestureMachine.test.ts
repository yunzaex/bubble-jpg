import { expect, it } from 'vitest'
import { GestureMachine } from '../../src/features/gestures/gestureMachine'

const circle = [{ id: 1, circle: true, distance: 0.30 }]
const far = [{ id: 1, circle: true, distance: 0.65 }]
const open = [{ id: 1, circle: false, distance: undefined }]

function blow(machine: GestureMachine) {
  expect(machine.update(circle, false, 0).state).toBe('IDLE')
  expect(machine.update(circle, false, 149).state).toBe('IDLE')
  expect(machine.update(circle, false, 150).state).toBe('READY')
  expect(machine.update(circle, true, 200).state).toBe('READY')
  expect(machine.update(circle, true, 319).state).toBe('READY')
  expect(machine.update(circle, true, 320)).toMatchObject({
    state: 'BLOWING', mouthHeldMs: 120, handId: 1, effectiveGrowthMs: 0,
  })
}

it('grows after both inputs qualify when the mouth was held first, excluding pre-hold time', () => {
  const machine = new GestureMachine()
  machine.update([], true, 0)
  machine.update([], true, 150)
  machine.update(circle, true, 200)
  expect(machine.update(circle, true, 349).state).toBe('IDLE')
  expect(machine.update(circle, true, 350)).toMatchObject({ state: 'BLOWING', effectiveGrowthMs: 0 })
  expect(machine.update(circle, true, 420).effectiveGrowthMs).toBe(70)
})

it('retains READY at a distance and uses separate distance thresholds when entering and exiting', () => {
  const machine = new GestureMachine()
  const boundary = [{ id: 1, circle: true, distance: 0.50 }]
  machine.update(far, true, 0)
  expect(machine.update(far, true, 150)).toMatchObject({ state: 'READY', near: false, effectiveGrowthMs: 0 })
  expect(machine.update(boundary, true, 210)).toMatchObject({ state: 'READY', near: false })
  expect(machine.update(circle, true, 270)).toMatchObject({ state: 'BLOWING', near: true, effectiveGrowthMs: 0 })
  expect(machine.update(boundary, true, 335)).toMatchObject({ state: 'BLOWING', near: true, effectiveGrowthMs: 65 })
  expect(machine.update(far, true, 400)).toMatchObject({ state: 'RELEASING', near: false, effectiveGrowthMs: 65 })
})

it('cycles with a held ring after neutral rearm but never repeats one continuous pucker', () => {
  const machine = new GestureMachine()
  blow(machine)
  expect(machine.update(far, true, 380).state).toBe('RELEASING')
  expect(machine.update(circle, true, 550).state).toBe('RELEASING')
  expect(machine.update(circle, true, 560).state).toBe('READY')
  expect(machine.update(circle, true, 660).state).toBe('READY')
  expect(machine.update(circle, false, 720).state).toBe('READY')
  expect(machine.update(circle, true, 780).state).toBe('READY')
  machine.update(circle, false, 800)
  expect(machine.update(circle, false, 900).state).toBe('READY')
  machine.update(circle, true, 950)
  expect(machine.update(circle, true, 1070)).toMatchObject({ state: 'BLOWING', effectiveGrowthMs: 0 })
})

it('keeps the film eligible after opening and closing the mouth without a ring', () => {
  const machine = new GestureMachine()
  machine.update([], true, 0)
  machine.update([], false, 100)
  machine.update(circle, false, 150)
  expect(machine.update(circle, false, 300).state).toBe('READY')
  expect(machine.update(circle, true, 360).state).toBe('READY')
  expect(machine.update(circle, false, 420).state).toBe('READY')
  expect(machine.update(open, true, 480).state).toBe('IDLE')
})

it('pauses effective time on occlusion and on a brief unreliable mouth sample', () => {
  const machine = new GestureMachine()
  blow(machine)
  expect(machine.update(circle, true, 350).effectiveGrowthMs).toBe(30)
  expect(machine.update([], undefined, 370)).toMatchObject({ state: 'BLOWING', effectiveGrowthMs: 30 })
  expect(machine.update(circle, true, 470)).toMatchObject({ state: 'BLOWING', effectiveGrowthMs: 30 })
  expect(machine.update(circle, true, 520)).toMatchObject({ state: 'BLOWING', effectiveGrowthMs: 80 })
  expect(machine.update(circle, false, 570)).toMatchObject({ state: 'BLOWING', effectiveGrowthMs: 80 })
  expect(machine.update(circle, true, 620)).toMatchObject({ state: 'BLOWING', effectiveGrowthMs: 80 })
  expect(machine.update(circle, false, 670).state).toBe('BLOWING')
  expect(machine.update(circle, false, 760).state).toBe('RELEASING')
  expect(machine.update(circle, false, 940).state).toBe('READY')
})

it('ends a blow when an occluded face returns after the grace period', () => {
  const machine = new GestureMachine()
  blow(machine)
  expect(machine.update([{ ...circle[0], distance: undefined }], undefined, 460).state).toBe('BLOWING')
  expect(machine.update(circle, true, 521).state).toBe('RELEASING')
})

it('does not use a second hand to hide tracking loss or a stalled video to complete a hold', () => {
  const machine = new GestureMachine()
  blow(machine)
  const otherHand = [{ id: 2, circle: true, distance: 0.30 }]
  expect(machine.update(otherHand, true, 470).state).toBe('BLOWING')
  expect(machine.update(otherHand, true, 521).state).toBe('RELEASING')

  const stalled = new GestureMachine()
  stalled.update(circle, true, 0)
  expect(stalled.update(circle, true, 250).state).toBe('IDLE')
})

it('selects a valid near ring even if the other hand appeared first', () => {
  const machine = new GestureMachine()
  const both = [...far, { ...circle[0], id: 2 }]
  machine.update(both, true, 0)
  expect(machine.update(both, true, 150)).toMatchObject({ state: 'BLOWING', handId: 2, filmHandId: 1 })
  expect(machine.update([far[0], { ...open[0], id: 2 }], true, 210).state).toBe('RELEASING')
})
