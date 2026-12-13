import { chain, playerWalletAbi, playerWalletHash } from "@ghostfleet/chain"
import {
  type Address,
  concatHex,
  encodeAbiParameters,
  getCreate2Address,
  isAddressEqual,
  keccak256,
} from "viem"
import { getPublicClient } from "wagmi/actions"
import { env } from "../env"
import { contract, walletConfig } from "./config"

export function cloneCode(factory: Address) {
  return concatHex(["0x363d3d373d3d3d363d73", factory, "0x5af43d82803e903d91602b57fd5bf3"])
}

export function predictPlayer(factory: Address, engine: Address, owner: Address) {
  return getCreate2Address({
    from: factory,
    salt: keccak256(encodeAbiParameters([{ type: "address" }, { type: "address" }], [engine, owner])),
    bytecode: concatHex(["0x3d602d80600a3d3981f3", cloneCode(factory)]),
  })
}

export function playerAddress(owner?: Address) {
  if (env.factory && owner) return predictPlayer(env.factory, contract().address, owner)
}

export async function loadPlayer(owner: Address, id: bigint) {
  const factory = env.factory
  if (!factory) return null
  const engine = contract().address
  const address = predictPlayer(factory, engine, owner)
  const client = getPublicClient(walletConfig, { chainId: chain.id })
  const [impl, code] = await Promise.all([
    client.getCode({ address: factory }),
    client.getCode({ address }),
  ])
  if (!impl || keccak256(impl) !== playerWalletHash) throw new Error("Unverified wallet implementation")
  if (!code) return null
  if (code.toLowerCase() !== cloneCode(factory).toLowerCase())
    throw new Error("Unverified player wallet")
  const [user, target, signer, expires] = await client.readContract({
    abi: playerWalletAbi,
    address,
    functionName: "details",
  })
  if (!isAddressEqual(user, owner) || !isAddressEqual(target, engine)) throw new Error("Invalid account")
  return { address, owner, id, signer, expires, persistent: true }
}
