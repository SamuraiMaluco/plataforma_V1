import { existsSync } from "node:fs";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";
import {
  CLIENT_ID_MP,
  CLIENT_SECRET_MP,
  SEGREDO_MP,
  SEGREDO_TAREFAS,
  TOKEN_MP,
  URL_MP,
} from "./e2e/mercadopago-simulado";

// Os testes de admin promovem um usuário direto no banco: precisam da DATABASE_URL.
const envDaRaiz = path.join(__dirname, "..", "..", ".env");
if (existsSync(envDaRaiz)) process.loadEnvFile(envDaRaiz);

export const PASTA_EMAILS = path.join(__dirname, "test-results", "emails");

export default defineConfig({
  testDir: "./e2e",
  // Mercado Pago simulado (o site fala com ele no lugar da API de verdade).
  globalSetup: "./e2e/global-setup.ts",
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
    env: {
      E2E_EMAIL_DIR: PASTA_EMAILS,
      MP_ACCESS_TOKEN: TOKEN_MP,
      MP_WEBHOOK_SECRET: SEGREDO_MP,
      MP_API_URL: URL_MP,
      MP_AUTH_URL: URL_MP,
      MP_CLIENT_ID: CLIENT_ID_MP,
      MP_CLIENT_SECRET: CLIENT_SECRET_MP,
      TAREFAS_SEGREDO: SEGREDO_TAREFAS,
    },
  },
});
