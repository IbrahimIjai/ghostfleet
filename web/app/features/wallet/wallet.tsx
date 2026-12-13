import { chain } from "@ghostfleet/chain"
import { ExternalLink, Wallet } from "lucide-react"
import { useState } from "react"
import { formatEther } from "viem"
import {
  useBalance,
  useConnect,
  useConnection,
  useConnectors,
  useDisconnect,
  useSwitchChain,
} from "wagmi"
import { Button } from "~/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "~/components/ui/dialog"
import { short } from "~/lib/web3/config"

export function WalletButton() {
  const [open, setOpen] = useState(false)
  const { address, chainId, status } = useConnection()
  const connect = useConnect()
  const disconnect = useDisconnect()
  const switchChain = useSwitchChain()
  const connectors = useConnectors()
  const balance = useBalance({ address, chainId: chain.id, query: { enabled: open && !!address } })
  const wrong = address && chainId !== chain.id
  const label = wrong
    ? "Switch network"
    : address
      ? short(address)
      : status === "reconnecting"
        ? "Reconnecting…"
        : "Connect wallet"
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" />}>
        <Wallet data-icon="inline-start" />
        {label}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{address ? "Your wallet" : "Connect wallet"}</DialogTitle>
          <DialogDescription>
            {address
              ? `${address.slice(0, 12)}…${address.slice(-8)} · ${balance.data ? Number(formatEther(balance.data.value)).toFixed(5) : "—"} ETH`
              : "Choose a browser wallet to play on Ethereum Sepolia."}
          </DialogDescription>
        </DialogHeader>
        {address ? (
          <>
            {wrong && (
              <Button
                disabled={switchChain.isPending}
                onClick={() =>
                  switchChain.mutate({ chainId: chain.id }, { onSuccess: () => setOpen(false) })
                }
              >
                Switch to Sepolia
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() => disconnect.mutate({}, { onSuccess: () => setOpen(false) })}
            >
              Disconnect
            </Button>
          </>
        ) : (
          connectors.map((connector) => (
            <Button
              key={connector.uid}
              disabled={connect.isPending}
              onClick={() => connect.mutate({ connector }, { onSuccess: () => setOpen(false) })}
            >
              {connector.id === "injected" ? "Browser wallet" : connector.name}
            </Button>
          ))
        )}
        {(connect.isError || switchChain.isError) && (
          <p role="alert">Check your wallet extension, approve the request and try again.</p>
        )}
        <a
          className="inline-link"
          href="https://ethereum.org/developers/docs/networks/#sepolia"
          target="_blank"
          rel="noreferrer"
        >
          Get Sepolia test ETH <ExternalLink size={14} />
        </a>
      </DialogContent>
    </Dialog>
  )
}
