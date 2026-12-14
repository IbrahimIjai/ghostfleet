import { type Game, ghostFleetAbi } from "@ghostfleet/chain"
import { expect, type Page, test } from "@playwright/test"
import { encodeFunctionResult, multicall3Abi, numberToHex, zeroAddress, zeroHash } from "viem"
import { Phase } from "../app/features/game/model/game"

async function setup(page: Page) {
  const host = numberToHex(1, { size: 20 })
  const guest = numberToHex(2, { size: 20 })
  const game: Game = {
    creator: {
      wallet: host,
      shots: 3n,
      impacts: 2n,
      hits: 1,
      ready: true,
      draftId: 0n,
      board: numberToHex(5, { size: 32 }),
      validity: zeroHash,
    },
    challenger: {
      wallet: guest,
      shots: 4n,
      impacts: 0n,
      hits: 0,
      ready: true,
      draftId: 0n,
      board: numberToHex(6, { size: 32 }),
      validity: zeroHash,
    },
    phase: Phase.Active,
    turn: host,
    winner: zeroAddress,
    invited: guest,
    deadline: BigInt(Math.floor(Date.now() / 1000) + 1800),
    shotId: 0n,
    cell: 0,
    result: zeroHash,
  }
  await page.addInitScript((address) => {
    Object.defineProperty(window, "ethereum", {
      value: {
        on() {},
        removeListener() {},
        async request({ method }: { method: string }) {
          if (method === "eth_chainId") return "0xaa36a7"
          if (method === "eth_accounts" || method === "eth_requestAccounts") return [address]
          if (method === "wallet_requestPermissions")
            return [
              {
                parentCapability: "eth_accounts",
                caveats: [{ type: "restrictReturnedAccounts", value: [address] }],
              },
            ]
          throw Object.assign(new Error("User rejected request"), { code: 4001 })
        },
      },
    })
  }, host)
  await page.route(
    /^https:\/\/(ethereum-sepolia-rpc\.publicnode\.com|11155111\.rpc\.thirdweb\.com)\//,
    async (route) => {
      const data = route.request().postDataJSON()
      const room = encodeFunctionResult({ abi: ghostFleetAbi, functionName: "getGame", result: game })
      const result =
        data.method === "eth_call"
          ? data.params[0].data.startsWith("0x82ad56cb")
            ? encodeFunctionResult({
                abi: multicall3Abi,
                functionName: "aggregate3",
                result: [{ success: true, returnData: room }],
              })
            : room
          : data.method === "eth_newFilter"
            ? "0x1"
            : data.method === "eth_chainId"
              ? "0xaa36a7"
              : []
      await route.fulfill({
        json: { jsonrpc: "2.0", id: data.id, result },
        headers: { "Access-Control-Allow-Origin": "*" },
      })
    },
  )
  return { game, guest }
}

