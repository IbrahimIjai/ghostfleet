import type { Game } from "@ghostfleet/chain"
import { coordinate, occupied, TARGET } from "@ghostfleet/game"
import { Crosshair, Eye, EyeOff, ShieldCheck } from "lucide-react"
import { useState } from "react"
import type { Address } from "viem"
import { Button } from "~/components/ui/button"
import type { Duel } from "../hooks/use-duel"
import { Phase, perspective } from "../model/game"
import { Board } from "./board"

export function Battle({
  game,
  address,
  duel,
  disabled,
}: {
  game: Game
  address?: Address
  duel: Duel
  disabled: boolean
}) {
  const { self, opponent, myTurn } = perspective(game, address)
  const left = self ?? game.creator
  const right = opponent
  const [target, setTarget] = useState<number>()
  const pending = game.phase === Phase.Pending
  const canFire = myTurn && game.phase === Phase.Active && !disabled
  const selected = canFire && target !== undefined && !occupied(left.shots, target) ? target : undefined
  const leftFiring = game.turn === left.wallet

  return (
    <>
      {pending && (
        <div className="duel-row proof">
          <div>
            <strong>Shot at {coordinate(game.cell)} pending</strong>
            <p>
              {duel.quick && !duel.tx.error
                ? "Quick play will verify this result automatically."
                : "Either player can retrieve the proof and confirm the result."}
            </p>
          </div>
          {address && (
            <Button size="lg" disabled={disabled} onClick={() => duel.resolve()}>
              <ShieldCheck data-icon="inline-start" />
              Resolve shot
            </Button>
          )}
        </div>
      )}
      <div className="battle">
        <section className="sector">
          <div className="duel-row">
            <h2>{self ? "Enemy waters" : "Challenger’s waters"}</h2>
            <span className="hits">
              {left.hits} / {TARGET} hits
            </span>
          </div>
          <Board
            name="Target grid"
            shots={left.shots}
            hits={left.impacts}
            selected={selected}
            pending={pending && leftFiring ? game.cell : undefined}
            onSelect={canFire ? setTarget : undefined}
          />
          {self && game.phase === Phase.Active && (
            <Button
              size="lg"
              disabled={selected === undefined}
              onClick={() => {
                if (selected !== undefined) {
                  duel.fire(selected)
                  setTarget(undefined)
                }
              }}
            >
              <Crosshair data-icon="inline-start" />
              {!myTurn
                ? "Awaiting opponent"
                : selected === undefined
                  ? "Select a target"
                  : `Fire at ${coordinate(selected)}`}
            </Button>
          )}
        </section>
        <section className="sector">
          <div className="duel-row">
            <h2>{self ? "Your fleet" : "Host’s waters"}</h2>
            <span className="hits">
              {right.hits} / {TARGET} hits
            </span>
          </div>
          <Board
            name="Defense grid"
            shots={right.shots}
            hits={right.impacts}
            mask={duel.mask}
            vessels={duel.vessels}
            pending={pending && !leftFiring ? game.cell : undefined}
          />
          {self?.ready && (
            <Button
              variant="outline"
              size="lg"
              disabled={duel.tx.busy}
              onClick={duel.mask === undefined ? duel.recover : duel.hide}
            >
              {duel.mask === undefined ? (
                <>
                  <Eye data-icon="inline-start" />
                  Reveal my fleet
                </>
              ) : (
                <>
                  <EyeOff data-icon="inline-start" />
                  Hide my fleet
                </>
              )}
            </Button>
          )}
        </section>
      </div>
      <div className="legend">
        <span>
          <b>×</b> Verified hit
        </span>
        <span>• Miss</span>
        <span>… Pending</span>
        {duel.mask !== undefined && <span>▰ Your ship</span>}
      </div>
    </>
  )
}
