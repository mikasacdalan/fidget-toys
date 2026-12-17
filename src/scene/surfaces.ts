import * as THREE from 'three'

/*
  What the toys sit on: a faux-sheepskin rug or a plain table. Neither moves and the camera is
  fixed, so each is drawn once into a texture (see Backdrop.tsx) rather than every frame. That is
  why these shaders can afford to be heavy: they run once per bake, not once per frame.
  Both output linear colour; the sRGB render target encodes it.
*/

const NOISE = /* glsl */ `
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
/** Value noise with quintic easing, 0..1. */
float snoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + 1.0), u.x), u.y);
}
`

const FLOOR_VERT = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

/*
  The table: matte, light warm white with a whisper of fine grain. Light pools softly round the
  toy and falls off toward the edges and the back, so it reads as a surface under a soft lamp
  rather than an empty backdrop.
*/
const TABLE_FRAG = /* glsl */ `
${NOISE}
uniform vec3 uBase;
varying vec3 vWorld;
void main() {
  vec2 p = vWorld.xz;
  float px = length(fwidth(p));
  float fine = 1.0 - smoothstep(0.004, 0.02, px);
  float grain = (snoise(p * 2.2) - 0.5) * 0.025 + (snoise(p * 9.0) - 0.5) * 0.012 + (hash12(floor(p * 260.0)) - 0.5) * 0.02 * fine;
  // A soft pool of light a little behind the toy, falling off toward the edges and the far side.
  float pool = exp(-dot(p - vec2(-0.3, -0.6), p - vec2(-0.3, -0.6)) / 14.0);
  float back = smoothstep(-1.5, -7.0, p.y);
  vec3 col = uBase * (0.86 + 0.16 * pool) * (1.0 - 0.1 * back) * (1.0 + grain);
  gl_FragColor = vec4(col, 1.0);
}
`

const FUR_VERT = /* glsl */ `
uniform float uCount;
uniform float uLen;
varying vec3 vWorld;
varying float vH;
void main() {
  // Shells are drawn root first: from above, that is back to front, so they blend without sorting.
  float h = uCount > 1.0 ? float(gl_InstanceID) / (uCount - 1.0) : 0.0;
  vH = h;
  vec4 world = modelMatrix * vec4(position, 1.0);
  world.y += h * uLen;
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

/*
  Long shaggy faux sheepskin by shell texturing. Each shell is the rug at a height h (0 root, 1 the
  longest tips). Fibres clump into locks: each lock grows from a root on a jittered grid (two grids,
  for density), lies over along the rug's flow (big, gentle swirls) with a little wave, and tapers
  to a wispy point. Roots are dark (self shadow), tips light, with a soft cool sheen along the locks.
  Under the toy the pile is pressed flat and combed outward, with a ruff round it.
  Shells blend with soft coverage, root first, so the edges stay soft without MSAA.
*/
const FUR_FRAG = /* glsl */ `
${NOISE}
uniform vec3 uBase;
uniform vec3 uSheen;
uniform vec3 uLightDir;
uniform float uFoot;
uniform float uLen;
uniform float uLean;
uniform float uLockR;
uniform float uCells;
varying vec3 vWorld;
varying float vH;

/** The rug's nap: one slow flow with big swirls; near the toy, combed outward from it. */
vec2 flowAt(vec2 p, float r) {
  float a = 0.75 + 2.3 * (snoise(p * 0.24 + 3.1) - 0.5) + 1.1 * (snoise(p * 0.62 + 11.0) - 0.5);
  vec2 d = vec2(cos(a), sin(a));
  vec2 out_ = r > 1e-3 ? p / r : d;
  float comb = 1.0 - smoothstep(uFoot - 0.1, uFoot + 0.9, r);
  return normalize(mix(d, out_, 0.75 * comb) + 1e-4);
}

/** Lock length (share of the longest): pressed flat under the toy, a little ruff just outside it. */
float lengthAt(float r) {
  float press = smoothstep(uFoot - 0.1, uFoot + 0.4, r);
  float rr = (r - uFoot - 0.25) / 0.25;
  return mix(0.14, 1.0, press) * (1.0 + 0.06 * exp(-rr * rr));
}

/** How far along its flow a lock has leaned at a share t of its length: rises, then lies over. */
float bend(float t) { return pow(t, 1.5); }

