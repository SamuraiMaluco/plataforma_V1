import { prisma } from "@app/db";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ListaAnotacoes } from "@/components/lista-anotacoes";
import { BotaoLink, Cartao } from "@/components/ui";
import { acessoDoAluno, questoesLiberadas, semCurso } from "@/lib/acesso";
import { anotacoesDoAluno } from "@/lib/anotacoes";
import { inicioDoDiaEmSaoPaulo } from "@/lib/datas";
import { exigirUsuario } from "@/lib/sessao";
import { ProgressoAulas } from "../cursos/progresso";

export const metadata: Metadata = { title: "Início" };

export default function Painel() {
  return (
    <div className="flex flex-col gap-7">
      <Suspense fallback={<Cabecalho nome={null} />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

function Cabecalho({ nome }: { nome: string | null }) {
  return (
    <header>
      <h1 className="text-[34px] font-semibold leading-tight tracking-[-0.025em]">
        {nome ? `Bom estudo, ${nome}` : "Bom estudo"}
      </h1>
      <p className="mt-1.5 text-secundario">Seu progresso aparece aqui conforme você resolve questões.</p>
    </header>
  );
}

async function Conteudo() {
  const usuario = await exigirUsuario();
  const primeiroNome = usuario.nome.trim().split(/\s+/)[0] ?? null;
  const acesso = await acessoDoAluno(usuario.id, usuario.papel);
  if (semCurso(acesso)) return <SemCurso usuarioId={usuario.id} nome={primeiroNome} />;
  const [publicadas, total, hoje] = await Promise.all([
    // Só as questões dos cursos que o aluno tem.
    prisma.questao.count({ where: { status: "PUBLICADA", ...questoesLiberadas(acesso) } }),
    prisma.resposta.groupBy({ by: ["correta"], where: { usuarioId: usuario.id }, _count: { _all: true } }),
    prisma.resposta.count({ where: { usuarioId: usuario.id, criadaEm: { gte: inicioDoDiaEmSaoPaulo() } } }),
  ]);
  const notas = await anotacoesDoAluno(usuario.id, {}, 4);
  const respondidas = total.reduce((t, g) => t + g._count._all, 0);
  const acertos = total.find((g) => g.correta)?._count._all ?? 0;

  return (
    <>
      <Cabecalho nome={primeiroNome} />
      <ProgressoAulas usuarioId={usuario.id} acesso={acesso} compacto />
      {publicadas === 0 ? (
        // Estado vazio de verdade: nada de número inventado enquanto não há dados.
        <Cartao className="px-6 py-10 text-center">
          <h2 className="text-[17px] font-semibold tracking-[-0.01em]">Ainda não há questões disponíveis</h2>
          <p className="mx-auto mt-2 max-w-md text-secundario">
            Assim que a equipe publicar as primeiras, você poderá filtrar por curso, disciplina e assunto.
          </p>
        </Cartao>
      ) : respondidas === 0 ? (
        <Cartao className="px-6 py-10 text-center">
          <h2 className="text-[17px] font-semibold tracking-[-0.01em]">Comece pela primeira questão</h2>
          <p className="mx-auto mt-2 max-w-md text-secundario">
            São {publicadas.toLocaleString("pt-BR")} questões com gabarito comentado. Filtre pelo seu curso e resolva no
            seu ritmo.
          </p>
          <BotaoLink href="/questoes" className="mt-5">
            Resolver questões
          </BotaoLink>
        </Cartao>
      ) : (
        <section aria-label="Resumo" className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
          {[
            { rotulo: "Respondidas", valor: respondidas.toLocaleString("pt-BR"), apoio: `${hoje} hoje` },
            {
              rotulo: "Acertos",
              valor: `${Math.round((acertos / respondidas) * 100)}%`,
              apoio: `${acertos} de ${respondidas}`,
            },
          ].map((n) => (
            <Cartao key={n.rotulo} className="px-6 py-5">
              <p className="text-[13px] text-secundario">{n.rotulo}</p>
              <p className="mt-1 text-3xl font-semibold tabular-nums tracking-[-0.02em]">{n.valor}</p>
              <p className="mt-0.5 text-[13px] text-secundario">{n.apoio}</p>
            </Cartao>
          ))}
          <Cartao className="flex flex-col justify-center px-6 py-5">
            <Link href="/questoes" className="font-semibold text-foco hover:text-foco-escuro">
              Continuar resolvendo →
            </Link>
            <Link href="/questoes?situacao=erradas" className="mt-2 text-sm text-secundario hover:text-tinta">
              Rever as que errei
            </Link>
          </Cartao>
        </section>
      )}
      <section aria-labelledby="notas-recentes">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="notas-recentes" className="text-[13px] font-semibold uppercase tracking-[0.04em] text-secundario">
            Suas anotações
          </h2>
          {notas.length > 0 ? (
            <Link href="/anotacoes" className="text-sm font-medium text-foco">
              Ver todas →
            </Link>
          ) : null}
        </div>
        <Cartao className="mt-2">
          {notas.length === 0 ? (
            <p className="px-6 py-5 text-secundario">
              Anote enquanto assiste às aulas: cada anotação aparece aqui, no curso e na matéria, já no lugar certo.
            </p>
          ) : (
            <ListaAnotacoes notas={notas} />
          )}
        </Cartao>
      </section>
    </>
  );
}

/** Aluno sem curso: primeiro passo é escolher (ou esperar a liberação do pedido). */
async function SemCurso({ usuarioId, nome }: { usuarioId: string; nome: string | null }) {
  const pendente = await prisma.pedido.findFirst({
    where: { usuarioId, status: "PENDENTE" },
    orderBy: { criadoEm: "desc" },
    select: { numero: true, concurso: { select: { nome: true } } },
  });
  return (
    <>
      <Cabecalho nome={nome} />
      {pendente ? (
        <Cartao className="px-6 py-10 text-center">
          <h2 className="text-[17px] font-semibold tracking-[-0.01em]">
            Pedido {pendente.numero} aguardando pagamento
          </h2>
          <p className="mx-auto mt-2 max-w-md text-secundario">
            Assim que o pagamento de {pendente.concurso.nome} for confirmado, o curso aparece em Cursos com as aulas, os
            materiais e as questões.
          </p>
          <BotaoLink href="/cursos" variante="secundario" className="mt-5">
            Ver meus pedidos
          </BotaoLink>
        </Cartao>
      ) : (
        <Cartao className="px-6 py-10 text-center">
          <h2 className="text-[17px] font-semibold tracking-[-0.01em]">Escolha seu curso para começar</h2>
          <p className="mx-auto mt-2 max-w-md text-secundario">
            Cada curso traz aulas, materiais, simulados e questões comentadas das matérias dele, tudo já filtrado para
            você.
          </p>
          <BotaoLink href="/cursos/catalogo" className="mt-5">
            Ver cursos
          </BotaoLink>
        </Cartao>
      )}
    </>
  );
}
