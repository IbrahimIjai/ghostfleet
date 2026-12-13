import type { Game, Player } from "@ghostfleet/chain"
import { coordinate } from "@ghostfleet/game"
import { Clock3, Copy, Flag, Radio, ShieldCheck } from "lucide-react"
import { useEffect, useState } from "react"
import { Link } from "react-router"
import { type Address, zeroAddress } from "viem"
import { useWatchContractEvent } from "wagmi"
import { Transaction } from "~/components/layout/transaction"
import { Badge } from "~/components/ui/badge"
import { Button, buttonVariants } from "~/components/ui/button"
import { Card, CardDescription, CardHeader, CardTitle } from "~/components/ui/card"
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
import { Input } from "~/components/ui/input"
import { QuickPlay } from "~/features/wallet/session"
import { WalletButton } from "~/features/wallet/wallet"
import { contract, explorer, short } from "~/lib/web3/config"
import { isActive, type MatchAccount } from "~/lib/web3/smart-account"
import { type Duel, useDuel } from "../hooks/use-duel"
import { Phase, perspective, timeoutAction } from "../model/game"
import { Battle } from "./battle"
import { Placement } from "./placement"

function Invite() {
  const [message, setMessage] = useState("Copy link")
  const url = window.location.origin + window.location.pathname
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname)
  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setMessage("Copied")
    } catch {
      setMessage("Select link to copy")
    }
  }
  return (
    <>
      <div className="actions invite">
        <Input aria-label="Match link" value={url} readOnly onFocus={(e) => e.target.select()} />
        <Button variant="outline" onClick={copy}>
          <Copy data-icon="inline-start" />
          {message}
        </Button>
      </div>
      {local && (
        <p className="local-hint">
          This link opens on this device. On another device, enter the match ID in the lobby.
        </p>
      )}
    </>
  )
}

function Resign({ waiting, duel }: { waiting: boolean; duel: Duel }) {
  const label = waiting ? "Cancel match" : "Resign"
  return (
    <Dialog>
      <DialogTrigger render={<Button variant="ghost" disabled={duel.tx.busy} />}>
        <Flag data-icon="inline-start" />
        {label}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{label}?</DialogTitle>
          <DialogDescription>
            {waiting
              ? "This closes your invitation."
              : "Your opponent wins immediately when this transaction confirms."}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Keep playing</DialogClose>
          <DialogClose render={<Button variant="destructive" onClick={() => duel.action("resign")} />}>
            {label}
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Participant({
  player,
  label,
  placement,
}: {
  player: Player
  label: string
  placement: boolean
}) {
  return (
    <div className="participant">
      <span>{label}</span>
      {player.wallet === zeroAddress ? (
        "Open seat"
      ) : (
        <a
          href={`${explorer}/address/${player.wallet}`}
          target="_blank"
          rel="noreferrer"
          title={player.wallet}
        >
          {short(player.wallet)}
        </a>
      )}
      {placement && (
        <strong>{player.ready ? "Ready" : player.draftId ? "Validating" : "Placing"}</strong>
      )}
    </div>
  )
}

function useCountdown(deadline: bigint) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!deadline) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [deadline])
  const seconds = Math.max(0, Number(deadline) - Math.floor(now / 1000))
  return {
    expired: deadline > 0n && seconds === 0,
    time: [Math.floor(seconds / 60), seconds % 60].map((n) => String(n).padStart(2, "0")).join(":"),
  }
}

function matchTitle(game: Game, address: Address | undefined, expired: boolean) {
  const { self, myTurn, host } = perspective(game, address)
  if (game.phase === Phase.Cancelled) return "Match cancelled"
  if (game.phase === Phase.Finished) {
    if (!self) return `${short(game.winner)} wins`
    return self.wallet === game.winner ? "Victory" : "Defeat"
  }
  if (expired) return "Time expired"
  if (game.phase === Phase.Waiting) return host ? "Awaiting opponent" : "Join the duel"
  if (game.phase === Phase.Placement) {
    if (!self) return "Fleet placement"
    if (self.ready) return "Fleet secured"
    return self.draftId ? "Validating fleet" : "Position your fleet"
  }
  if (game.phase === Phase.Pending) return "Verifying shot"
  if (!self) return "Duel in progress"
  return myTurn ? "Your turn" : "Opponent’s turn"
}

