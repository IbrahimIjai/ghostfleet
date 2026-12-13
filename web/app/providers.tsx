import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { type ReactNode, useEffect, useState } from "react"
import { useConnection, WagmiProvider } from "wagmi"
import { walletConfig } from "./lib/web3/config"

import { clearSessions } from "./lib/web3/smart-account"
import { TooltipProvider } from "./components/ui/tooltip"

function SessionBoundary() {
  const { address, chainId, status } = useConnection()
  const identity = address && chainId && status === "connected" ? `${address}:${chainId}` : null
  useEffect(() => {
    if (!identity) clearSessions()
    return clearSessions
  }, [identity])
  return null
}

export function Providers({ children }: { children: ReactNode }) {
  const [queries] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: 1 }, mutations: { retry: false, gcTime: 0 } },
      }),
  )
  return (
    <WagmiProvider config={walletConfig}>
      <QueryClientProvider client={queries}>
        <TooltipProvider>
          <SessionBoundary />
          {children}
        </TooltipProvider>
      </QueryClientProvider>
    </WagmiProvider>
  )
}
