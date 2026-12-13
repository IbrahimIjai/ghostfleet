import type { ContractEventName, ContractFunctionName, ContractFunctionReturnType } from "viem"
import { ghostFleetAbi } from "./generated/ghostFleet"

export * from "./chains"
export * from "./deployments"
export { ghostFleetAbi }
export type Game = ContractFunctionReturnType<typeof ghostFleetAbi, "view", "getGame">
export type Player = Game["creator"]
export type DuelEvent = ContractEventName<typeof ghostFleetAbi>
export type DuelWrite = ContractFunctionName<typeof ghostFleetAbi, "nonpayable">
export * from "./generated/matchWallet"
export * from "./generated/playerWallet"
