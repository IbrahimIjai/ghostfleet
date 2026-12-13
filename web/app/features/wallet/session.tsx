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
import { Tooltip, TooltipContent, TooltipTrigger } from "~/components/ui/tooltip"

export function QuickPlay({
  label,
  busy,
  approve,
  renew = false,
}: {
  label: string
  busy: boolean
  approve: () => void
  renew?: boolean
}) {
  return (
    <Dialog>
      <Tooltip>
        <TooltipTrigger
          render={<DialogTrigger render={<Button type="button" size="lg" disabled={busy} />} />}
        >
          <Zap data-icon="inline-start" />
          {label}
        </TooltipTrigger>
        <TooltipContent>
          Moves use a temporary session key for two hours, while your browser wallet remains the owner.
          It can stop the session and refund unused gas.
        </TooltipContent>
      </Tooltip>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{renew ? "Renew your session?" : "Join with a smart wallet?"}</DialogTitle>
          <DialogDescription>
            {renew
              ? "Replace the previous key and deposit another 0.00001 Sepolia ETH for gas."
              : "Reuse your wallet if available. First setup requires a 0.00001 Sepolia ETH gas deposit."}{" "}
            The session lasts two hours. Network fees still apply.
          </DialogDescription>
        </DialogHeader>
        <p>
          During an active session, moves and proof submissions run without further popups. Shots resolve
          automatically while this tab is open. Revealing your fleet and resigning still need your
          wallet.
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
