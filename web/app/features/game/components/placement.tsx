import { bit, coordinate, point, SIZE } from "@ghostfleet/game"
import { Check, LockKeyhole, RotateCw, Undo2 } from "lucide-react"
import { type PointerEvent, useRef, useState } from "react"
import { Button } from "~/components/ui/button"
import { type Dock, dockMask, footprint, hulls, ready, type Squadron, type Vessel } from "../model/fleet"
import { Board } from "./board"
import { Hull } from "./vessel"

type Drag = { pointer: number; x: number; y: number; offset: number; moving: boolean }
const empty: Dock = [undefined, undefined, undefined]
const defaults = [0, 2, 3]

export function Placement({
  submit,
  busy = false,
}: {
  submit: (ships: Squadron) => void
  busy?: boolean
}) {
  const [history, setHistory] = useState<Dock[]>([empty])
  const dock = history.at(-1) ?? empty
  const [slot, setSlot] = useState(0)
  const [models, setModels] = useState(defaults)
  const [vertical, setVertical] = useState(false)
  const [hover, setHover] = useState<number>()
  const [error, setError] = useState("")
  const drag = useRef<Drag | null>(null)
  const [floating, setFloating] = useState<{ x: number; y: number }>()
  const ignoreClick = useRef(false)
  const model = models[slot]
  const full = ready(dock)

  function select(next: number, nextModel = models[next]) {
    setSlot(next)
    setModels(models.map((m, i) => (i === next ? nextModel : m)))
    setVertical(dock[next]?.vertical ?? vertical)
    setError("")
    setHover(undefined)
  }

  function plan(cell: number) {
    const ship = { ...point(cell), vertical, model }
    const next = dock.map((s, i) => (i === slot ? ship : s))
    let preview = bit(cell)
    try {
      preview = footprint(ship)
      dockMask(next)
      return { preview, ship, next }
    } catch {
      return { preview }
    }
  }
  function place(cell: number) {
    if (busy) return
    const { next } = plan(cell)
    if (!next) {
      setError("Keep the whole vessel inside the grid and clear of other ships.")
      return
    }
    setHistory([...history, next])
    const remaining = next.findIndex((ship) => !ship)
    select(remaining < 0 ? slot : remaining)
  }

  function start(e: PointerEvent<HTMLDivElement>) {
    if (busy || !e.isPrimary || e.button !== 0 || !(e.target instanceof Element)) return
    ignoreClick.current = false
    const item = e.target.closest<HTMLElement>("[data-model],[data-cell]")
    if (!item) return
    let offset = 0
    if (item.dataset.model !== undefined) {
      const chosen = Number(item.dataset.model)
      select(chosen < 2 ? 0 : chosen - 1, chosen)
    } else {
      const cell = Number(item.dataset.cell)
      const index = dock.findIndex((ship) => ship && Boolean(footprint(ship) & bit(cell)))
      const ship = dock[index]
      if (ship) {
        select(index, ship.model)
        offset = cell - ship.y * SIZE - ship.x
      }
    }
    drag.current = { pointer: e.pointerId, x: e.clientX, y: e.clientY, offset, moving: false }
    item.setPointerCapture(e.pointerId)
  }
  function tileAt(e: PointerEvent<HTMLDivElement>, offset: number) {
    const tile = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-cell]")
    if (!tile || !e.currentTarget.contains(tile)) return
    const cell = Number(tile.dataset.cell)
    const origin = cell - offset
    if (origin < 0 || (!vertical && origin % SIZE > cell % SIZE)) return
    return origin
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || d.pointer !== e.pointerId) return
    if (!d.moving && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return
    d.moving = true
    const cell = tileAt(e, d.offset)
    setHover(cell)
    setFloating(cell === undefined ? { x: e.clientX, y: e.clientY } : undefined)
  }
  function finish(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || d.pointer !== e.pointerId) return
    drag.current = null
    setFloating(undefined)
    if (!d.moving) {
      if (d.offset || (e.target instanceof Element && e.target.closest("[data-cell].ship")))
        ignoreClick.current = true
      return
    }
    ignoreClick.current = true
    setHover(undefined)
    const cell = tileAt(e, d.offset)
    if (cell !== undefined && e.type === "pointerup") place(cell)
  }
  const mask = dockMask(dock)
  const overPlaced = hover !== undefined && Boolean(mask & bit(hover)) && !drag.current?.moving
  const proposal = hover === undefined || busy || overPlaced ? undefined : plan(hover)
  const visible = dock.filter((s, i): s is Vessel => !!s && !(proposal?.ship && i === slot))
  return (
    <div
      className="placement"
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={finish}
      onPointerCancel={finish}
      onClickCapture={(e) => {
        if (e.detail && ignoreClick.current) {
          e.stopPropagation()
          ignoreClick.current = false
        }
      }}
    >
      <Board
        name="Deployment grid"
        mask={mask}
        vessels={visible}
        preview={proposal?.preview}
        ghost={proposal?.ship}
        invalid={!!proposal && !proposal.ship}
        onSelect={busy ? undefined : place}
        onPreview={(cell) => {
          if (!drag.current) setHover(cell)
        }}
      />
      {floating && (
        <div className="tow" style={{ left: floating.x, top: floating.y }}>
          <Hull model={model} />
        </div>
      )}
      <div className="shipyard">
        <div>
          <p className="eyebrow">Fleet · {dock.filter(Boolean).length} / 3</p>
          <h2>{full ? "Fleet positioned" : "Choose your fleet"}</h2>
          <p>Drag a vessel onto the grid or select it and tap a cell. Choose one ship and both boats.</p>
        </div>
        <fieldset className="hulls" aria-label="Choose a vessel">
          {hulls.map(({ name, length }, i) => {
            const index = i < 2 ? 0 : i - 1
            const ship = dock[index]
            const placed = ship?.model === i
            return (
              <Button
                key={name}
                disabled={busy}
                type="button"
                variant="outline"
                data-model={i}
                aria-pressed={model === i}
                onClick={() => select(index, i)}
              >
                <Hull model={i} />
                <span>
                  {name}
                  <small>
                    {placed ? (
                      <>
                        <Check />
                        {coordinate(ship.y * SIZE + ship.x)}
                      </>
                    ) : (
                      `${length} cells`
                    )}
                  </small>
                </span>
              </Button>
            )
          })}
        </fieldset>
        <div className="actions">
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => {
              setVertical(!vertical)
              setError("")
            }}
          >
            <RotateCw data-icon="inline-start" />
            {vertical ? "Vertical" : "Horizontal"}
          </Button>
          <Button
            variant="ghost"
            disabled={busy || history.length === 1}
            onClick={() => {
              const previous = history.at(-2)
              if (previous) {
                setHistory(history.slice(0, -1))
                select(previous.findIndex((s, i) => s !== dock[i]))
              }
            }}
          >
            <Undo2 data-icon="inline-start" />
            Undo
          </Button>
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => {
              setHistory([empty])
              setModels(defaults)
              setSlot(0)
              setVertical(false)
              setError("")
            }}
          >
            Reset
          </Button>
        </div>
        {error && <p role="alert">{error}</p>}
        <Button
          disabled={!full || busy}
          onClick={() => {
            if (ready(dock)) submit(dock)
          }}
        >
          <LockKeyhole data-icon="inline-start" />
          Encrypt and submit
        </Button>
      </div>
    </div>
  )
}
