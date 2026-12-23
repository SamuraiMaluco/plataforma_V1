import { prisma } from "@app/db";
import { pastaDeArquivosOk } from "@/lib/arquivos";

// Verificação de saúde para o Railway (healthcheck do deploy) e para um monitor
// externo de disponibilidade (UptimeRobot, Better Stack...). Responde rápido, sem
// dado de usuário nem segredo: só se o banco e a pasta de arquivos respondem, e o
// commit no ar. 200 = tudo certo; 503 = algo fora (o monitor avisa).

export async function GET() {
  const inicio = Date.now();
  const [banco, arquivos] = await Promise.all([
    prisma.$queryRaw`SELECT 1`.then(
      () => true,
      () => false,
    ),
    pastaDeArquivosOk(),
  ]);
  const ok = banco && arquivos;
  return Response.json(
    {
      ok,
      banco,
      arquivos,
      commit: (process.env.RAILWAY_GIT_COMMIT_SHA ?? "").slice(0, 7) || null,
      ms: Date.now() - inicio,
    },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
