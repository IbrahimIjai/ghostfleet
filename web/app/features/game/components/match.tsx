import type { Game, Player } from "@ghostfleet/chain"
import { coordinate } from "@ghostfleet/game"
import { Clock3, CloudRain, Copy, Flag, ShieldCheck, Trophy } from "lucide-react"
import { useEffect, useState } from "react"
import { Link } from "react-router"
import { type Address, isAddressEqual, zeroAddress } from "viem"
import { useWatchContractEvent } from "wagmi"
import { Transaction } from "~/components/layout/transaction"
import { Button, buttonVariants } from "~/components/ui/button"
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
import { env } from "~/lib/env"
import { contract, short } from "~/lib/web3/config"
import { playerAddress } from "~/lib/web3/player"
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
    return isAddressEqual(self.wallet, game.winner) ? "Victory" : "Defeat"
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
          ? self && !myTurn
            ? "Claim victory before leaving the match."
            : "Only the waiting player can claim victory."
          : "Cancel the expired match. No winner will be awarded.",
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
  invitee,
}: {
  invitee?: Address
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
  const personal = playerAddress(address)
  const reserved = personal && personal === game.invited
  const canJoin = reserved || (invitee ? !!address && isAddressEqual(address, invitee) : invited)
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
  const [startedLive] = useState(!terminal)
  const result =
    game.phase === Phase.Finished && self
      ? isAddressEqual(self.wallet, game.winner)
        ? "confetti"
        : "rain"
      : undefined
  const title = matchTitle(game, address, expired)
  const instruction = nextInstruction(game, address, expired)

  return (
    <>
      <div className="duel-row match-head">
        <div>
          <p className="eyebrow">Match #{String(id)}</p>
          <h1 aria-live="polite">
            {title}
            {result === "confetti" && <Trophy aria-hidden className="result-icon text-amber-500" />}
            {result === "rain" && <CloudRain aria-hidden className="result-icon text-slate-400" />}
          </h1>
          {startedLive && result && <ResultEffect kind={result} />}
        </div>
        {!terminal && (
          <span className="clock">
            <Clock3 size={18} />
            {time}
          </span>
        )}
      </div>
      {!address && !terminal && (
        <div className="match-action match-action-primary">
          <div>
            <strong>Connect to play</strong>
            <span>Choose your Sepolia wallet to continue.</span>
          </div>
          <WalletButton />
        </div>
      )}
      {address && (
        <div className={`match-action${expired ? " match-action-warning" : ""}`}>
          <div>
            <strong>{instruction.title}</strong>
            <span>{instruction.description}</span>
          </div>
          {expired && claim && (
            <Button disabled={tx.busy || offline} onClick={() => duel.action("claimTimeout")}>
              {claim}
            </Button>
          )}
        </div>
      )}
      {rejected && placement && self && !self.ready && !self.draftId && (
        <p className="signal" role="alert">
          Fleet rejected. Adjust your ships and submit again.
        </p>
      )}
      {event && (
        <p className="signal" role="status">
          {event}
        </p>
      )}
      {wallet && (
        <div className="duel-row session-bar">
          <span>
            {isActive(wallet) && !terminal ? "Smart wallet · Auto-resolve on" : "Player wallet"} ·{" "}
            {short(wallet.address)}
          </span>
          <div className="actions">
            {!terminal && !expired && !isActive(wallet) && (
              <QuickPlay
                label="Renew session"
                renew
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
                {wallet.persistent ? "Stop & refund all matches" : "Stop & refund"}
              </Button>
            )}
          </div>
        </div>
      )}
      <Transaction tx={tx} />
      {waiting && !expired && (
        <section className="panel waiting">
          <h2>{host ? "Share your match link" : `Challenge from ${short(game.creator.wallet)}`}</h2>
          <p>
            {game.invited === zeroAddress
              ? "Any other Sepolia wallet can join this match."
              : `Reserved for ${short(invitee ?? game.invited)}. Only this wallet can join.`}
          </p>
          {host ? (
            <Invite />
          ) : address && canJoin ? (
            <div className="actions join-actions">
              {(!env.factory && !invitee) || (game.invited !== zeroAddress && !invitee && !reserved) ? (
                <Button disabled={disabled} onClick={() => duel.action("joinGame")}>
                  Join with connected wallet
                </Button>
              ) : (
                <QuickPlay
                  label="Join with smart wallet"
                  busy={disabled}
                  approve={() =>
                    tx.run(async () => {
                      await tx.enable(id, zeroAddress, game)
                    })
                  }
                />
              )}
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

const pieces = Array.from({ length: 96 }, (_, i) => ({
  left: (i * 37) % 101,
  delay: (i * 173) % 1450,
  duration: (i * 313) % 1000,
}))

function ResultEffect({ kind }: { kind: "confetti" | "rain" }) {
  const win = kind === "confetti"
  return (
    <div aria-hidden className={`result-effect ${kind}`}>
      {pieces.map(({ left, delay, duration }) => (
        <i
          key={left}
          style={{
            left: `${left}%`,
            animationDelay: `${delay}ms`,
            animationDuration: `${win ? 2200 + duration : 650 + duration / 3}ms`,
          }}
        />
      ))}
    </div>
  )
}
