import { chain, deployments } from "@ghostfleet/chain"
import { getAddress, isAddress, zeroAddress } from "viem"

export function parseEnv(address?: string, rpc?: string, factory?: string) {
  if (address && (!isAddress(address) || address === zeroAddress))
    throw new Error("Invalid GhostFleet address")
  if (factory && (!isAddress(factory) || factory === zeroAddress))
    throw new Error("Invalid player wallet factory")
  if (rpc) {
    const url = new URL(rpc)
    if (url.protocol !== "https:" || url.username || url.password)
      throw new Error("Use a public HTTPS Sepolia RPC")
  }
  return {
    address: address ? getAddress(address) : deployments[chain.id]?.address,
    factory: factory ? getAddress(factory) : undefined,
    rpc: rpc || undefined,
  }
}
export const env = parseEnv(
  import.meta.env.VITE_GHOSTFLEET_ADDRESS,
  import.meta.env.VITE_SEPOLIA_RPC_URL,
  import.meta.env.VITE_PLAYER_WALLET_FACTORY,
)
