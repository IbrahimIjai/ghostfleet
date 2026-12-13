import { chain, deployments } from "@ghostfleet/chain"
import { getAddress, isAddress, zeroAddress } from "viem"

export function parseEnv(address?: string, rpc?: string) {
  if (address && (!isAddress(address) || address === zeroAddress))
    throw new Error("Invalid GhostFleet address")
  if (rpc) {
    const url = new URL(rpc)
    if (url.protocol !== "https:" || url.username || url.password)
      throw new Error("Use a public HTTPS Sepolia RPC")
  }
  return {
    address: address ? getAddress(address) : deployments[chain.id]?.address,
    rpc: rpc || undefined,
  }
}
export const env = parseEnv(
  import.meta.env.VITE_GHOSTFLEET_ADDRESS,
  import.meta.env.VITE_SEPOLIA_RPC_URL,
)
