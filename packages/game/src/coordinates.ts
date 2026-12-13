import { CELLS, SIZE } from "./rules"
import type { Point } from "./types"

export function index({ x, y }: Point) {
  if (![x, y].every((n) => Number.isInteger(n) && n >= 0 && n < SIZE))
    throw new RangeError("Outside the grid")
  return y * SIZE + x
}
export function point(cell: number): Point {
  if (!Number.isInteger(cell) || cell < 0 || cell >= CELLS) throw new RangeError("Invalid cell")
  return { x: cell % SIZE, y: Math.floor(cell / SIZE) }
}
export function coordinate(cell: number) {
  const { x, y } = point(cell)
  return String.fromCharCode(65 + y) + (x + 1)
}
