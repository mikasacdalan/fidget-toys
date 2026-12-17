import { useLive } from '../state/live'

export function Rpm() {
  const rpm = useLive((s) => s.rpm)
  return <p className="rpm">{rpm} rpm</p>
}
