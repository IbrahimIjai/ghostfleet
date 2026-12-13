import {chain,ghostFleetAbi} from "@ghostfleet/chain"
import {createConfig,http,injected} from "wagmi"
import {env} from "../env"

export const walletConfig=createConfig({
  chains:[chain],
  transports:{[chain.id]:http(env.rpc)},
  connectors:[injected()],
  ssr:true
})

export function contract(){
  if(!env.address)throw new Error("Missing GhostFleet deployment")
  return {abi:ghostFleetAbi,address:env.address,chainId:chain.id} as const
}

export function short(value:string){return `${value.slice(0,6)}…${value.slice(-4)}`}
export const explorer=chain.blockExplorers.default.url
