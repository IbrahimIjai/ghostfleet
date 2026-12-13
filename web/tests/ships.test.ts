import { decode, encode } from "@ghostfleet/game"
import { expect, it } from "vitest"
import {
  dockMask,
  footprint,
  ready,
  recoverVessels,
  type Squadron,
} from "../app/features/game/model/fleet"

const ships: Squadron = [
  { model: 1, x: 5, y: 7, vertical: false },
  { model: 2, x: 5, y: 5, vertical: true },
  { model: 3, x: 6, y: 6, vertical: false },
]

it("renders touching ships and restores every occupied cell from an owner mask", () => {
  expect(decode(footprint(ships[0]))).toEqual([61, 62, 63])
  expect(decode(footprint(ships[1]))).toEqual([45, 53])
  const board = encode(ships)
  const recovered = recoverVessels(board)
  expect(ready(recovered)).toBe(true)
  expect(dockMask(recovered)).toBe(board)
  expect(dockMask([...ships])).toBe(board)
})

it("keeps the encrypted order fixed even when the player chooses the boats first", () => {
  expect(ready([undefined, ships[1], ships[2]])).toBe(false)
  expect(ready([ships[2], ships[1], ships[0]])).toBe(false)
  expect(ready([...ships])).toBe(true)
  expect(footprint({ ...ships[0], model: 0 })).toBe(footprint(ships[0]))
  expect(() => dockMask([ships[0], { ...ships[1], y: 6 }])).toThrow()
  expect(() => footprint({ ...ships[0], x: 6 })).toThrow()
  expect(() => footprint({ ...ships[0], vertical: true })).toThrow()
})
