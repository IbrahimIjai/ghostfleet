import { cells, coordinate, occupied, SIZE } from "@ghostfleet/game"
import { Fragment } from "react"
import { cn } from "~/lib/utils"
import type { Vessel } from "../model/fleet"
import { Model } from "./vessel"

type BoardProps = {
  name: string
  mask?: bigint
  shots?: bigint
  hits?: bigint
  preview?: bigint
  invalid?: boolean
  vessels?: readonly Vessel[]
  ghost?: Vessel
  pending?: number
  selected?: number
  onSelect?: (cell: number) => void
  onPreview?: (cell?: number) => void
}
export function Board({
  name,
  mask = 0n,
  shots = 0n,
  hits = 0n,
  preview = 0n,
  vessels = [],
  ghost,
  invalid,
  pending,
  selected,
  onSelect,
  onPreview,
}: BoardProps) {
  return (
    <fieldset aria-label={name} className="min-w-0" onMouseLeave={() => onPreview?.(undefined)}>
      <div className="gridboard">
        <span />
        {cells.slice(0, SIZE).map((n) => (
          <span key={n}>{n + 1}</span>
        ))}
        {cells.map((cell) => {
          const used = occupied(shots, cell)
          const state =
            pending === cell
              ? "pending"
              : occupied(hits, cell)
                ? "hit"
                : used
                  ? "miss"
                  : occupied(preview, cell)
                    ? invalid
                      ? "blocked"
                      : "preview"
                    : occupied(mask, cell)
                      ? "ship"
                      : selected === cell
                        ? "selected"
                        : "unknown"
          return (
            <Fragment key={cell}>
              {cell % SIZE === 0 && <span>{coordinate(cell)[0]}</span>}
              <button
                type="button"
                data-cell={cell}
                className={cn("tile", state)}
                aria-label={`${coordinate(cell)} ${state}`}
                disabled={!onSelect || used}
                onClick={() => onSelect?.(cell)}
                onFocus={() => onPreview?.(cell)}
                onBlur={() => onPreview?.(undefined)}
                onMouseEnter={() => onPreview?.(cell)}
              >
                {state === "hit" ? (
                  <b>×</b>
                ) : state === "miss" ? (
                  "•"
                ) : state === "pending" ? (
                  <b>…</b>
                ) : state === "selected" ? (
                  "+"
                ) : (
                  ""
                )}
              </button>
            </Fragment>
          )
        })}
        {vessels.map((ship) => (
          <Model key={`${ship.x}-${ship.y}`} ship={ship} />
        ))}
        {ghost && <Model ship={ghost} preview />}
      </div>
    </fieldset>
  )
}
