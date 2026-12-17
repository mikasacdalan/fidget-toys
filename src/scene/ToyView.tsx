import type { Toy } from '../lib/toys'

/** Tasks 11–13 replace each null with the real toy. */
export function ToyView({ toy }: { toy: Toy }) {
  switch (toy) {
    case 'slime':
      return null
    case 'popit':
      return null
    case 'spinner':
      return null
  }
}
