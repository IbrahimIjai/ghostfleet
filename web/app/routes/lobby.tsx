import { chain, ghostFleetAbi } from "@ghostfleet/chain"
import { ArrowRight, ExternalLink } from "lucide-react"
import { useState } from "react"
import { Link, useNavigate } from "react-router"
import { isAddressEqual, zeroAddress } from "viem"
import { useConnection, useReadContract, useReadContracts } from "wagmi"
import { DeploymentNotice } from "~/components/layout/transaction"
import { Button } from "~/components/ui/button"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "~/components/ui/field"
import { Input } from "~/components/ui/input"
import { Phase, parseId } from "~/features/game/model/game"
import { Create } from "~/features/lobby/create"
import { env } from "~/lib/env"
import { contract, explorer, short } from "~/lib/web3/config"
import { knownAccount } from "~/lib/web3/smart-account"

export default function Lobby() {
  const navigate = useNavigate()
  const { address, chainId } = useConnection()
  const [input, setInput] = useState("")
  const id = parseId(input)
  return (
    <main className="page lobby">
      <div className="duel-row">
        <p className="eyebrow">Matchmaking</p>
        {env.address && (
          <a
            className="inline-link"
            href={`${explorer}/address/${env.address}`}
            target="_blank"
            rel="noreferrer"
          >
            Sepolia · {short(env.address)} <ExternalLink size={14} />
          </a>
        )}
      </div>
      <h1>Match lobby</h1>
      <DeploymentNotice />
      <div className="panels">
        <section className="panel">
          <h2>Host a duel</h2>
          <Create key={`${address}-${chainId}`} />
        </section>
        <section className="panel">
          <h2>Join a duel</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (id) navigate(`/game/${id}`)
            }}
          >
            <FieldGroup>
              <Field data-invalid={!!input && !id}>
                <FieldLabel htmlFor="id">Match ID</FieldLabel>
                <Input
                  id="id"
                  inputMode="numeric"
                  placeholder="Enter match number"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  aria-invalid={!!input && !id}
                />
                <FieldDescription>Open the match to check the host before joining.</FieldDescription>
              </Field>
              <Button variant="outline" type="submit" disabled={!id || !env.address}>
                Open match <ArrowRight data-icon="inline-end" />
              </Button>
            </FieldGroup>
          </form>
        </section>
      </div>
      {env.address && <OpenRooms />}
    </main>
  )
}
function OpenRooms() {
  const count = useReadContract({
    chainId: chain.id,
    address: env.address,
    abi: ghostFleetAbi,
    functionName: "gameCount",
    query: { refetchInterval: 12000 },
  })
  const ids = Array.from(
    { length: Math.min(10, Number(count.data ?? 0n)) },
    (_, i) => (count.data ?? 0n) - BigInt(i),
  )
  const games = useReadContracts({
    contracts: ids.map((id) => ({
      ...contract(),
      functionName: "getGame" as const,
      args: [id] as const,
    })),
    query: { enabled: ids.length > 0, refetchInterval: 12000 },
  })
  const { address } = useConnection()
  const rooms = games.data?.flatMap(({ result: g }, i) => {
    if (!g) return []
    const playing =
      address &&
      [g.creator.wallet, g.challenger.wallet].some(
        (player) => isAddressEqual(address, player) || knownAccount(address, player),
      )
    const invited = address && isAddressEqual(g.invited, address)
    const waiting = g.phase === Phase.Waiting && Number(g.deadline) * 1000 > Date.now()
    if (!playing && !(waiting && (invited || g.invited === zeroAddress))) return []
    const label = playing
      ? g.phase >= Phase.Finished
        ? "View result"
        : "Resume"
      : invited
        ? "Invitation"
        : "Open seat"
    return [
      <Link className="room" key={ids[i]} to={`/game/${ids[i]}`}>
        <span>
          Match #{ids[i]} · {short(g.creator.wallet)}
        </span>
        <span className="actions">
          {label} <ArrowRight />
        </span>
      </Link>,
    ]
  })
  const loading = count.isPending || (ids.length > 0 && games.isPending)
  const unavailable = count.isError || games.isError || games.data?.some((g) => g.status === "failure")
  return (
    <section>
      <h2>Recent matches</h2>
      {loading ? (
        <p role="status">Scanning the latest matches…</p>
      ) : rooms?.length ? (
        rooms
      ) : (
        !unavailable && (
          <p>No open seats or invitations in the last ten matches. Host a duel to get started.</p>
        )
      )}
      {unavailable && (
        <p role="alert">Some matches could not be loaded. Check your Sepolia connection.</p>
      )}
    </section>
  )
}
