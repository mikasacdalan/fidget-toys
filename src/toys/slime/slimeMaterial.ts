import * as THREE from 'three'
import type { SlimeParams } from '../../lib/slimeTextures'

/** Up to two thumbs press at once. */
export const THUMBS = 2

export type SlimeUniforms = {
  /** Thumb centres on the footprint (local x, z). */
  uPress: { value: THREE.Vector2[] }
  /** Unit direction of each thumb's long axis (local x, z). */
  uAxis: { value: THREE.Vector2[] }
  /** How deep each thumb sinks, in world units. */
  uDepth: { value: number[] }
  /** How far each thumb drags the slime around it, in local units. */
  uStretch: { value: THREE.Vector3[] }
  /** Half-length and half-width of a thumb dent, in world units. */
  uThumb: { value: THREE.Vector2 }
  /** Height of the raised rim of displaced slime, as a share of the dent depth. */
  uRim: { value: number }
  /** 0 = smooth, 1 = foam beads. */
  uCrunch: { value: number }
  /** The mesh's scale, so the dent can be measured in world units. */
  uScale: { value: THREE.Vector3 }
}

export function createSlimeUniforms(): SlimeUniforms {
  return {
    uPress: { value: [new THREE.Vector2(0, 0), new THREE.Vector2(0, 0)] },
    uAxis: { value: [new THREE.Vector2(0, -1), new THREE.Vector2(0, -1)] },
    uDepth: { value: [0, 0] },
    uStretch: { value: [new THREE.Vector3(), new THREE.Vector3()] },
    uThumb: { value: new THREE.Vector2(0.34, 0.24) },
    uRim: { value: 0.13 },
    uCrunch: { value: 0 },
    uScale: { value: new THREE.Vector3(1, 1, 1) },
  }
}

const VERT_HEAD = /* glsl */ `
#include <common>
uniform vec2 uPress[${THUMBS}];
uniform vec2 uAxis[${THUMBS}];
uniform float uDepth[${THUMBS}];
uniform vec3 uStretch[${THUMBS}];
uniform vec2 uThumb;
uniform float uRim;
uniform vec3 uScale;
varying vec3 vRest;

// Elliptical distance from thumb i: 1.0 on the edge of the thumb's contact patch.
float thumbR2(vec2 p, int i, float grow) {
  vec2 d = p - uPress[i];
  vec2 a = uAxis[i];
  float u = dot(d, a) / (uThumb.x * grow);
  float v = dot(d, vec2(-a.y, a.x)) / (uThumb.y * grow);
  return u * u + v * v;
}

// Offset along the normal in world units: a deep, round-bottomed well with a soft raised rim.
float slimeH(vec2 p) {
  float h = 0.0;
  for (int i = 0; i < ${THUMBS}; i++) {
    float r2 = thumbR2(p, i, 1.0);
    float well = exp(-pow(r2, 1.25));
    float r = sqrt(r2);
    float rim = exp(-(r - 1.55) * (r - 1.55) / 0.7);
    h += uDepth[i] * (uRim * rim - well);
  }
  return h;
}

// How strongly the slime round thumb i is dragged along with it.
float slimeS(vec2 p, int i) {
  return exp(-thumbR2(p, i, 2.6));
}
`

const NORMAL = /* glsl */ `
#include <beginnormal_vertex>
vec2 sP = position.xz;
// Presses only act on the upper surface; the base stays planted on the table.
float sUp = smoothstep(-0.15, 0.55, objectNormal.y);
float sLift = smoothstep(0.02, 0.45, position.y);
// Dent depth in world units: undo the mesh scale along the normal.
float sK = 1.0 / length(uScale * objectNormal);
float sH = slimeH(sP) * sUp * sK;
const float sE = 0.004;
vec3 sGH = vec3(slimeH(sP + vec2(sE, 0.0)) - slimeH(sP - vec2(sE, 0.0)), 0.0,
                slimeH(sP + vec2(0.0, sE)) - slimeH(sP - vec2(0.0, sE))) / (2.0 * sE);
vec3 sTilt = sUp * sK * sGH;
vec3 sMove = vec3(0.0);
for (int i = 0; i < ${THUMBS}; i++) {
  float f = slimeS(sP, i) * sLift;
  sMove += uStretch[i] * f;
  vec3 gS = vec3(slimeS(sP + vec2(sE, 0.0), i) - slimeS(sP - vec2(sE, 0.0), i), 0.0,
                 slimeS(sP + vec2(0.0, sE), i) - slimeS(sP - vec2(0.0, sE), i)) / (2.0 * sE);
  // A sideways drag tilts the surface it drags: n' = n - grad(f) (s . n).
  sTilt += sLift * gS * dot(uStretch[i], objectNormal);
}
vec3 sTiltT = sTilt - dot(sTilt, objectNormal) * objectNormal;
vec3 sRestNormal = objectNormal;
objectNormal = normalize(objectNormal - sTiltT);
vRest = position;
`