test("a match link restores contract state and only enables legal targets", async ({ page }) => {
  const { game, guest } = await setup(page)
  await page.goto("/game/7")
  await expect(page.getByRole("heading", { name: "Duel in progress" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Reveal my fleet" })).toHaveCount(0)
  await page.getByRole("button", { name: "Connect wallet" }).first().click()
  await page.getByRole("button", { name: "Browser wallet" }).click()
  await expect(page.getByRole("heading", { name: "Your turn" })).toBeVisible()
  const target = page.getByRole("group", { name: "Target grid" })
  await expect(target.getByRole("button", { name: "A1 miss" })).toBeDisabled()
  await expect(target.getByRole("button", { name: "A2 hit" })).toBeDisabled()
  await target.getByRole("button", { name: "H8 unknown" }).click()
  await page.getByRole("button", { name: "Fire at H8" }).click()
  await expect(page.getByText("Request declined.", { exact: false })).toBeVisible()
  await expect(target.getByRole("button", { name: "H8 unknown" })).toBeEnabled()
  await page.setViewportSize({ width: 360, height: 740 })
  await page.getByRole("button", { name: "Switch to light mode" }).click()
  Object.assign(game, {
    phase: Phase.Pending,
    shotId: 9n,
    cell: 63,
    result: numberToHex(8, { size: 32 }),
  })
  game.creator.shots |= 1n << 63n
  await page.reload()
  await expect(target.getByRole("button", { name: "H8 pending" })).toBeDisabled()
  await expect(page.getByRole("button", { name: "Resolve shot" })).toBeVisible()
  await expect(target.locator("button:enabled")).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
  Object.assign(game, {
    phase: Phase.Finished,
    winner: guest,
    turn: zeroAddress,
    deadline: 0n,
    shotId: 0n,
    result: zeroHash,
    cell: 0,
  })
  game.creator.shots = 3n
  await expect(page.locator(".result-effect.rain")).toHaveCount(1, { timeout: 12000 })
  await page.reload()
  await expect(page.locator(".result-effect")).toHaveCount(0)
  await expect(page.getByRole("heading", { name: "Defeat" })).toBeVisible()
  await expect(page.getByRole("link", { name: "Play again" })).toBeVisible()
  await expect(target.locator("button:enabled")).toHaveCount(0)
})

test("dragging previews all cells, respects overlap and allows changing the ship", async ({ page }) => {
  const { game } = await setup(page)
  game.phase = Phase.Placement
  game.turn = zeroAddress
  for (const p of [game.creator, game.challenger])
    Object.assign(p, { ready: false, shots: 0n, hits: 0, impacts: 0n, board: zeroHash })
  await page.goto("/game/7")
  await page.getByRole("button", { name: "Connect wallet" }).first().click()
  await page.getByRole("button", { name: "Browser wallet" }).click()
  const tiles = page.locator(".tile")
  const vessel = page.getByRole("button", { name: /Twin Tide/ })
  await vessel.scrollIntoViewIfNeeded()
  const start = await vessel.boundingBox()
  const end = await tiles.first().boundingBox()
  if (!start || !end) throw new Error("Missing shipyard")
  await page.mouse.move(start.x + 8, start.y + 8)
  await page.mouse.down()
  await page.mouse.move(end.x + 8, end.y + 8, { steps: 10 })
  await expect(page.locator(".tile.preview")).toHaveCount(3)
  await page.mouse.up()
  await page.getByRole("button", { name: /Ember/ }).dragTo(tiles.nth(1), { steps: 8 })
  await expect(page.getByRole("alert")).toContainText("clear of other ships")
  await expect(page.getByText("Fleet · 1 / 3")).toBeVisible()
  await page.getByRole("button", { name: "Horizontal" }).click()
  await tiles.nth(8).click()
  await page.getByRole("button", { name: /Ripple/ }).dragTo(tiles.nth(11), { steps: 8 })
  await expect(page.getByRole("button", { name: "Encrypt and submit" })).toBeEnabled()
  await expect(page.locator(".board-model:not(.forecast)")).toHaveCount(3)
  await page.getByRole("button", { name: "Undo" }).click()
  await expect(page.getByRole("button", { name: "Encrypt and submit" })).toBeDisabled()
  await page.setViewportSize({ width: 360, height: 740 })
  await page.getByRole("button", { name: "Reset" }).click()
  await page.getByRole("button", { name: /Aurora/ }).click()
  await tiles.nth(2).click()
  await expect(page.getByText("Fleet · 1 / 3")).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
})

test("confetti starts on a confirmed win", async ({ page }) => {
  const { game } = await setup(page)
  await page.goto("/game/7")
  await page.getByRole("button", { name: "Connect wallet" }).first().click()
  await page.getByRole("button", { name: "Browser wallet" }).click()
  await expect(page.getByRole("heading", { name: "Your turn" })).toBeVisible()
  await expect(page.locator(".result-effect")).toHaveCount(0)
  Object.assign(game, {
    phase: Phase.Finished,
    winner: game.creator.wallet,
    deadline: 0n,
    turn: zeroAddress,
  })
  await expect(page.locator(".result-effect.confetti")).toHaveCount(1, { timeout: 12000 })
  await expect(page.getByRole("heading", { name: "Victory" })).toBeVisible()
  await page.emulateMedia({ reducedMotion: "reduce" })
  await expect(page.locator(".result-effect")).toBeHidden()
})
