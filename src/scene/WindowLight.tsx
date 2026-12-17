import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { markPacedTick } from '../lib/frameWatch'
import { TOY_META, type Toy } from '../lib/toys'
import { useReducedMotion } from '../hooks/useReducedMotion'
import { useLive } from '../state/live'
import type { Surface } from '../state/store'
import { COOKIE, drawCookie } from './cookie'
import { Fur } from './Fur'
import { createTableMaterial, surfaceColors } from './surfaces'

/*
  A sunny window. One warm spot light carries a "cookie" (leaf silhouettes, sun spots and a faint
  mullion; see cookie.ts), so the dapple lands on the toys through three's own lighting. The floor,
  a plaster table or a faux-fur rug, samples the same cookie with the light's own matrix.
  Everything moves slowly: the fastest leaf flutter is ~8.5 s, branches and the light drift slower.
*/

/** Background tick while nothing else renders. Leaves move a pixel or two per tick at most. */
const TICK_MS = 1000 / 16
/** Redraw the cookie at most this often, even when a toy is rendering at 60 fps. */
const REDRAW_S = 1 / 20
const TAU = Math.PI * 2

const LIGHT_POS = new THREE.Vector3(-4.6, 8.5, -3.4)
/** The near-black spinner barely shows dapple at the normal strength; light toys would blow out at the spinner's. */
const INTENSITY: Record<Toy, number> = { slime: 3, popit: 3, spinner: 4.4 }

function usePageVisible(): boolean {
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || document.visibilityState !== 'hidden')
  useEffect(() => {
    const on = () => setVisible(document.visibilityState !== 'hidden')
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [])
  return visible
}

export function WindowLight({ toy, surface }: { toy: Toy; surface: Surface }) {
  const invalidate = useThree((s) => s.invalidate)
  const reduced = useReducedMotion()
  const lowQuality = useLive((s) => s.lowQuality)
  const visible = usePageVisible()
  const animate = !reduced && !lowQuality
  // Fur is many layers of fill: never on a GPU that has already shown it is struggling.
  const floor: Surface = lowQuality ? 'table' : surface

  const light = useMemo(() => {
    const l = new THREE.SpotLight('#ffe2bd', 3, 0, 0.33, 0.3, 0)
    l.map = COOKIE
    l.position.copy(LIGHT_POS)
    l.target.position.set(0, 0, 0)
    return l
  }, [])

  const tableMaterial = useMemo(() => createTableMaterial({ light, cookie: COOKIE }), [light])
  const furTime = useRef({ value: 0 })

  useEffect(() => {
    surfaceColors(TOY_META[toy].tint, tableMaterial.uniforms.uBase.value, tableMaterial.uniforms.uWall.value)
    light.intensity = INTENSITY[toy]
    invalidate()
  }, [toy, tableMaterial, light, invalidate])

  useEffect(() => () => tableMaterial.dispose(), [tableMaterial])

  // Paced background tick: only while animating and the tab is visible. Toy frames carry it otherwise too.
  useEffect(() => {
    if (!animate || !visible) {
      invalidate()
      return
    }
    const id = window.setInterval(() => {
      markPacedTick()
      invalidate()
    }, TICK_MS)
    return () => window.clearInterval(id)
  }, [animate, visible, invalidate])

  // Time of the last cookie draw, and whether the frozen (static) dapple is already drawn.
  const last = useRef({ t: -1, frozen: false })
  useFrame(() => {
    const L = last.current
    let t: number
    if (animate) {
      t = performance.now() / 1000
      if (t - L.t < REDRAW_S) return
      L.frozen = false
    } else {
      // Reduced motion or low quality: hold a still dapple where it is.
      if (L.frozen) return
      L.frozen = true
      t = Math.max(L.t, 0)
    }
    L.t = t
    furTime.current.value = t
    // Sun drift: the light wanders a little on two slow, unrelated periods.
    light.position.set(
      LIGHT_POS.x + 0.32 * Math.sin((TAU * t) / 37) + 0.12 * Math.sin((TAU * t) / 23 + 1.7),
      LIGHT_POS.y,
      LIGHT_POS.z + 0.22 * Math.sin((TAU * t) / 53 + 0.6),
    )
    light.target.updateMatrixWorld()
    drawCookie(t)
  })

  return (
    <>
      <primitive object={light} />
      <primitive object={light.target} />
      {floor === 'fur' ? (
        <Fur light={light} toy={toy} time={furTime.current} />
      ) : (
        /* The table. Just under the contact shadow so that draws on top. */
        <mesh rotation-x={-Math.PI / 2} position-y={-0.004} material={tableMaterial} renderOrder={-1}>
          <planeGeometry args={[40, 40]} />
        </mesh>
      )}
    </>
  )
}
