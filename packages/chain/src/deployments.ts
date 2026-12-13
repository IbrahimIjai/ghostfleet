import type { Address, Hash } from "viem"
import { chain } from "./chains"
import { sepoliaDeployment } from "./generated/deployment"

export type Deployment = { address: Address; transaction: Hash; block: bigint }
export const deployments: Partial<Record<typeof chain.id, Deployment>> = {
  [chain.id]: sepoliaDeployment,
}
