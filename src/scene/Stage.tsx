import { useEffect, useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { ContactShadows, Environment, Lightformer } from '@react-three/drei'
import { framing } from '../lib/camera'
import { pickDpr } from '../lib/quality'
import { createFrameStats, recordFrame } from '../lib/frameWatch'
import type { Floor, Toy } from '../lib/toys'
import { useLive } from '../state/live'
import { Backdrop } from './Backdrop'

const FOV = 35
const ELEVATION = THREE.MathUtils.degToRad(50)
const FIT_W = 5.0
const FIT_H = 5.0
const LOOK_AT = new THREE.Vector3(0, 0.3, 0)

/** Pixels the UI takes at the top (wordmark, sound) and bottom (hint, controls, dock), per toy. */
const UI_TOP = 56
const UI_BOTTOM: Record<Toy, number> = { slime: 172, popit: 128, spinner: 112 }

/** Places the camera so the toy fits, centred in the band the UI leaves free, never under the text. */
function CameraRig({ toy }: { toy: Toy }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const size = useThree((s) => s.size)
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    const { distance: d, offsetY } = framing(camera.fov, size.width, size.height, UI_TOP, UI_BOTTOM[toy], FIT_W, FIT_H)
    camera.position.set(0, LOOK_AT.y + Math.sin(ELEVATION) * d, Math.cos(ELEVATION) * d)
    camera.lookAt(LOOK_AT)
    camera.setViewOffset(size.width, size.height, 0, offsetY, size.width, size.height)
    camera.updateProjectionMatrix()
    invalidate()
  }, [camera, size, toy, invalidate])
  return null
}

/** Demand-safe quality watch: idle gaps reset the window instead of counting as slow frames. */
function QualityWatch({ onDecline }: { onDecline: () => void }) {
  const stats = useRef(createFrameStats())
  const fired = useRef(false)
  useFrame((_, delta) => {
    stats.current = recordFrame(stats.current, delta)
    if (stats.current.declined && !fired.current) {
      fired.current = true
      onDecline()
    }
  })
  return null
}

/** Height of the pressed pile under a toy on the fur rug, where its contact shadow lies. */
const FUR_CONTACT_Y = 0.025
/** Toys rest on the pressed pile, a touch above the rug's roots, so their base edge stays in view. */
const REST_Y = 0.03

export function Stage({ toy, floor, children }: { toy: Toy; floor: Floor; children: ReactNode }) {
  const [dpr, setDpr] = useState(() =>
    pickDpr({ devicePixelRatio: window.devicePixelRatio, hardwareConcurrency: navigator.hardwareConcurrency }),
  )
  const setLowQuality = useLive((s) => s.setLowQuality)
  return (
    <Canvas
      className="stage"
      frameloop="demand"
      dpr={dpr}
      camera={{ fov: FOV, near: 0.1, far: 100, position: [0, 4, 4] }}
      gl={{ antialias: true }}
      shadows={{ enabled: true, type: THREE.PCFShadowMap }}
    >
      <QualityWatch
        onDecline={() => {
          setDpr([1, 1])
          setLowQuality(true)
        }}
      />
      <CameraRig toy={toy} />
      {/* The rug, baked once into the scene background (see-through materials sample it). */}
      <Backdrop toy={toy} floor={floor} />
      <ambientLight intensity={0.3} />
      {/* Key light. Only meshes that opt in cast or receive its shadow; a wide filter radius keeps the edges soft. */}
      <directionalLight
        position={[-1.5, 7, -2]}
        intensity={1.5}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-radius={8}
        shadow-intensity={0.75}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-camera-left={-3}
        shadow-camera-right={3}
        shadow-camera-top={3}
        shadow-camera-bottom={-3}
        shadow-camera-near={1}
        shadow-camera-far={16}
      />
      {/* Soft studio: a broad overhead key softbox (less directional), a fill, a rim, and a thin strip for crisp highlights on glossy and metal. */}
      <Environment resolution={512}>
        <Lightformer form="rect" intensity={1.8} position={[0, 6, 0.5]} scale={[10, 7, 1]} />
        <Lightformer form="rect" intensity={0.8} position={[-5, 2, 1]} scale={[3, 5, 1]} />
        <Lightformer form="rect" intensity={0.6} position={[5, 2, -2]} scale={[3, 5, 1]} />
        <Lightformer form="rect" intensity={3} position={[2.5, 3, 3]} scale={[0.3, 4, 1]} />
        <Lightformer form="ring" intensity={0.6} position={[0, 6, -4]} scale={3} />
      </Environment>
      <group position={[0, REST_Y, 0]}>{children}</group>
      <ContactShadows position={[0, FUR_CONTACT_Y, 0]} opacity={0.42} blur={2.6} scale={10} far={2.5} resolution={512} frames={Infinity} />
    </Canvas>
  )
}
