import { prisma } from "@app/db";
import { z } from "zod";
import { acessoDoAluno } from "@/lib/acesso";
import { respostaPdf } from "@/lib/arquivos";
import { usuarioOpcional } from "@/lib/sessao";

// Download do PDF de uma aula. Só quem tem um curso (vigente) que contém a aula;
// admin baixa qualquer uma, até de rascunho, para conferir.

const nada = () => new Response("Não encontrado", { status: 404 });

export async function GET(_: Request, { params }: RouteContext<"/cursos/material-aula/[aulaId]">) {
  const usuario = await usuarioOpcional();
  if (!usuario) return nada();
  const { aulaId } = await params;
  if (!z.uuid().safeParse(aulaId).success) return nada();
  const acesso = await acessoDoAluno(usuario.id, usuario.papel);
  const aula = await prisma.aula.findFirst({
    where: acesso.admin
      ? { id: aulaId }
      : { id: aulaId, status: "PUBLICADO", cursos: { some: { concursoId: { in: [...acesso.cursos] } } } },
    select: { materialChave: true, materialNome: true },
  });
  if (!aula?.materialChave) return nada();
  return respostaPdf(aula.materialChave, aula.materialNome ?? "material.pdf");
}
