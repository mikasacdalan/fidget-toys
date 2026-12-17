import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createJellyGeometry, intersectJellyRest, JELLY_R, jellyRestAt } from './tubGeometry'

describe('intersectJellyRest', () => {
  it('hits the domed top straight down', () => {
    const t = intersectJellyRest(0.3, 5, -0.2, 0, -1, 0)
    expect(t).not.toBeNull()
    expect(5 - (t as number)).toBeCloseTo(jellyRestAt(0.3, -0.2), 6)
  })

  it('misses outside the tub and when pointing away', () => {
    expect(intersectJellyRest(JELLY_R + 0.2, 5, 0, 0, -1, 0)).toBeNull()
    expect(intersectJellyRest(0, 5, 0, 0, 1, 0)).toBeNull()
  })

  it('hits the side wall from the front, below the rim', () => {
    const t = intersectJellyRest(0, 0.4, 6, 0, 0, -1)
    expect(t).toBeCloseTo(6 - JELLY_R, 6)
  })

  it('agrees with raycasting the jelly mesh at rest', () => {
    const mesh = new THREE.Mesh(createJellyGeometry(96), new THREE.MeshBasicMaterial())
    const raycaster = new THREE.Raycaster()
    const camera = new THREE.PerspectiveCamera(35, 0.7, 0.1, 100)
    camera.position.set(0, 7, 6)
    camera.lookAt(0, 0.3, 0)
    camera.updateMatrixWorld()
    for (const [x, y] of [
      [0, 0],
      [0.2, -0.1],
      [-0.3, 0.25],
      [0.1, -0.4],
    ]) {
      raycaster.setFromCamera(new THREE.Vector2(x, y), camera)
      const hit = raycaster.intersectObject(mesh)[0]
      const { origin: o, direction: d } = raycaster.ray
      const t = intersectJellyRest(o.x, o.y, o.z, d.x, d.y, d.z)
      if (!hit) {
        expect(t).toBeNull()
        continue
      }
      expect(t).not.toBeNull()
      // The mesh is a faceted version of the same shape.
      expect(Math.abs((t as number) - hit.distance)).toBeLessThan(0.02)
    }
  })
})
