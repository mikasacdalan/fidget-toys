import { describe, expect, it } from 'vitest'
import { cameraDistance } from './camera'

describe('cameraDistance', () => {
  it('fits by height on a wide screen', () => {
    const d = cameraDistance(35, 16 / 9, 4.2, 3.6)
    const visibleHeight = 2 * d * Math.tan((35 / 2) * (Math.PI / 180))
    expect(visibleHeight).toBeCloseTo(3.6, 5)
  })

  it('fits by width on a tall phone screen', () => {
    const aspect = 390 / 844
    const d = cameraDistance(35, aspect, 4.2, 3.6)
    const visibleWidth = 2 * d * Math.tan((35 / 2) * (Math.PI / 180)) * aspect
    expect(visibleWidth).toBeCloseTo(4.2, 5)
  })
})
