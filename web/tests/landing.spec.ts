import { expect, test } from "@playwright/test"

test("the entire landing page fits the visible viewport in both themes", async ({ page }) => {
  await page.goto("/")
  await expect(page.getByRole("heading", { name: "GhostFleet" })).toBeVisible()
  await page.evaluate(() => document.fonts.ready)

  for (const next of ["light", "dark"]) {
    for (const [width, height] of [
      [320, 480],
      [375, 667],
      [390, 844],
      [390, 700],
      [568, 320],
      [844, 390],
      [768, 1024],
      [1024, 768],
      [1280, 720],
      [1440, 900],
      [2560, 1080],
    ]) {
      await page.setViewportSize({ width, height })
      const bounds = await page.evaluate(() => ({
        width: document.documentElement.scrollWidth,
        height: document.documentElement.scrollHeight,
        header: document.querySelector("header")?.getBoundingClientRect().top,
        footer: document.querySelector("footer")?.getBoundingClientRect().bottom,
      }))
      expect(bounds).toEqual({ width, height, header: 0, footer: height })
      await expect(page.getByRole("link", { name: "Enter lobby" })).toBeInViewport({ ratio: 1 })
    }
    await page.getByRole("button", { name: `Switch to ${next} mode` }).click()
  }
})

test("theme survives reload and actions work on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 })
  await page.goto("/")
  await page.getByRole("button", { name: "Switch to light mode" }).click()
  await page.reload()
  await expect(page.getByRole("button", { name: "Switch to dark mode" })).toBeVisible()
  await page.getByRole("button", { name: "How to play" }).click()
  await expect(page.getByRole("dialog")).toBeVisible()
  await page.keyboard.press("Escape")
  await page.getByRole("link", { name: "Enter lobby" }).click()
  await expect(page.getByRole("heading", { name: "Match lobby" })).toBeVisible()
  await expect(page.getByRole("region", { name: "How to start and play" })).toBeVisible()
  await expect(page.getByText("Step 4", { exact: true })).toBeVisible()
})

test("the rules link opens a shareable guide on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 })
  await page.goto("/")
  await page.getByRole("button", { name: "How to play" }).click()
  await page.getByRole("link", { name: "Full rules and privacy" }).click()
  await expect(page).toHaveURL(/\/rules$/)
  await page.reload()
  await expect(page.getByRole("heading", { name: "What stays private" })).toBeVisible()
  await expect(page.getByRole("link", { name: "Enter lobby" })).toHaveAttribute("href", "/lobby")
})

test("game links enable isolated browser encryption workers", async ({ page }) => {
  await page.goto("/game/invalid")
  expect(
    await page.evaluate(() => window.crossOriginIsolated && typeof SharedArrayBuffer === "function"),
  ).toBe(true)
})
