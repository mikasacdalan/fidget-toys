import type { Toy } from '../lib/toys'
import { PopIt } from '../toys/popit/PopIt'
import { Slime } from '../toys/slime/Slime'
import { Spinner } from '../toys/spinner/Spinner'

export function ToyView({ toy }: { toy: Toy }) {
  switch (toy) {
    case 'slime':
      return <Slime />
    case 'popit':
      return <PopIt />
    case 'spinner':
      return <Spinner />
  }
}
