import { zigzagOrder } from './lib'

const ORDER = zigzagOrder()
const RANK = new Map(ORDER.map((cell, rank) => [cell, rank]))

export function ZigzagGrid({ k }: { k: number }) {
  return (
    <div className="zigzag" role="img"
      aria-label={`First ${k} of 64 coefficients kept`}>
      {Array.from({ length: 64 }, (_, cell) => {
        const rank = RANK.get(cell)!
        const state = rank === 0 ? 'dc' : rank < k ? 'kept' : 'dropped'
        return <span key={cell} className={`zigzag-cell ${state}`} />
      })}
    </div>
  )
}
