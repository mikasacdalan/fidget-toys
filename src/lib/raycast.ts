import * as THREE from 'three'

const inv = new THREE.Matrix4()
const ray = new THREE.Ray()
const plane = new THREE.Plane()
const hit = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)

/**
 * A cheap raycast for a mesh whose clickable part is a flat shape: the points (x, z) for which
 * `inside` is true, in the plane y = `y` of the mesh's own space. Use it in place of testing every
 * triangle of a detailed mesh on every pointer event. Faces either way, so it works on a flipped
 * or spinning toy too.
 */
export function flatRaycast(y: number, inside: (x: number, z: number) => boolean) {
  return function (this: THREE.Object3D, raycaster: THREE.Raycaster, intersects: THREE.Intersection[]) {
    inv.copy(this.matrixWorld).invert()
    ray.copy(raycaster.ray).applyMatrix4(inv)
    plane.set(UP, -y)
    if (!ray.intersectPlane(plane, hit) || !inside(hit.x, hit.z)) return
    const point = hit.clone().applyMatrix4(this.matrixWorld)
    const distance = raycaster.ray.origin.distanceTo(point)
    if (distance < raycaster.near || distance > raycaster.far) return
    intersects.push({ distance, point, object: this })
  }
}

/** flatRaycast for a disc of `radius` round the mesh's own axis. */
export function discRaycast(y: number, radius: number) {
  return flatRaycast(y, (x, z) => x * x + z * z <= radius * radius)
}
