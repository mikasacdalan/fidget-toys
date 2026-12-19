import * as THREE from 'three'
import type { SlimeParams } from '../../lib/slimeTextures'
import type { JellyField } from '../../lib/jellyField'

export type SlimeUniforms = {
  /** The heightfield of the jelly's top surface (one float per cell). */
  uField: { value: THREE.DataTexture }
  /** Grid size of the heightfield, and its half-extent in world units. */
  uN: { value: number }
  uHalf: { value: number }
  /** Height of the tub floor. */
  uFloor: { value: number }
  /** 0 = smooth, 1 = foam beads. */
  uCrunch: { value: number }
}

/** The drawn heightfield (field.shown) as a texture sharing its buffer: set needsUpdate after syncShown. */
export function createFieldTexture(field: JellyField): THREE.DataTexture {
  const t = new THREE.DataTexture(field.shown, field.n, field.n, THREE.RedFormat, THREE.FloatType)
  // Sampled by hand (texelFetch, bilinear in the shader), so float textures need no linear
  // filtering support: the nearest filter here never shows as steps.
  t.minFilter = THREE.NearestFilter
  t.magFilter = THREE.NearestFilter
  t.needsUpdate = true
  return t
}

export function createSlimeUniforms(field: JellyField, texture: THREE.DataTexture): SlimeUniforms {
  return {
    uField: { value: texture },
    uN: { value: field.n },
    uHalf: { value: field.half },
    uFloor: { value: field.floor },
    uCrunch: { value: 0 },
  }
}

const VERT_HEAD = /* glsl */ `
#include <common>
uniform sampler2D uField;
uniform float uN;
uniform float uHalf;
uniform float uFloor;
attribute float aT;
attribute float aTop;
varying vec3 vRest;
varying float vTop;

float jTexel(ivec2 c) {
  int last = int(uN) - 1;
  return texelFetch(uField, clamp(c, ivec2(0), ivec2(last)), 0).r;
}

// Surface height at a point: bilinear between cell centres, as jellyField.surfaceAt.
float jHeight(vec2 p) {
  vec2 g = (p / (2.0 * uHalf) + 0.5) * uN - 0.5;
  vec2 i = floor(g);
  vec2 f = g - i;
  ivec2 c = ivec2(i);
  float a = jTexel(c);
  float b = jTexel(c + ivec2(1, 0));
  float d = jTexel(c + ivec2(0, 1));
  float e = jTexel(c + ivec2(1, 1));
  return mix(mix(a, b, f.x), mix(d, e, f.x), f.y);
}
`

const NORMAL = /* glsl */ `
#include <beginnormal_vertex>
float jH = jHeight(position.xz);
if (aTop > 0.5) {
  // Smoothed central differences (a Sobel kernel) a little over a cell apart, so the bilinear
  // field's creases along cell edges do not show as facets in the highlights.
  float jE = 1.25 * 2.0 * uHalf / uN;
  float jPP = jHeight(position.xz + vec2(jE, jE));
  float jPM = jHeight(position.xz + vec2(jE, -jE));
  float jMP = jHeight(position.xz + vec2(-jE, jE));
  float jMM = jHeight(position.xz + vec2(-jE, -jE));
  float jDx = 0.5 * (jHeight(position.xz + vec2(jE, 0.0)) - jHeight(position.xz - vec2(jE, 0.0))) + 0.25 * (jPP + jPM - jMP - jMM);
  float jDz = 0.5 * (jHeight(position.xz + vec2(0.0, jE)) - jHeight(position.xz - vec2(0.0, jE))) + 0.25 * (jPP + jMP - jPM - jMM);
  objectNormal = normalize(vec3(-jDx, 2.0 * jE, -jDz));
}
`

const BEGIN = /* glsl */ `
#include <begin_vertex>
transformed.y = uFloor + (jH - uFloor) * aT;
vRest = transformed;
vTop = aTop;
`

const FRAG_HEAD = /* glsl */ `
#include <common>
uniform float uCrunch;
varying vec3 vRest;
// 1 on the top surface, below 1 on the jelly's sides (seen through the tub wall).
varying float vTop;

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
// Beads only on the top surface: the sides, seen through the tub wall, stay plain.
vec4 sBead = uCrunch > 0.001 && vTop > 0.999 ? foamBead(vRest) : vec4(0.0);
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

/** Thickness and colour of the light passing through clear jelly: thick parts read bluer. */
const JELLY_ATTENUATION = '#56c6d9'

export function createSlimeMaterial(uniforms: SlimeUniforms, p: SlimeParams): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({
    color: p.color,
    roughness: p.roughness,
    clearcoat: p.clearcoat,
    clearcoatRoughness: p.clearcoatRoughness,
    transmission: p.transmission,
    sheen: p.sheen,
    sheenRoughness: 0.6,
    sheenColor: new THREE.Color('#fff6ea'),
    thickness: 1.2,
    ior: 1.37,
    attenuationColor: new THREE.Color(JELLY_ATTENUATION),
    attenuationDistance: 2,
    specularIntensity: 1,
  })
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

/** Faintly frosted clear plastic. Plain transparency, not transmission: the jelly inside is the transmissive one. */
export function createTubMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: '#eef8f9',
    roughness: 0.28,
    metalness: 0,
    clearcoat: 0.6,
    clearcoatRoughness: 0.2,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
  })
}

/** Tiny suspended air bubbles: opaque, so the jelly's transmission pass sees (and refracts) them. */
export function createBubbleMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: '#f2fdff', roughness: 0.05, metalness: 0, envMapIntensity: 1.6 })
}

/** The tub's inside floor: pale, faintly frosted plastic. */
export function createFloorMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: '#f4f7f6', roughness: 0.55, metalness: 0 })
}
