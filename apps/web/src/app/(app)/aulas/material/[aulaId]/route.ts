import { prisma } from "@app/db";
import { z } from "zod";
import { lerArquivo } from "@/lib/arquivos";
import { usuarioOpcional } from "@/lib/sessao";

// Download do PDF de uma aula. Só aluno logado, e só de aula publicada
// (admin baixa também o de rascunho, para conferir). Com a assinatura (fase 4),
// a checagem de acesso entra aqui também.

const nada = () => new Response("Não encontrado", { status: 404 });

export async function GET(_: Request, { params }: RouteContext<"/aulas/material/[aulaId]">) {
  const usuario = await usuarioOpcional();
  if (!usuario) return nada();
  const { aulaId } = await params;
  if (!z.uuid().safeParse(aulaId).success) return nada();
  const aula = await prisma.aula.findUnique({
    where: { id: aulaId },
    select: { status: true, materialChave: true, materialNome: true },
  });
  if (!aula?.materialChave || (aula.status !== "PUBLICADO" && usuario.papel !== "ADMIN")) return nada();

  const arquivo = await lerArquivo(aula.materialChave);
  if (!arquivo) return nada();
  const nome = aula.materialNome ?? "material.pdf";
  return new Response(arquivo.corpo, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Length": String(arquivo.bytes),
      // Baixa em vez de abrir dentro do site; nome com acento vai codificado.
      "Content-Disposition": `attachment; filename="material.pdf"; filename*=UTF-8''${encodeURIComponent(nome)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
