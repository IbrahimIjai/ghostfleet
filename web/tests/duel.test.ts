import type { Game, Player } from "@ghostfleet/chain"
import { type Address, maxUint256, numberToHex, zeroAddress, zeroHash } from "viem"
import { describe, expect, it } from "vitest"
import {
  Phase,
  parseId,
  perspective,
  samePendingShot,
  timeoutAction,
} from "../app/features/game/model/game"
import { parseEnv } from "../app/lib/env"
import { encryptedShips, fleetInputs } from "../app/lib/zama/fleet"

function player(wallet: Address): Player {
  return {
    wallet,
    shots: 0n,
    impacts: 0n,
    hits: 0,
    ready: true,
    board: zeroHash,
    validity: zeroHash,
    draftId: 0n,
  }
}

const host = numberToHex(1, { size: 20 })
const guest = numberToHex(2, { size: 20 })
const observer = numberToHex(3, { size: 20 })
const game: Game = {
  creator: player(host),
  challenger: player(guest),
  invited: guest,
  phase: Phase.Active,
  turn: host,
  winner: zeroAddress,
  deadline: 1000n,
  cell: 0,
  shotId: 0n,
  result: zeroHash,
}

describe("Match state", () => {
  it("handles exact uint256 match IDs", () => {
    expect(parseId(String(maxUint256))).toEqual(maxUint256)
    for (const id of ["0", "-1", "1e2", "1.0", "0x123", String(maxUint256 + 1n)])
      expect(parseId(id)).toBeUndefined()
  })
  it("maps each player to the correct fleet and exposes no private actions to spectators", () => {
    expect(perspective(game, host)).toMatchObject({
      self: game.creator,
      opponent: game.challenger,
      myTurn: true,
    })
    expect(perspective(game, guest)).toMatchObject({
      self: game.challenger,
      opponent: game.creator,
      myTurn: false,
      invited: true,
    })
    expect(perspective(game, observer)).toMatchObject({ self: undefined, myTurn: false, invited: false })
    expect(perspective(game).self).toBeUndefined()
  })
  it("offers a turn timeout only to the opponent and cancels stalled proofs", () => {
    expect(timeoutAction(game, host)).toBeUndefined()
    expect(timeoutAction(game, observer)).toBeUndefined()
    expect(timeoutAction(game, guest)).toBe("Claim victory")
    expect(timeoutAction({ ...game, phase: Phase.Pending }, host)).toBe("Cancel expired match")
    expect(timeoutAction({ ...game, phase: Phase.Finished }, guest)).toBeUndefined()
  })
  it("uses the generated deployment and rejects invalid overrides", () => {
    expect(parseEnv().address).toBeDefined()
    expect(() => parseEnv(zeroAddress)).toThrow()
    expect(() => parseEnv(undefined, "http://example.com")).toThrow()
  })
})

it("orders three encrypted ship tuples and rejects incomplete input batches", () => {
  const values = fleetInputs([
    { x: 2, y: 1, vertical: true },
    { x: 3, y: 6, vertical: false },
    { x: 6, y: 4, vertical: true },
  ])
  expect(values.map((v) => v.type)).toEqual(Array(3).fill(["euint8", "euint8", "ebool"]).flat())
  expect(values.map((v) => v.value)).toEqual([2n, 1n, true, 3n, 6n, false, 6n, 4n, true])
  const encryptedValues = values.map((_, i) => numberToHex(i + 1, { size: 32 }))
  const inputProof = zeroHash
  const ships = encryptedShips({ encryptedValues, inputProof })
  expect(ships.flatMap((s) => [s.x, s.y, s.vertical])).toEqual(encryptedValues)
  expect(() => encryptedShips({ encryptedValues: encryptedValues.slice(1), inputProof })).toThrow()
})

it("drops stale or expired automatic shot settlements", () => {
  const pending = {
    ...game,
    phase: Phase.Pending,
    shotId: 15n,
    cell: 61,
    result: numberToHex(88, { size: 32 }),
  }
  expect(samePendingShot(pending, pending, 999999)).toBe(true)
  expect(samePendingShot(pending, pending, 1000000)).toBe(false)
  for (const change of [
    { shotId: 16n },
    { turn: guest },
    { phase: Phase.Active },
    { result: zeroHash },
    { cell: 62 },
  ]) {
    expect(samePendingShot(pending, { ...pending, ...change }, 900000)).toBe(false)
  }
})
