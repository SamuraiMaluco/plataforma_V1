import { prisma } from "@app/db";
import { LIMITE_CARACTERES_NOTA } from "@app/validators";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { SetaVoltar } from "@/components/seta-voltar";
import { Cartao } from "@/components/ui";
import { acessoDoAluno, podeVerDisciplina } from "@/lib/acesso";
import { achatar, montarArvore } from "@/lib/arvore";
import { exigirUsuario } from "@/lib/sessao";
import { EditorNota } from "./editor-nota";
import { NovaPagina } from "./nova-pagina";

export const instant = false;

async function buscarDisciplina(id: string) {
  if (!z.uuid().safeParse(id).success) return null;
  return prisma.disciplina.findUnique({
    where: { id },
    select: { id: true, nome: true, assuntos: { select: { id: true, nome: true, paiId: true } } },
  });
}

export async function generateMetadata({ params }: PageProps<"/anotacoes/[disciplinaId]">) {
  await exigirUsuario();
  const d = await buscarDisciplina((await params).disciplinaId);
  return { title: d ? `Anotações · ${d.nome}` : "Anotações" };
}

export default async function AnotacoesDaMateria({ params, searchParams }: PageProps<"/anotacoes/[disciplinaId]">) {
  const usuario = await exigirUsuario();
  const [{ disciplinaId }, busca] = await Promise.all([params, searchParams]);
  const disciplina = await buscarDisciplina(disciplinaId);
  if (!disciplina) notFound();

  const notas = await prisma.nota.findMany({
    // Só as do próprio aluno: anotação é particular.
    where: { usuarioId: usuario.id, disciplinaId: disciplina.id },
    orderBy: { atualizadaEm: "desc" },
    // Sem o texto inteiro: a lista só precisa do título e de um resumo.
    select: { id: true, titulo: true, assuntoId: true, resumo: true, aulaId: true },
  });
  // Matéria fora dos cursos dele e sem anotação dele: não existe para ele.
  const liberada = podeVerDisciplina(await acessoDoAluno(usuario.id, usuario.papel), disciplina.id);
  if (!liberada && notas.length === 0) notFound();
  const notaId = typeof busca.nota === "string" ? busca.nota : undefined;
  const aberta =
    notaId && z.uuid().safeParse(notaId).success
      ? await prisma.nota.findFirst({
          where: { id: notaId, usuarioId: usuario.id, disciplinaId: disciplina.id },
          select: {
            id: true,
            titulo: true,
            conteudo: true,
            assuntoId: true,
            atualizadaEm: true,
            aula: { select: { titulo: true } },
          },
        })
      : null;
  // Página de outro aluno (ou apagada) na URL: 404, como se não existisse.
  if (notaId && !aberta) notFound();

  const arvore = achatar(montarArvore(disciplina.assuntos));
  const porAssunto = new Map<string | null, typeof notas>();
  for (const n of notas) porAssunto.set(n.assuntoId, [...(porAssunto.get(n.assuntoId) ?? []), n]);
  const soltas = porAssunto.get(null) ?? [];
  // Assuntos com página, na ordem da árvore; os sem página ficam só no menu de "nova".
  const comPaginas = arvore.filter((a) => porAssunto.has(a.id));

  const linkNota = (id: string) => `/anotacoes/${disciplina.id}?nota=${id}` as const;
  const ItemNota = ({ n }: { n: (typeof notas)[number] }) => (
    <li>
      <Link
        href={linkNota(n.id)}
        aria-current={aberta?.id === n.id ? "page" : undefined}
        className={`block truncate rounded-md px-2 py-1.5 text-sm ${
          aberta?.id === n.id ? "bg-foco-claro font-semibold text-foco" : "hover:bg-superficie"
        }`}
      >
        {n.titulo}
        {n.aulaId ? <span className="font-normal text-secundario"> · aula</span> : null}
      </Link>
    </li>
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link
          href="/anotacoes"
          className="inline-flex items-center gap-1 text-sm font-medium text-foco hover:text-foco-escuro"
        >
          <SetaVoltar />
          Anotações
        </Link>
        <h1 className="mt-2 text-[30px] font-semibold leading-tight tracking-[-0.025em]">{disciplina.nome}</h1>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <Cartao className="p-3 lg:sticky lg:top-6">
          <nav aria-label="Anotações da matéria" className="flex flex-col gap-3">
            {liberada ? <NovaPagina disciplinaId={disciplina.id} /> : null}
            {notas.length === 0 ? <p className="px-2 text-sm text-secundario">Nenhuma anotação ainda.</p> : null}
            {comPaginas.map((a) => (
              <div key={a.id}>
                <p className="px-2 text-[15px] font-semibold text-apoio">{a.nome}</p>
                <ul className="mt-1">
                  {(porAssunto.get(a.id) ?? []).map((n) => (
                    <ItemNota key={n.id} n={n} />
                  ))}
                </ul>
              </div>
            ))}
            {soltas.length > 0 ? (
              <div>
                <p className="px-2 text-[15px] font-semibold text-apoio">Sem assunto</p>
                <ul className="mt-1">
                  {soltas.map((n) => (
                    <ItemNota key={n.id} n={n} />
                  ))}
                </ul>
              </div>
            ) : null}
            {liberada && arvore.length > 0 ? (
              <details className="border-t border-borda pt-2">
                <summary className="cursor-pointer px-2 text-[13px] font-medium text-secundario">
                  Nova anotação num assunto
                </summary>
                <ul className="mt-1 max-h-72 overflow-y-auto">
                  {arvore.map((a) => (
                    <li key={a.id} style={{ paddingLeft: `${(a.nivel - 1) * 12}px` }}>
                      <NovaPagina disciplinaId={disciplina.id} assuntoId={a.id} rotulo={a.nome} discreto />
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
          </nav>
        </Cartao>

        <Cartao className="p-5 sm:p-8">
          {aberta ? (
            <EditorNota
              key={aberta.id}
              caderno={disciplina.id}
              origem={aberta.aula ? `Feita na aula ${aberta.aula.titulo}` : undefined}
              assuntos={arvore.map((a) => ({ id: a.id, nome: a.nome, nivel: a.nivel }))}
              nota={{
                id: aberta.id,
                titulo: aberta.titulo,
                conteudo: aberta.conteudo,
                assuntoId: aberta.assuntoId,
                atualizadaEm: aberta.atualizadaEm.toISOString(),
              }}
            />
          ) : notas.length > 0 ? (
            <div className="py-6">
              <h2 className="text-[17px] font-semibold">Anotações recentes</h2>
              <ul className="mt-3 flex flex-col divide-y divide-borda">
                {notas.slice(0, 6).map((n) => (
                  <li key={n.id}>
                    <Link href={linkNota(n.id)} className="block py-3 hover:text-foco">
                      <span className="font-medium">{n.titulo}</span>
                      {n.resumo ? (
                        <span className="mt-0.5 line-clamp-2 block font-serif text-sm text-secundario">{n.resumo}</span>
                      ) : null}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="px-2 py-12 text-center">
              <h2 className="text-[17px] font-semibold">Nenhuma anotação de {disciplina.nome} ainda</h2>
              <p className="mx-auto mt-2 max-w-md text-secundario">
                Anotações são curtas (até {LIMITE_CARACTERES_NOTA.toLocaleString("pt-BR")} caracteres): uma regra, um
                macete, uma pegadinha. Crie quantas quiser, uma por ideia. Salvam sozinhas enquanto você escreve.
              </p>
            </div>
          )}
        </Cartao>
      </div>
    </div>
  );
}
