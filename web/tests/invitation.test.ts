import { matchWalletHash } from "@ghostfleet/chain"
import { concatHex, encodeAbiParameters, numberToHex, zeroHash } from "viem"
import { expect, it } from "vitest"
import { invitationOwner } from "../app/lib/web3/invitation"

const host = numberToHex(1, { size: 20 })
const engine = numberToHex(2, { size: 20 })
const guest = numberToHex(3, { size: 20 })
const code = concatHex([
  "0x363d3d373d3d3d363d73",
  host,
  "0x5af43d82803e903d91602b57fd5bf3",
  encodeAbiParameters(
    [{ type: "address" }, { type: "address" }, { type: "address" }],
    [guest, engine, host],
  ),
])

it("checks the clone implementation and immutable arguments before funding a seat", () => {
  expect(invitationOwner(host, engine, matchWalletHash, code)).toEqual(guest)
  expect(invitationOwner(host, engine, zeroHash, code)).toBeNull()
  expect(invitationOwner(guest, engine, matchWalletHash, code)).toBeNull()
  expect(invitationOwner(host, guest, matchWalletHash, code)).toBeNull()
  expect(invitationOwner(host, engine, matchWalletHash, concatHex([code, "0x00"]))).toBeNull()
  expect(invitationOwner(host, engine, matchWalletHash, `0xff${code.slice(4)}`)).toBeNull()
})
