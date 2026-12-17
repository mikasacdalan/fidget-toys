import * as THREE from 'three'
import type { SlimeParams } from '../../lib/slimeTextures'

export type SlimeUniforms = {
  uPress: { value: THREE.Vector3 }
  uDepth: { value: number }
  uStretch: { value: THREE.Vector3 }
  uRadius: { value: number }
  uCrunch: { value: number }
}

export function createSlimeUniforms(): SlimeUniforms {
  return {
    uPress: { value: new THREE.Vector3(0, 100, 0) },
    uDepth: { value: 0 },
    uStretch: { value: new THREE.Vector3() },
    uRadius: { value: 0.55 },
    uCrunch: { value: 0 },
  }
}

const HEAD = /* glsl */ `
#include <common>
uniform vec3 uPress;
uniform float uDepth;
uniform vec3 uStretch;
uniform float uRadius;
uniform float uCrunch;
float slimeFalloff(vec3 p) {
  vec3 d = p - uPress;
  return exp(-dot(d, d) / (uRadius * uRadius));
}
`

const NORMAL = /* glsl */ `
#include <beginnormal_vertex>
float sF = slimeFalloff(position);
vec3 sG = (-2.0 / (uRadius * uRadius)) * sF * (position - uPress);
vec3 sGT = sG - dot(sG, objectNormal) * objectNormal;
objectNormal = normalize(objectNormal + uDepth * sGT);
`

const BEGIN = /* glsl */ `
#include <begin_vertex>
float sBump = sin(position.x * 23.0) * sin(position.y * 19.0) * sin(position.z * 21.0);
transformed += normal * sBump * 0.02 * uCrunch;
transformed -= normal * uDepth * sF;
transformed += uStretch * sF;
`

export function createSlimeMaterial(uniforms: SlimeUniforms, p: SlimeParams): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({
    color: p.color,
    roughness: p.roughness,
    clearcoat: p.clearcoat,
    clearcoatRoughness: 0.15,
    // See-through jelly: three's own transmission uses this same vertex shader, so the dent deforms it too.
    transmission: p.transmission,
    thickness: p.thickness,
    ior: p.ior,
    attenuationColor: new THREE.Color(p.color),
    attenuationDistance: 1.2,
  })
  uniforms.uRadius.value = p.radius
  uniforms.uCrunch.value = p.crunch
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', HEAD)
      .replace('#include <beginnormal_vertex>', NORMAL)
      .replace('#include <begin_vertex>', BEGIN)
  }
  return m
}
