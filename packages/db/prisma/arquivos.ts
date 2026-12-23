// Consistência entre a pasta de arquivos (ARQUIVOS_DIR) e o banco.
//
//   pnpm db:arquivos            só lista (não muda nada)
//   pnpm db:arquivos --mover    move os órfãos para <pasta>/_orfaos/ (não apaga)
//
// Órfão = arquivo na pasta que nenhum registro usa (sobrou de uma troca que
// falhou no meio, por exemplo). Faltando = registro que aponta para um arquivo
// que não está na pasta (o download daria 404): restaurar do backup.
// Rode com o MESMO ARQUIVOS_DIR e DATABASE_URL do servidor.

import { existsSync } from "node:fs";
import { mkdir, readdir, rename, stat } from "node:fs/promises";
import path from "node:path";

const env = path.resolve(import.meta.dirname, "../../../.env");
if (existsSync(env)) process.loadEnvFile(env);
const { prisma } = await import("../src/index");

const CHAVE = /^[0-9a-f-]{36}\.(pdf|jpg|png|webp)$/;
const pasta = path.resolve(process.env.ARQUIVOS_DIR?.trim() || path.join(process.cwd(), "../../apps/web/.arquivos"));
const mover = process.argv.includes("--mover");
// Arquivo recém-gravado pode ainda não ter o registro (upload em andamento): só conta depois de 1 h.
const IDADE_MINIMA_MS = 60 * 60 * 1000;

const [aulas, materiais, fotos] = await Promise.all([
  prisma.aula.findMany({ where: { materialChave: { not: null } }, select: { materialChave: true } }),
  prisma.material.findMany({ select: { arquivoChave: true } }),
  prisma.user.findMany({ where: { fotoChave: { not: null } }, select: { fotoChave: true } }),
]);
const usadas = new Set<string>([
  ...aulas.map((a) => a.materialChave as string),
  ...materiais.map((m) => m.arquivoChave),
  ...fotos.map((f) => f.fotoChave as string),
]);

const naPasta = existsSync(pasta) ? (await readdir(pasta)).filter((n) => CHAVE.test(n)) : [];
const agora = Date.now();
const orfaos: string[] = [];
for (const nome of naPasta) {
  if (usadas.has(nome)) continue;
  const info = await stat(path.join(pasta, nome));
  if (agora - info.mtimeMs > IDADE_MINIMA_MS) orfaos.push(nome);
}
const presentes = new Set(naPasta);
const faltando = [...usadas].filter((c) => !presentes.has(c));

console.info(`Pasta: ${pasta}`);
console.info(`Arquivos na pasta: ${naPasta.length} · usados pelo banco: ${usadas.size}`);
console.info(`Órfãos (mais de 1 h, sem registro): ${orfaos.length}`);
for (const o of orfaos) console.info(`  órfão: ${o}`);
console.info(`Faltando (registro sem arquivo): ${faltando.length}`);
for (const f of faltando) console.info(`  faltando: ${f}`);

if (mover && orfaos.length) {
  const destino = path.join(pasta, "_orfaos");
  await mkdir(destino, { recursive: true });
  for (const o of orfaos) await rename(path.join(pasta, o), path.join(destino, o));
  console.info(`${orfaos.length} órfão(s) movido(s) para ${destino}. Apague à mão depois de conferir.`);
}
await prisma.$disconnect();
process.exit(faltando.length ? 2 : 0);
