import { chain } from "@ghostfleet/chain"
import { useQuery } from "@tanstack/react-query"
import { ZamaProvider } from "@zama-fhe/react-sdk"
import { ArrowLeft, ExternalLink } from "lucide-react"
import { Link, useParams } from "react-router"
import { useConnection, useReadContract } from "wagmi"
import { DeploymentNotice } from "~/components/layout/transaction"
import { Button } from "~/components/ui/button"
import { Spinner } from "~/components/ui/spinner"
import { Match } from "~/features/game/components/match"
import { parseId } from "~/features/game/model/game"
import { env } from "~/lib/env"
import { contract, explorer } from "~/lib/web3/config"
import { findAccount } from "~/lib/web3/smart-account"
import { zamaConfig } from "~/lib/zama/config"

export default function GameRoute() {
  const id = parseId(useParams().id)
  return (
    <main className="page duel">
      <nav className="duel-row">
        <Link className="inline-link" to="/lobby">
          <ArrowLeft size={16} /> Lobby
        </Link>
        {env.address && (
          <a
            className="inline-link"
            target="_blank"
            rel="noreferrer"
            href={`${explorer}/address/${env.address}`}
          >
            Sepolia contract <ExternalLink size={14} />
          </a>
        )}
      </nav>
      {!id ? (
        <h1>Invalid match ID</h1>
      ) : !env.address ? (
        <DeploymentNotice />
      ) : (
        <Room key={String(id)} id={id} />
      )}
    </main>
  )
}

function Room({ id }: { id: bigint }) {
  const { address, chainId, status } = useConnection()
  const player = status === "connected" && chainId === chain.id ? address : undefined
  const room = useReadContract({
    ...contract(),
    functionName: "getGame",
    args: [id],
    query: { refetchInterval: 5000, retry: 1 },
  })
  const game = room.data
  const session = useQuery({
    queryKey: [
      "match-account",
      chain.id,
      env.address,
      player,
      String(id),
      game?.creator.wallet,
      game?.challenger.wallet,
    ],
    enabled: !!player && !!game && game.creator.wallet !== player && game.challenger.wallet !== player,
    queryFn: () => (player && game ? findAccount(player, id, game) : null),
    refetchInterval: 15000,
  })
  if (!room.data)
    return room.isError ? (
      <section className="panel">
        <h2>Couldn’t open match #{String(id)}</h2>
        <p>Check the match number and your Sepolia connection.</p>
        <Button variant="outline" onClick={() => room.refetch()}>
          Try again
        </Button>
      </section>
    ) : (
      <div role="status" className="actions">
        <Spinner /> Reading match from Sepolia
      </div>
    )

  return (
    <ZamaProvider config={zamaConfig}>
      {room.isError && (
        <p role="alert">Connection interrupted. Showing the last confirmed state. Reconnecting…</p>
      )}
      {session.isError && <p role="alert">Could not check for your smart wallet. Retrying…</p>}
      <Match
        key={`${address}-${chainId}-${status}`}
        id={id}
        game={room.data}
        address={session.data?.address ?? player}
        wallet={session.data ?? undefined}
        offline={room.isError}
      />
    </ZamaProvider>
  )
}