const BEGIN = /* glsl */ `
#include <begin_vertex>
transformed += sRestNormal * sH;
transformed += sMove;
`

const FRAG_HEAD = /* glsl */ `
#include <common>
uniform float uCrunch;
varying vec3 vRest;

vec3 beadHash(vec3 c) {
  c = vec3(dot(c, vec3(127.1, 311.7, 74.7)), dot(c, vec3(269.5, 183.3, 246.1)), dot(c, vec3(113.5, 271.9, 124.6)));
  return fract(sin(c) * 43758.5453);
}

// Foam beads: the nearest bead centre in a jittered 3D grid. Returns the slope of the bead's
// dome (object space) in xyz and how much of a bead this point sits on in w.
vec4 foamBead(vec3 p) {
  const float cell = 0.08;
  vec3 q = p / cell;
  vec3 base = floor(q);
  vec3 best = vec3(0.0);
  float bestD = 1e9;
  float bestR = 0.0;
  for (int x = -1; x <= 1; x++)
  for (int y = -1; y <= 1; y++)
  for (int z = -1; z <= 1; z++) {
    vec3 c = base + vec3(float(x), float(y), float(z));
    vec3 h = beadHash(c);
    vec3 d = q - (c + 0.15 + 0.7 * h);
    float dd = dot(d, d);
    if (dd < bestD) { bestD = dd; best = d; bestR = 0.42 + 0.2 * fract(h.x * 7.13); }
  }
  float r = sqrt(bestD) / bestR;
  if (r >= 1.0) return vec4(0.0);
  vec3 slope = best / bestR / sqrt(max(1.0 - r * r, 0.12));
  return vec4(slope, smoothstep(1.0, 0.75, r));
}
`

const FRAG_COLOR = /* glsl */ `
#include <color_fragment>
vec4 sBead = uCrunch > 0.001 ? foamBead(vRest) : vec4(0.0);
diffuseColor.rgb = mix(diffuseColor.rgb, min(diffuseColor.rgb * 1.08 + 0.03, vec3(1.0)), uCrunch * sBead.w);
`

// The mesh is never rotated or scaled unevenly, so object directions turn into view space through
// the view matrix alone.
const FRAG_NORMAL = /* glsl */ `
#include <normal_fragment_maps>
vec3 sBeadN = (viewMatrix * vec4(sBead.xyz, 0.0)).xyz;
normal = normalize(normal + uCrunch * 0.4 * (sBeadN - dot(sBeadN, normal) * normal));
`

const FRAG_CLEARCOAT = /* glsl */ `
#include <clearcoat_normal_fragment_maps>
#ifdef USE_CLEARCOAT
  clearcoatNormal = normal;
#endif
`

export function createSlimeMaterial(uniforms: SlimeUniforms, p: SlimeParams): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({
    color: p.color,
    roughness: p.roughness,
    clearcoat: p.clearcoat,
    clearcoatRoughness: p.clearcoatRoughness,
  })
  uniforms.uThumb.value.set(p.thumb * 1.5, p.thumb)
  uniforms.uCrunch.value = p.crunch
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', VERT_HEAD)
      .replace('#include <beginnormal_vertex>', NORMAL)
      .replace('#include <begin_vertex>', BEGIN)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', FRAG_HEAD)
      .replace('#include <color_fragment>', FRAG_COLOR)
      .replace('#include <normal_fragment_maps>', FRAG_NORMAL)
      .replace('#include <clearcoat_normal_fragment_maps>', FRAG_CLEARCOAT)
  }
  return m
}
