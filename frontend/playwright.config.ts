import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "../tests/e2e",
  timeout: 20_000,
  use: {
    baseURL: "http://127.0.0.1:8123",
    channel: process.env.PW_CHANNEL, // For example "msedge", to use an installed browser.
    permissions: ["clipboard-read", "clipboard-write"],
  },
  projects: [
    { name: "computer", use: { viewport: { width: 1280, height: 850 } } },
    { name: "phone", use: { viewport: { width: 375, height: 740 }, hasTouch: true } },
  ],
  webServer: {
    command: `${process.env.PYTHON ?? "python"} ../tests/e2e/fake_server.py`,
    url: "http://127.0.0.1:8123/health",
  },
});
