import { defineConfig, devices } from "@playwright/test";

const baseURL = "http://127.0.0.1:3210";

export default defineConfig({
  testDir: "./projector-tests",
  testMatch: "**/*.spec.cjs",
  workers: 1,
  use: {
    ...devices["Desktop Chrome"],
    baseURL,
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined,
    },
  },
  webServer: {
    command:
      "npm --prefix ../web-projector run build && node ../web-projector/server.mjs",
    env: { ATTENDIFY_ENV: "emulator" },
    url: baseURL,
  },
});
