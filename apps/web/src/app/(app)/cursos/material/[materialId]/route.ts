import { prisma } from "@app/db";
import { z } from "zod";
import { acessoDoAluno } from "@/lib/acesso";
import { respostaPdf } from "@/lib/arquivos";
import { usuarioOpcional } from "@/lib/sessao";

// Download de um material (PDF) do curso: só quem tem o curso (vigente) ou admin.

const nada = () => new Response("Não encontrado", { status: 404 });

export async function GET(_: Request, { params }: RouteContext<"/cursos/material/[materialId]">) {
  const usuario = await usuarioOpcional();
  if (!usuario) return nada();
  const { materialId } = await params;
  if (!z.uuid().safeParse(materialId).success) return nada();
  const acesso = await acessoDoAluno(usuario.id, usuario.papel);
  const material = await prisma.material.findFirst({
    where: acesso.admin ? { id: materialId } : { id: materialId, concursoId: { in: [...acesso.cursos] } },
    select: { arquivoChave: true, arquivoNome: true },
  });
  if (!material) return nada();
  return respostaPdf(material.arquivoChave, material.arquivoNome);
}
