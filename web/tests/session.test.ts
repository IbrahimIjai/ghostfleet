import { getAddress, numberToHex, zeroAddress } from "viem"
import { afterEach, expect, it } from "vitest"
import { predictPlayer } from "../app/lib/web3/player"
import { clearSessions, forgetSession, isActive, startSession } from "../app/lib/web3/smart-account"

afterEach(clearSessions)
it("matches a deployment receipt with its checksummed account, and fails closed on rotation or expiry", () => {
  const key = startSession()
  const address = numberToHex(0xabcdf, { size: 20 })
  const wallet = {
    address: getAddress(address),
    owner: numberToHex(1, { size: 20 }),
    signer: key.address,
    expires: Math.floor(Date.now() / 1000) + 20,
    id: 4n,
  }
  expect(isActive(wallet)).toBe(false)
  key.remember(address)
  expect(isActive(wallet)).toBe(true)
  expect(isActive({ ...wallet, signer: zeroAddress })).toBe(false)
  expect(isActive({ ...wallet, expires: 0 })).toBe(false)
  expect(isActive({ ...wallet, address: zeroAddress })).toBe(false)
  forgetSession(address)
  expect(isActive(wallet)).toBe(false)
  key.remember(address)
  clearSessions()
  expect(isActive(wallet)).toBe(false)
})

it("reuses a player session across games and isolates owners and engines", () => {
  const owner = numberToHex(1, { size: 20 })
  const engine = numberToHex(2, { size: 20 })
  const factory = numberToHex(3, { size: 20 })
  const address = predictPlayer(factory, engine, owner)
  expect(predictPlayer(factory, owner, engine)).not.toBe(address)
  expect(predictPlayer(factory, engine, factory)).not.toBe(address)
  const key = startSession()
  key.remember(address)
  const player = {
    address,
    owner,
    signer: key.address,
    expires: Math.floor(Date.now() / 1000) + 300,
    persistent: true,
  }
  expect(isActive({ ...player, id: 1n })).toBe(true)
  expect(isActive({ ...player, id: 2n })).toBe(true)
  forgetSession(address)
  expect(isActive({ ...player, id: 1n })).toBe(false)
  expect(isActive({ ...player, id: 2n })).toBe(false)
})
