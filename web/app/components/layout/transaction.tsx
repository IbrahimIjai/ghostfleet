import { ArrowUpRight } from "lucide-react"
import { Alert, AlertDescription } from "~/components/ui/alert"
import { Button } from "~/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog"
import { Spinner } from "~/components/ui/spinner"
import { env } from "~/lib/env"
import { explorer } from "~/lib/web3/config"
import type { useTransaction } from "~/lib/web3/use-transaction"

export function Transaction({ tx }: { tx: ReturnType<typeof useTransaction> }) {
  return (
    <div aria-live="polite" className="feedback">
      {tx.quote && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) tx.quote?.resolve(false)
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Review session costs</DialogTitle>
              <DialogDescription>
                {tx.quote.shared
                  ? "This session can play all your matches for two hours. Stopping it affects every match."
                  : "This session covers one match for two hours."}
              </DialogDescription>
            </DialogHeader>
            <p>Estimated network fee · {tx.quote.fee} Sepolia ETH</p>
            <p>Refundable gas balance · 0.00001 Sepolia ETH</p>
            <p>Only unused gas can be reclaimed. Your wallet shows the final fee estimate.</p>
            <DialogFooter>
              <Button variant="outline" onClick={() => tx.quote?.resolve(false)}>
                Cancel
              </Button>
              <Button onClick={() => tx.quote?.resolve(true)}>Continue to wallet</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      {tx.stage && !tx.quote && (
        <p className="flex items-center gap-2">
          <Spinner />
          {tx.stage}
        </p>
      )}
      {tx.error && (
        <Alert variant="destructive">
          <AlertDescription>{tx.error}</AlertDescription>
        </Alert>
      )}
      {tx.hash && (
        <a target="_blank" rel="noreferrer" className="inline-link" href={`${explorer}/tx/${tx.hash}`}>
          View transaction <ArrowUpRight size={14} />
        </a>
      )}
    </div>
  )
}

export function DeploymentNotice() {
  if (env.address) return null
  return (
    <Alert>
      <AlertDescription>
        Sepolia deployment is not configured. Live matches are unavailable.
      </AlertDescription>
    </Alert>
  )
}
