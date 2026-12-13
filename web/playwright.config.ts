import { defineConfig } from "@playwright/test"

const baseURL = "http://127.0.0.1:4178"

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  use: {
    baseURL,
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH },
  },
  webServer: {
    command: "bun run dev --host 127.0.0.1 --port 4178 --strictPort",
    url: baseURL,
  },
})
