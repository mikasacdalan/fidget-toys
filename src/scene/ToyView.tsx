import type { Toy } from '../lib/toys'
import { Spinner } from '../toys/spinner/Spinner'

/** Tasks 12–13 replace the remaining nulls with the real toys. */
export function ToyView({ toy }: { toy: Toy }) {
  switch (toy) {
    case 'slime':
      return null
    case 'popit':
      return null
    case 'spinner':
      return <Spinner />
  }
}
