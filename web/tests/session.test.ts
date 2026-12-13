import { getAddress, numberToHex, zeroAddress } from "viem"
import { afterEach, expect, it } from "vitest"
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
