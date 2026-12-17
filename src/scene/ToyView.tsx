import type { Toy } from '../lib/toys'
import { PopIt } from '../toys/popit/PopIt'
import { Spinner } from '../toys/spinner/Spinner'

/** Task 13 replaces the slime null with the real toy. */
export function ToyView({ toy }: { toy: Toy }) {
  switch (toy) {
    case 'slime':
      return null
    case 'popit':
      return <PopIt />
    case 'spinner':
      return <Spinner />
  }
}
