import type { Game } from "@ghostfleet/chain"
import { type Address, isAddressEqual, maxUint256, zeroAddress } from "viem"

export const Phase = {
  Waiting: 0,
  Placement: 1,
  Active: 2,
  Pending: 3,
  Finished: 4,
  Cancelled: 5,
} as const

export function parseId(text?: string) {
  const id = text?.trim()
  if (!id || !/^[1-9]\d{0,77}$/.test(id)) return
  const value = BigInt(id)
  if (value <= maxUint256) return value
}

export function perspective(game: Game, address?: Address) {
  const host = !!address && isAddressEqual(address, game.creator.wallet)
  const guest = !!address && isAddressEqual(address, game.challenger.wallet)
  const self = host ? game.creator : guest ? game.challenger : undefined
  const opponent = guest ? game.creator : game.challenger
  const invited = game.invited === zeroAddress || (!!address && isAddressEqual(game.invited, address))
  const myTurn = !!self && isAddressEqual(self.wallet, game.turn)
  const terminal = game.phase === Phase.Finished || game.phase === Phase.Cancelled
  return { host, self, opponent, myTurn, terminal, invited }
}

export function timeoutAction(game: Game, address?: Address) {
  const { self, myTurn, terminal } = perspective(game, address)
  if (!address || terminal) return
  if (game.phase === Phase.Active) return self && !myTurn ? "Claim victory" : undefined
  return "Cancel expired match"
}

export function samePendingShot(expected: Game, current: Game, now = Date.now()) {
  return (
    expected.phase === Phase.Pending &&
    current.phase === Phase.Pending &&
    expected.shotId > 0n &&
    expected.shotId === current.shotId &&
    expected.result === current.result &&
    current.cell === expected.cell &&
    current.turn === expected.turn &&
    now < Number(current.deadline) * 1000
  )
}
