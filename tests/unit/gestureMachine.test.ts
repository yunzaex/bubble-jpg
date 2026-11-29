import { expect, it } from 'vitest'
import { GestureMachine } from '../../src/features/gestures/gestureMachine'

const circle = [{ id: 1, circle: true }]

function blow(machine: GestureMachine) {
  expect(machine.update(circle, false, 0).state).toBe('IDLE')
  expect(machine.update(circle, false, 149).state).toBe('IDLE')
  expect(machine.update(circle, false, 150).state).toBe('READY')
  expect(machine.update(circle, true, 200).state).toBe('READY')
  expect(machine.update(circle, true, 319).state).toBe('READY')
  expect(machine.update(circle, true, 320)).toMatchObject({ state: 'BLOWING', mouthHeldMs: 120, handId: 1 })
}

it('releases once and requires a neutral mouth before a second cycle', () => {
  const machine = new GestureMachine()
  blow(machine)
  expect(machine.update([{ id: 1, circle: false }, { id: 2, circle: true }], true, 380).state).toBe('RELEASING')
  expect(machine.update(circle, true, 550).state).toBe('RELEASING')
  expect(machine.update(circle, true, 560).state).toBe('IDLE')
  expect(machine.update(circle, true, 660).state).toBe('IDLE')
  expect(machine.update(circle, false, 720).state).toBe('IDLE')
  expect(machine.update(circle, true, 780).state).toBe('IDLE')
  expect(machine.update(circle, false, 800).state).toBe('IDLE')
  expect(machine.update(circle, false, 900).state).toBe('IDLE')
  expect(machine.update(circle, false, 1050).state).toBe('READY')
})

it('tolerates a short hand and face occlusion without counting missing mouth time', () => {
  const machine = new GestureMachine()
  blow(machine)
  expect(machine.update([], undefined, 370)).toMatchObject({ state: 'BLOWING', mouthHeldMs: 120 })
  expect(machine.update(circle, true, 470)).toMatchObject({ state: 'BLOWING', mouthHeldMs: 120 })
  expect(machine.update(circle, true, 520)).toMatchObject({ state: 'BLOWING', mouthHeldMs: 170 })
  expect(machine.update(circle, false, 570).state).toBe('RELEASING')
})

it('ends a blow when an occluded face returns after the grace period', () => {
  const machine = new GestureMachine()
  blow(machine)
  expect(machine.update(circle, undefined, 460).state).toBe('BLOWING')
  expect(machine.update(circle, true, 521).state).toBe('RELEASING')
})

it('does not use a second hand to hide tracking loss or a stalled video to complete a hold', () => {
  const machine = new GestureMachine()
  blow(machine)
  const otherHand = [{ id: 2, circle: true }]
  expect(machine.update(otherHand, true, 470).state).toBe('BLOWING')
  expect(machine.update(otherHand, true, 521).state).toBe('RELEASING')

  const stalled = new GestureMachine()
  stalled.update(circle, true, 0)
  expect(stalled.update(circle, true, 250).state).toBe('IDLE')
})

it('cancels readiness when the ring opens before blowing', () => {
  const machine = new GestureMachine()
  machine.update(circle, false, 0)
  expect(machine.update(circle, false, 150).state).toBe('READY')
  expect(machine.update([{ id: 1, circle: false }], true, 200).state).toBe('IDLE')
})
