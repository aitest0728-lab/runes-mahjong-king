import type { Seat } from './tiles.ts'

export type PaymentStyle = 'full' | 'half'

/** 半辣上: what a discard win pays in total, by 番. Index 0 is unused. */
const TABLE = [0, 2, 4, 8, 16, 24, 32, 48, 64, 96, 128]

export interface PayoutInput { faan: number; winner: Seat; discarder: Seat | null; style: PaymentStyle }

/** Points each seat gains or loses. Always sums to zero. */
export function payout({ faan, winner, discarder, style }: PayoutInput): number[] {
  const total = TABLE[faan]
  const change = [0, 0, 0, 0]
  for (let seat = 0; seat < 4; seat++) {
    if (seat === winner) continue
    let owes = 0
    if (discarder === null) owes = total / 2
    else if (seat === discarder) owes = style === 'full' ? total : total / 2
    else if (style === 'half') owes = total / 4
    if (owes === 0) continue
    change[seat] -= owes
    change[winner] += owes
  }
  return change
}
