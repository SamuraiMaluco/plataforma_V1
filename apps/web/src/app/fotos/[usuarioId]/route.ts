import { prisma } from "@app/db";
import { respostaImagem } from "@/lib/arquivos";

// Foto pública de quem é (ou foi) professor: aparece ao aluno junto da autoria,
// inclusive no catálogo aberto. De outras contas, nunca (404).
export async function GET(_: Request, { params }: RouteContext<"/fotos/[usuarioId]">) {
  const { usuarioId } = await params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(usuarioId)) return new Response("Não encontrado", { status: 404 });
  const u = await prisma.user.findFirst({
    where: {
      id: usuarioId,
      fotoChave: { not: null },
      OR: [{ papel: { in: ["ADMIN", "PROFESSOR"] } }, { professorDesde: { not: null } }],
    },
    select: { fotoChave: true },
  });
  if (!u?.fotoChave) return new Response("Não encontrado", { status: 404 });
  return respostaImagem(u.fotoChave);
}
