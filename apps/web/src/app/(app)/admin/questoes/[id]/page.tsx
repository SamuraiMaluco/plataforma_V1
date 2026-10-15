import { prisma } from "@app/db";
import { LETRAS } from "@app/validators";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { CabecalhoSecao } from "@/components/admin";
import { exigirAdmin } from "@/lib/sessao";
import { EditorQuestao, type ValoresQuestao } from "../editor-questao";
import { carregarOpcoes } from "../opcoes";

// Admin sempre lê dados frescos do banco: a página espera por eles (bloqueia de propósito).
export const instant = false;

async function buscar(id: string) {
  if (!z.uuid().safeParse(id).success) return null;
  return prisma.questao.findUnique({
    where: { id },
    select: {
      id: true,
      numero: true,
      tipo: true,
      status: true,
      enunciado: true,
      comentario: true,
      disciplinaId: true,
      bancaId: true,
      orgaoId: true,
      ano: true,
      alternativas: { orderBy: { letra: "asc" }, select: { letra: true, texto: true, correta: true } },
      assuntos: { select: { assuntoId: true } },
    },
  });
}

export async function generateMetadata({ params }: PageProps<"/admin/questoes/[id]">) {
  await exigirAdmin();
  const q = await buscar((await params).id);
  return { title: q ? `Q ${q.numero}` : "Questão" };
}

export default async function EditarQuestao({ params, searchParams }: PageProps<"/admin/questoes/[id]">) {
  // Layout e página rodam em paralelo: a checagem do layout não protege os dados daqui.
  await exigirAdmin();
  const [{ id }, busca] = await Promise.all([params, searchParams]);
  const [q, opcoes] = await Promise.all([buscar(id), carregarOpcoes()]);
  if (!q) notFound();

  const inicial: ValoresQuestao = {
    tipo: q.tipo,
    status: q.status,
    enunciado: q.enunciado,
    comentario: q.comentario ?? "",
    disciplinaId: q.disciplinaId,
    assuntoIds: q.assuntos.map((a) => a.assuntoId),
    bancaId: q.bancaId ?? "",
    orgaoId: q.orgaoId ?? "",
    ano: q.ano ? String(q.ano) : "",
    alternativas:
      q.tipo === "MULTIPLA_ESCOLHA"
        ? q.alternativas.map((a) => ({
            letra: a.letra as (typeof LETRAS)[number],
            texto: a.texto,
            correta: a.correta,
          }))
        : LETRAS.map((letra) => ({ letra, texto: "", correta: false })),
    gabarito: q.tipo === "CERTO_ERRADO" ? ((q.alternativas.find((a) => a.correta)?.letra ?? "") as "" | "C" | "E") : "",
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/admin/questoes" className="text-sm font-medium text-foco hover:text-foco-escuro">
          ← Todas as questões
        </Link>
        <div className="mt-2">
          <CabecalhoSecao titulo={`Questão Q ${q.numero}`} />
        </div>
      </div>
      <EditorQuestao
        // Recomeça o editor se a questão mudar no servidor (outra aba, por exemplo).
        key={`${q.id}`}
        id={q.id}
        numero={q.numero}
        inicial={inicial}
        opcoes={opcoes}
        mensagemInicial={busca.salva ? `Questão Q ${q.numero} criada.` : undefined}
      />
    </div>
  );
}
