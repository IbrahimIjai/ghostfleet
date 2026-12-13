import { chain, ghostFleetAbi } from "@ghostfleet/chain"
import { Plus } from "lucide-react"
import { useState } from "react"
import { useNavigate } from "react-router"
import { isAddress, isAddressEqual, parseEventLogs, zeroAddress } from "viem"
import { useConnection } from "wagmi"
import { Transaction } from "~/components/layout/transaction"
import { Button } from "~/components/ui/button"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "~/components/ui/field"
import { Input } from "~/components/ui/input"
import { env } from "~/lib/env"
import { useTransaction } from "~/lib/web3/use-transaction"
import { QuickPlay } from "../wallet/session"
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
  function create(quick: boolean) {
    if (!address || invalid || !isAddress(invited)) return
    tx.run(async () => {
      const receipt = quick
        ? await tx.enable(0n, invited)
        : await tx.send({ functionName: "createGame", args: [invited] })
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
        create(false)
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
        {address && chainId === chain.id ? (
          <>
            <QuickPlay
              label="Create with quick play"
              busy={invalid || tx.busy || !env.address}
              approve={() => create(true)}
            />
            <Button variant="outline" type="submit" disabled={invalid || tx.busy || !env.address}>
              <Plus data-icon="inline-start" />
              Create match
            </Button>
          </>
        ) : (
          <WalletButton />
        )}
      </FieldGroup>
      <Transaction tx={tx} />
    </form>
  )
}
