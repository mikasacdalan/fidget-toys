import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import { allPopped, bubblePosition, bubblesAlong, createGrid, flip, nextUnpopped, pop, type PopGrid } from '../../lib/popGrid'
import { isSettled, stepSpring, type Spring } from '../../lib/spring'
import { play, playAny } from '../../audio/sounds'
import { useApp } from '../../state/store'
import { useLive } from '../../state/live'
import { useReducedMotion } from '../../hooks/useReducedMotion'

const ROWS = 5
const COLS = 5
const SPACING = 0.6
const SIZE = 3.2
const THICK = 0.2
const DOME_UP = 0.7
const DOME_FLAT = 0.12
const FLIP_DELAY_MS = 350
const HIT_RADIUS = 0.26
const COLOR = '#a9bfa8'

const DOME = new THREE.SphereGeometry(0.24, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2)

type BubbleProps = {
  x: number
  z: number
  popped: boolean
  material: THREE.Material
  onDown: (e: ThreeEvent<PointerEvent>) => void
}

function Bubble({ x, z, popped, material, onDown }: BubbleProps) {
  const top = useRef<THREE.Mesh>(null)
  const bottom = useRef<THREE.Mesh>(null)
  const spring = useRef<Spring>({ value: popped ? 1 : 0, velocity: 0 })
  const invalidate = useThree((s) => s.invalidate)

  useEffect(() => invalidate(), [popped, invalidate])

  useFrame((state, dt) => {
    const target = popped ? 1 : 0
    if (isSettled(spring.current, target)) spring.current = { value: target, velocity: 0 }
    else {
      spring.current = stepSpring(spring.current, target, 420, 20, dt)
      state.invalidate()
    }
    const p = spring.current.value
    if (top.current) top.current.scale.y = DOME_UP + (DOME_FLAT - DOME_UP) * p
    if (bottom.current) bottom.current.scale.y = DOME_FLAT + (DOME_UP - DOME_FLAT) * p
  })

  const down = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    onDown(e)
  }

  return (
    <group position={[x, 0, z]}>
      <mesh ref={top} geometry={DOME} material={material} position={[0, THICK, 0]} onPointerDown={down} />
      <mesh ref={bottom} geometry={DOME} material={material} rotation={[Math.PI, 0, 0]} />
    </group>
  )
}

