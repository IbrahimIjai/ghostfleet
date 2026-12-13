import { bit, decode, index, LENGTHS, point, type Ship } from "@ghostfleet/game"

export const hulls = [
  { name: "Aurora", length: 3, x: 14, y: 20, width: 1220, height: 295 },
  { name: "Twin Tide", length: 3, x: 14, y: 323, width: 1220, height: 312 },
  { name: "Ember", length: 2, x: 272, y: 658, width: 710, height: 295 },
  { name: "Ripple", length: 2, x: 268, y: 963, width: 718, height: 262 },
] as const

export type Vessel = Ship & { model: number }
export type Dock = (Vessel | undefined)[]
export type Squadron = readonly [Vessel, Vessel, Vessel]

export function footprint(ship: Vessel) {
  let mask = 0n
  for (let n = 0; n < hulls[ship.model].length; n++) {
    const cell = index({ x: ship.x + (ship.vertical ? 0 : n), y: ship.y + (ship.vertical ? n : 0) })
    mask |= bit(cell)
  }
  return mask
}

export function dockMask(dock: Dock) {
  let mask = 0n
  for (const vessel of dock) {
    if (!vessel) continue
    const occupied = footprint(vessel)
    if (occupied & mask) throw new RangeError("Overlap")
    mask |= occupied
  }
  return mask
}

export function ready(dock: Dock): dock is [Vessel, Vessel, Vessel] {
  return dock.length === 3 && dock.every((ship, i) => !!ship && hulls[ship.model].length === LENGTHS[i])
}

export function recoverVessels(mask: bigint) {
  const occupied = decode(mask)
  function arrange(remaining: bigint, ships: Vessel[]): Vessel[] | undefined {
    if (ships.length === 3) return remaining === 0n ? ships : undefined
    for (const cell of occupied) {
      if (!(bit(cell) & remaining)) continue
      for (const vertical of [false, true]) {
        const ship = { ...point(cell), vertical, model: [0, 2, 3][ships.length] }
        let part: bigint
        try {
          part = footprint(ship)
        } catch {
          continue
        }
        if ((part & remaining) !== part) continue
        const result = arrange(remaining ^ part, [...ships, ship])
        if (result) return result
      }
    }
  }
  return arrange(mask, []) ?? []
}