void main() {
  vec2 p = vWorld.xz;
  float h = vH < 0.001 ? 0.0 : vH;
  float r = length(p);
  float px = length(fwidth(p));
  vec2 flow = flowAt(p, r);
  vec2 side = vec2(-flow.y, flow.x);
  float lenMul = lengthAt(r);

  // Find the lock covering this point at this height: look back along the flow to where locks
  // this tall grow from, then check the nearby roots on each grid.
  float cov = 0.0;
  float bestT = 0.0;
  float bestRnd = 0.5;
  vec2 bestDir = flow;
  // Where locks are smaller than a pixel (far away), they settle to their average look below.
  float far = smoothstep(0.012, 0.04, px);
  float aa = max(px * 0.75, 0.01);
  float strandAA = smoothstep(0.004, 0.012, px);
  if (h > 0.0 && far < 0.999) {
    for (int layer = 0; layer < 2; layer++) {
      float fl = float(layer);
      mat2 rot = layer == 0 ? mat2(1.0) : mat2(0.8, -0.6, 0.6, 0.8);
      float cells = uCells * (layer == 0 ? 1.0 : 1.31);
      vec2 off = vec2(17.3, 5.1) * fl;
      vec2 back = p - flow * uLean * lenMul * bend(min(h / max(lenMul, 1e-3), 1.0));
      vec2 g = rot * back * cells + off;
      vec2 gi = floor(g);
      for (int j = -1; j <= 1; j++) {
        for (int i = -1; i <= 1; i++) {
          vec2 cell = gi + vec2(float(i), float(j));
          float rnd = hash12(cell + 31.7 * fl);
          // Lock length: varied, shorter where the pile is pressed.
          float l = lenMul * mix(0.62, 1.0, rnd);
          if (h > l) continue;
          float t = h / l;
          vec2 root = transpose(rot) * ((cell + 0.15 + 0.7 * hash22(cell + 7.0 * fl)) - off) / cells;
          // Each lock strays a little from the flow, and waves gently along its length.
          float dev = (hash12(cell + 3.3) - 0.5) * 0.5;
          vec2 d = normalize(flow + side * dev);
          vec2 s = vec2(-d.y, d.x);
          float wave = sin(t * 4.0 + rnd * 6.28) * 0.05 * t;
          vec2 ctr = root + d * uLean * l * bend(t) + s * wave;
          vec2 rel = p - ctr;
          float along = dot(rel, d);
          float across = dot(rel, s);
          // Full and soft along most of its length, tapering toward the tip, where it splits into wisps.
          float R = uLockR * mix(0.8, 1.25, hash12(cell + 9.1)) * (1.0 - 0.8 * smoothstep(0.45, 1.0, t));
          float dd = length(vec2(across, along * 0.4));
          float k = 1.0 - smoothstep(R * 0.55 - aa, R + aa, dd);
          // Most nearby locks miss this point, or cannot beat the best so far: skip the fibre noise.
          if (k <= cov) continue;
          // Fibres: fine streaks along the lock, sparser toward the tip.
          float strand = snoise(vec2(across * 170.0 + rnd * 13.0, along * 5.0));
          k *= mix(smoothstep(0.15 + 0.5 * t, 0.45 + 0.45 * t, strand), 1.0 - 0.5 * t, strandAA);
          if (k > cov) {
            cov = k;
            bestT = t;
            bestRnd = rnd;
            bestDir = d;
          }
        }
      }
    }
  }

  // Far away, the average look: no shimmer.
  float avgT = clamp(h / max(lenMul, 1e-3), 0.0, 1.0);
  if (h > 0.0) cov = mix(cov, 0.42 * (1.0 - avgT), far);
  bestT = mix(bestT, avgT, far);

  // Shading. Roots are dark (packed fibres shadow each other), tips catch the light.
  float t = h > 0.0 ? bestT : 0.0;
  float body = mix(0.46, 1.04, pow(t, 0.55)) * mix(0.93, 1.06, bestRnd);
  // Lock tangent: rising from the root, then lying along its direction.
  vec3 T = normalize(vec3(bestDir.x * uLean * 1.5 * sqrt(max(t, 0.02)), uLen, bestDir.y * uLean * 1.5 * sqrt(max(t, 0.02))));
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 L = normalize(uLightDir);
  float tl = dot(T, L);
  float diffuse = mix(0.8, 1.0, sqrt(max(1.0 - tl * tl, 0.0)));
  vec3 H = normalize(L + V);
  float th = dot(T, H);
  float sheen = pow(sqrt(max(1.0 - th * th, 0.0)), 48.0) * 0.22 * t;
  // Soft contact shade round the toy's foot, deepest at the roots.
  float rc = (r - uFoot) / 0.32;
  float contact = 1.0 - 0.22 * exp(-rc * rc) * (1.0 - 0.6 * t);
  contact *= mix(0.86, 1.0, smoothstep(uFoot - 0.5, uFoot, r));
  // Gentle broad variation, so the rug is not one flat value, and soft grooves between groups of
  // locks running along the flow (the fluffy, parted look of a sheepskin).
  float broad = 0.96 + 0.08 * snoise(p * 0.5 + 2.0);
  float groove = snoise(vec2(dot(p, side) * 2.2, dot(p, flow) * 0.5) + 4.0);
  broad *= mix(0.84, 1.04, smoothstep(0.15, 0.75, groove));

  vec3 col = uBase * body * diffuse * contact * broad + uSheen * sheen;
  if (h <= 0.0) {
    // Roots show dark between locks; pressed flat under a toy, the fibres show their lit sides.
    float pressed = 1.0 - smoothstep(uFoot - 0.1, uFoot + 0.4, r);
    col = uBase * mix(0.4, 0.72, pressed) * contact * broad;
    cov = 1.0;
  }
  // The far rug softens a touch, like a shallow depth of field.
  col = mix(col, uBase * 0.88, far * 0.5);
  // No discard: an empty fragment just blends to nothing. Keeping discard out of the shader lets the
  // GPU reject fragments outside the toy's stencil early in the overlay pass.
  gl_FragColor = vec4(col, cov < 0.004 ? 0.0 : cov);
}
`

export function createTableMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uBase: { value: new THREE.Color() } },
    vertexShader: FLOOR_VERT,
    fragmentShader: TABLE_FRAG,
    toneMapped: false,
  })
}

export type FurUniforms = {
  uBase: { value: THREE.Color }
  uSheen: { value: THREE.Color }
  uLightDir: { value: THREE.Vector3 }
  uCount: { value: number }
  uFoot: { value: number }
  uLen: { value: number }
  uLean: { value: number }
  uLockR: { value: number }
  uCells: { value: number }
}

export function createFurUniforms(): FurUniforms {
  return {
    uBase: { value: new THREE.Color() },
    uSheen: { value: new THREE.Color(0.9, 0.93, 1.0) },
    uLightDir: { value: new THREE.Vector3(-1.5, 7, -2).normalize() },
    uCount: { value: 1 },
    uFoot: { value: 1.8 },
    uLen: { value: 0.2 },
    uLean: { value: 0.7 },
    uLockR: { value: 0.11 },
    uCells: { value: 5 },
  }
}

/** One fur material per pass: the plain rug, and the overlay pass that keeps only fibres in front of the toy's foot. */
export function createFurMaterial(uniforms: FurUniforms, overlay = false): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: FUR_VERT,
    fragmentShader: FUR_FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: overlay,
    toneMapped: false,
  })
  if (overlay) {
    m.stencilWrite = true
    m.stencilRef = 1
    m.stencilFunc = THREE.EqualStencilFunc
    m.stencilFail = THREE.KeepStencilOp
    m.stencilZFail = THREE.KeepStencilOp
    m.stencilZPass = THREE.KeepStencilOp
  }
  return m
}

/** Neutral warm whites the per-toy tints are blended toward. */
const TABLE_WHITE = new THREE.Color('#f3f0ea')
const FUR_WHITE = new THREE.Color('#f4f0e8')

/** Table colour for a toy tint: mostly warm white, a whisper of the tint. */
export function tableColor(tint: string, out: THREE.Color): THREE.Color {
  return out.set(tint).lerp(TABLE_WHITE, 0.6)
}

/** Fur colour for a toy tint: a warm cream white with a whisper of the tint. */
export function furColor(tint: string, out: THREE.Color): THREE.Color {
  return out.set(tint).lerp(FUR_WHITE, 0.75)
}
