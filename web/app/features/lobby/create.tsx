import { chain, ghostFleetAbi } from "@ghostfleet/chain"
import { WalletCards } from "lucide-react"
import { useState } from "react"
import { useNavigate } from "react-router"
import { isAddress, isAddressEqual, parseEventLogs, zeroAddress } from "viem"
import { useConnection } from "wagmi"
import { Transaction } from "~/components/layout/transaction"
import { Button } from "~/components/ui/button"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "~/components/ui/field"
import { Input } from "~/components/ui/input"
import { Tooltip, TooltipContent, TooltipTrigger } from "~/components/ui/tooltip"
import { env } from "~/lib/env"
import { useTransaction } from "~/lib/web3/use-transaction"
import { WalletButton } from "../wallet/wallet"

export function Create() {
  const { address, chainId } = useConnection()
  const [input, setInput] = useState("")
  const tx = useTransaction()
  const navigate = useNavigate()
  const invited = input.trim() || zeroAddress
  const invalid =
    !isAddress(invited) ||
    !!(input.trim() && invited === zeroAddress) ||
    !!(address && isAddressEqual(invited, address))
  function create() {
    if (!address || invalid || !isAddress(invited)) return
    tx.run(async () => {
      const receipt = await tx.enable(0n, invited)
      const [created] = parseEventLogs({
        abi: ghostFleetAbi,
        eventName: "GameCreated",
        logs: receipt.logs.filter((log) => log.address.toLowerCase() === env.address?.toLowerCase()),
      })
      if (!created) throw new Error("Missing game ID")
      if (tx.active.current) await navigate(`/game/${created.args.id}`)
    })
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        create()
      }}
    >
      <FieldGroup>
        <Field data-invalid={invalid}>
          <FieldLabel htmlFor="opponent">Opponent wallet · optional</FieldLabel>
          <Input
            id="opponent"
            placeholder="0x…"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            aria-invalid={invalid}
          />
          {invalid ? (
            <FieldError>Enter a different valid wallet address.</FieldError>
          ) : (
            <FieldDescription>
              {input.trim()
                ? "Only that wallet can join. The address will be public."
                : "Leave blank to let any other wallet join."}
            </FieldDescription>
          )}
        </Field>
        <FieldDescription>
          Setup deposits 0.00001 Sepolia ETH for gas plus network fees. Your two-hour session can play
          moves and verify proofs. Stop it to reclaim unused gas.
        </FieldDescription>
        {address && chainId === chain.id ? (
          <Tooltip>
            <TooltipTrigger
              render={<Button type="submit" size="lg" disabled={invalid || tx.busy || !env.address} />}
            >
              <WalletCards data-icon="inline-start" />
              Create smart wallet match
            </TooltipTrigger>
            <TooltipContent>
              Deploys a dedicated per-match account, sets up a two-hour session, and uses a temporary
              session key. Your browser wallet remains the owner and can stop or refund the account.
              Network fees still apply.
            </TooltipContent>
          </Tooltip>
        ) : (
          <WalletButton />
        )}
      </FieldGroup>
      <Transaction tx={tx} />
    </form>
  )
}
