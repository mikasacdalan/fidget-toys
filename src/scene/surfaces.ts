import * as THREE from 'three'

/*
  The two things the toys can sit on. Both are unlit shaders that do their own simple lighting
  from the window light: they sample the same cookie through the spot light's own matrix (kept
  current by three every render), so the dapple on the floor and on the toys always agrees.
*/

const COMMON = /* glsl */ `
uniform sampler2D uCookie;
uniform vec3 uLightPos;
uniform float uSpotCos;
uniform float uPenumbraCos;
varying vec4 vLightCoord;
varying vec3 vWorld;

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
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + 1.0), u.x), u.y);
}
/** Value noise with quintic easing: smooth enough to take a slope from without grid seams. */
float snoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + 1.0), u.x), u.y);
}
/** Soft rounded lumps, two rotated octaves so no grid shows. */
float lumps(vec2 p) {
  vec2 a = mat2(0.8, -0.6, 0.6, 0.8) * p * 2.1 + 1.7;
  vec2 b = mat2(0.6, 0.8, -0.8, 0.6) * p * 4.7 + 9.0;
  return 0.65 * snoise(a) + 0.35 * snoise(b);
}
/** Sun through the window, 0 (leaf shade) to 1 (full sun). crisp > 0 firms up the leaf edges. */
float cookieAt(float crisp) {
  vec3 c = vLightCoord.xyz / vLightCoord.w;
  float inside = step(0.0, c.x) * step(c.x, 1.0) * step(0.0, c.y) * step(c.y, 1.0);
  float s = texture2D(uCookie, c.xy).r;
  s = mix(s, smoothstep(0.1, 0.9, s), crisp);
  return mix(1.0, s, inside);
}
/** The spot light's cone, as three shades the toys, so the dapple ends where theirs does. */
float spotAt() {
  vec3 toFrag = normalize(vWorld - uLightPos);
  vec3 axis = normalize(-uLightPos);
  return smoothstep(uSpotCos, uPenumbraCos, dot(toFrag, axis));
}
`

const TABLE_VERT = /* glsl */ `
uniform mat4 uLightMatrix;
varying vec4 vLightCoord;
varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vLightCoord = uLightMatrix * world;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

/*
  Matte white plaster: soft fbm grain, fine sand and tiny pits as a height field whose slope tilts
  the normal, so the low window sun rakes across it. Detail fades out where a pixel covers more
  than the grain (no shimmer) and toward the back, where the table recedes into an out-of-focus
  warm-grey wall with no horizon line.
*/
const TABLE_FRAG = /* glsl */ `
${COMMON}
uniform vec3 uBase;
uniform vec3 uWall;
uniform float uStrength;

float pits(vec2 p) {
  vec2 q = p * 26.0;
  vec2 cell = floor(q);
  float has = step(0.8, hash12(cell + 7.0));
  float d = length(fract(q) - (0.25 + 0.5 * hash22(cell)));
  float r = 0.05 + 0.08 * hash12(cell + 3.0);
  return has * (1.0 - smoothstep(r * 0.5, r, d));
}
float heightAt(vec2 p) {
  return 1.2 * vnoise(p * 3.5) + 0.5 * vnoise(p * 13.0) + 0.3 * vnoise(p * 41.0) + 0.2 * vnoise(p * 110.0) - 0.7 * pits(p);
}

