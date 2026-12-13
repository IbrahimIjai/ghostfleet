import {QueryClient,QueryClientProvider} from "@tanstack/react-query"
import {type ReactNode,useState} from "react"
import {WagmiProvider} from "wagmi"
import {walletConfig} from "./lib/web3/config"

export function Providers({children}:{children:ReactNode}){
  const [queries]=useState(()=>new QueryClient({defaultOptions:{queries:{retry:1},mutations:{retry:false,gcTime:0}}}))
  return <WagmiProvider config={walletConfig}><QueryClientProvider client={queries}>{children}</QueryClientProvider></WagmiProvider>
}
