import { Zap } from "lucide-react"
import { Button } from "~/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "~/components/ui/tooltip"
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
      <Tooltip>
        <TooltipTrigger
          render={
            <DialogTrigger
              render={<Button type="button" size="lg" disabled={busy} />}
            />
          }
        >
          <Zap data-icon="inline-start" />
          {label}
        </TooltipTrigger>
        <TooltipContent>
          Creates a per-match smart wallet. Moves use a temporary session key for two hours, while
          your browser wallet remains the owner. It can stop the session and refund unused gas.
        </TooltipContent>
      </Tooltip>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Use a smart wallet for this match?</DialogTitle>
          <DialogDescription>
            Create a dedicated account for this match with a two-hour session key. The setup adds
            0.00001 Sepolia ETH for game operations. Network fees still apply.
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
