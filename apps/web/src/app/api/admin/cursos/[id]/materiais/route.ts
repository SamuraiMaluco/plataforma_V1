import { prisma } from "@app/db";
import { MAX_BYTES_MATERIAL, materialSchema, nomeDeArquivo, pareceUmPdf } from "@app/validators";
import { revalidateTag } from "next/cache";
import { z } from "zod";
import { apagarArquivo, guardarPdf } from "@/lib/arquivos";
import { ETIQUETA_CATALOGO } from "@/lib/catalogo";
import { ehEquipe } from "@/lib/papeis";
import { usuarioOpcional } from "@/lib/sessao";

// Envio de um material (PDF) do curso. Fora de /admin pelo mesmo motivo do PDF
// das aulas: o proxy corta corpo acima de 10 MB. Checagem completa aqui.

const MAX_MATERIAIS_CURSO = 200;

const nada = () => new Response("Não encontrado", { status: 404 });
const erro = (mensagem: string, status = 400, erros?: Record<string, string>) =>
  Response.json({ ok: false, mensagem, erros }, { status });

export async function POST(request: Request, { params }: RouteContext<"/api/admin/cursos/[id]/materiais">) {
  const usuario = await usuarioOpcional();
  if (!ehEquipe(usuario?.papel)) return nada();
  const origem = request.headers.get("origin");
  if (!origem || new URL(origem).host !== new URL(request.url).host) return erro("Origem não permitida.", 403);

  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return nada();
  const curso = await prisma.concurso.findUnique({
    where: { id },
    select: {
      disciplinas: { select: { disciplinaId: true } },
      modulos: { select: { id: true } },
      _count: { select: { materiais: true } },
    },
  });
  if (!curso) return nada();
  if (curso._count.materiais >= MAX_MATERIAIS_CURSO)
    return erro(`Um curso tem no máximo ${MAX_MATERIAIS_CURSO} materiais.`);

  const declarado = Number(request.headers.get("content-length") ?? "0");
  if (declarado > MAX_BYTES_MATERIAL + 64 * 1024) return erro("O PDF pode ter no máximo 30 MB.", 413);
  let dados: FormData;
  try {
    dados = await request.formData();
  } catch {
    return erro("Envio incompleto. Tente de novo.");
  }
  const v = materialSchema.safeParse({
    concursoId: id,
    titulo: dados.get("titulo") ?? "",
    disciplinaId: dados.get("disciplinaId") ?? "",
    moduloId: dados.get("moduloId") ?? "",
  });
  if (!v.success) {
    const erros = Object.fromEntries(v.error.issues.map((i) => [String(i.path[0]), i.message]));
    return erro("Confira os campos.", 400, erros);
  }
  if (v.data.disciplinaId && !curso.disciplinas.some((d) => d.disciplinaId === v.data.disciplinaId)) {
    return erro("Escolha uma matéria deste curso.", 400, { disciplinaId: "Escolha uma matéria deste curso." });
  }
  // Módulo: só um deste curso (id de outro curso é recusado).
  if (v.data.moduloId && !curso.modulos.some((m) => m.id === v.data.moduloId)) {
    return erro("Módulo não encontrado neste curso.", 400);
  }
  const campo = dados.get("arquivo");
  const arquivo = campo instanceof File ? campo : null;
  if (!arquivo || arquivo.size === 0)
    return erro("Escolha um arquivo PDF.", 400, { arquivo: "Escolha um arquivo PDF." });
  if (arquivo.size > MAX_BYTES_MATERIAL) return erro("O PDF pode ter no máximo 30 MB.", 413);
  const conteudo = new Uint8Array(await arquivo.arrayBuffer());
  if (!pareceUmPdf(conteudo)) return erro("Este arquivo não é um PDF.", 400, { arquivo: "Este arquivo não é um PDF." });

  let chave: string;
  try {
    chave = await guardarPdf(conteudo);
  } catch (e) {
    console.error("[materiais] erro ao gravar o arquivo", e);
    return erro("Não foi possível guardar o arquivo no servidor.", 500);
  }
  try {
    await prisma.$transaction(async (tx) => {
      const ultima = await tx.material.aggregate({ where: { concursoId: id }, _max: { ordem: true } });
      await tx.material.create({
        data: {
          concursoId: id,
          disciplinaId: v.data.disciplinaId ?? null,
          moduloId: v.data.moduloId ?? null,
          titulo: v.data.titulo,
          arquivoChave: chave,
          arquivoNome: nomeDeArquivo(arquivo.name),
          bytes: conteudo.byteLength,
          ordem: (ultima._max.ordem ?? -1) + 1,
        },
      });
    });
  } catch (e) {
    console.error("[materiais] erro ao salvar no banco", e);
    await apagarArquivo(chave);
    return erro("Não foi possível salvar. Tente de novo.", 500);
  }
  // Catálogo e cursos em cache mostram o material novo já na próxima visita.
  revalidateTag(ETIQUETA_CATALOGO, { expire: 0 });
  return Response.json({ ok: true, mensagem: `"${v.data.titulo}" adicionado.` });
}
