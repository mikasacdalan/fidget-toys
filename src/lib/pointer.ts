import type { ThreeEvent } from '@react-three/fiber'

type Capturable = {
  setPointerCapture(id: number): void
  releasePointerCapture(id: number): void
}

/** Captures the pointer for drags; a pointer the browser no longer knows is simply not captured. */
export function capturePointer(e: ThreeEvent<PointerEvent>) {
  try {
    ;(e.target as unknown as Capturable).setPointerCapture(e.pointerId)
  } catch {
    // Not an active pointer (already lifted): moves still arrive while it is over the toy.
  }
}

export function releasePointer(e: ThreeEvent<PointerEvent>) {
  try {
    ;(e.target as unknown as Capturable).releasePointerCapture(e.pointerId)
  } catch {
    // Already released.
  }
}
