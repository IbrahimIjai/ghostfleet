import { hulls, type Vessel } from "../model/fleet"

export function Hull({ model, vertical = false }: { model: number; vertical?: boolean }) {
  const { x, y, width, height } = hulls[model]
  const transform = vertical
    ? `translate(${height} 0) rotate(90) translate(${-x} ${-y})`
    : `translate(${-x} ${-y})`
  return (
    <svg
      className="hull"
      aria-hidden="true"
      viewBox={vertical ? `0 0 ${height} ${width}` : `0 0 ${width} ${height}`}
      preserveAspectRatio="none"
    >
      <image href="/ships.png" width="1254" height="1254" transform={transform} />
    </svg>
  )
}

export function Model({ ship, preview = false }: { ship: Vessel; preview?: boolean }) {
  const { x, y, model, vertical } = ship
  const { length } = hulls[model]
  return (
    <div
      className={preview ? "board-model forecast" : "board-model"}
      style={{
        gridColumn: `${x + 2} / span ${vertical ? 1 : length}`,
        gridRow: `${y + 2} / span ${vertical ? length : 1}`,
      }}
    >
      <Hull model={model} vertical={vertical} />
    </div>
  )
}
