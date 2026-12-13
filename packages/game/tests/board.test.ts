import { expect, it } from "vitest"
import { bit, cells, coordinate, decode, draftMask, encode, index, point, TARGET } from "../src"

it("round trips all cells, including the high bit", () => {
  for (const cell of cells) {
    expect(index(point(cell))).toBe(cell)
    expect(decode(bit(cell))).toEqual([cell])
  }
  expect(coordinate(63)).toBe("H8")
  expect(bit(63)).toBe(1n << 63n)
})
it("accepts touching ships on both edges", () => {
  const mask = encode([
    { x: 5, y: 7, vertical: false },
    { x: 7, y: 5, vertical: true },
    { x: 6, y: 5, vertical: true },
  ])
  expect(decode(mask)).toEqual([46, 47, 54, 55, 61, 62, 63])
  expect(decode(mask)).toHaveLength(TARGET)
})
it("rejects malformed cells and partial or overlapping placements", () => {
  for (const n of [-1, 8, 255, NaN, 1.1]) expect(() => index({ x: n, y: 0 })).toThrow()
  for (const n of [-1, 64, Infinity]) expect(() => bit(n)).toThrow()
  expect(() => decode(1n << 64n)).toThrow()
  const ship = { x: 0, y: 0, vertical: false }
  expect(() => encode([ship])).toThrow()
  expect(() => draftMask([ship, ship])).toThrow()
  expect(() => draftMask([{ ...ship, x: 6 }])).toThrow()
  expect(() => draftMask([{ ...ship, y: 6, vertical: true }])).toThrow()
})
