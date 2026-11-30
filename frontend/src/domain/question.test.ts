import { describe, expect, it } from 'vitest'
import type { Interaction } from './question'
import { matchesInteractionSolution } from './question'

const orderInteraction: Interaction = {
  kind: 'order',
  items: [
    { id: 'step-a', text: 'First step' },
    { id: 'step-b', text: 'Second step' },
  ],
  targets: [
    { id: 'position-1', label: '1' },
    { id: 'position-2', label: '2' },
  ],
  correct_placements: {
    'position-1': 'step-a',
    'position-2': 'step-b',
  },
}

describe('matchesInteractionSolution', () => {
  it('requires every target to have its exact expected item', () => {
    expect(matchesInteractionSolution(orderInteraction, {
      'position-1': 'step-a',
      'position-2': 'step-b',
    })).toBe(true)
    expect(matchesInteractionSolution(orderInteraction, {
      'position-1': 'step-b',
      'position-2': 'step-a',
    })).toBe(false)
    expect(matchesInteractionSolution(orderInteraction, {
      'position-1': 'step-a',
    })).toBe(false)
    expect(matchesInteractionSolution(orderInteraction, {
      'position-1': 'step-a',
      'position-2': 'step-b',
      extra: 'step-a',
    })).toBe(false)
  })

  it('allows a matching item to satisfy more than one target', () => {
    const matchInteraction: Interaction = {
      kind: 'match',
      items: orderInteraction.items,
      targets: orderInteraction.targets,
      correct_placements: {
        'position-1': 'step-a',
        'position-2': 'step-a',
      },
    }

    expect(matchesInteractionSolution(matchInteraction, {
      'position-1': 'step-a',
      'position-2': 'step-a',
    })).toBe(true)
  })
})
