import { chain, type Game, matchWalletHash } from "@ghostfleet/chain"
import { queryOptions } from "@tanstack/react-query"
import {
  type Address,
  concatHex,
  encodeAbiParameters,
  getAddress,
  type Hex,
  keccak256,
  size,
  slice,
  zeroAddress,
} from "viem"
import { getPublicClient } from "wagmi/actions"
import { contract, walletConfig } from "./config"

export function invitationOwner(host: Address, engine: Address, implementationHash: Hex, code: Hex) {
  if (implementationHash !== matchWalletHash || size(code) !== 141) return null
  const owner = getAddress(slice(code, 57, 77))
  if (owner === zeroAddress) return null
  const expected = concatHex([
    "0x363d3d373d3d3d363d73",
    host,
    "0x5af43d82803e903d91602b57fd5bf3",
    encodeAbiParameters(
      [{ type: "address" }, { type: "address" }, { type: "address" }],
      [owner, engine, host],
    ),
  ])
  return code.toLowerCase() === expected.toLowerCase() ? owner : null
}

export async function readInvitation(game: Game) {
  const client = getPublicClient(walletConfig, { chainId: chain.id })
  const host = game.creator.wallet
  const [implementation, seat] = await Promise.all([
    client.getCode({ address: host }),
    client.getCode({ address: game.invited }),
  ])
  if (!implementation || !seat) return null
  return invitationOwner(host, contract().address, keccak256(implementation), seat)
}

export function invitationQuery(game?: Game) {
  return queryOptions({
    queryKey: ["invitation", chain.id, contract().address, game?.creator.wallet, game?.invited],
    enabled: !!game && game.invited !== zeroAddress && game.challenger.wallet === zeroAddress,
    queryFn: () => (game ? readInvitation(game) : null),
    staleTime: 60000,
  })
}
