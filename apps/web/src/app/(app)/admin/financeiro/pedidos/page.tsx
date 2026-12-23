import { type Prisma, prisma } from "@app/db";
import { formatarPreco, rotuloAcesso } from "@app/validators";
import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { CabecalhoSecao, EstadoVazio } from "@/components/admin";
import { Cartao, Selo } from "@/components/ui";
import { mercadoPagoAtivo } from "@/lib/mercadopago";
import { exigirAdmin } from "@/lib/sessao";
import { SubabasFinanceiro } from "../../abas-admin";
import { AcoesPedido, BotaoConferir, BotaoResolverOcorrencia, FormConceder } from "./controles";

// Admin sempre lê dados frescos do banco: a página espera por eles (bloqueia de propósito).
export const instant = false;

export const metadata: Metadata = { title: "Pedidos" };

const STATUS = ["PENDENTE", "PAGO", "CANCELADO", "ESTORNADO"] as const;
const ROTULO = {
  PENDENTE: "Aguardando pagamento",
  PAGO: "Pagos",
  CANCELADO: "Cancelados",
  ESTORNADO: "Estornados",
} as const;
const POR_PAGINA = 50;
const TIPO_OCORRENCIA = {
  VALOR_DIVERGENTE: "Valor diferente do pedido",
  MOEDA_DIVERGENTE: "Moeda diferente de real",
  CONTA_DIVERGENTE: "Pago para outra conta do Mercado Pago",
  AMBIENTE_DIVERGENTE: "Pagamento de teste no servidor de produção",
  PAGAMENTO_DUPLICADO: "Pago duas vezes (devolver um)",
  ESTORNO_DE_OUTRO_PAGAMENTO: "Estorno de um pagamento que não liberou o curso",
  CONFERENCIA_FALHANDO: "Conferência automática falhando",
} as const;
const filtrosSchema = z.object({
  status: z.enum(STATUS).catch("PENDENTE"),
  curso: z.uuid().optional().catch(undefined),
  busca: z.string().trim().max(100).optional().catch(undefined),
});
const quando = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

