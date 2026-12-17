import type { ThreeEvent } from '@react-three/fiber'

type Capturable = {
  setPointerCapture(id: number): void
  releasePointerCapture(id: number): void
}

export function capturePointer(e: ThreeEvent<PointerEvent>) {
  ;(e.target as unknown as Capturable).setPointerCapture(e.pointerId)
}

export function releasePointer(e: ThreeEvent<PointerEvent>) {
  ;(e.target as unknown as Capturable).releasePointerCapture(e.pointerId)
}
