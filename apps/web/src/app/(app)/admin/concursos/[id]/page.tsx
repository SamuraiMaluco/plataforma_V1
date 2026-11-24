import { prisma } from "@app/db";
import { formatarPreco, ROTULO_PUBLICACAO, rotuloAcesso, situacaoDaAula } from "@app/validators";
import type { Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { z } from "zod";
import { BotaoApagar, EstadoVazio } from "@/components/admin";
import { Cartao, Selo } from "@/components/ui";
import { autoresDaEquipe } from "@/lib/compilados";
import { exigirEquipe } from "@/lib/sessao";
import { SeletorAutor } from "../../autoria/seletor";
import { apagarConcurso } from "../acoes";
import { FormConcurso } from "../form-concurso";
import { FormSimulado } from "../form-simulado";
import { type AulaDoEditor, EditorConteudo, type ModuloDoEditor } from "./editor-conteudo";
import { MateriaisCurso } from "./materiais";
import { BotaoPublicar } from "./publicar";

// Editor do curso: tudo numa página, na ordem em que o curso é montado —
// 1) informações, 2) módulos e aulas, 3) materiais, 4) revisão e publicação.
// Admin sempre lê dados frescos do banco: a página espera por eles (bloqueia de propósito).
export const instant = false;

async function buscar(id: string) {
  if (!z.uuid().safeParse(id).success) return null;
  return prisma.concurso.findUnique({
    where: { id },
    select: {
      id: true,
      nome: true,
      descricao: true,
      status: true,
      precoCentavos: true,
      acessoMeses: true,
      autorId: true,
      disciplinas: {
        orderBy: { ordem: "asc" },
        select: { disciplinaId: true, disciplina: { select: { nome: true } } },
      },
      simulados: {
        orderBy: { criadoEm: "asc" },
        select: { id: true, titulo: true, status: true, tempoMinutos: true, _count: { select: { questoes: true } } },
      },
      _count: { select: { matriculas: true } },
      modulos: {
        orderBy: { ordem: "asc" },
        select: { id: true, titulo: true },
      },
      aulas: {
        orderBy: { ordem: "asc" },
        select: {
          moduloId: true,
          aula: {
            select: {
              id: true,
              titulo: true,
              videoId: true,
              status: true,
              disciplinaId: true,
              assuntoId: true,
              duracaoMinutos: true,
              autorId: true,
              descricao: true,
              materialNome: true,
              materialBytes: true,
              _count: { select: { cursos: true } },
            },
          },
        },
      },
      materiais: {
        orderBy: { ordem: "asc" },
        select: {
          id: true,
          titulo: true,
          arquivoNome: true,
          bytes: true,
          moduloId: true,
          disciplina: { select: { nome: true } },
        },
      },
    },
  });
}

export async function generateMetadata({ params }: PageProps<"/admin/concursos/[id]">) {
  await exigirEquipe();
  const c = await buscar((await params).id);
  return { title: c?.nome ?? "Curso" };
}

type Item = { tipo: "ok" | "pendencia" | "aviso"; texto: ReactNode };

export default async function EditorCurso({ params }: PageProps<"/admin/concursos/[id]">) {
  // Layout e página rodam em paralelo: a checagem do layout não protege os dados daqui.
  const usuario = await exigirEquipe();
  const admin = usuario.papel === "ADMIN";
  const { id } = await params;
  const [c, disciplinas, assuntos, autores] = await Promise.all([
    buscar(id),
    prisma.disciplina.findMany({ orderBy: { nome: "asc" }, select: { id: true, nome: true } }),
    prisma.assunto.findMany({ orderBy: { nome: "asc" }, select: { id: true, nome: true, disciplinaId: true } }),
    autoresDaEquipe(),
  ]);
  if (!c) notFound();

  const paraEditor = (a: (typeof c.aulas)[number]["aula"]): AulaDoEditor => ({
    aulaId: a.id,
    titulo: a.titulo,
    videoId: a.videoId,
    status: a.status,
    disciplinaId: a.disciplinaId,
    assuntoId: a.assuntoId,
    duracaoMinutos: a.duracaoMinutos,
    descricao: a.descricao,
    material: a.materialNome ? { nome: a.materialNome, bytes: a.materialBytes ?? 0 } : null,
    outrosCursos: a._count.cursos - 1,
    autorId: a.autorId,
  });
  const modulos: ModuloDoEditor[] = c.modulos.map((m) => ({
    id: m.id,
    titulo: m.titulo,
    aulas: c.aulas.filter((x) => x.moduloId === m.id).map((x) => paraEditor(x.aula)),
    materiais: c.materiais.filter((x) => x.moduloId === m.id).map((x) => ({ id: x.id, titulo: x.titulo })),
  }));
  const soltas = c.aulas.filter((x) => !x.moduloId).map((x) => paraEditor(x.aula));

  // --- Situação do curso (etapas e revisão) -----------------------------------
  const todas = [...modulos.flatMap((m) => m.aulas), ...soltas];
  const incompletas = todas.filter((a) => !situacaoDaAula(a).pronta);
  const prontas = todas.length - incompletas.length;
  const vazios = modulos.filter((m) => m.aulas.length === 0);
  const publicado = c.status === "PUBLICADO";
  const revisao: Item[] = [
    c.descricao
      ? { tipo: "ok", texto: "Descrição preenchida." }
      : { tipo: "pendencia", texto: "Escreva uma descrição: é ela que convence no catálogo." },
    c.precoCentavos === null
      ? { tipo: "aviso", texto: "Sem preço: o curso fica fora do catálogo (ninguém consegue comprar)." }
      : { tipo: "ok", texto: `Preço: ${formatarPreco(c.precoCentavos)} · ${rotuloAcesso(c.acessoMeses)}.` },
    modulos.length === 0
      ? { tipo: "pendencia", texto: "Crie pelo menos um módulo com aulas." }
      : todas.length === 0
        ? { tipo: "pendencia", texto: "Adicione aulas aos módulos." }
        : {
            tipo: "ok",
            texto: `${modulos.length} ${modulos.length === 1 ? "módulo" : "módulos"} e ${todas.length} ${todas.length === 1 ? "aula" : "aulas"}.`,
          },
    ...(incompletas.length
      ? [
          {
            tipo: "pendencia" as const,
            texto: (
              <>
                {incompletas.length} {incompletas.length === 1 ? "aula incompleta" : "aulas incompletas"} (o aluno não
                vê):{" "}
                {incompletas
                  .slice(0, 4)
                  .map((a) => `“${a.titulo}”`)
                  .join(", ")}
                {incompletas.length > 4 ? ` e mais ${incompletas.length - 4}` : ""}.
              </>
            ),
          },
        ]
      : []),
    ...(vazios.length
      ? [
          {
            tipo: "aviso" as const,
            texto: `${vazios.length === 1 ? "Módulo vazio" : "Módulos vazios"} (não aparecem para o aluno): ${vazios.map((m) => `“${m.titulo}”`).join(", ")}.`,
          },
        ]
      : []),
  ];
  const pendencias = revisao.filter((i) => i.tipo === "pendencia").length;
  const etapas = [
    {
      ancora: "informacoes",
      nome: "Informações",
      feita: Boolean(c.descricao),
      estado: c.descricao ? "Feito" : "Falta a descrição",
    },
    {
      ancora: "conteudo",
      nome: "Módulos e aulas",
      feita: todas.length > 0 && incompletas.length === 0,
      estado: todas.length === 0 ? "Nenhuma aula" : `${prontas} de ${todas.length} prontas`,
    },
    {
      ancora: "materiais",
      nome: "Materiais",
      feita: c.materiais.length > 0,
      estado: c.materiais.length
        ? `${c.materiais.length} ${c.materiais.length === 1 ? "arquivo" : "arquivos"}`
        : "Opcional",
    },
    { ancora: "publicacao", nome: "Publicação", feita: publicado, estado: publicado ? "Publicado" : "Rascunho" },
  ];
  const assuntosPor = new Map<string, { id: string; nome: string }[]>();
  for (const a of assuntos) assuntosPor.set(a.disciplinaId, [...(assuntosPor.get(a.disciplinaId) ?? []), a]);
  const linkAluno = `/cursos/${c.id}` as Route;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/admin/concursos" className="text-sm font-medium text-foco hover:text-foco-escuro">
          ← Todos os cursos
        </Link>
        <header className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-[30px] font-semibold leading-tight tracking-[-0.025em]">{c.nome}</h1>
              <Selo tom={publicado ? "acerto" : "neutro"}>{ROTULO_PUBLICACAO[c.status]}</Selo>
            </div>
            <p className="mt-1 text-secundario">
              {c.precoCentavos === null
                ? "Fora do catálogo (sem preço)."
                : `${formatarPreco(c.precoCentavos)} · ${rotuloAcesso(c.acessoMeses)}`}
              {" · "}
              {admin ? (
                <Link href={`/admin/financeiro/pedidos?curso=${c.id}&status=PAGO`} className="font-medium text-foco">
                  {c._count.matriculas} {c._count.matriculas === 1 ? "aluno" : "alunos"}
                </Link>
              ) : (
                `${c._count.matriculas} ${c._count.matriculas === 1 ? "aluno" : "alunos"}`
              )}
            </p>
            <p className="mt-1.5">
              <SeletorAutor tipo="CURSO" id={c.id} autorId={c.autorId} autores={autores} podeTrocar={admin} />
            </p>
          </div>
          <div className="flex flex-wrap items-start gap-2">
            <Link
              href={linkAluno}
              target="_blank"
              className="inline-flex min-h-10 items-center rounded-lg border border-borda-forte bg-cartao px-4 font-semibold hover:bg-[#eef2f7]"
            >
              Ver como aluno ↗
            </Link>
            <BotaoPublicar concursoId={c.id} publicado={publicado} pendencias={pendencias} compacto />
          </div>
        </header>

        <nav aria-label="Etapas do curso" className="mt-5">
          <ol className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            {etapas.map((e, i) => (
              <li key={e.ancora}>
                <a
                  href={`#${e.ancora}`}
                  className="flex h-full items-center gap-3 rounded-2xl bg-cartao px-3.5 py-3 transition-colors hover:bg-[#f7f9fc]"
                >
                  <span
                    aria-hidden="true"
                    className={`flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
                      e.feita ? "bg-foco text-white" : "border-[1.5px] border-dashed border-[#9aa6bf] text-apoio"
                    }`}
                  >
                    {e.feita ? "✓" : i + 1}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{e.nome}</span>
                    <span className="block truncate text-[12px] text-secundario">
                      <span className="sr-only">{e.feita ? "Concluída: " : "Pendente: "}</span>
                      {e.estado}
                    </span>
                  </span>
                </a>
              </li>
            ))}
          </ol>
        </nav>
      </div>

      <Secao id="informacoes" numero={1} titulo="Informações básicas">
        <details open={!c.descricao || todas.length === 0}>
          <summary className="cursor-pointer px-5 py-4 text-sm sm:px-6">
            <span className="font-medium text-foco">Editar informações</span>
            <span className="text-secundario">
              {" "}
              · nome, preço, acesso, descrição e matérias
              {c.disciplinas.length ? ` (${c.disciplinas.map((d) => d.disciplina.nome).join(", ")})` : ""}
            </span>
          </summary>
          <div className="border-t border-borda">
            <FormConcurso
              disciplinas={disciplinas}
              concurso={{
                id: c.id,
                nome: c.nome,
                descricao: c.descricao ?? "",
                disciplinaIds: c.disciplinas.map((d) => d.disciplinaId),
                preco: c.precoCentavos === null ? "" : (c.precoCentavos / 100).toFixed(2).replace(".", ","),
                acessoMeses: c.acessoMeses ? String(c.acessoMeses) : "",
              }}
            />
          </div>
        </details>
      </Secao>

      <Secao
        id="conteudo"
        numero={2}
        titulo="Módulos e aulas"
        descricao="A estrutura que o aluno segue, na ordem: módulos com as aulas dentro."
      >
        <EditorConteudo
          concursoId={c.id}
          modulos={modulos}
          soltas={soltas}
          disciplinas={disciplinas.map((d) => ({
            ...d,
            assuntos: (assuntosPor.get(d.id) ?? []).map(({ id, nome }) => ({ id, nome })),
          }))}
          materiaPadrao={c.disciplinas[0]?.disciplinaId ?? null}
          autores={autores}
          admin={admin}
        />
      </Secao>

      <Secao
        id="materiais"
        numero={3}
        titulo="Materiais complementares"
        opcional
        descricao="PDFs para baixar: do curso inteiro ou de um módulo. O PDF de uma aula fica na própria aula."
      >
        <MateriaisCurso
          concursoId={c.id}
          modulos={modulos.map((m) => ({ id: m.id, titulo: m.titulo }))}
          materiais={c.materiais.map((m) => ({
            id: m.id,
            titulo: m.titulo,
            arquivoNome: m.arquivoNome,
            bytes: m.bytes,
            moduloId: m.moduloId,
            disciplina: m.disciplina?.nome ?? null,
          }))}
        />
      </Secao>

      <Secao id="publicacao" numero={4} titulo="Revisão e publicação">
        <div className="flex flex-col gap-5 p-5 sm:p-6">
          <ul className="flex flex-col gap-2">
            {revisao.map((item, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: lista fixa, montada no servidor.
              <li key={i} className="flex items-start gap-2.5 text-sm">
                <span
                  aria-hidden="true"
                  className={`mt-px flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                    item.tipo === "ok"
                      ? "bg-acerto-claro text-acerto"
                      : item.tipo === "pendencia"
                        ? "bg-erro-claro text-erro"
                        : "bg-trilho text-secundario"
                  }`}
                >
                  {item.tipo === "ok" ? "✓" : "!"}
                </span>
                <span>
                  <span className="sr-only">
                    {item.tipo === "ok" ? "Ok: " : item.tipo === "pendencia" ? "Pendente: " : "Atenção: "}
                  </span>
                  {item.texto}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-sm text-secundario">
            {publicado
              ? "O curso está publicado: quem tem o curso vê as aulas prontas. Mudanças aparecem na hora."
              : "Rascunho: só a administração vê. Publique quando estiver pronto — dá para continuar editando depois."}{" "}
            <Link href={linkAluno} target="_blank" className="font-medium text-foco">
              Ver como o aluno vê ↗
            </Link>
          </p>
          <div className="max-w-sm">
            <BotaoPublicar concursoId={c.id} publicado={publicado} pendencias={pendencias} />
          </div>
        </div>
      </Secao>

      <Cartao>
        <h2 className="border-b border-borda px-5 pt-5 pb-4 text-[17px] font-semibold sm:px-6">Simulados do curso</h2>
        {c.simulados.length === 0 ? (
          <EstadoVazio titulo="Nenhum simulado ainda">
            Crie o primeiro abaixo e monte com questões do banco.
          </EstadoVazio>
        ) : (
          <ul className="divide-y divide-borda">
            {c.simulados.map((s) => (
              <li key={s.id}>
                <Link
                  href={`/admin/concursos/${c.id}/simulados/${s.id}`}
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-4 hover:bg-superficie sm:px-6"
                >
                  <span className="font-semibold">{s.titulo}</span>
                  <Selo tom={s.status === "PUBLICADO" ? "acerto" : "neutro"}>{ROTULO_PUBLICACAO[s.status]}</Selo>
                  <span className="text-[13px] text-secundario">
                    {s._count.questoes} {s._count.questoes === 1 ? "questão" : "questões"}
                    {s.tempoMinutos ? ` · ${s.tempoMinutos} min` : " · sem limite de tempo"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <div className="border-t border-borda">
          <p className="px-5 pt-5 text-sm font-semibold sm:px-6">Novo simulado</p>
          <FormSimulado concursoId={c.id} />
        </div>
      </Cartao>

      {c.simulados.length === 0 && c.materiais.length === 0 && c._count.matriculas === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-cartao border border-erro/25 px-5 py-4 sm:px-6">
          <p className="text-sm text-secundario">
            Apagar o curso tira as aulas dele (elas continuam no banco de aulas). Não pode ser desfeito.
          </p>
          <BotaoApagar acao={apagarConcurso} id={c.id} descricao={`o curso ${c.nome}`} />
        </div>
      ) : null}
    </div>
  );
}

function Secao({
  id,
  numero,
  titulo,
  descricao,
  opcional = false,
  children,
}: {
  id: string;
  numero: number;
  titulo: string;
  descricao?: string;
  opcional?: boolean;
  children: ReactNode;
}) {
  return (
    <Cartao id={id} className="scroll-mt-6">
      <header className="flex items-start gap-3 border-b border-borda px-5 pt-5 pb-4 sm:px-6">
        <span
          aria-hidden="true"
          className="flex size-7 shrink-0 items-center justify-center rounded-full bg-foco-claro text-sm font-semibold text-foco"
        >
          {numero}
        </span>
        <div>
          <h2 className="text-[17px] font-semibold">
            {titulo} {opcional ? <span className="text-sm font-normal text-secundario">(opcional)</span> : null}
          </h2>
          {descricao ? <p className="text-sm text-secundario">{descricao}</p> : null}
        </div>
      </header>
      {children}
    </Cartao>
  );
}
