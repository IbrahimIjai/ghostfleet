import { bit } from "./board"
import { index } from "./coordinates"
import { LENGTHS } from "./rules"
import type { Fleet, Ship } from "./types"

export function draftMask(ships: readonly Ship[]) {
  if (ships.length > LENGTHS.length) throw new RangeError("Too many ships")
  let mask = 0n
  for (const [i, { x, y, vertical }] of ships.entries()) {
    if (typeof vertical !== "boolean") throw new TypeError("Invalid orientation")
    for (let k = 0; k < LENGTHS[i]; k++) {
      const tile = bit(index({ x: x + (vertical ? 0 : k), y: y + (vertical ? k : 0) }))
      if (mask & tile) throw new RangeError("Ships overlap")
      mask |= tile
    }
  }
  return mask
}
export function complete(ships: readonly Ship[]): ships is Fleet {
  return ships.length === LENGTHS.length
}
export function encode(ships: readonly Ship[]) {
  if (!complete(ships)) throw new RangeError("Place all three ships")
  return draftMask(ships)
}
