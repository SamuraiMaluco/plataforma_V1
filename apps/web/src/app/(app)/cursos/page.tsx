import { prisma } from "@app/db";
import { formatarPreco, rotuloAcesso } from "@app/validators";
import type { Metadata } from "next";
import Link from "next/link";
import { BotaoLink, Cartao } from "@/components/ui";
import { assistidasDoAluno, cursosPublicados, progresso } from "@/lib/cursos";
import { mercadoPagoAtivo } from "@/lib/mercadopago";
import { exigirUsuario } from "@/lib/sessao";
import { BotaoCancelarPedido, BotaoPagarPedido } from "./botoes";

export const instant = false;

export const metadata: Metadata = { title: "Cursos" };

const dia = new Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeZone: "America/Sao_Paulo" });

export default async function MeusCursos() {
  const usuario = await exigirUsuario();
  const pagamentoOnline = await mercadoPagoAtivo();
  const agora = new Date();
  const [matriculas, pendentes, comAulas] = await Promise.all([
    prisma.matricula.findMany({
      where: { usuarioId: usuario.id, concurso: { status: "PUBLICADO" } },
      orderBy: { inicioEm: "desc" },
      select: {
        expiraEm: true,
        concurso: { select: { id: true, nome: true, precoCentavos: true, acessoMeses: true } },
      },
    }),
    prisma.pedido.findMany({
      where: { usuarioId: usuario.id, status: "PENDENTE" },
      orderBy: { criadoEm: "desc" },
      select: { id: true, numero: true, valorCentavos: true, acessoMeses: true, concurso: { select: { nome: true } } },
    }),
    cursosPublicados(),
  ]);
  const ativas = matriculas.filter((m) => m.expiraEm === null || m.expiraEm > agora);
  const vencidas = matriculas.filter((m) => m.expiraEm !== null && m.expiraEm <= agora);
  const assistidas = await assistidasDoAluno(
    usuario.id,
    comAulas.flatMap((c) => c.aulas.map((a) => a.id)),
  );

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[34px] font-semibold leading-tight tracking-[-0.025em]">Cursos</h1>
          <p className="mt-1 text-secundario">
            Os cursos que você contratou: aulas, questões, simulados, materiais e suas anotações de cada um.
          </p>
        </div>
        {ativas.length > 0 ? (
          <BotaoLink href="/cursos/catalogo" variante="secundario">
            Adicionar curso
          </BotaoLink>
        ) : null}
      </header>

      {pendentes.length > 0 ? (
        <section aria-labelledby="aguardando">
          <h2 id="aguardando" className="text-[13px] font-semibold uppercase tracking-[0.04em] text-secundario">
            Aguardando pagamento
          </h2>
          <Cartao className="mt-2">
            <ul className="divide-y divide-borda">
              {pendentes.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
                  <div>
                    <p className="font-semibold">{p.concurso.nome}</p>
                    <p className="text-[13px] text-secundario">
                      Pedido {p.numero} · {formatarPreco(p.valorCentavos)} · {rotuloAcesso(p.acessoMeses)}. O curso é
                      liberado assim que o pagamento for confirmado.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {pagamentoOnline ? <BotaoPagarPedido pedidoId={p.id} /> : null}
                    <BotaoCancelarPedido pedidoId={p.id} numero={p.numero} />
                  </div>
                </li>
              ))}
            </ul>
          </Cartao>
        </section>
      ) : null}

      {ativas.length === 0 ? (
        <Cartao className="px-6 py-10 text-center">
          <h2 className="text-[17px] font-semibold">
            {pendentes.length > 0 ? "Seu curso aparece aqui assim que for liberado" : "Escolha seu primeiro curso"}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-secundario">
            Cada curso traz as aulas, os materiais, os simulados e as questões comentadas das matérias dele, tudo já
            filtrado para você.
          </p>
          <BotaoLink href="/cursos/catalogo" className="mt-5">
            Ver cursos
          </BotaoLink>
        </Cartao>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-4">
          {ativas.map(({ concurso: c, expiraEm }) => {
            const curso = comAulas.find((x) => x.id === c.id);
            const p = curso ? progresso(curso, assistidas) : null;
            const pct = p?.total ? Math.round((p.feitas / p.total) * 100) : 0;
            return (
              <li key={c.id}>
                <Cartao className="flex h-full flex-col gap-3 px-5 py-5">
                  <div>
                    <Link href={`/cursos/${c.id}`} className="text-[17px] font-semibold hover:text-foco">
                      {c.nome}
                    </Link>
                    <p className="mt-0.5 text-[13px] text-secundario">
                      {expiraEm ? `Acesso até ${dia.format(expiraEm)}` : "Acesso vitalício"}
                    </p>
                  </div>
                  {p ? (
                    <>
                      <p className="text-[13px] text-secundario">
                        {p.feitas} de {p.total} {p.total === 1 ? "aula assistida" : "aulas assistidas"}
                      </p>
                      <div
                        role="progressbar"
                        aria-label={`Progresso em ${c.nome}`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={pct}
                        className="h-2 overflow-hidden rounded-full bg-superficie"
                      >
                        <div className="h-full rounded-full bg-foco" style={{ width: `${pct}%` }} />
                      </div>
                    </>
                  ) : null}
                  <div className="mt-auto pt-1">
                    <Link href={`/cursos/${c.id}`} className="text-sm font-semibold text-foco hover:text-foco-escuro">
                      {p?.proxima && p.feitas > 0 ? "Continuar →" : "Entrar no curso →"}
                    </Link>
                  </div>
                </Cartao>
              </li>
            );
          })}
        </ul>
      )}

      {vencidas.length > 0 ? (
        <section aria-labelledby="vencidos">
          <h2 id="vencidos" className="text-[13px] font-semibold uppercase tracking-[0.04em] text-secundario">
            Acesso encerrado
          </h2>
          <Cartao className="mt-2">
            <ul className="divide-y divide-borda">
              {vencidas.map(({ concurso: c, expiraEm }) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
                  <div>
                    <p className="font-semibold">{c.nome}</p>
                    <p className="text-[13px] text-secundario">
                      Terminou em {expiraEm ? dia.format(expiraEm) : ""}. Suas anotações e seu desempenho continuam
                      guardados.
                    </p>
                  </div>
                  {c.precoCentavos !== null ? (
                    <Link href={`/cursos/catalogo?quero=${c.id}`} className="text-sm font-semibold text-foco">
                      Renovar →
                    </Link>
                  ) : null}
                </li>
              ))}
            </ul>
          </Cartao>
        </section>
      ) : null}
    </div>
  );
}