function nextInstruction(game: Game, address: Address | undefined, expired: boolean) {
  const { host, self, myTurn, terminal } = perspective(game, address)
  if (expired) {
    return {
      label: "Deadline",
      title: "Time to resolve",
      description:
        game.phase === Phase.Active
          ? "Your opponent can claim victory now."
          : "Cancel the expired match or resolve the pending action.",
    }
  }
  if (terminal) {
    return {
      label: "Complete",
      title: "Match finished",
      description: "Review the result, then choose Play again.",
    }
  }
  if (game.phase === Phase.Waiting) {
    return host
      ? {
          label: "Next · 1",
          title: "Share the match",
          description: "Copy the link. Your opponent will join this same match.",
        }
      : {
          label: "Next · 1",
          title: "Join the match",
          description: "Confirm the Sepolia wallet, then join when ready.",
        }
  }
  if (game.phase === Phase.Placement) {
    if (!self) {
      return {
        label: "Next · 2",
        title: "Wait for the player",
        description: "Both players must place and encrypt their three ships.",
      }
    }
    if (self.ready) {
      return {
        label: "Next · 2",
        title: "Fleet locked",
        description: "Waiting for the other player to finish placement.",
      }
    }
    if (self.draftId) {
      return {
        label: "Next · 2",
        title: "Verify your fleet",
        description: "Confirm the encrypted placement before the match starts.",
      }
    }
    return {
      label: "Next · 2",
      title: "Place all three ships",
      description: "Choose the 3-cell ship and both 2-cell ships, then encrypt.",
    }
  }
  if (game.phase === Phase.Pending) {
    return {
      label: "Next · 3",
      title: "Verify the shot",
      description: "Retrieve the proof to confirm hit or miss before the turn changes.",
    }
  }
  return myTurn
    ? {
        label: "Next · 3",
        title: "Choose a target",
        description: "Select one unused enemy cell and fire.",
      }
    : {
        label: "Waiting",
        title: "Opponent is aiming",
        description: "You can recover or hide your fleet while the turn is pending.",
      }
}