export default async function PaginaPedidos({ searchParams }: PageProps<"/admin/financeiro/pedidos">) {
  // Layout e página rodam em paralelo: a checagem do layout não protege os dados daqui.
  await exigirAdmin();
  const mercadoPagoLigado = await mercadoPagoAtivo();
  const brutos = await searchParams;
  const f = filtrosSchema.parse({ status: brutos.status, curso: brutos.curso, busca: brutos.busca || undefined });
  const onde: Prisma.PedidoWhereInput = {
    status: f.status,
    ...(f.curso ? { concursoId: f.curso } : {}),
    ...(f.busca
      ? /^\d+$/.test(f.busca)
        ? { numero: Number(f.busca) }
        : {
            usuario: {
              OR: [
                { email: { contains: f.busca, mode: "insensitive" as const } },
                { name: { contains: f.busca, mode: "insensitive" as const } },
              ],
            },
          }
      : {}),
  };
  const [ocorrencias, pedidos, porStatus, cursos] = await Promise.all([
    prisma.ocorrenciaPagamento.findMany({
      where: { resolvidaEm: null },
      orderBy: { criadaEm: "desc" },
      take: 50,
      select: {
        id: true,
        tipo: true,
        referencia: true,
        detalhe: true,
        criadaEm: true,
        pedido: { select: { numero: true } },
      },
    }),
    prisma.pedido.findMany({
      where: onde,
      orderBy: { criadoEm: f.status === "PENDENTE" ? "asc" : "desc" },
      take: POR_PAGINA,
      select: {
        id: true,
        numero: true,
        valorCentavos: true,
        acessoMeses: true,
        criadoEm: true,
        pagoEm: true,
        confirmadoPor: true,
        usuario: { select: { name: true, email: true } },
        concurso: { select: { nome: true } },
      },
    }),
    prisma.pedido.groupBy({
      by: ["status"],
      where: f.curso ? { concursoId: f.curso } : {},
      _count: { _all: true },
    }),
    prisma.concurso.findMany({ orderBy: { nome: "asc" }, select: { id: true, nome: true } }),
  ]);
  const contar = (s: string) => porStatus.find((g) => g.status === s)?._count._all ?? 0;
  const link = (status: string) => {
    const p = new URLSearchParams({ status });
    if (f.curso) p.set("curso", f.curso);
    return `/admin/financeiro/pedidos?${p.toString()}` as const;
  };
  const origem = (por: string | null) =>
    por === "gratis"
      ? "curso grátis"
      : por?.startsWith("cortesia:")
        ? "liberado pelo admin"
        : por?.startsWith("mercadopago:")
          ? `Mercado Pago (pagamento ${por.slice("mercadopago:".length)})`
          : "pagamento confirmado pelo admin";

  return (
    <div className="flex flex-col gap-6">
      <SubabasFinanceiro />
      <CabecalhoSecao
        titulo="Pedidos"
        descricao={
          mercadoPagoLigado
            ? "O aluno paga pelo Mercado Pago e o curso é liberado sozinho quando o pagamento é confirmado. Estorno ou contestação no cartão tiram o acesso. Pagamento por fora: use Liberar curso, abaixo."
            : "O Mercado Pago ainda não está configurado: confira o pagamento e confirme aqui (o curso é liberado na hora)."
        }
      />
      {mercadoPagoLigado ? (
        <div className="flex flex-col gap-1">
          <BotaoConferir />
          <p className="text-[13px] text-secundario">
            O site também confere sozinho de hora em hora (pedidos em aberto dos últimos 15 dias e estornos e
            contestações dos pagos nos últimos 180), mesmo que o aviso do Mercado Pago não chegue. Os nunca conferidos
            vêm primeiro.
          </p>
        </div>
      ) : null}

      {ocorrencias.length ? (
        <Cartao className="border-erro/40">
          <h2 className="border-b border-borda px-5 pt-5 pb-3 text-[17px] font-semibold sm:px-6">
            Ocorrências para resolver ({ocorrencias.length})
          </h2>
          <p className="px-5 pt-3 text-sm text-secundario sm:px-6">
            Pagamentos que chegaram e não liberaram nada porque algo não bateu, ou que precisam ser devolvidos. Nenhum
            reembolso é feito sozinho: trate no painel do Mercado Pago e marque aqui.
          </p>
          <ul className="divide-y divide-borda">
            {ocorrencias.map((o) => (
              <li key={o.id} className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 px-5 py-3.5 sm:px-6">
                <div className="min-w-0">
                  <p className="font-medium">
                    {TIPO_OCORRENCIA[o.tipo]}
                    {o.pedido ? ` · pedido ${o.pedido.numero}` : ""}
                  </p>
                  <p className="text-[13px] text-secundario">
                    {quando.format(o.criadaEm)} · referência {o.referencia}
                  </p>
                  {o.detalhe ? <p className="mt-1 text-sm break-words">{o.detalhe}</p> : null}
                </div>
                <BotaoResolverOcorrencia id={o.id} />
              </li>
            ))}
          </ul>
        </Cartao>
      ) : null}

      <nav aria-label="Situação dos pedidos" className="flex flex-wrap gap-2 text-sm">
        {STATUS.map((s) => (
          <Link
            key={s}
            href={link(s)}
            aria-current={f.status === s ? "page" : undefined}
            className={`rounded-full border px-3 py-1 ${f.status === s ? "border-foco bg-foco-claro text-foco" : "border-borda-forte"}`}
          >
            {ROTULO[s]} ({contar(s)})
          </Link>
        ))}
      </nav>

      <Cartao>
        <search className="border-b border-borda px-5 py-4 sm:px-6">
          <form action="/admin/financeiro/pedidos" className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="status" value={f.status} />
            <label className="flex flex-1 flex-col gap-1.5 text-sm font-medium">
              Busca
              <input
                name="busca"
                defaultValue={f.busca}
                placeholder="Nome, e-mail ou número do pedido"
                className="min-h-11 min-w-48 rounded-lg border border-borda-forte bg-cartao px-3 font-normal"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Curso
              <select
                name="curso"
                defaultValue={f.curso ?? ""}
                className="min-h-11 max-w-64 rounded-lg border border-borda-forte bg-cartao px-3 font-normal"
              >
                <option value="">Todos</option>
                {cursos.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="submit"
              className="min-h-11 rounded-lg border border-borda-forte bg-cartao px-4 font-semibold hover:bg-hover"
            >
              Filtrar
            </button>
          </form>
        </search>
        {pedidos.length === 0 ? (
          <EstadoVazio titulo={f.status === "PENDENTE" ? "Nenhum pedido aguardando" : "Nenhum pedido aqui"}>
            {f.status === "PENDENTE"
              ? mercadoPagoLigado
                ? "Quando um aluno abrir um pedido e ainda não tiver pago, ele aparece aqui."
                : "Quando um aluno pedir um curso pago, ele aparece aqui para você confirmar."
              : null}
          </EstadoVazio>
        ) : (
          <ul className="divide-y divide-borda">
            {pedidos.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 sm:px-6">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-x-3">
                    <span className="font-semibold">Pedido {p.numero}</span>
                    <span>{p.concurso.nome}</span>
                    <Selo tom={f.status === "PAGO" ? "acerto" : f.status === "PENDENTE" ? "neutro" : "erro"}>
                      {formatarPreco(p.valorCentavos)}
                    </Selo>
                  </p>
                  <p className="mt-0.5 text-[13px] text-secundario">
                    {p.usuario.name} · {p.usuario.email} · {rotuloAcesso(p.acessoMeses)} · pedido em{" "}
                    {quando.format(p.criadoEm)}
                    {p.pagoEm ? ` · ${origem(p.confirmadoPor)} em ${quando.format(p.pagoEm)}` : ""}
                  </p>
                </div>
                {f.status === "PENDENTE" ? (
                  <AcoesPedido id={p.id} numero={p.numero} confirmarManual={!mercadoPagoLigado} />
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Cartao>

      <Cartao>
        <h2 className="border-b border-borda px-5 pt-5 pb-4 text-[17px] font-semibold sm:px-6">
          Liberar curso para um aluno
        </h2>
        <p className="px-5 pt-4 text-sm text-secundario sm:px-6">
          Para cortesia, aluno antigo ou pagamento feito por fora. Fica registrado como pedido pago de R$ 0. Curso por
          período: soma o tempo ao acesso que ele já tem.
        </p>
        <FormConceder cursos={cursos} />
      </Cartao>
    </div>
  );
}
