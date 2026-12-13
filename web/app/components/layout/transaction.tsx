import { ArrowUpRight } from "lucide-react"
import { Alert, AlertDescription } from "~/components/ui/alert"
import { Spinner } from "~/components/ui/spinner"
import { env } from "~/lib/env"
import { explorer } from "~/lib/web3/config"
import type { useTransaction } from "~/lib/web3/use-transaction"

export function Transaction({ tx }: { tx: ReturnType<typeof useTransaction> }) {
  return (
    <div aria-live="polite" className="feedback">
      {tx.stage && (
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
