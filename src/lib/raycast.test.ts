import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { discRaycast, flatRaycast } from './raycast'

function cast(obj: THREE.Object3D, from: THREE.Vector3, dir: THREE.Vector3) {
  obj.updateMatrixWorld(true)
  const raycaster = new THREE.Raycaster(from, dir.normalize())
  const out: THREE.Intersection[] = []
  discRaycast(0.1, 0.5).call(obj, raycaster, out)
  return out
}

describe('discRaycast', () => {
  it('hits the disc in the object space and reports world point and distance', () => {
    const o = new THREE.Object3D()
    o.position.set(1, 0.2, 0)
    const hits = cast(o, new THREE.Vector3(1.2, 5, 0), new THREE.Vector3(0, -1, 0))
    expect(hits).toHaveLength(1)
    expect(hits[0].point.y).toBeCloseTo(0.3, 6)
    expect(hits[0].distance).toBeCloseTo(4.7, 6)
    expect(hits[0].object).toBe(o)
  })

  it('misses outside the radius and when parallel', () => {
    const o = new THREE.Object3D()
    expect(cast(o, new THREE.Vector3(0.6, 5, 0), new THREE.Vector3(0, -1, 0))).toHaveLength(0)
    expect(cast(o, new THREE.Vector3(0, 5, 0), new THREE.Vector3(1, 0, 0))).toHaveLength(0)
  })

  it('follows the object when it is flipped over', () => {
    const o = new THREE.Object3D()
    o.rotation.x = Math.PI
    const hits = cast(o, new THREE.Vector3(0, 5, 0), new THREE.Vector3(0, -1, 0))
    expect(hits[0].point.y).toBeCloseTo(-0.1, 6)
  })

  it('takes any flat outline', () => {
    const o = new THREE.Object3D()
    o.updateMatrixWorld(true)
    const square = flatRaycast(0, (x, z) => Math.abs(x) < 1 && Math.abs(z) < 1)
    const out: THREE.Intersection[] = []
    square.call(o, new THREE.Raycaster(new THREE.Vector3(0.9, 3, 0.9), new THREE.Vector3(0, -1, 0)), out)
    square.call(o, new THREE.Raycaster(new THREE.Vector3(1.1, 3, 0), new THREE.Vector3(0, -1, 0)), out)
    expect(out).toHaveLength(1)
    expect(out[0].distance).toBeCloseTo(3, 6)
  })
})
