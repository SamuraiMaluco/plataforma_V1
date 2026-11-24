import { prisma } from "@app/db";
import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { CartaoCurso } from "@/components/cartao-curso";
import { SetaVoltar } from "@/components/seta-voltar";
import { Cartao } from "@/components/ui";
import { mercadoPagoAtivo } from "@/lib/mercadopago";
import { exigirUsuario } from "@/lib/sessao";
import { cursosAVenda } from "@/lib/vitrine";
import { BotaoPagarPedido, BotaoPedir } from "../botoes";

export const instant = false;

export const metadata: Metadata = { title: "Cursos" };

const dia = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Sao_Paulo" });

export default async function CatalogoDoAluno({ searchParams }: PageProps<"/cursos/catalogo">) {
  const usuario = await exigirUsuario();
  const pagamentoOnline = await mercadoPagoAtivo();
  const busca = await searchParams;
  // Curso escolhido no cadastro (ou "Renovar"): vem primeiro, em destaque.
  const quero = z.uuid().safeParse(busca.quero).success ? (busca.quero as string) : null;
  const [cursos, matriculas, pendentes] = await Promise.all([
    cursosAVenda(),
    prisma.matricula.findMany({ where: { usuarioId: usuario.id }, select: { concursoId: true, expiraEm: true } }),
    prisma.pedido.findMany({
      where: { usuarioId: usuario.id, status: "PENDENTE" },
      select: { id: true, concursoId: true, numero: true },
    }),
  ]);
  const agora = new Date();
  const ordenados = quero ? [...cursos].sort((a, b) => Number(b.id === quero) - Number(a.id === quero)) : cursos;
  const escolhido = quero ? cursos.find((c) => c.id === quero) : undefined;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link
          href="/cursos"
          className="inline-flex items-center gap-1 text-sm font-medium text-foco hover:text-foco-escuro"
        >
          <SetaVoltar />
          Cursos
        </Link>
        <h1 className="mt-2 text-[34px] font-semibold leading-tight tracking-[-0.025em]">Cursos</h1>
        <p className="mt-1 text-secundario">
          {escolhido
            ? `Você escolheu ${escolhido.nome}. Confirme abaixo para fazer o pedido.`
            : "Escolha um curso. Você pode adicionar outros quando quiser."}
        </p>
      </div>

      {cursos.length === 0 ? (
        <Cartao className="px-6 py-10 text-center">
          <h2 className="text-[17px] font-semibold">Nenhum curso à venda agora</h2>
          <p className="mx-auto mt-2 max-w-md text-secundario">
            Os cursos aparecem aqui assim que a equipe abrir as vendas.
          </p>
        </Cartao>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-4">
          {ordenados.map((c) => {
            const m = matriculas.find((x) => x.concursoId === c.id);
            const vale = m && (m.expiraEm === null || m.expiraEm > agora);
            const pedido = pendentes.find((p) => p.concursoId === c.id);
            const acao = pedido ? (
              pagamentoOnline ? (
                <span className="flex flex-col items-end gap-1">
                  <span className="text-[13px] text-secundario">Pedido {pedido.numero} aguardando pagamento</span>
                  <BotaoPagarPedido pedidoId={pedido.id} />
                </span>
              ) : (
                <Link href="/cursos" className="max-w-56 text-right text-sm font-medium text-secundario">
                  Pedido {pedido.numero} aguardando pagamento
                </Link>
              )
            ) : vale && m.expiraEm === null ? (
              <Link href={`/cursos/${c.id}`} className="text-sm font-semibold text-acerto">
                ✓ Você já tem. Abrir
              </Link>
            ) : vale && m.expiraEm ? (
              <span className="flex flex-col items-end gap-1">
                <span className="text-[13px] text-secundario">Você tem até {dia.format(m.expiraEm)}</span>
                <BotaoPedir concursoId={c.id} rotulo="Renovar" />
              </span>
            ) : (
              <BotaoPedir
                concursoId={c.id}
                rotulo={m ? "Renovar" : c.precoCentavos === 0 ? "Começar grátis" : "Quero este curso"}
              />
            );
            return (
              <li key={c.id}>
                <CartaoCurso curso={c} acao={acao} destaque={c.id === quero} />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
