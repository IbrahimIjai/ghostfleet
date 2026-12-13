import { point } from "./coordinates"
import { CELLS } from "./rules"
export const cells = Array.from({ length: CELLS }, (_, i) => i)
export function bit(cell: number) {
  point(cell)
  return 1n << BigInt(cell)
}
export function occupied(mask: bigint, cell: number) {
  return Boolean(mask & bit(cell))
}
export function decode(mask: bigint) {
  if (BigInt.asUintN(CELLS, mask) !== mask) throw new RangeError("Invalid board")
  return cells.filter((cell) => occupied(mask, cell))
}
