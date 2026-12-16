import { defineConfig, devices } from "@playwright/test";

// End-to-end test of the built site (spec 001 §12): scan, gestures, PDF round trip.
export default defineConfig({
  testDir: "e2e",
  timeout: 120_000,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: "http://localhost:8000/", locale: "en-US" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 900 } } },
    { name: "webkit", use: { ...devices["Desktop Safari"], viewport: { width: 1280, height: 900 } } },
  ],
  webServer: { command: "npm run build && npm run preview", url: "http://localhost:8000/", reuseExistingServer: true },
});
