import { useEffect, useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { ContactShadows, Environment, Lightformer } from '@react-three/drei'
import { cameraDistance } from '../lib/camera'
import { pickDpr } from '../lib/quality'
import { createFrameStats, recordFrame } from '../lib/frameWatch'
import { TOY_META, type Toy } from '../lib/toys'
import { useLive } from '../state/live'

const FOV = 35
const ELEVATION = THREE.MathUtils.degToRad(50)
const FIT_W = 5.0
const FIT_H = 5.0
const LOOK_AT = new THREE.Vector3(0, 0.3, 0)

function CameraRig() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const size = useThree((s) => s.size)
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    const d = cameraDistance(camera.fov, size.width / size.height, FIT_W, FIT_H)
    camera.position.set(0, LOOK_AT.y + Math.sin(ELEVATION) * d, Math.cos(ELEVATION) * d)
    camera.lookAt(LOOK_AT)
    camera.updateProjectionMatrix()
    invalidate()
  }, [camera, size, invalidate])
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

export function Stage({ toy, children }: { toy: Toy; children: ReactNode }) {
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
    >
      {/* A real scene background, not a transparent canvas: see-through materials sample it. */}
      <color attach="background" args={[TOY_META[toy].tint]} />
      <QualityWatch
        onDecline={() => {
          setDpr([1, 1])
          setLowQuality(true)
        }}
      />
      <CameraRig />
      <ambientLight intensity={0.45} />
      <directionalLight position={[3, 6, 4]} intensity={1.1} />
      {/* Soft studio: a large key softbox, a fill, a rim, and a thin strip for crisp highlights on glossy and metal. */}
      <Environment resolution={512}>
        <Lightformer form="rect" intensity={2.2} position={[0, 5, 3]} scale={[8, 3, 1]} />
        <Lightformer form="rect" intensity={0.8} position={[-5, 2, 1]} scale={[3, 5, 1]} />
        <Lightformer form="rect" intensity={0.6} position={[5, 2, -2]} scale={[3, 5, 1]} />
        <Lightformer form="rect" intensity={3} position={[2.5, 3, 3]} scale={[0.3, 4, 1]} />
        <Lightformer form="ring" intensity={0.6} position={[0, 6, -4]} scale={3} />
      </Environment>
      {children}
      <ContactShadows position={[0, 0, 0]} opacity={0.32} blur={2.6} scale={9} far={2.5} resolution={256} frames={Infinity} />
    </Canvas>
  )
}
