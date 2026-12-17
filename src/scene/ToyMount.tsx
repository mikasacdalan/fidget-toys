import { useEffect, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { isSettled, stepSpring, type Spring } from '../lib/spring'
import { useReducedMotion } from '../hooks/useReducedMotion'

/** Soft scale-in when a toy appears. No scaling with reduced motion. */
export function ToyMount({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion()
  const group = useRef<THREE.Group>(null)
  const spring = useRef<Spring>({ value: reduced ? 1 : 0.85, velocity: 0 })
  const invalidate = useThree((s) => s.invalidate)

  useEffect(() => invalidate(), [invalidate])

  useFrame((state, dt) => {
    if (!group.current) return
    if (isSettled(spring.current, 1)) {
      group.current.scale.setScalar(1)
      return
    }
    spring.current = stepSpring(spring.current, 1, 170, 22, dt)
    group.current.scale.setScalar(spring.current.value)
    state.invalidate()
  })

  return <group ref={group}>{children}</group>
}
