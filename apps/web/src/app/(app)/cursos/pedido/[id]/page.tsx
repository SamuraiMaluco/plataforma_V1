import { prisma } from "@app/db";
import { formatarPreco } from "@app/validators";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { SetaVoltar } from "@/components/seta-voltar";
import { Aviso, BotaoLink, Cartao } from "@/components/ui";
import { mercadoPagoAtivo } from "@/lib/mercadopago";
import { exigirUsuario } from "@/lib/sessao";
import { BotaoCancelarPedido, BotaoPagarPedido } from "../../botoes";
import { AcompanharPedido } from "./acompanhar";

// Lê sessão e banco: a página espera por eles.
export const instant = false;

export const metadata: Metadata = { title: "Pedido" };

/**
 * Volta do Mercado Pago. Esta página só MOSTRA o estado do pedido: quem libera
 * o curso é a confirmação conferida com o Mercado Pago (notificação ou consulta
 * na API), nunca os parâmetros desta URL.
 */
export default async function PaginaPedido({ params, searchParams }: PageProps<"/cursos/pedido/[id]">) {
  const usuario = await exigirUsuario();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const pedido = await prisma.pedido.findFirst({
    where: { id, usuarioId: usuario.id },
    select: {
      id: true,
      numero: true,
      status: true,
      valorCentavos: true,
      concurso: { select: { id: true, nome: true } },
    },
  });
  // Pedido de outra pessoa: 404, como se não existisse.
  if (!pedido) notFound();
  const busca = await searchParams;
  const texto = (v: unknown) => (typeof v === "string" ? v : undefined);
  const pagamentoId = texto(busca.payment_id) ?? texto(busca.collection_id);
  const statusMp = texto(busca.status) ?? texto(busca.collection_status);

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6">
      <div>
        <Link
          href="/cursos"
          className="inline-flex items-center gap-1 text-sm font-medium text-foco hover:text-foco-escuro"
        >
          <SetaVoltar />
          Cursos
        </Link>
        <h1 className="mt-2 text-[30px] font-semibold leading-tight tracking-[-0.025em]">Pedido {pedido.numero}</h1>
        <p className="mt-1 text-secundario">
          {pedido.concurso.nome} · {formatarPreco(pedido.valorCentavos)}
        </p>
      </div>

      <Cartao className="flex flex-col gap-4 px-6 py-6">
        {pedido.status === "PAGO" ? (
          <>
            <Aviso tipo="sucesso">Pagamento confirmado. O curso já está liberado para você.</Aviso>
            <div>
              <BotaoLink href={`/cursos/${pedido.concurso.id}` as Route}>Abrir o curso</BotaoLink>
            </div>
          </>
        ) : pedido.status === "PENDENTE" ? (
          <>
            {statusMp === "rejected" || statusMp === "null" ? (
              <Aviso tipo="erro">O pagamento não foi concluído. Você pode tentar de novo com outro meio.</Aviso>
            ) : null}
            <AcompanharPedido pedidoId={pedido.id} pagamentoId={pagamentoId} />
            <div className="flex flex-wrap items-center gap-2">
              {(await mercadoPagoAtivo()) ? <BotaoPagarPedido pedidoId={pedido.id} rotulo="Pagar agora" /> : null}
              <BotaoCancelarPedido pedidoId={pedido.id} numero={pedido.numero} />
            </div>
          </>
        ) : pedido.status === "ESTORNADO" ? (
          <Aviso tipo="erro">O pagamento deste pedido foi devolvido e o acesso que ele dava foi encerrado.</Aviso>
        ) : (
          <>
            <Aviso tipo="erro">Este pedido foi cancelado.</Aviso>
            <div>
              <BotaoLink href={`/cursos/catalogo?quero=${pedido.concurso.id}` as Route} variante="secundario">
                Ver o curso no catálogo
              </BotaoLink>
            </div>
          </>
        )}
      </Cartao>
    </div>
  );
}