export function PopIt() {
  const [grid, setGrid] = useState<PopGrid>(() => createGrid(ROWS, COLS))
  const gridRef = useRef(grid)
  gridRef.current = grid
  const pointerDown = useRef(false)
  const content = useRef<THREE.Group>(null)
  const lastPoint = useRef<[number, number] | null>(null)
  const plane = useMemo(() => new THREE.Plane(), [])
  const tmpA = useMemo(() => new THREE.Vector3(), [])
  const tmpB = useMemo(() => new THREE.Vector3(), [])
  const flipping = useRef(false)
  const flipSpring = useRef<Spring>({ value: 0, velocity: 0 })
  const flipTarget = useRef(0)
  const lift = useRef<THREE.Group>(null)
  const spin = useRef<THREE.Group>(null)
  const timer = useRef<number | undefined>(undefined)
  const reduced = useReducedMotion()
  const invalidate = useThree((s) => s.invalidate)
  const markHintSeen = useApp((s) => s.markHintSeen)
  const primaryTick = useLive((s) => s.primaryTick)
  const lastTick = useRef(primaryTick)

  // Soft-touch silicone: mid roughness, a faint fabric-like sheen and a very soft clearcoat.
  const material = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: COLOR,
        roughness: 0.42,
        sheen: 0.6,
        sheenRoughness: 0.5,
        sheenColor: new THREE.Color('#ffffff'),
        clearcoat: 0.25,
        clearcoatRoughness: 0.6,
      }),
    [],
  )
  useEffect(() => () => material.dispose(), [material])

  const finishFlip = useCallback(() => {
    flipTarget.current = 0
    lastPoint.current = null
    const next = flip(gridRef.current)
    gridRef.current = next
    setGrid(next)
    invalidate()
  }, [invalidate])

  // Reset the pose in the same commit that swaps the grid, so no frame shows the old grid unrotated.
  const seenSide = useRef(grid.side)
  useLayoutEffect(() => {
    if (seenSide.current === grid.side) return
    seenSide.current = grid.side
    if (spin.current) spin.current.rotation.x = 0
    if (lift.current) lift.current.position.y = 0
    flipSpring.current = { value: 0, velocity: 0 }
    flipping.current = false
    invalidate()
  }, [grid.side, invalidate])

  const startFlip = useCallback(() => {
    flipping.current = true
    timer.current = window.setTimeout(() => {
      play('flip')
      if (reduced) finishFlip()
      else {
        flipTarget.current = Math.PI
        invalidate()
      }
    }, FLIP_DELAY_MS)
  }, [reduced, finishFlip, invalidate])

  const doPop = useCallback(
    (i: number) => {
      if (flipping.current) return
      const g = gridRef.current
      const next = pop(g, i)
      if (next === g) return
      gridRef.current = next
      setGrid(next)
      playAny(['pop-1', 'pop-2', 'pop-3'])
      markHintSeen('popit')
      if (allPopped(next)) startFlip()
    },
    [markHintSeen, startFlip],
  )

  useEffect(() => {
    const up = () => {
      pointerDown.current = false
      lastPoint.current = null
    }
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      window.clearTimeout(timer.current)
    }
  }, [])

  useEffect(() => {
    if (primaryTick === lastTick.current) return
    lastTick.current = primaryTick
    doPop(nextUnpopped(gridRef.current))
  }, [primaryTick, doPop])

  useFrame((state, dt) => {
    if (flipTarget.current === 0) return
    flipSpring.current = stepSpring(flipSpring.current, flipTarget.current, 60, 11, dt)
    const v = flipSpring.current.value
    if (spin.current) spin.current.rotation.x = v
    if (lift.current) lift.current.position.y = Math.sin(Math.min(Math.max(v / Math.PI, 0), 1) * Math.PI) * 0.8
    if (isSettled(flipSpring.current, flipTarget.current, 0.01)) finishFlip()
    else state.invalidate()
  })

  const recordPoint = (e: ThreeEvent<PointerEvent>) => {
    if (!content.current) return
    const p = content.current.worldToLocal(tmpA.copy(e.point))
    lastPoint.current = [p.x, p.z]
  }

  const onMove = (e: ThreeEvent<PointerEvent>) => {
    const c = content.current
    const last = lastPoint.current
    if (!c || !last || !pointerDown.current || flipping.current) return
    c.getWorldPosition(tmpA)
    plane.setFromNormalAndCoplanarPoint(tmpB.set(0, 1, 0), tmpA.setY(tmpA.y + THICK))
    if (!e.ray.intersectPlane(plane, tmpA)) return
    const p = c.worldToLocal(tmpA)
    for (const i of bubblesAlong(gridRef.current, last[0], last[1], p.x, p.z, SPACING, HIT_RADIUS)) doPop(i)
    lastPoint.current = [p.x, p.z]
  }

  return (
    <group
      ref={lift}
      onPointerDown={(e) => {
        pointerDown.current = true
        recordPoint(e)
      }}
      onPointerMove={onMove}
      onPointerLeave={() => {
        lastPoint.current = null
      }}
    >
      <group position={[0, THICK / 2, 0]}>
        <group ref={spin}>
          <group ref={content} position={[0, -THICK / 2, 0]}>
            <RoundedBox args={[SIZE, THICK, SIZE]} radius={0.08} smoothness={4} position={[0, THICK / 2, 0]} material={material} />
            {grid.popped.map((popped, i) => {
              const [x, z] = bubblePosition(grid, i, SPACING)
              return (
                <Bubble
                  key={`${grid.side}-${i}`}
                  x={x}
                  z={z}
                  popped={popped}
                  material={material}
                  onDown={(e) => {
                    pointerDown.current = true
                    recordPoint(e)
                    doPop(i)
                  }}
                />
              )
            })}
          </group>
        </group>
      </group>
    </group>
  )
}
