import { useEffect, useState } from 'react'

const read = () => (typeof window === 'undefined' ? 1 : window.innerWidth / Math.max(1, window.innerHeight))

/** The window's width-to-height ratio, kept current on resize. */
export function useAspect(): number {
  const [aspect, setAspect] = useState(read)
  useEffect(() => {
    const on = () => setAspect(read())
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return aspect
}
