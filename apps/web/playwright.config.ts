import { existsSync } from "node:fs";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { conferirBancoDeTeste } from "../../packages/db/src/banco-teste";
import {
  CLIENT_ID_MP,
  CLIENT_SECRET_MP,
  SEGREDO_MP,
  SEGREDO_TAREFAS,
  TOKEN_MP,
  URL_MP,
} from "./e2e/mercadopago-simulado";

// Os testes de ponta a ponta rodam ISOLADOS do seu ambiente:
// - banco próprio (DATABASE_URL_TESTE, conferida em packages/db/src/banco-teste.ts),
//   limpo no começo de cada execução (e2e/global-setup.ts);
// - servidor próprio na porta 3100, sempre subido pelo teste (nunca reaproveita um
//   `pnpm dev` aberto, que teria outras variáveis);
// - Mercado Pago simulado, e-mails gravados em arquivo, Resend e Google desligados.
const envDaRaiz = path.join(__dirname, "..", "..", ".env");
if (existsSync(envDaRaiz)) process.loadEnvFile(envDaRaiz);
const banco = conferirBancoDeTeste();
if (!banco.ok) {
  throw new Error(
    `Testes e2e precisam de um banco só deles. ${banco.motivo}\n` +
      "Crie um banco vazio (ex.: plataforma_teste), ponha DATABASE_URL_TESTE no .env e rode `pnpm db:teste`. Veja docs/testes.md.",
  );
}
// O próprio teste (e2e/util.ts) promove usuários direto no banco: sempre no de teste.
// Variável própria (não sobrescreve DATABASE_URL: cada worker relê esta configuração).
export const BANCO_E2E = banco.url;

export const PORTA_E2E = 3100;
export const URL_E2E = `http://localhost:${PORTA_E2E}`;

export const PASTA_EMAILS = path.join(__dirname, "test-results", "emails");

export default defineConfig({
  testDir: "./e2e",
  // Mercado Pago simulado (o site fala com ele no lugar da API de verdade).
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: URL_E2E,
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
    command: `pnpm exec next dev -p ${PORTA_E2E}`,
    url: URL_E2E,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      DATABASE_URL: banco.url,
      DIRECT_URL: "",
      BETTER_AUTH_URL: URL_E2E,
      // Nada de serviço de verdade durante os testes.
      RESEND_API_KEY: "",
      EMAIL_ENABLED: "true",
      GOOGLE_CLIENT_ID: "",
      GOOGLE_CLIENT_SECRET: "",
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
