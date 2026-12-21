const { defineConfig } = require("@playwright/test");

module.exports = defineConfig({
  testDir: "./tests/e2e",
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:3002",
    headless: true,
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? {
      launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH },
    } : {}),
  },
  webServer: {
    command: "node index.js",
    url: "http://127.0.0.1:3002/ping",
    env: {
      ...process.env,
      CORS_ORIGINS: [
        "http://127.0.0.1:3002",
        "http://localhost:3002",
        "http://127.0.0.1:5173",
        "http://localhost:5173",
        "http://127.0.0.1:3000",
        "http://localhost:3000",
      ].join(","),
      DATABASE_URL: "",
      JWT_SECRET: "playwright-test-secret-must-be-at-least-32-bytes",
      NODE_ENV: "test",
      PORT: "3002",
    },
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
