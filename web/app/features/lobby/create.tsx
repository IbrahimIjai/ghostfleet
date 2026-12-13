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
import { playerAddress } from "~/lib/web3/player"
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
      const created = parseEventLogs({
        abi: ghostFleetAbi,
        eventName: "GameCreated",
        logs: receipt.logs.filter((log) => log.address.toLowerCase() === env.address?.toLowerCase()),
      }).find((event) => isAddressEqual(event.args.creator, playerAddress(address) ?? address))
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
          {env.factory
            ? "One wallet for all matches. First setup deposits 0.00001 Sepolia ETH for gas. Your two-hour session can play and verify proofs across matches."
            : "Direct wallet play. Approve each move in your wallet. Only network fees apply."}
        </FieldDescription>
        {address && chainId === chain.id ? (
          <Tooltip>
            <TooltipTrigger
              render={<Button type="submit" size="lg" disabled={invalid || tx.busy || !env.address} />}
            >
              <WalletCards data-icon="inline-start" />
              Create match
            </TooltipTrigger>
            <TooltipContent>
              {env.factory
                ? "Reuse your player wallet. Stop & refund ends the session across all matches."
                : "Use your connected Sepolia wallet."}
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
