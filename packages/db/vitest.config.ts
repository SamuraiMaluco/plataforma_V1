import { existsSync } from "node:fs";
import path from "node:path";
import { defineConfig } from "vitest/config";

// Usa o .env da raiz quando existe (no seu computador). Na CI as variáveis vêm do job.
const env = path.resolve(import.meta.dirname, "../../.env");
if (existsSync(env)) process.loadEnvFile(env);

export default defineConfig({
  test: {
    // Os testes mexem no mesmo banco: um arquivo por vez.
    fileParallelism: false,
  },
});