void main() {
  vec2 p = vWorld.xz;
  float px = length(fwidth(p));
  float wall = smoothstep(-2.6, -8.0, vWorld.z);
  float detail = (1.0 - smoothstep(0.004, 0.02, px)) * (1.0 - wall);

  const float e = 0.0025;
  float hx = heightAt(p + vec2(e, 0.0)) - heightAt(p - vec2(e, 0.0));
  float hz = heightAt(p + vec2(0.0, e)) - heightAt(p - vec2(0.0, e));
  vec3 n = normalize(vec3(-hx, 2.0 * e / 0.0035, -hz) * vec3(detail, 1.0, detail));
  vec3 L = normalize(uLightPos - vWorld);
  float rel = max(dot(n, L), 0.0) / max(L.y, 0.2);

  float spot = spotAt();
  float sun = cookieAt(1.0) * spot;
  float shadeD = (1.0 - cookieAt(1.0)) * spot * uStrength;

  vec3 col = uBase * (1.0 + (vnoise(p * 3.0) - 0.5) * 0.03 * detail);
  col *= 1.0 - 0.06 * pits(p) * detail;
  // Grain shows a little in shade, and properly where the sun rakes it.
  col *= mix(1.0, rel, 0.3 + 0.6 * sun);
  col *= 1.0 - shadeD;
  col += vec3(0.02, 0.01, -0.006) * sun;
  col = mix(col, uWall, wall);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`

const FUR_VERT = /* glsl */ `
uniform mat4 uLightMatrix;
uniform float uCount;
uniform float uLen;
varying vec4 vLightCoord;
varying vec3 vWorld;
varying float vH;
void main() {
  // Instances go top shell first, so lower shells under a strand fail the depth test early.
  float h = uCount > 1.0 ? max(1.0 - float(gl_InstanceID) / (uCount - 1.0), 0.0) : 0.0;
  vH = h;
  vec4 world = modelMatrix * vec4(position, 1.0);
  world.y += h * uLen;
  vWorld = world.xyz;
  vLightCoord = uLightMatrix * world;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

/*
  Faux fur by shell texturing: each shell is the rug at a height h (0 root, 1 tip). A fibre exists
  at a shell if its own length reaches that high, and thins toward its tip. Fibres lean along a
  slowly swirling comb direction, more toward the tips (gravity), and clump into soft mats. Under
  and around the toy the pile is pressed short and pushed outward, with a soft occlusion ring.
  Each shell is alpha tested (no blending, no sorting); the many thin layers keep the tips soft.
*/
const FUR_FRAG = /* glsl */ `
${COMMON}
uniform vec3 uBase;
uniform vec3 uWall;
uniform float uStrength;
uniform float uFoot;
uniform float uLen;
uniform float uDensity;
uniform float uTime;
uniform float uSway;
varying float vH;

/** One lock of fibres per cell: round at the root, thinning to a point at its own length. */
float lock(vec2 q, float h, float len) {
  vec2 cell = floor(q);
  float l = len * mix(0.55, 1.0, hash12(cell));
  if (h > l) return 0.0;
  float d = length(fract(q) - (0.25 + 0.5 * hash22(cell)));
  float rad = 0.6 * pow(1.0 - h / l, 0.5) + 0.04;
  return 1.0 - smoothstep(rad - 0.25, rad, d);
}

void main() {
  vec2 p = vWorld.xz;
  // The root shell is exactly 0 (interpolation can drift a hair below it).
  float h = vH < 0.001 ? 0.0 : vH;
  float r = length(p);
  float wall = smoothstep(-2.8, -8.5, vWorld.z);

  // Soft lumps of pile: the fluffy, slightly matted look at this distance comes mostly from these.
  float lump = lumps(p);
  // Pressed short under the toy, with a little ruff where the pile meets it.
  float press = smoothstep(uFoot - 0.3, uFoot + 0.5, r);
  float rr = (r - uFoot - 0.35) / 0.28;
  float ruff = exp(-rr * rr);
  float lenMul = mix(0.12, 1.0, press) * (0.6 + 0.6 * lump + 0.15 * ruff);

  // Comb: one gentle flow that wanders slowly, pushed outward from the toy where it presses the pile.
  float ang = 0.9 + (vnoise(p * 0.45 + 3.1) - 0.5) * 2.4 + (vnoise(p * 3.2) - 0.5) * 0.9;
  vec2 comb = vec2(cos(ang), sin(ang));
  vec2 outward = r > 0.001 ? p / r : vec2(0.0);
  comb = normalize(comb + outward * (1.0 - press) * 2.0 + vec2(0.001));
  vec2 side = vec2(-comb.y, comb.x);
  float wind = uSway * sin(uTime * 0.6 + p.x * 1.3 + p.y * 0.9);
  // Gravity: the long pile lies over, more toward the tips.
  vec2 lean = (comb + vec2(wind, 0.5 * wind)) * pow(h, 1.6) * uLen * 0.9;

  vec2 pl = p - lean;
  // Locks are a little longer along the rug's overall nap than across it.
  const vec2 NAP = vec2(0.62, 0.78);
  vec2 q = vec2(dot(pl, vec2(-NAP.y, NAP.x)), dot(pl, NAP) * 0.6) * uDensity;
  float cov = max(lock(q, h, lenMul), lock(mat2(0.8, -0.6, 0.6, 0.8) * q * 1.37 + 17.0, h, lenMul * 0.9));
  // Fine fibres inside each lock: streaks along the comb, faded out where they are below a pixel.
  vec2 fq = vec2(dot(pl, side) * 220.0, dot(pl, comb) * 14.0);
  float strands = vnoise(fq) * 0.65 + vnoise(fq * 2.1 + 5.0) * 0.35;
  float fw = fwidth(fq.x);
  float fine = mix(strands, 0.5, smoothstep(0.5, 1.5, fw));
  cov *= mix(1.0, smoothstep(0.2, 0.6, fine), 0.6 * h);
  // Where a lock is smaller than a pixel, use its average coverage instead of shimmering.
  float lw = length(fwidth(q));
  float avgCov = clamp(0.8 * (1.0 - h / lenMul), 0.0, 1.0);
  cov = mix(cov, avgCov, smoothstep(0.35, 1.2, lw));
  if (h <= 0.0) cov = 1.0;

  // Lumps catch the window light on one side.
  const float E = 0.03;
  vec2 lg = vec2(lumps(p + vec2(E, 0.0)) - lumps(p - vec2(E, 0.0)), lumps(p + vec2(0.0, E)) - lumps(p - vec2(0.0, E))) / (2.0 * E) * 0.12;
  vec3 ln = normalize(vec3(-lg.x, 1.0, -lg.y));
  vec3 L = normalize(uLightPos - vWorld);
  float rel = clamp(dot(ln, L) / max(L.y, 0.2), 0.85, 1.1);

  // Self shadow: soft dark roots, bright tips. Contact occlusion around and under the toy.
  float hr = clamp(h / max(lenMul, 0.05), 0.0, 1.0);
  float ao = mix(0.76, 0.98, pow(hr, 0.7));
  ao *= clamp(rel * mix(0.88, 1.03, lump) * (0.96 + 0.06 * fine), 0.8, 1.0);
  float rc = (r - uFoot) / 0.3;
  ao *= 1.0 - 0.14 * exp(-rc * rc);
  ao *= mix(0.9, 1.0, smoothstep(uFoot - 0.6, uFoot, r));

  float spot = spotAt();
  float sun = cookieAt(0.4) * spot;
  float shadeD = (1.0 - cookieAt(0.4)) * spot * uStrength;

  vec3 col = uBase * ao * (1.0 - shadeD);
  col += vec3(0.02, 0.01, -0.005) * sun * hr;
  col = mix(col, uWall, wall * 0.7);
  if (cov < 0.5) discard;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`

type LightUniforms = {
  light: THREE.SpotLight
  cookie: THREE.Texture
}

function lightUniforms({ light, cookie }: LightUniforms) {
  return {
    uCookie: { value: cookie },
    uLightMatrix: { value: light.shadow.matrix },
    uLightPos: { value: light.position },
    uSpotCos: { value: Math.cos(light.angle) },
    uPenumbraCos: { value: Math.cos(light.angle * (1 - light.penumbra)) },
  }
}

export function createTableMaterial(l: LightUniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...lightUniforms(l),
      uBase: { value: new THREE.Color() },
      uWall: { value: new THREE.Color() },
      uStrength: { value: 0.26 },
    },
    vertexShader: TABLE_VERT,
    fragmentShader: TABLE_FRAG,
    toneMapped: false,
  })
}

export function createFurMaterial(l: LightUniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...lightUniforms(l),
      uBase: { value: new THREE.Color() },
      uWall: { value: new THREE.Color() },
      uStrength: { value: 0.28 },
      uCount: { value: 1 },
      uLen: { value: 0.2 },
      uDensity: { value: 30 },
      uFoot: { value: 1.8 },
      uTime: { value: 0 },
      uSway: { value: 0.12 },
    },
    vertexShader: FUR_VERT,
    fragmentShader: FUR_FRAG,
    toneMapped: false,
  })
}

/** Neutral warm white the per-toy tints are blended toward, and the soft wall behind. */
const WARM_WHITE = new THREE.Color('#f2eee7')
const WALL_SHADE = new THREE.Color(0.86, 0.845, 0.83)

/** Surface colours for a toy tint: mostly warm white, a whisper of the tint. */
export function surfaceColors(tint: string, base: THREE.Color, wall: THREE.Color): void {
  base.set(tint).lerp(WARM_WHITE, 0.55)
  wall.copy(base).multiply(WALL_SHADE)
}
