export type Point = { x: number; y: number }
export type Ship = Point & { vertical: boolean }
export type Fleet = readonly [Ship, Ship, Ship]
