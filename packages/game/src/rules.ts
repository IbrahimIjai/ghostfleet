export const SIZE = 8
export const CELLS = SIZE * SIZE
export const LENGTHS = [3, 2, 2] as const
export const TARGET = LENGTHS.reduce<number>((sum, length) => sum + length, 0)
