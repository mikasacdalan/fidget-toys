export type DeviceInfo = { devicePixelRatio: number; hardwareConcurrency?: number }

/** [min, max] device pixel ratio for the canvas. Weak devices (≤ 4 cores or unknown) cap at 1.5. */
export function pickDpr(env: DeviceInfo): [number, number] {
  const cap = (env.hardwareConcurrency ?? 4) <= 4 ? 1.5 : 2
  return [1, Math.min(cap, Math.max(1, env.devicePixelRatio))]
}
