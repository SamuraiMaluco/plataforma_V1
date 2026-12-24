import { prisma } from "@app/db";
import { respostaMidia } from "@/lib/arquivos";

// Imagens e vídeos da biblioteca do site (Personalização do Site). Só arquivos
// cadastrados como mídia saem por aqui: PDFs das aulas e outros arquivos do
// disco nunca (a chave é conferida contra a tabela de mídias).
export async function GET(request: Request, { params }: RouteContext<"/midia/[chave]">) {
  const { chave } = await params;
  const m = /^([0-9a-f-]{36})(-w\d{3,4})?\.(webp|jpg|png|mp4|webm)$/.exec(chave);
  if (!m) return new Response("Não encontrado", { status: 404 });
  const midia = await prisma.midia.findFirst({ where: { chave: { startsWith: `${m[1]}.` } }, select: { id: true } });
  if (!midia) return new Response("Não encontrado", { status: 404 });
  return respostaMidia(chave, request);
}
