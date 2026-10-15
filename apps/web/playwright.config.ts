import { existsSync } from "node:fs";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

// Os testes de admin promovem um usuário direto no banco: precisam da DATABASE_URL.
const envDaRaiz = path.join(__dirname, "..", "..", ".env");
if (existsSync(envDaRaiz)) process.loadEnvFile(envDaRaiz);

export const PASTA_EMAILS = path.join(__dirname, "test-results", "emails");

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: "http://localhost:3000",
    locale: "pt-BR",
    trace: "retain-on-failure",
    // Opcional: usar um Chromium já instalado em vez do baixado pelo Playwright.
    launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined },
  },
  projects: [
    { name: "computador", use: { ...devices["Desktop Chrome"] } },
    { name: "celular", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: "pnpm dev",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: { E2E_EMAIL_DIR: PASTA_EMAILS },
  },
});