export function Match({
  id,
  game,
  address,
  offline,
  wallet,
}: {
  wallet?: MatchAccount
  id: bigint
  game: Game
  address?: Address
  offline: boolean
}) {
  const duel = useDuel(id, game, address, wallet, offline)
  const { tx } = duel
  const { self, host, terminal, invited } = perspective(game, address)
  const { time, expired } = useCountdown(game.deadline)
  const waiting = game.phase === Phase.Waiting
  const placement = game.phase === Phase.Placement
  const disabled = tx.busy || expired || offline
  const claim = timeoutAction(game, address)
  const [event, setEvent] = useState("")
  const [rejected, setRejected] = useState(false)
  useEffect(() => {
    if (self?.draftId) setRejected(false)
  }, [self?.draftId])
  useWatchContractEvent({
    ...contract(),
    eventName: "ShotResolved",
    args: { id },
    enabled: game.phase === Phase.Active || game.phase === Phase.Pending,
    onLogs(logs) {
      const last = logs.at(-1)?.args
      if (last?.cell !== undefined && last.hit !== undefined)
        setEvent(
          `${last.attacker === address ? "You" : last.attacker === game.creator.wallet ? "Host" : "Challenger"} · ${coordinate(last.cell)} · ${last.hit ? "Verified hit" : "Verified miss"}`,
        )
    },
  })
  useWatchContractEvent({
    ...contract(),
    eventName: "FleetRejected",
    args: { id },
    enabled: placement,
    onLogs(logs) {
      if (logs.some((log) => log.args.player === address)) setRejected(true)
    },
  })
  const title = matchTitle(game, address, expired)
  const instruction = nextInstruction(game, address, expired)

  return (
    <>
      <div className="duel-row match-head">
        <div>
          <p className="eyebrow">Match #{String(id)}</p>
          <h1>{title}</h1>
        </div>
        {!terminal && (
          <span className="clock">
            <Clock3 size={18} />
            {time}
          </span>
        )}
      </div>
      <Card size="sm" className="next-step">
        <CardHeader>
          <Badge variant="outline">{instruction.label}</Badge>
          <CardTitle>{instruction.title}</CardTitle>
          <CardDescription>{instruction.description}</CardDescription>
        </CardHeader>
      </Card>
      <div className="players">
        <Participant player={game.creator} label={host ? "Host · You" : "Host"} placement={placement} />
        <Participant
          player={game.challenger}
          label={self && !host ? "Challenger · You" : "Challenger"}
          placement={placement}
        />
      </div>
      {wallet && (
        <div className="duel-row session-bar">
          <span>
            {isActive(wallet) && !terminal ? "Quick play · Auto-resolve on" : "Match wallet"} ·{" "}
            {short(wallet.address)}
          </span>
          <div className="actions">
            {!terminal && !expired && !isActive(wallet) && (
              <QuickPlay
                label="Renew session"
                busy={tx.busy || offline}
                approve={() =>
                  tx.run(async () => {
                    await tx.enable()
                  })
                }
              />
            )}
            {wallet.signer !== zeroAddress && (
              <Button variant="outline" disabled={tx.busy || offline} onClick={tx.revoke}>
                Stop &amp; refund
              </Button>
            )}
          </div>
        </div>
      )}
      <Transaction tx={tx} />
      {rejected && placement && self && !self.ready && !self.draftId && (
        <p role="alert">Fleet rejected. Adjust your ships and submit again.</p>
      )}
      {event && (
        <p className="signal" role="status">
          {event}
        </p>
      )}
      {!address && !terminal && (
        <div className="duel-row proof">
          <p>Connect a wallet on Sepolia to play.</p>
          <WalletButton />
        </div>
      )}
      {expired && (
        <div className="duel-row proof">
          <p>
            {game.phase === Phase.Active
              ? "The waiting opponent can claim victory."
              : "The match can be cancelled without a winner."}
          </p>
          {claim && (
            <Button disabled={tx.busy || offline} onClick={() => duel.action("claimTimeout")}>
              {claim}
            </Button>
          )}
        </div>
      )}
      {waiting && !expired && (
        <section className="panel waiting">
          <Radio aria-hidden="true" />
          <h2>{host ? "Share your match link" : `Challenge from ${short(game.creator.wallet)}`}</h2>
          <p>
            {game.invited === zeroAddress
              ? "Any other Sepolia wallet can join this match."
              : `Reserved for ${short(game.invited)}. Only this wallet can join.`}
          </p>
          {host ? (
            <Invite />
          ) : address && invited ? (
            <div className="actions join-actions">
              <QuickPlay
                label="Join with smart wallet"
                busy={disabled}
                approve={() =>
                  tx.run(async () => {
                    await tx.enable(id)
                  })
                }
              />
            </div>
          ) : null}
        </section>
      )}
      {placement && !expired && (
        <Deployment game={game} self={self} duel={duel} address={address} disabled={disabled} />
      )}
      {(game.phase === Phase.Active ||
        game.phase === Phase.Pending ||
        (terminal && game.creator.ready && game.challenger.ready)) && (
        <Battle game={game} address={address} duel={duel} disabled={disabled} />
      )}
      <div className="actions end-actions">
        {self && !terminal && !expired && !offline && <Resign waiting={waiting} duel={duel} />}
        {terminal && (
          <Link className={buttonVariants({ size: "lg" })} to="/lobby">
            Play again
          </Link>
        )}
      </div>
    </>
  )
}

function Deployment({
  game,
  self,
  address,
  duel,
  disabled,
}: {
  game: Game
  self?: Player
  address?: Address
  duel: Duel
  disabled: boolean
}) {
  return (
    <>
      {duel.finalizeBoth && (
        <Button disabled={disabled} onClick={duel.finalizeBoth}>
          Verify both fleets together
        </Button>
      )}
      {[game.creator, game.challenger]
        .filter((player) => player.draftId > 0n)
        .map((player) => (
          <div className="duel-row proof" key={player.wallet}>
            <div>
              <strong>
                {player.wallet === address ? "Your" : `${short(player.wallet)}’s`} fleet is encrypted
              </strong>
              <p>
                {duel.quick && player.wallet === address && !duel.tx.error
                  ? "Quick play is handling verification."
                  : "Either player can verify this fleet on Sepolia."}
              </p>
            </div>
            {address && (
              <Button size="lg" disabled={disabled} onClick={() => duel.finalize(player)}>
                <ShieldCheck data-icon="inline-start" />
                Verify {player.wallet === address ? "my" : "other"} fleet
              </Button>
            )}
          </div>
        ))}
      {self?.ready && <p className="signal">Your fleet is locked. Waiting for your opponent’s fleet.</p>}
      {self && !self.ready && !self.draftId && <Placement submit={duel.submit} busy={disabled} />}
    </>
  )
}
