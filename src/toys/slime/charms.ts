import * as THREE from 'three'
import { CHARM_KINDS, type CharmKind } from '../../lib/diySlime'
import { beadProfile, CHARM_TONES, charmToneIndex, softenNormals, circleOutline, citrusColors, heartOutline, pillow, starOutline, type Pillow } from '../../lib/charmShapes'

/*
  Small, soft resin charms, low-poly with smooth normals, shared by every scene: in the dispenser globes, in the cups and
  on the slime. Each lies flat in the xz plane, centred on the origin, about 0.18 across.
*/

/** A soft five-point star. Also the dispenser knob, at a bigger size. */
export function starShape(outer: number, inner: number): THREE.Shape {
  const s = new THREE.Shape()
  for (let k = 0; k < 10; k++) {
    const a = Math.PI / 2 + (k * Math.PI) / 5
    const r = k % 2 === 0 ? outer : inner
    if (k === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r)
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  s.closePath()
  return s
}

/** Geometry from a puffy pillow (see charmShapes), with smooth normals and optional vertex colours. */
function pillowGeometry(p: Pillow, colors?: Float32Array): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(p.positions, 3))
  if (colors) {
    // The colours are picked in sRGB; vertex colours are linear.
    const c = new THREE.Color()
    for (let i = 0; i < colors.length; i += 3) {
      c.setRGB(colors[i], colors[i + 1], colors[i + 2], THREE.SRGBColorSpace)
      colors[i] = c.r
      colors[i + 1] = c.g
      colors[i + 2] = c.b
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  }
  g.setIndex(new THREE.BufferAttribute(p.index, 1))
  g.center()
  g.computeVertexNormals()
  softenNormals(g.attributes.normal.array as Float32Array, p.ring, p.top)
  return g
}

const FRUIT = pillow(circleOutline(0.085, 96), 0.013, 0.01, 10)

export const CHARM_GEOMETRY: Record<CharmKind, THREE.BufferGeometry> = {
  // Soft, puffy resin pieces: domed tops, rounded rims, flatter undersides.
  star: pillowGeometry(pillow(starOutline(0.088, 0.054), 0.021, 0.012)),
  heart: pillowGeometry(pillow(heartOutline(0.08), 0.02, 0.012)),
  // A thin orange slice: rind, pith and segments in vertex colours.
  fruit: pillowGeometry(FRUIT, citrusColors(FRUIT)),
  // A pony bead: a short rounded barrel with a hole through it, lying hole-up.
  bead: new THREE.LatheGeometry(beadProfile(0.016, 0.048, 0.036).map(([r, y]) => new THREE.Vector2(r, y)), 24),
}

/** Each charm's half-width (x, z) and half-height (y) lying flat, at its base size. */
export const CHARM_SIZE: Record<CharmKind, { rx: number; ry: number }> = {
  star: { rx: 0.085, ry: 0.016 },
  heart: { rx: 0.075, ry: 0.016 },
  fruit: { rx: 0.085, ry: 0.012 },
  bead: { rx: 0.048, ry: 0.036 },
}

/** A soft lighter sheen at grazing angles, so the edges read as glossy resin rather than paint. */
const RIM = new THREE.Color('#fff6ee')

function charmMaterial(k: CharmKind): THREE.MeshPhysicalMaterial {
  // Drawn in the transparent pass (still fully opaque), so the clear jelly's see-through pass does
  // not pick them up and show a refracted double of every charm sitting on it.
  const shared = { transparent: true, envMapIntensity: 1.15 }
  if (k === 'bead') {
    // Pony beads: smooth, slightly glossy plastic, softer than the candy stars.
    return new THREE.MeshPhysicalMaterial({
      ...shared,
      color: '#ffffff',
      emissive: '#2a2224',
      roughness: 0.3,
      clearcoat: 0.45,
      clearcoatRoughness: 0.25,
      sheen: 0.2,
      sheenRoughness: 0.5,
      sheenColor: RIM,
    })
  }
  // Glossy candy resin: a bright clear coat over a smooth, slightly glowing body (as if light got a
  // little way in), coloured per charm (see charmTone). Fruit slices take their vertex colours.
  return new THREE.MeshPhysicalMaterial({
    ...shared,
    color: '#ffffff',
    emissive: k === 'fruit' ? '#2c1f15' : '#262222',
    vertexColors: k === 'fruit',
    roughness: k === 'fruit' ? 0.32 : 0.2,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    specularIntensity: 1,
    sheen: 0.25,
    sheenRoughness: 0.45,
    sheenColor: RIM,
    envMapIntensity: 1.35,
  })
}

/** One material per kind, drawn white: instanced charms are coloured per instance (setColorAt). */
export const CHARM_MATERIAL: Record<CharmKind, THREE.MeshPhysicalMaterial> = Object.fromEntries(
  CHARM_KINDS.map((k) => [k, charmMaterial(k)]),
) as Record<CharmKind, THREE.MeshPhysicalMaterial>

/** Every charm tone as a colour, by kind (see CHARM_TONES). */
export const CHARM_TONE_COLORS: Record<CharmKind, THREE.Color[]> = Object.fromEntries(
  CHARM_KINDS.map((k) => [k, CHARM_TONES[k].map((c) => new THREE.Color(c))]),
) as Record<CharmKind, THREE.Color[]>

/** The colour of the `n`-th charm of a kind to be dispensed (it keeps it everywhere). */
export const charmTone = (kind: CharmKind, n: number) => CHARM_TONE_COLORS[kind][charmToneIndex(kind, n)]

const toned = new Map<string, THREE.MeshPhysicalMaterial>()
/** A single (not instanced) charm's material in its tone: one per kind and tone, shared. */
export function charmMaterialFor(kind: CharmKind, n: number): THREE.MeshPhysicalMaterial {
  const t = charmToneIndex(kind, n)
  const key = `${kind}:${t}`
  let m = toned.get(key)
  if (!m) {
    m = CHARM_MATERIAL[kind].clone()
    m.color.copy(CHARM_TONE_COLORS[kind][t])
    toned.set(key, m)
  }
  return m
}

export const NO_RAYCAST = () => null
