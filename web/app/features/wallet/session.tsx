import { Zap } from "lucide-react"
import { Button } from "~/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "~/components/ui/dialog"

export function QuickPlay({
  label,
  busy,
  approve,
}: {
  label: string
  busy: boolean
  approve: () => void
}) {
  return (
    <Dialog>
      <DialogTrigger render={<Button type="button" size="lg" disabled={busy} />}>
        <Zap data-icon="inline-start" />
        {label}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Enable quick play?</DialogTitle>
          <DialogDescription>
            Approve one transaction for a two-hour smart wallet session in this match. This adds 0.00001
            Sepolia ETH for gas. You also pay network fees for setup.
          </DialogDescription>
        </DialogHeader>
        <p>
          Your moves and proof submissions run without further popups. Shots resolve automatically while
          this tab is open. Revealing your fleet and resigning still need your wallet.
        </p>
        <p>
          Refreshing or switching wallets clears the session key. You can play manually, renew, or stop
          the session to recover unused gas.
        </p>
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>Back</DialogClose>
          <DialogClose render={<Button type="button" onClick={approve} />}>Approve session</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
